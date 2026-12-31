// IndexedDB Offline Outbox Queue for Vondic messages

export interface OutboxMessage {
  localId: string;
  chatId: string;
  author: string;
  text: string;
  replyToId?: string;
  replyAuthor?: string;
  replyPreview?: string;
  topicId?: string;
  silent?: boolean;
  ts: number;
}

const DB_NAME = 'vondic_outbox_v1';
const STORE_NAME = 'messages';

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
        store.createIndex('chatId', 'chatId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOutboxMessage(msg: OutboxMessage): Promise<void> {
  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(msg);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage if IndexedDB blocked (e.g. private browsing)
    try {
      const cur: OutboxMessage[] = JSON.parse(localStorage.getItem('vondic_outbox_fallback') || '[]');
      cur.push(msg);
      localStorage.setItem('vondic_outbox_fallback', JSON.stringify(cur.slice(-50)));
    } catch {
      // ignore
    }
  }
}

export async function getAllOutboxMessages(): Promise<OutboxMessage[]> {
  try {
    const db = await openOutboxDb();
    const list = await new Promise<OutboxMessage[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OutboxMessage[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => a.ts - b.ts);
  } catch {
    try {
      return JSON.parse(localStorage.getItem('vondic_outbox_fallback') || '[]');
    } catch {
      return [];
    }
  }
}

export async function removeOutboxMessage(localId: string): Promise<void> {
  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const cur: OutboxMessage[] = JSON.parse(localStorage.getItem('vondic_outbox_fallback') || '[]');
      localStorage.setItem(
        'vondic_outbox_fallback',
        JSON.stringify(cur.filter((m) => m.localId !== localId))
      );
    } catch {
      // ignore
    }
  }
}
