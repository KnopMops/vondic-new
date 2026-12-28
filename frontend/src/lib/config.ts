/// <reference types="vite/client" />

const TUNNEL_API = 'https://decently-keen-echidna.cloudpub.ru';
const TUNNEL_WS = 'wss://cryptically-optimal-spittlebug.cloudpub.ru/';

const hostname = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
const isCloudPub = hostname.endsWith('.cloudpub.ru');
// Use 127.0.0.1 instead of localhost so Firefox never tries IPv6 [::1] against our IPv4 C++ server
const localHost = hostname === 'localhost' ? '127.0.0.1' : hostname;

const envApi = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '');
const envWs = import.meta.env.VITE_WS_URL as string | undefined;

export const API_BASE = envApi || (isCloudPub ? TUNNEL_API : `http://${localHost}:8080`);
export const WS_URL = envWs || (isCloudPub ? TUNNEL_WS : `ws://${localHost}:8081/`);

export function resolveMediaUrl(url: string): string {
  if (url.startsWith('/media/')) {
    return `${API_BASE}${url}`;
  }
  if (url.startsWith('http://127.0.0.1:8080/media/')) {
    return url.replace('http://127.0.0.1:8080', API_BASE);
  }
  return url;
}
