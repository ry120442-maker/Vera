import type { Character, ChatMessage } from "../types";

const DB_NAME = "vera_ai_studio_db_v2";
const DB_VERSION = 1;
const STORE_CHARACTERS = "customCharacters";
const STORE_THREADS = "threads";

const LS_FALLBACK_CHARS = "vera_custom_characters_v2";
const LS_FALLBACK_THREADS = "vera_threads_v2";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHARACTERS)) {
        db.createObjectStore(STORE_CHARACTERS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_THREADS)) {
        db.createObjectStore(STORE_THREADS, { keyPath: "characterId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadCustomCharacters(): Promise<Character[]> {
  try {
    const db = await openDatabase();
    return await new Promise<Character[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTERS, "readonly");
      const store = tx.objectStore(STORE_CHARACTERS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as Character[];
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_CHARS);
      return raw ? (JSON.parse(raw) as Character[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveCustomCharacter(character: Character): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTERS, "readwrite");
      tx.objectStore(STORE_CHARACTERS).put(character);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadCustomCharacters();
    const updated = [character, ...current.filter((c) => c.id !== character.id)];
    try {
      localStorage.setItem(LS_FALLBACK_CHARS, JSON.stringify(updated));
    } catch {
      // Ignore quota fallback error
    }
  }
}

export async function deleteCustomCharacter(characterId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_CHARACTERS, STORE_THREADS], "readwrite");
      tx.objectStore(STORE_CHARACTERS).delete(characterId);
      tx.objectStore(STORE_THREADS).delete(characterId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const current = await loadCustomCharacters();
      localStorage.setItem(
        LS_FALLBACK_CHARS,
        JSON.stringify(current.filter((c) => c.id !== characterId))
      );
    } catch {
      // Ignore fallback error
    }
  }
}

export async function loadAllThreads(): Promise<Record<string, ChatMessage[]>> {
  try {
    const db = await openDatabase();
    return await new Promise<Record<string, ChatMessage[]>>((resolve, reject) => {
      const tx = db.transaction(STORE_THREADS, "readonly");
      const req = tx.objectStore(STORE_THREADS).getAll();
      req.onsuccess = () => {
        const result: Record<string, ChatMessage[]> = {};
        const rows = (req.result || []) as Array<{ characterId: string; messages: ChatMessage[] }>;
        for (const row of rows) {
          result[row.characterId] = row.messages;
        }
        resolve(result);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_THREADS);
      return raw ? (JSON.parse(raw) as Record<string, ChatMessage[]>) : {};
    } catch {
      return {};
    }
  }
}

export async function saveThread(characterId: string, messages: ChatMessage[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_THREADS, "readwrite");
      tx.objectStore(STORE_THREADS).put({ characterId, messages });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const all = await loadAllThreads();
      all[characterId] = messages;
      localStorage.setItem(LS_FALLBACK_THREADS, JSON.stringify(all));
    } catch {
      // Ignore quota fallback error
    }
  }
}
