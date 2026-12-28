const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
const hostPort = typeof window !== 'undefined' ? window.location.host : '127.0.0.1:3000';
const hostname = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';

// Over Vite HTTPS proxy: same-origin /api, /media, and wss://<host>/ws (works on all phones!)
export const API_BASE = isHttps ? '' : `http://${hostname}:8080`;
export const WS_URL = isHttps ? `wss://${hostPort}/ws` : `ws://${hostname}:8081/`;

export function resolveMediaUrl(url: string): string {
  if (url.startsWith('/media/')) {
    return `${API_BASE}${url}`;
  }
  if (url.startsWith('http://127.0.0.1:8080/media/')) {
    return url.replace('http://127.0.0.1:8080', API_BASE);
  }
  return url;
}
