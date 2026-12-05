import { fromBase64, toBase64 } from './crypto'

export async function isBiometricAvailable(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof window.PublicKeyCredential === 'undefined' ||
    !navigator.credentials
  ) {
    return false
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

export async function registerBiometricCredential(userName: string): Promise<string> {
  if (!(await isBiometricAvailable())) {
    throw new Error('Authentification biométrique indisponible sur cet appareil.')
  }
  const challenge = new Uint8Array(new ArrayBuffer(32))
  crypto.getRandomValues(challenge)
  const userId = new Uint8Array(new ArrayBuffer(16))
  crypto.getRandomValues(userId)

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'Fama-Gestion',
        id: window.location.hostname || 'localhost',
      },
      user: {
        id: userId,
        name: userName || 'utilisateur-fama',
        displayName: userName || 'Mon espace Fama',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null

  if (!credential) {
    throw new Error('Enregistrement biométrique annulé.')
  }
  return toBase64(new Uint8Array(credential.rawId))
}

export async function verifyBiometricCredential(credentialIdBase64: string): Promise<boolean> {
  if (!(await isBiometricAvailable())) {
    return false
  }
  const challenge = new Uint8Array(new ArrayBuffer(32))
  crypto.getRandomValues(challenge)
  const rawId = fromBase64(credentialIdBase64)

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: rawId,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return Boolean(assertion)
  } catch {
    return false
  }
}
