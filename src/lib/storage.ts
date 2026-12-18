import {
  AppSettings,
  ChatSession,
  SavedPromptItem,
  StoredImageRecord,
} from '../types/app';

const DB_NAME = 'lensforge_local_db';
const DB_VERSION = 1;
const STORE_IMAGES = 'images';
const STORE_CHATS = 'chats';
const STORE_PROMPTS = 'prompts';

const SETTINGS_KEY = 'lensforge_settings';
const ACTIVE_CHAT_KEY = 'lensforge_active_chat_id';

export const DEFAULT_SETTINGS: AppSettings = {
  modelProfile: 'vit-gpt2-clip',
  preferredDevice: 'auto',
  analysisSpeed: 'fast',
  defaultFormatMode: 'master',
  autoSaveToLibrary: true,
  includeColorHexCodes: true,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        db.createObjectStore(STORE_CHATS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PROMPTS)) {
        db.createObjectStore(STORE_PROMPTS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteFromStore(storeName: string, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// LocalStorage: Settings & Active Chat Pointer
export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadActiveChatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY);
  } catch {
    return null;
  }
}

export function saveActiveChatId(chatId: string | null): void {
  if (chatId) {
    localStorage.setItem(ACTIVE_CHAT_KEY, chatId);
  } else {
    localStorage.removeItem(ACTIVE_CHAT_KEY);
  }
}

// IndexedDB: Images
export async function loadStoredImages(): Promise<StoredImageRecord[]> {
  const items = await getAllFromStore<StoredImageRecord>(STORE_IMAGES);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveStoredImage(record: StoredImageRecord): Promise<void> {
  await putInStore(STORE_IMAGES, record);
}

export async function deleteStoredImage(id: string): Promise<void> {
  await deleteFromStore(STORE_IMAGES, id);
}

// IndexedDB: Chats
export async function loadChatSessions(): Promise<ChatSession[]> {
  const items = await getAllFromStore<ChatSession>(STORE_CHATS);
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveChatSession(chat: ChatSession): Promise<void> {
  await putInStore(STORE_CHATS, chat);
}

export async function deleteChatSession(id: string): Promise<void> {
  await deleteFromStore(STORE_CHATS, id);
}

// IndexedDB: Prompts (Generated Prompts, Favorites, Library)
export async function loadSavedPrompts(): Promise<SavedPromptItem[]> {
  const items = await getAllFromStore<SavedPromptItem>(STORE_PROMPTS);
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function savePromptItem(item: SavedPromptItem): Promise<void> {
  await putInStore(STORE_PROMPTS, item);
}

export async function deletePromptItem(id: string): Promise<void> {
  await deleteFromStore(STORE_PROMPTS, id);
}

// Wipe all user local data
export async function clearAllUserData(): Promise<void> {
  await Promise.all([
    clearStore(STORE_IMAGES),
    clearStore(STORE_CHATS),
    clearStore(STORE_PROMPTS),
  ]);
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(ACTIVE_CHAT_KEY);
}

// Clear cached Transformers.js model weights in browser Cache API
export async function clearLocalModelCache(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const keys = await caches.keys();
  let deleted = false;
  for (const key of keys) {
    if (key.toLowerCase().includes('transformers')) {
      await caches.delete(key);
      deleted = true;
    }
  }
  return deleted;
}

export async function isModelCachedLocally(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const keys = await caches.keys();
    for (const key of keys) {
      if (key.toLowerCase().includes('transformers')) {
        const cache = await caches.open(key);
        const entries = await cache.keys();
        if (entries.some((req) => req.url.includes('.onnx'))) {
          return true;
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

export async function estimateStorageUsage(): Promise<{
  usedBytes: number;
  quotaBytes: number;
}> {
  if (navigator.storage && navigator.storage.estimate) {
    const est = await navigator.storage.estimate();
    return {
      usedBytes: est.usage || 0,
      quotaBytes: est.quota || 0,
    };
  }
  return { usedBytes: 0, quotaBytes: 0 };
}
