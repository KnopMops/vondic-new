import { API_BASE } from './config';

interface NetworkInformationLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener?: (ev: string, fn: () => void) => void;
  removeEventListener?: (ev: string, fn: () => void) => void;
}

export function getNetworkInfo(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

export function isWeakConnection(): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const c = getNetworkInfo();
  if (!c) return false;
  if (c.saveData) return true;
  if (c.effectiveType === 'slow-2g' || c.effectiveType === '2g') return true;
  if (typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 0.45) return true;
  if (typeof c.rtt === 'number' && c.rtt > 650) return true;
  return false;
}

export function shouldUseGrpcTransport(): boolean {
  if (typeof window === 'undefined') return false;
  const pref = localStorage.getItem('vondic_grpc_mobile');
  if (pref === 'off') return false;
  if (pref === 'on') return true;
  const isMobile =
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.innerWidth < 768;
  return isMobile || isWeakConnection();
}

export type VondicGrpcMethod =
  | 'ListChats'
  | 'GetMessages'
  | 'SendMessage'
  | 'ListChannels'
  | 'GetPresence'
  | 'GetFeed';

/**
 * Compact gRPC-Web RPC client for mobile & low-bandwidth savings.
 * Automatically trims empty keys and uses compact POST /api/grpc/vondic.VondicService/<Method>
 * with gzip-compatible headers & short timeout failover.
 */
export async function grpcCall<T = unknown>(
  method: VondicGrpcMethod,
  payload: Record<string, string | number | undefined>,
  opts?: { token?: string; timeoutMs?: number }
): Promise<T> {
  const compact: Record<string, string> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v !== undefined && v !== '') compact[k] = String(v);
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Grpc-Web': '1',
    'X-Vondic-Transport': 'grpc-web',
  };
  if (opts?.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), opts?.timeoutMs || 12000);
  try {
    const res = await fetch(`${API_BASE}/api/grpc/vondic.VondicService/${method}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(compact),
      signal: controller.signal,
    });
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timeout);
  }
}
