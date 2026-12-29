import { useEffect, useState } from 'react';
import { API_BASE } from './config';
import { getActiveAccount } from './accounts';

const blobUrlCache = new Map<string, string>();
const inflightMap = new Map<string, Promise<string>>();

export function normalizeMediaPath(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const u = new URL(trimmed);
      if (u.pathname.startsWith('/media/')) {
        return `${API_BASE}${u.pathname}`;
      }
    } catch {
      // keep as external URL
    }
    return trimmed;
  }
  const cleanPath = trimmed.split('?')[0];
  if (cleanPath.startsWith('/')) return `${API_BASE}${cleanPath}`;
  return `${API_BASE}/${cleanPath}`;
}

export function isProtectedMediaUrl(raw: string): boolean {
  const norm = normalizeMediaPath(raw);
  if (!norm) return false;
  try {
    const u = new URL(norm, window.location.origin);
    return u.pathname.startsWith('/media/');
  } catch {
    return norm.includes('/media/');
  }
}

export async function fetchSecureMediaBlobUrl(raw: string): Promise<string> {
  const url = normalizeMediaPath(raw);
  if (!url) return '';
  if (!isProtectedMediaUrl(url)) return url;
  if (blobUrlCache.has(url)) return blobUrlCache.get(url)!;
  if (inflightMap.has(url)) return inflightMap.get(url)!;

  const active = getActiveAccount();
  const headers: Record<string, string> = {};
  if (active?.token) {
    headers['Authorization'] = `Bearer ${active.token}`;
  }

  const p = fetch(url, { method: 'GET', headers })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    })
    .then((blob) => {
      const objUrl = URL.createObjectURL(blob);
      blobUrlCache.set(url, objUrl);
      return objUrl;
    })
    .catch(() => '')
    .finally(() => {
      inflightMap.delete(url);
    });

  inflightMap.set(url, p);
  return p;
}

export function useSecureMedia(raw?: string): string {
  const url = raw ? normalizeMediaPath(raw) : '';
  const isProt = raw ? isProtectedMediaUrl(raw) : false;

  const [resolved, setResolved] = useState<string>(() => {
    if (!url) return '';
    if (!isProt) return url;
    return blobUrlCache.get(url) || '';
  });

  useEffect(() => {
    if (!url) {
      setResolved('');
      return;
    }
    if (!isProt) {
      setResolved(url);
      return;
    }
    const cached = blobUrlCache.get(url);
    if (cached) {
      setResolved(cached);
      return;
    }
    let alive = true;
    fetchSecureMediaBlobUrl(url).then((objUrl) => {
      if (alive && objUrl) setResolved(objUrl);
    });
    return () => {
      alive = false;
    };
  }, [url, isProt]);

  return resolved;
}

export async function downloadSecureMedia(raw: string, filename?: string): Promise<void> {
  const blobUrl = await fetchSecureMediaBlobUrl(raw);
  if (!blobUrl) return;
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename || raw.split('?')[0].split('/').pop() || 'file';
  a.click();
}
