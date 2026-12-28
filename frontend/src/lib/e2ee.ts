// Real client-side E2EE for Secret Chats (Web Crypto ECDH P-256 + AES-256-GCM)
// The Vondic server NEVER sees plaintext in Secret Chats.

import { API_BASE } from './config';

const sharedKeyCache = new Map<string, CryptoKey>();

function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromB64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function ensureE2eeKeypair(username: string, token: string): Promise<CryptoKeyPair | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const privKeyStorage = `vondic_e2ee_priv_${username}`;
  const pubKeyStorage = `vondic_e2ee_pub_${username}`;

  try {
    const savedPriv = localStorage.getItem(privKeyStorage);
    const savedPub = localStorage.getItem(pubKeyStorage);
    if (savedPriv && savedPub) {
      const privateKey = await crypto.subtle.importKey(
        'jwk',
        JSON.parse(savedPriv),
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey']
      );
      const publicKey = await crypto.subtle.importKey(
        'jwk',
        JSON.parse(savedPub),
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        []
      );
      return { privateKey, publicKey };
    }

    const kp = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey']
    );
    const privJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pubJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
    const pubStr = JSON.stringify(pubJwk);
    localStorage.setItem(privKeyStorage, JSON.stringify(privJwk));
    localStorage.setItem(pubKeyStorage, pubStr);

    await fetch(`${API_BASE}/api/keys/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        identity_key: pubStr,
        signed_prekey: pubStr,
      }),
    }).catch(() => {});

    return kp;
  } catch {
    return null;
  }
}

async function getSharedAesKey(myUsername: string, peerUsername: string, token: string): Promise<CryptoKey | null> {
  const cacheId = `${myUsername}:${peerUsername}`;
  if (sharedKeyCache.has(cacheId)) return sharedKeyCache.get(cacheId)!;

  const myKp = await ensureE2eeKeypair(myUsername, token);
  if (!myKp) return null;

  try {
    const res = await fetch(`${API_BASE}/api/keys/get?username=${encodeURIComponent(peerUsername)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, username: peerUsername }),
    });
    const data = await res.json();
    const rawPub = data?.identity_key || data?.signed_prekey;
    if (!rawPub || !rawPub.startsWith('{')) return null;

    const peerPub = await crypto.subtle.importKey(
      'jwk',
      JSON.parse(rawPub),
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
    const aesKey = await crypto.subtle.deriveKey(
      { name: 'ECDH', public: peerPub },
      myKp.privateKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    sharedKeyCache.set(cacheId, aesKey);
    return aesKey;
  } catch {
    return null;
  }
}

export async function e2eeEncrypt(
  plaintext: string,
  myUsername: string,
  peerUsername: string,
  token: string
): Promise<string | null> {
  const key = await getSharedAesKey(myUsername, peerUsername, token);
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `e2ee:${toB64(iv)}:${toB64(ct)}`;
}

export async function e2eeDecrypt(
  payload: string,
  myUsername: string,
  peerUsername: string,
  token: string
): Promise<string> {
  if (!payload.startsWith('e2ee:')) return payload;
  const parts = payload.split(':');
  if (parts.length !== 3) return '🔒 Зашифрованное сообщение (E2EE)';
  const key = await getSharedAesKey(myUsername, peerUsername, token);
  if (!key) return '🔒 Ожидание ключа собеседника (E2EE)';
  try {
    const iv = fromB64(parts[1]);
    const ct = fromB64(parts[2]);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '🔒 Не удалось расшифровать (ключ устройства изменён)';
  }
}
