import { API_BASE } from './config';

let cachedGate = '';
let inflightGate: Promise<string> | null = null;

function readMetaGate(): string {
  if (typeof document === 'undefined') return '';
  const el = document.querySelector('meta[name="vondic-gate"]');
  return el?.getAttribute('content') || '';
}

async function fetchFreshGate(rawFetch: typeof window.fetch): Promise<string> {
  if (inflightGate) return inflightGate;
  inflightGate = rawFetch(`${API_BASE}/api/csrf`, { method: 'GET' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && typeof d.gate === 'string') {
        cachedGate = d.gate;
      }
      return cachedGate;
    })
    .catch(() => '')
    .finally(() => {
      inflightGate = null;
    });
  return inflightGate;
}

function isProtectedBackendUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr, window.location.origin);
    const p = parsed.pathname;
    if (p === '/api/csrf') return false;
    return p.startsWith('/api/') || p === '/api' || p.startsWith('/media/') || p === '/graphql' || p === '/oauth/authorize';
  } catch {
    return false;
  }
}

export function installVondicApiGate() {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { __vondicGateInstalled?: boolean };
  if (w.__vondicGateInstalled) return;
  w.__vondicGateInstalled = true;

  cachedGate = readMetaGate();
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!isProtectedBackendUrl(urlStr)) {
      return nativeFetch(input, init);
    }

    if (!cachedGate) {
      await fetchFreshGate(nativeFetch);
    }

    const buildInit = (gate: string): RequestInit => {
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      headers.set('X-Vondic-Client', 'vondic-web');
      if (gate) headers.set('X-Vondic-Gate', gate);
      return { ...init, headers };
    };

    let res = await nativeFetch(input, buildInit(cachedGate));
    if (res.status === 403) {
      // Refresh expired HMAC site gate once and retry
      cachedGate = '';
      const fresh = await fetchFreshGate(nativeFetch);
      if (fresh) {
        res = await nativeFetch(input, buildInit(fresh));
      }
    }
    return res;
  };
}

// Strict XSS guard for external links (blocks javascript:, vbscript:, data:text/html, etc.)
export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return null;
}
