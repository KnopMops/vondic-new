const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
const hostPort = typeof window !== 'undefined' ? window.location.host : 'localhost:3000';

// Always route through Vite proxy so both localhost:3000 AND CloudPub HTTPS tunnels work with 1 port!
export const API_BASE = '';
export const WS_URL = `${isHttps ? 'wss:' : 'ws:'}//${hostPort}/ws`;

export function resolveMediaUrl(url: string): string {
  if (url.startsWith('/media/')) {
    return url;
  }
  if (url.startsWith('http://127.0.0.1:8080/media/')) {
    return url.replace('http://127.0.0.1:8080', '');
  }
  return url;
}
