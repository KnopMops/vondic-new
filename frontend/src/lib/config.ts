const host = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';

export const API_BASE = `http://${host}:8080`;
export const WS_URL = `ws://${host}:8081/`;

export function resolveMediaUrl(url: string): string {
  if (url.startsWith('/media/')) {
    return `${API_BASE}${url}`;
  }
  if (url.startsWith('http://127.0.0.1:8080/media/')) {
    return url.replace('http://127.0.0.1:8080', API_BASE);
  }
  return url;
}
