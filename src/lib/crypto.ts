export interface EncryptedPayload {
  v: 1
  salt: string
  iv: string
  ciphertext: string
  iterations?: number
}

const PBKDF2_ITERATIONS = 10_000
const LEGACY_PBKDF2_ITERATIONS = 100_000
const derivedKeyCache = new Map<string, CryptoKey>()

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API indisponible dans cet environnement.')
  }
  return globalThis.crypto
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

export function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const buffer = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function generateRandomSecret(byteLength = 32): string {
  const bytes = new Uint8Array(new ArrayBuffer(byteLength))
  getCrypto().getRandomValues(bytes)
  return toBase64(bytes)
}

async function deriveAesKey(
  secret: string,
  salt: Uint8Array<ArrayBuffer>,
  saltB64: string,
  iterations: number,
): Promise<CryptoKey> {
  const cacheKey = `${secret}:${saltB64}:${iterations}`
  const cached = derivedKeyCache.get(cacheKey)
  if (cached) return cached

  const crypto = getCrypto()
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  if (derivedKeyCache.size > 10) derivedKeyCache.clear()
  derivedKeyCache.set(cacheKey, key)
  return key
}

export async function encryptJson<T>(data: T, secret: string): Promise<EncryptedPayload> {
  const crypto = getCrypto()
  const salt = new Uint8Array(new ArrayBuffer(16))
  const iv = new Uint8Array(new ArrayBuffer(12))
  crypto.getRandomValues(salt)
  crypto.getRandomValues(iv)

  const saltB64 = toBase64(salt)
  const key = await deriveAesKey(secret, salt, saltB64, PBKDF2_ITERATIONS)
  const plaintext = new TextEncoder().encode(JSON.stringify(data))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext,
  )

  return {
    v: 1,
    salt: saltB64,
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
    iterations: PBKDF2_ITERATIONS,
  }
}

export async function decryptJson<T>(payload: EncryptedPayload, secret: string): Promise<T> {
  const crypto = getCrypto()
  const salt = fromBase64(payload.salt)
  const iv = fromBase64(payload.iv)
  const ciphertext = fromBase64(payload.ciphertext)

  const key = await deriveAesKey(
    secret,
    salt,
    payload.salt,
    payload.iterations ?? LEGACY_PBKDF2_ITERATIONS,
  )
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext,
  )

  const json = new TextDecoder().decode(decrypted)
  return JSON.parse(json) as T
}

export async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const crypto = getCrypto()
  const saltBytes = existingSalt ? fromBase64(existingSalt) : (() => {
    const buf = new Uint8Array(new ArrayBuffer(16))
    crypto.getRandomValues(buf)
    return buf
  })()

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )

  return {
    hash: toBase64(new Uint8Array(bits)),
    salt: toBase64(saltBytes),
  }
}

export async function verifyPin(pin: string, expectedHash: string, salt: string): Promise<boolean> {
  const { hash } = await hashPin(pin, salt)
  if (hash.length !== expectedHash.length) return false
  let diff = 0
  for (let i = 0; i < hash.length; i += 1) {
    diff |= hash.charCodeAt(i) ^ expectedHash.charCodeAt(i)
  }
  return diff === 0
}
