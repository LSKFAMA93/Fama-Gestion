import { useState, type FormEvent } from 'react'
import { checkPinCode } from '../lib/storage'
import { verifyBiometricCredential } from '../lib/biometrics'

interface LockScreenProps {
  firstName: string
  biometricEnabled: boolean
  biometricCredentialId?: string
  onUnlock: () => void
}

export function LockScreen({
  firstName,
  biometricEnabled,
  biometricCredentialId,
  onUnlock,
}: LockScreenProps) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (pin.length < 4) {
      setError('Entrez votre code PIN (4 à 6 chiffres).')
      return
    }
    setChecking(true)
    setError('')
    try {
      const valid = await checkPinCode(pin)
      if (valid) {
        onUnlock()
      } else {
        setError('Code PIN incorrect.')
        setPin('')
      }
    } finally {
      setChecking(false)
    }
  }

  async function handleBiometric() {
    if (!biometricCredentialId) return
    setChecking(true)
    setError('')
    try {
      const ok = await verifyBiometricCredential(biometricCredentialId)
      if (ok) onUnlock()
      else setError('Vérification biométrique annulée ou échouée.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="lock-screen" role="main" aria-label="Déverrouillage de votre espace">
      <div className="lock-card">
        <div className="lock-brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>fama<span className="brand-light">.</span></span>
        </div>
        <h1>Bonjour {firstName || 'à vous'}</h1>
        <p className="lock-subtitle">Votre espace financier est chiffré localement sur cet appareil.</p>

        <form className="lock-form" onSubmit={handleSubmit}>
          <label htmlFor="pin-input">Code PIN</label>
          <input
            id="pin-input"
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="pin-input"
            aria-invalid={Boolean(error)}
          />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="primary-button touch-target" disabled={checking}>
            {checking ? 'Vérification…' : 'Déverrouiller'}
          </button>
        </form>

        {biometricEnabled && biometricCredentialId && (
          <button
            type="button"
            className="secondary-button touch-target biometric-button"
            onClick={handleBiometric}
            disabled={checking}
          >
            Déverrouiller par biométrie
          </button>
        )}
      </div>
    </div>
  )
}
