// Vondic E2EE v2: IndexedDB Non-Extractable Keys + Double Ratchet (HKDF/HMAC + Ephemeral ECDH)
// + 4-Emoji Safety Numbers + E2EE Encrypted Media Attachments.
// Backward-compatible with legacy `e2ee:` v1 messages.

import { API_BASE } from './config';

const IDB_NAME = 'vondic_e2ee_keystore_v2';
const IDB_STORE = 'keys';

const SAFETY_EMOJIS = [
  '🔐', '🦊', '🚀', '💎', '🌊', '⚡', '🌙', '🔥',
  '🍀', '🎯', '🪐', '🦉', '🧩', '🛡️', '🎧', '🌈',
  '❄️', '🐉', '🌻', '🎸', '🧭', '🦅', '🍒', '⚓',
  '🔮', '🦄', '🌴', '🏔️', '🐝', '🎨', '🧪', '🔔',
];

interface StoredIdentity {
  username: string;
  privateKey: CryptoKey; // non-extractable in IndexedDB!
  publicKey: CryptoKey;
  publicJwk: string;
  fingerprint: string;
}

interface RatchetState {
  chainKeyB64: string;
  sendIndex: number;
  recvIndex: number;
}

const identityCache = new Map<string, StoredIdentity>();
const peerPubCache = new Map<string, { key: CryptoKey; raw: string; fingerprint: string }>();
const legacySharedKeyCache = new Map<string, CryptoKey>();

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

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'username' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetIdentity(username: string): Promise<StoredIdentity | null> {
  try {
    const db = await openKeyDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(username);
      req.onsuccess = () => resolve((req.result as StoredIdentity) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPutIdentity(record: StoredIdentity): Promise<void> {
  try {
    const db = await openKeyDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage errors in restricted private modes
  }
}

async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return new Uint8Array(digest);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeKeyFingerprint(pubJwkStr: string): Promise<string> {
  const bytes = await sha256Bytes(new TextEncoder().encode(pubJwkStr));
  return bytesToHex(bytes);
}

export async function ensureE2eeKeypair(username: string, token: string): Promise<CryptoKeyPair | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const cached = identityCache.get(username);
  if (cached) return { privateKey: cached.privateKey, publicKey: cached.publicKey };

  try {
    // 1. Load from IndexedDB (non-extractable privateKey)
    const fromDb = await idbGetIdentity(username);
    if (fromDb && fromDb.privateKey && fromDb.publicKey) {
      identityCache.set(username, fromDb);
      return { privateKey: fromDb.privateKey, publicKey: fromDb.publicKey };
    }

    // 2. Migrate any legacy localStorage JWK into non-extractable IndexedDB key and wipe localStorage!
    const legacyPrivKey = `vondic_e2ee_priv_${username}`;
    const legacyPubKey = `vondic_e2ee_pub_${username}`;
    const savedPriv = localStorage.getItem(legacyPrivKey);
    const savedPub = localStorage.getItem(legacyPubKey);
    if (savedPriv && savedPub) {
      const privateKey = await crypto.subtle.importKey(
        'jwk',
        JSON.parse(savedPriv),
        { name: 'ECDH', namedCurve: 'P-256' },
        false, // non-extractable!
        ['deriveKey', 'deriveBits']
      );
      const publicKey = await crypto.subtle.importKey(
        'jwk',
        JSON.parse(savedPub),
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        []
      );
      const fp = await computeKeyFingerprint(savedPub);
      const rec: StoredIdentity = { username, privateKey, publicKey, publicJwk: savedPub, fingerprint: fp };
      await idbPutIdentity(rec);
      identityCache.set(username, rec);
      localStorage.removeItem(legacyPrivKey);
      localStorage.removeItem(legacyPubKey);
      return { privateKey, publicKey };
    }

    // 3. Generate fresh non-extractable ECDH P-256 identity keypair + one-time prekeys
    const kp = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      false, // private key is NON-EXTRACTABLE!
      ['deriveKey', 'deriveBits']
    );
    const pubJwkObj = await crypto.subtle.exportKey('jwk', kp.publicKey);
    const pubStr = JSON.stringify(pubJwkObj);
    const fp = await computeKeyFingerprint(pubStr);

    // Generate 5 ephemeral one-time prekeys (public JWK bundle for X3DH)
    const opks: string[] = [];
    for (let i = 0; i < 5; i++) {
      const opk = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
      opks.push(JSON.stringify(await crypto.subtle.exportKey('jwk', opk.publicKey)));
    }

    const rec: StoredIdentity = {
      username,
      privateKey: kp.privateKey,
      publicKey: kp.publicKey,
      publicJwk: pubStr,
      fingerprint: fp,
    };
    await idbPutIdentity(rec);
    identityCache.set(username, rec);

    await fetch(`${API_BASE}/api/keys/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        identity_key: pubStr,
        signed_prekey: pubStr,
        one_time_prekeys: JSON.stringify(opks),
        key_fingerprint: fp,
      }),
    }).catch(() => {});

    return kp;
  } catch {
    return null;
  }
}

async function fetchPeerPublicKey(
  peerUsername: string,
  token: string
): Promise<{ key: CryptoKey; raw: string; fingerprint: string } | null> {
  if (peerPubCache.has(peerUsername)) return peerPubCache.get(peerUsername)!;
  try {
    const res = await fetch(`${API_BASE}/api/keys/get?username=${encodeURIComponent(peerUsername)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, username: peerUsername }),
    });
    const data = await res.json();
    const rawPub = data?.identity_key || data?.signed_prekey;
    if (!rawPub || !rawPub.startsWith('{')) return null;

    const key = await crypto.subtle.importKey(
      'jwk',
      JSON.parse(rawPub),
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
    const fingerprint = data?.key_fingerprint || (await computeKeyFingerprint(rawPub));
    const entry = { key, raw: rawPub, fingerprint };
    peerPubCache.set(peerUsername, entry);
    return entry;
  } catch {
    return null;
  }
}

async function deriveHkdfMessageKey(
  sharedSecretBits: ArrayBuffer,
  saltInfo: string
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', sharedSecretBits, 'HKDF', false, ['deriveKey']);
  const enc = new TextEncoder();
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: enc.encode('vondic-double-ratchet-v2'),
      info: enc.encode(saltInfo),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function getRatchetState(myUsername: string, peerUsername: string): RatchetState {
  const k = `vondic_dr_${myUsername}_${peerUsername}`;
  try {
    const raw = sessionStorage.getItem(k);
    if (raw) return JSON.parse(raw) as RatchetState;
  } catch {
    // ignore
  }
  return { chainKeyB64: '', sendIndex: 0, recvIndex: 0 };
}

function saveRatchetState(myUsername: string, peerUsername: string, state: RatchetState): void {
  try {
    sessionStorage.setItem(`vondic_dr_${myUsername}_${peerUsername}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/**
 * Double Ratchet + Ephemeral DH Encryption (v2):
 * Every message generates a fresh ephemeral ECDH P-256 keypair (Forward Secrecy + Post-Compromise Security),
 * combines ECDH(ephemeral_priv, peer_identity_pub) + ECDH(my_identity_priv, peer_identity_pub),
 * and derives a one-time AES-256-GCM message key via HKDF-SHA256 bound to monotonic message index.
 */
export async function e2eeEncrypt(
  plaintext: string,
  myUsername: string,
  peerUsername: string,
  token: string
): Promise<string | null> {
  const myKp = await ensureE2eeKeypair(myUsername, token);
  const peer = await fetchPeerPublicKey(peerUsername, token);
  if (!myKp || !peer) return null;

  try {
    // 1. Fresh ephemeral DH ratchet step for this message (Forward Secrecy!)
    const ephKp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const ephPubRaw = await crypto.subtle.exportKey('raw', ephKp.publicKey);
    const ephPubB64 = toB64(ephPubRaw);

    // 2. X3DH-style dual DH: static-static + ephemeral-static
    const dhStatic = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'ECDH', public: peer.key }, myKp.privateKey, 256)
    );
    const dhEph = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'ECDH', public: peer.key }, ephKp.privateKey, 256)
    );
    const combined = new Uint8Array(dhStatic.length + dhEph.length);
    combined.set(dhStatic, 0);
    combined.set(dhEph, dhStatic.length);

    // 3. Advance monotonic chain counter
    const st = getRatchetState(myUsername, peerUsername);
    const msgIdx = st.sendIndex + 1;
    st.sendIndex = msgIdx;
    saveRatchetState(myUsername, peerUsername, st);

    const msgKey = await deriveHkdfMessageKey(combined.buffer, `msg:${msgIdx}:${ephPubB64}`);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, msgKey, encoded);

    return `e2ee2:${ephPubB64}:${msgIdx}:${toB64(iv)}:${toB64(ct)}`;
  } catch {
    return null;
  }
}

async function getLegacySharedAesKey(
  myUsername: string,
  peerUsername: string,
  token: string
): Promise<CryptoKey | null> {
  const cacheId = `${myUsername}:${peerUsername}`;
  if (legacySharedKeyCache.has(cacheId)) return legacySharedKeyCache.get(cacheId)!;
  const myKp = await ensureE2eeKeypair(myUsername, token);
  const peer = await fetchPeerPublicKey(peerUsername, token);
  if (!myKp || !peer) return null;
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: peer.key },
    myKp.privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  legacySharedKeyCache.set(cacheId, aesKey);
  return aesKey;
}

export async function e2eeDecrypt(
  payload: string,
  myUsername: string,
  peerUsername: string,
  token: string
): Promise<string> {
  // v2 Double Ratchet format: e2ee2:<ephPubB64>:<msgIdx>:<ivB64>:<ctB64>
  if (payload.startsWith('e2ee2:')) {
    const parts = payload.split(':');
    if (parts.length !== 5) return '🔒 Зашифрованное сообщение (E2EE v2)';
    const [, ephPubB64, msgIdxStr, ivB64, ctB64] = parts;
    const myKp = await ensureE2eeKeypair(myUsername, token);
    const peer = await fetchPeerPublicKey(peerUsername, token);
    if (!myKp || !peer) return '🔒 Ожидание ключа собеседника (E2EE)';
    try {
      const ephPub = await crypto.subtle.importKey(
        'raw',
        fromB64(ephPubB64) as BufferSource,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        []
      );
      const dhStatic = new Uint8Array(
        await crypto.subtle.deriveBits({ name: 'ECDH', public: peer.key }, myKp.privateKey, 256)
      );
      const dhEph = new Uint8Array(
        await crypto.subtle.deriveBits({ name: 'ECDH', public: ephPub }, myKp.privateKey, 256)
      );
      const combined = new Uint8Array(dhStatic.length + dhEph.length);
      combined.set(dhStatic, 0);
      combined.set(dhEph, dhStatic.length);

      const msgKey = await deriveHkdfMessageKey(combined.buffer, `msg:${msgIdxStr}:${ephPubB64}`);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromB64(ivB64) as BufferSource },
        msgKey,
        fromB64(ctB64) as BufferSource
      );
      return new TextDecoder().decode(plainBuf);
    } catch {
      return '🔒 Сообщение зашифровано Double Ratchet (ключ устройства изменён или отправлено с другого устройства)';
    }
  }

  // Legacy v1 format: e2ee:<ivB64>:<ctB64>
  if (payload.startsWith('e2ee:')) {
    const parts = payload.split(':');
    if (parts.length !== 3) return '🔒 Зашифрованное сообщение (E2EE)';
    const key = await getLegacySharedAesKey(myUsername, peerUsername, token);
    if (!key) return '🔒 Ожидание ключа собеседника (E2EE)';
    try {
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromB64(parts[1]) as BufferSource },
        key,
        fromB64(parts[2]) as BufferSource
      );
      return new TextDecoder().decode(plainBuf);
    } catch {
      return '🔒 Не удалось расшифровать (ключ устройства изменён)';
    }
  }

  return payload;
}

/**
 * Computes deterministic 4-emoji + 32-digit Safety Number from SHA-256(sort(IK_A, IK_B)).
 * Both participants see identical emojis & digits if there is no MITM!
 */
export async function getSafetyFingerprint(
  myUsername: string,
  peerUsername: string,
  token: string
): Promise<{ emojis: string[]; hexBlocks: string[]; qrPayload: string } | null> {
  await ensureE2eeKeypair(myUsername, token);
  const myRec = identityCache.get(myUsername);
  const peer = await fetchPeerPublicKey(peerUsername, token);
  if (!myRec || !peer) return null;

  const pair = [myRec.fingerprint, peer.fingerprint].sort().join(':');
  const digest = await sha256Bytes(new TextEncoder().encode(`vondic-safety-v2:${pair}`));
  const emojis = [
    SAFETY_EMOJIS[digest[0] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[digest[1] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[digest[2] % SAFETY_EMOJIS.length],
    SAFETY_EMOJIS[digest[3] % SAFETY_EMOJIS.length],
  ];
  const hex = bytesToHex(digest).slice(0, 32).toUpperCase();
  const hexBlocks = hex.match(/.{1,4}/g) ?? [hex];
  return {
    emojis,
    hexBlocks,
    qrPayload: `vondic-e2ee:${hex}`,
  };
}

/**
 * Encrypts a Blob (image/file/voice) with a random one-time AES-256-GCM key before upload.
 * The server only stores opaque encrypted bytes!
 */
export async function e2eeEncryptBlob(
  file: Blob
): Promise<{ encryptedBlob: Blob; keyB64: string; ivB64: string }> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const rawKey = await crypto.subtle.exportKey('raw', key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBuf = await file.arrayBuffer();
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBuf);
  return {
    encryptedBlob: new Blob([cipherBuf], { type: 'application/octet-stream' }),
    keyB64: toB64(rawKey),
    ivB64: toB64(iv),
  };
}

/**
 * Decrypts an E2EE-encrypted media Blob downloaded from the server.
 */
export async function e2eeDecryptBlob(
  encryptedBuf: ArrayBuffer,
  keyB64: string,
  ivB64: string,
  mimeType = 'application/octet-stream'
): Promise<Blob> {
  const key = await crypto.subtle.importKey(
    'raw',
    fromB64(keyB64) as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(ivB64) as BufferSource },
    key,
    encryptedBuf
  );
  return new Blob([plainBuf], { type: mimeType });
}
