import type { FSMContext } from './types.js';

export class MemoryStorage {
  private states = new Map<string, string | null>();
  private data = new Map<string, Record<string, unknown>>();

  private key(chatId: string, user: string): string {
    return `${chatId}::${user}`;
  }

  createContext(chatId: string, user: string): FSMContext {
    const k = this.key(chatId, user);
    return {
      getState: async () => this.states.get(k) ?? null,
      setState: async (st) => {
        if (st === null) this.states.delete(k);
        else this.states.set(k, st);
      },
      getData: async () => ({ ...(this.data.get(k) ?? {}) }),
      updateData: async (patch) => {
        const next = { ...(this.data.get(k) ?? {}), ...patch };
        this.data.set(k, next);
        return { ...next };
      },
      clear: async () => {
        this.states.delete(k);
        this.data.delete(k);
      },
    };
  }
}
