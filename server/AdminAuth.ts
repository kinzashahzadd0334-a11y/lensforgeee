import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  claimStoredAdminCredentialAtomic,
  getSessionSigningKey,
  getStoredAdminCredential,
  hasStoredAdminCredential,
  updateStoredAdminCredential,
} from './SecureConfigStore.ts';

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const revokedTokens = new Map<string, number>();

interface TokenPayload {
  sub: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

export interface AdminAuthStatus {
  claimed: boolean;
  envOverride: boolean;
  authenticated: boolean;
}

function getEnvPasscode(): string | null {
  const raw = process.env.ADMIN_PASSCODE?.trim();
  if (!raw || raw.length === 0) return null;
  return raw;
}

function pruneRevoked(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(jti);
    }
  }
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function safeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyPasswordAgainstRecord(
  candidate: string,
  storedHashHex: string,
  saltHex: string
): boolean {
  const derived = crypto.scryptSync(candidate, saltHex, 64);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + TOKEN_TTL_MS;
  const payload: TokenPayload = {
    sub: 'admin',
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encodedPayload)
    .digest('base64url');
  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt,
  };
}

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function verifyAdminToken(token: string | null): TokenPayload | null {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig, 'utf8');
  const sigB = Buffer.from(expectedSig, 'utf8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (
      parsed.sub !== 'admin' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    pruneRevoked();
    if (revokedTokens.has(parsed.jti)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getAdminAuthStatus(authHeader?: string): AdminAuthStatus {
  const envOverride = Boolean(getEnvPasscode());
  const claimed = envOverride || hasStoredAdminCredential();
  const token = extractBearerToken(authHeader);
  const authenticated = Boolean(verifyAdminToken(token));
  return {
    claimed,
    envOverride,
    authenticated,
  };
}

export function claimFirstRunAdminPassword(password: string): {
  token: string;
  expiresAt: number;
} {
  if (getEnvPasscode()) {
    throw Object.assign(
      new Error(
        'Administrator passcode is already configured via ADMIN_PASSCODE on the server. Please sign in.'
      ),
      { statusCode: 409 }
    );
  }

  const trimmed = password.trim();
  if (trimmed.length < 8 || password.length > 128) {
    throw Object.assign(
      new Error('Administrator password must be between 8 and 128 characters.'),
      { statusCode: 400 }
    );
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(trimmed, salt);
  const inserted = claimStoredAdminCredentialAtomic(hash, salt);

  if (!inserted) {
    throw Object.assign(
      new Error('Administrator access has already been claimed. Please sign in with your password.'),
      { statusCode: 409 }
    );
  }

  return signToken();
}

export function authenticateAdminPassword(password: string): {
  token: string;
  expiresAt: number;
} {
  const trimmed = password.trim();
  if (!trimmed) {
    throw Object.assign(new Error('Administrator password is required.'), { statusCode: 400 });
  }

  const envPass = getEnvPasscode();
  if (envPass) {
    if (!safeCompareStrings(trimmed, envPass)) {
      throw Object.assign(new Error('Invalid administrator passcode.'), { statusCode: 401 });
    }
    return signToken();
  }

  const record = getStoredAdminCredential();
  if (!record) {
    throw Object.assign(
      new Error('Administrator password is not set yet. Claim administrator access first.'),
      { statusCode: 409 }
    );
  }

  if (!verifyPasswordAgainstRecord(trimmed, record.passwordHash, record.salt)) {
    throw Object.assign(new Error('Invalid administrator password.'), { statusCode: 401 });
  }

  return signToken();
}

export function rotateAdminPassword(currentPassword: string, newPassword: string): void {
  if (getEnvPasscode()) {
    throw Object.assign(
      new Error('Password is managed by the server ADMIN_PASSCODE environment variable.'),
      { statusCode: 409 }
    );
  }

  authenticateAdminPassword(currentPassword);
  const trimmedNew = newPassword.trim();
  if (trimmedNew.length < 8 || newPassword.length > 128) {
    throw Object.assign(
      new Error('New administrator password must be between 8 and 128 characters.'),
      { statusCode: 400 }
    );
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(trimmedNew, salt);
  updateStoredAdminCredential(hash, salt);
}

export function revokeAdminSession(authHeader?: string): void {
  const token = extractBearerToken(authHeader);
  const payload = verifyAdminToken(token);
  if (payload) {
    revokedTokens.set(payload.jti, payload.exp);
  }
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);
  const verified = verifyAdminToken(token);
  if (!verified) {
    res.status(401).json({
      error: 'Administrator authentication required. Please sign in to manage API settings.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }
  next();
}
