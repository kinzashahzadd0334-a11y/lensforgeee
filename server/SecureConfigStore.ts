import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type AdminProviderId = 'gemini' | 'openai' | 'stability' | 'replicate' | 'custom';

export interface StoredAPIConfigDecrypted {
  provider: AdminProviderId;
  apiKey: string;
  keyHint: string;
  baseUrl: string;
  model: string;
  updatedAt: number;
}

export interface StoredAPIConfigMasked {
  configured: boolean;
  provider: AdminProviderId;
  hasApiKey: boolean;
  maskedApiKey: string;
  baseUrl: string;
  model: string;
  updatedAt: number;
}

function resolveDataDir(): string {
  const preferred = process.env.LENSFORGE_DATA_DIR
    ? path.resolve(process.env.LENSFORGE_DATA_DIR)
    : path.resolve(process.cwd(), 'server/.data');

  try {
    fs.mkdirSync(preferred, { recursive: true, mode: 0o700 });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'lensforge-data');
    fs.mkdirSync(fallback, { recursive: true, mode: 0o700 });
    return fallback;
  }
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, 'lensforge-config.db');
const MASTER_KEY_PATH = path.join(DATA_DIR, '.master.key');
const SESSION_KEY_PATH = path.join(DATA_DIR, '.session.key');

function loadOrCreateHexSecret(filePath: string): string {
  try {
    const existing = fs.readFileSync(filePath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // create below
  }

  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(filePath, generated, { mode: 0o600, flag: 'wx' });
    return generated;
  } catch {
    // Another request/process may have created it concurrently
    const retry = fs.readFileSync(filePath, 'utf8').trim();
    if (retry.length >= 32) return retry;
    throw new Error('Unable to initialize server encryption key material.');
  }
}

function getMasterKey(): Buffer {
  const envSecret = process.env.CONFIG_ENCRYPTION_SECRET?.trim();
  const material =
    envSecret && envSecret.length >= 16
      ? envSecret
      : loadOrCreateHexSecret(MASTER_KEY_PATH);
  return crypto.scryptSync(material, 'lensforge-aes-256-gcm-config-v1', 32);
}

export function getSessionSigningKey(): Buffer {
  const envSecret = process.env.CONFIG_ENCRYPTION_SECRET?.trim();
  const material =
    envSecret && envSecret.length >= 16
      ? `${envSecret}:session`
      : loadOrCreateHexSecret(SESSION_KEY_PATH);
  return crypto.scryptSync(material, 'lensforge-admin-session-v1', 32);
}

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS api_configs (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL,
      encrypted_api_key TEXT NOT NULL,
      iv TEXT NOT NULL,
      auth_tag TEXT NOT NULL,
      key_hint TEXT NOT NULL,
      base_url TEXT NOT NULL,
      model TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  dbInstance = db;
  return db;
}

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 6) {
    return '••••••';
  }
  if (trimmed.length <= 10) {
    return `••••••${trimmed.slice(-2)}`;
  }
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••••••${suffix}`;
}

function encryptSecret(plaintext: string): {
  ciphertextB64: string;
  ivB64: string;
  authTagB64: string;
  keyHint: string;
} {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertextB64: encrypted.toString('base64'),
    ivB64: iv.toString('base64'),
    authTagB64: authTag.toString('base64'),
    keyHint: maskApiKey(plaintext),
  };
}

function decryptSecret(ciphertextB64: string, ivB64: string, authTagB64: string): string {
  const key = getMasterKey();
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const ciphertext = Buffer.from(ciphertextB64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function getStoredAPIConfig(): StoredAPIConfigDecrypted | null {
  const db = getDb();
  const row = db
    .prepare(
      'SELECT provider, encrypted_api_key, iv, auth_tag, key_hint, base_url, model, updated_at FROM api_configs WHERE id = 1'
    )
    .get() as
    | {
        provider: AdminProviderId;
        encrypted_api_key: string;
        iv: string;
        auth_tag: string;
        key_hint: string;
        base_url: string;
        model: string;
        updated_at: number;
      }
    | undefined;

  if (!row) return null;

  try {
    const apiKey = decryptSecret(row.encrypted_api_key, row.iv, row.auth_tag);
    return {
      provider: row.provider,
      apiKey,
      keyHint: row.key_hint,
      baseUrl: row.base_url,
      model: row.model,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export function getStoredAPIConfigMasked(): StoredAPIConfigMasked | null {
  const db = getDb();
  const row = db
    .prepare(
      'SELECT provider, key_hint, base_url, model, updated_at FROM api_configs WHERE id = 1'
    )
    .get() as
    | {
        provider: AdminProviderId;
        key_hint: string;
        base_url: string;
        model: string;
        updated_at: number;
      }
    | undefined;

  if (!row) return null;

  return {
    configured: true,
    provider: row.provider,
    hasApiKey: true,
    maskedApiKey: row.key_hint,
    baseUrl: row.base_url,
    model: row.model,
    updatedAt: row.updated_at,
  };
}

export function saveStoredAPIConfig(input: {
  provider: AdminProviderId;
  apiKey?: string;
  baseUrl: string;
  model: string;
}): StoredAPIConfigMasked {
  const db = getDb();
  const existing = getStoredAPIConfig();
  const trimmedKey = input.apiKey?.trim() || '';
  const finalKey = trimmedKey.length > 0 ? trimmedKey : existing?.apiKey || '';

  if (!finalKey) {
    throw Object.assign(new Error('API Key is required when creating a new configuration.'), {
      statusCode: 400,
    });
  }

  const encrypted = encryptSecret(finalKey);
  const now = Date.now();

  db.prepare(
    `INSERT INTO api_configs (id, provider, encrypted_api_key, iv, auth_tag, key_hint, base_url, model, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       provider = excluded.provider,
       encrypted_api_key = excluded.encrypted_api_key,
       iv = excluded.iv,
       auth_tag = excluded.auth_tag,
       key_hint = excluded.key_hint,
       base_url = excluded.base_url,
       model = excluded.model,
       updated_at = excluded.updated_at`
  ).run(
    input.provider,
    encrypted.ciphertextB64,
    encrypted.ivB64,
    encrypted.authTagB64,
    encrypted.keyHint,
    input.baseUrl,
    input.model,
    now
  );

  return {
    configured: true,
    provider: input.provider,
    hasApiKey: true,
    maskedApiKey: encrypted.keyHint,
    baseUrl: input.baseUrl,
    model: input.model,
    updatedAt: now,
  };
}

export function deleteStoredAPIConfig(): void {
  const db = getDb();
  db.prepare('DELETE FROM api_configs WHERE id = 1').run();
}

export function hasStoredAdminCredential(): boolean {
  const db = getDb();
  const row = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
  return Boolean(row);
}

export function getStoredAdminCredential(): { passwordHash: string; salt: string } | null {
  const db = getDb();
  const row = db
    .prepare('SELECT password_hash, salt FROM admin_credentials WHERE id = 1')
    .get() as { password_hash: string; salt: string } | undefined;
  if (!row) return null;
  return {
    passwordHash: row.password_hash,
    salt: row.salt,
  };
}

export function claimStoredAdminCredentialAtomic(passwordHash: string, salt: string): boolean {
  const db = getDb();
  const now = Date.now();
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO admin_credentials (id, password_hash, salt, created_at, updated_at)
       VALUES (1, ?, ?, ?, ?)`
    )
    .run(passwordHash, salt, now, now);
  return Number(result.changes) === 1;
}

export function updateStoredAdminCredential(passwordHash: string, salt: string): void {
  const db = getDb();
  const now = Date.now();
  db.prepare(
    `INSERT INTO admin_credentials (id, password_hash, salt, created_at, updated_at)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       password_hash = excluded.password_hash,
       salt = excluded.salt,
       updated_at = excluded.updated_at`
  ).run(passwordHash, salt, now, now);
}
