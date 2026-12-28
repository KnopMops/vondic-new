/// <reference types="vite/client" />

const TUNNEL_API = 'https://decently-keen-echidna.cloudpub.ru';
const TUNNEL_WS = 'wss://cryptically-optimal-spittlebug.cloudpub.ru/';

const hasWindow = typeof window !== 'undefined';
const hostname = hasWindow ? window.location.hostname : '127.0.0.1';
const port = hasWindow ? window.location.port : '';
const protocol = hasWindow ? window.location.protocol : 'http:';
const isCloudPub = hostname.endsWith('.cloudpub.ru');
const isViteDev = port === '3000' || port === '5173';
// Use 127.0.0.1 instead of localhost so Firefox never tries IPv6 [::1] against our IPv4 C++ server
const localHost = hostname === 'localhost' ? '127.0.0.1' : hostname;

const envApi = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '');
const envWs = import.meta.env.VITE_WS_URL as string | undefined;

// When served directly by vondic-server (port 8080) or Nginx production HTTPS, use same origin!
const defaultApi = isCloudPub
  ? TUNNEL_API
  : isViteDev
    ? `http://${localHost}:8080`
    : hasWindow
      ? window.location.origin
      : 'http://127.0.0.1:8080';

const defaultWs = isCloudPub
  ? TUNNEL_WS
  : protocol === 'https:'
    ? `wss://${window.location.host}/ws`
    : `ws://${localHost}:8081/`;

export const API_BASE = envApi || defaultApi;
export const WS_URL = envWs || defaultWs;

export function resolveMediaUrl(url: string): string {
  if (url.startsWith('/media/')) {
    return `${API_BASE}${url}`;
  }
  if (url.startsWith('http://127.0.0.1:8080/media/')) {
    return url.replace('http://127.0.0.1:8080', API_BASE);
  }
  return url;
}
