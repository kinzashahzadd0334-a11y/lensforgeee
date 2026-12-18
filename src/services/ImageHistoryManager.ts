import type {
  CreativeProject,
  GeneratedImageItem,
  GeneratorPreferences,
} from '../types/generator';

const DB_NAME = 'lensforge_generator_db';
const DB_VERSION = 2;
const STORE_HISTORY = 'generated_images';
const STORE_PROJECTS = 'lensforge_projects';
const PREFS_KEY = 'lensforge_generator_preferences';
const PROMPT_HISTORY_KEY = 'lensforge_generator_prompt_history';

export const DEFAULT_GENERATOR_PREFS: GeneratorPreferences = {
  theme: 'dark',
  style: 'Photorealistic',
  aspectRatio: '1:1',
  resolution: '1K',
  quality: 'standard',
  count: 1,
  model: 'gemini-3.1-flash-lite-image',
  transformMode: 'reference',
  autoSave: true,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open generator IndexedDB.'));
  });
}

export async function createThumbnailDataUrl(dataUrl: string): Promise<string> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode generated image.'));
      el.src = dataUrl;
    });
    const maxEdge = 380;
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.84);
  } catch {
    return dataUrl;
  }
}

export class ImageHistoryManager {
  loadPreferences(): GeneratorPreferences {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return DEFAULT_GENERATOR_PREFS;
      return { ...DEFAULT_GENERATOR_PREFS, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_GENERATOR_PREFS;
    }
  }

  savePreferences(prefs: GeneratorPreferences): void {
    // Only non-secret UI preferences are stored in localStorage
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  }

  loadPromptHistory(): string[] {
    try {
      const raw = localStorage.getItem(PROMPT_HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  pushPromptHistory(prompt: string): string[] {
    const clean = prompt.trim();
    if (!clean) return this.loadPromptHistory();
    const existing = this.loadPromptHistory().filter((p) => p !== clean);
    const updated = [clean, ...existing].slice(0, 20);
    localStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(updated));
    return updated;
  }

  async loadHistory(): Promise<GeneratedImageItem[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HISTORY, 'readonly');
      const store = tx.objectStore(STORE_HISTORY);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as GeneratedImageItem[]) || [];
        resolve(items.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveItem(item: GeneratedImageItem): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HISTORY, 'readwrite');
      const store = tx.objectStore(STORE_HISTORY);
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async deleteItem(id: string): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HISTORY, 'readwrite');
      const store = tx.objectStore(STORE_HISTORY);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async loadProjects(): Promise<CreativeProject[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const projects = (req.result as CreativeProject[]) || [];
        resolve(projects.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveProject(project: CreativeProject): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.put(project);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async deleteProject(projectId: string): Promise<void> {
    const db = await openDb();
    // Unassign images belonging to deleted project
    const items = await this.loadHistory();
    const affected = items.filter((item) => item.projectId === projectId);
    for (const item of affected) {
      await this.saveItem({ ...item, projectId: undefined });
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.delete(projectId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async assignImageToProject(imageId: string, projectId?: string): Promise<GeneratedImageItem | null> {
    const items = await this.loadHistory();
    const target = items.find((i) => i.id === imageId);
    if (!target) return null;
    const updated: GeneratedImageItem = { ...target, projectId };
    await this.saveItem(updated);
    return updated;
  }

  async exportLocalDataJson(extra?: { savedPrompts?: unknown[] }): Promise<string> {
    const [images, projects] = await Promise.all([this.loadHistory(), this.loadProjects()]);
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'LensForge Creative Studio',
        preferences: this.loadPreferences(),
        promptHistory: this.loadPromptHistory(),
        projects,
        generatedImages: images,
        savedPrompts: extra?.savedPrompts || [],
      },
      null,
      2
    );
  }

  async clearAll(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_HISTORY, STORE_PROJECTS], 'readwrite');
      tx.objectStore(STORE_HISTORY).clear();
      tx.objectStore(STORE_PROJECTS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(PROMPT_HISTORY_KEY);
  }
}

export const imageHistoryManager = new ImageHistoryManager();
