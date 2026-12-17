import type { Env, SessionClaims } from './types';

const PBKDF2_ITERATIONS = 100_000;
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ba = i < a.length ? a[i] : 0;
    const bb = i < b.length ? b[i] : 0;
    diff |= ba ^ bb;
  }
  return diff === 0;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const hashBytes = new Uint8Array(derived);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hashBytes)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }
  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) {
    return false;
  }

  let salt: Uint8Array;
  let expectedHash: Uint8Array;
  try {
    salt = fromBase64Url(parts[2]);
    expectedHash = fromBase64Url(parts[3]);
  } catch {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expectedHash.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derived), expectedHash);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function getSessionSecret(env: Env): Promise<string> {
  const configured = env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }

  const existing = await env.DB.prepare(
    'SELECT value FROM system_config WHERE key = ?'
  )
    .bind('session_secret')
    .first<{ value: string }>();

  if (existing?.value && existing.value.length >= 32) {
    return existing.value;
  }

  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const generated = toBase64Url(randomBytes);
  const nowIso = new Date().toISOString();

  await env.DB.prepare(
    'INSERT OR IGNORE INTO system_config (key, value, created_at) VALUES (?, ?, ?)'
  )
    .bind('session_secret', generated, nowIso)
    .run();

  const persisted = await env.DB.prepare(
    'SELECT value FROM system_config WHERE key = ?'
  )
    .bind('session_secret')
    .first<{ value: string }>();

  return persisted?.value || generated;
}

export async function signSessionToken(
  claims: Omit<SessionClaims, 'exp'>,
  secret: string
): Promise<string> {
  const fullClaims: SessionClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(fullClaims)));
  const key = await importHmacKey(secret);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(signatureBuffer));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  let sigBytes: Uint8Array;
  try {
    sigBytes = fromBase64Url(sigB64);
  } catch {
    return null;
  }

  const key = await importHmacKey(secret);
  const expectedSigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const validSig = timingSafeEqualBytes(sigBytes, new Uint8Array(expectedSigBuffer));
  if (!validSig) return null;

  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(payloadB64))) as Partial<SessionClaims>;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.email !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'staff') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed as SessionClaims;
  } catch {
    return null;
  }
}
