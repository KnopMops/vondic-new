// WebAuthn / Passkeys client helpers for Vondic (Passwordless & Biometric Sign-In)

import { API_BASE } from './config';

function b64urlToUint8(b64url: string): Uint8Array {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const base64 = (b64url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function uint8ToB64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

export async function registerPasskey(
  token: string,
  deviceName = ''
): Promise<{ ok: boolean; error?: string; id?: string }> {
  if (!isPasskeySupported()) {
    return { ok: false, error: 'Браузер не поддерживает Passkeys (WebAuthn)' };
  }
  try {
    const optRes = await fetch(`${API_BASE}/api/auth/passkeys/register/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const opts = await optRes.json();
    if (opts.error || !opts.challenge) {
      return { ok: false, error: opts.message || 'Не удалось получить WebAuthn challenge' };
    }

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: b64urlToUint8(opts.challenge) as BufferSource,
        rp: {
          name: opts.rp_name || 'Vondic',
          id: window.location.hostname,
        },
        user: {
          id: new TextEncoder().encode(opts.user_id || opts.username) as BufferSource,
          name: opts.username,
          displayName: opts.display_name || opts.username,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) {
      return { ok: false, error: 'Создание Passkey отменено' };
    }

    const resp = cred.response as AuthenticatorAttestationResponse;
    const clientDataText = new TextDecoder().decode(resp.clientDataJSON);
    const pubKeyBytes =
      typeof resp.getPublicKey === 'function' && resp.getPublicKey()
        ? uint8ToB64url(resp.getPublicKey()!)
        : uint8ToB64url(resp.attestationObject);

    const verRes = await fetch(`${API_BASE}/api/auth/passkeys/register/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        credential_id: uint8ToB64url(cred.rawId),
        public_key: pubKeyBytes,
        client_data_json: clientDataText,
        device_name: deviceName,
      }),
    });
    const verData = await verRes.json();
    if (verData.error) {
      return { ok: false, error: verData.message || 'Ошибка регистрации Passkey' };
    }
    return { ok: true, id: verData.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Ошибка WebAuthn' };
  }
}

export async function loginWithPasskey(username = ''): Promise<{
  ok: boolean;
  token?: string;
  username?: string;
  setup_complete?: string;
  error?: string;
}> {
  if (!isPasskeySupported()) {
    return { ok: false, error: 'Браузер не поддерживает Passkeys (WebAuthn)' };
  }
  try {
    const optRes = await fetch(`${API_BASE}/api/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    const opts = await optRes.json();
    if (opts.error || !opts.challenge) {
      return { ok: false, error: opts.message || 'Не удалось начать вход по Passkey' };
    }

    const allowCredentials: PublicKeyCredentialDescriptor[] = Array.isArray(opts.credentials)
      ? opts.credentials
          .filter((c: { credential_id?: string }) => c.credential_id)
          .map((c: { credential_id: string }) => ({
            type: 'public-key' as const,
            id: b64urlToUint8(c.credential_id) as BufferSource,
          }))
      : [];

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: b64urlToUint8(opts.challenge) as BufferSource,
        rpId: window.location.hostname,
        allowCredentials,
        userVerification: 'preferred',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { ok: false, error: 'Вход по Passkey отменён' };
    }

    const resp = assertion.response as AuthenticatorAssertionResponse;
    const clientDataText = new TextDecoder().decode(resp.clientDataJSON);

    const verRes = await fetch(`${API_BASE}/api/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challenge_id: opts.challenge_id,
        credential_id: uint8ToB64url(assertion.rawId),
        client_data_json: clientDataText,
      }),
    });
    const verData = await verRes.json();
    if (verData.error || !verData.token) {
      return { ok: false, error: verData.message || 'Passkey не распознан' };
    }
    return {
      ok: true,
      token: verData.token,
      username: verData.username,
      setup_complete: verData.setup_complete,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Ошибка WebAuthn входа' };
  }
}
