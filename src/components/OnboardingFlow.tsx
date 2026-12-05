import { useEffect, useState, type FormEvent } from 'react'
import type { Account, AccountType, AppData, CurrencyCode } from '../types/finance'
import { CURRENCY_META, formatCurrency } from '../lib/defaults'
import { isBiometricAvailable, registerBiometricCredential } from '../lib/biometrics'
import { setPinCode } from '../lib/storage'

interface OnboardingFlowProps {
  initialData: AppData
  onComplete: (nextData: AppData) => Promise<void>
}

interface DraftAccount {
  id: string
  name: string
  type: AccountType
  initialBalance: number
}

export function OnboardingFlow({ initialData, onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [firstName, setFirstName] = useState(initialData.profile.firstName)
  const [currency, setCurrency] = useState<CurrencyCode>(initialData.profile.currency || 'XOF')

  const [accounts, setAccounts] = useState<DraftAccount[]>([
    { id: 'acc-cash', name: 'Espèces', type: 'cash', initialBalance: 0 },
    { id: 'acc-mobile', name: 'Mobile Money', type: 'mobile_money', initialBalance: 0 },
  ])
  const [newAccName, setNewAccName] = useState('')
  const [newAccType, setNewAccType] = useState<AccountType>('bank')
  const [newAccBalance, setNewAccBalance] = useState('')

  const [envelopeCategory, setEnvelopeCategory] = useState('Courses')
  const [envelopeLimit, setEnvelopeLimit] = useState('')
  const [pin, setPin] = useState('')
  const [enableBiometric, setEnableBiometric] = useState(false)
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    isBiometricAvailable().then(setBiometricAvailable).catch(() => setBiometricAvailable(false))
  }, [])

  function handleStep1(event: FormEvent) {
    event.preventDefault()
    if (!firstName.trim()) {
      setError('Indiquez votre prénom pour personnaliser votre espace.')
      return
    }
    setError('')
    setStep(2)
  }

  function addDraftAccount() {
    const trimmed = newAccName.trim()
    if (!trimmed) return
    setAccounts((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: trimmed,
        type: newAccType,
        initialBalance: Number(newAccBalance) || 0,
      },
    ])
    setNewAccName('')
    setNewAccBalance('')
  }

  function updateAccountBalance(id: string, value: string) {
    const numeric = Number(value)
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === id ? { ...acc, initialBalance: Number.isFinite(numeric) ? numeric : 0 } : acc)),
    )
  }

  function removeAccount(id: string) {
    if (accounts.length <= 1) return
    setAccounts((prev) => prev.filter((acc) => acc.id !== id))
  }

  function handleStep2(event: FormEvent) {
    event.preventDefault()
    if (accounts.length === 0) {
      setError('Ajoutez au moins un compte pour suivre vos saisies.')
      return
    }
    setError('')
    setStep(3)
  }

  async function handleFinish(event: FormEvent) {
    event.preventDefault()
    if (pin && (pin.length < 4 || pin.length > 6)) {
      setError('Le code PIN doit contenir entre 4 et 6 chiffres.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      let biometricCredentialId: string | undefined
      if (pin) {
        await setPinCode(pin)
      }
      if (enableBiometric && biometricAvailable) {
        try {
          biometricCredentialId = await registerBiometricCredential(firstName.trim())
        } catch {
          // Biometric registration cancelled by user; continue without blocking onboarding
        }
      }

      const now = new Date().toISOString()
      const finalAccounts: Account[] = accounts.map((acc) => ({
        id: acc.id,
        name: acc.name,
        type: acc.type,
        initialBalance: acc.initialBalance,
        createdAt: now,
      }))

      const limitAmount = Number(envelopeLimit)
      const envelopes =
        Number.isFinite(limitAmount) && limitAmount > 0
          ? [{ id: crypto.randomUUID(), category: envelopeCategory, monthlyLimit: limitAmount }]
          : []

      const nextData: AppData = {
        ...initialData,
        profile: {
          firstName: firstName.trim(),
          currency,
          onboardingCompleted: true,
          lastAccountId: finalAccounts[0]?.id,
          pinEnabled: Boolean(pin),
          biometricEnabled: Boolean(biometricCredentialId),
          biometricCredentialId,
        },
        accounts: finalAccounts,
        envelopes,
      }

      await onComplete(nextData)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="onboarding-screen" role="main" aria-label="Configuration initiale">
      <div className="onboarding-card">
        <div className="onboarding-header">
          <div className="lock-brand">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>fama<span className="brand-light">.</span></span>
          </div>
          <span className="step-pill">Étape {step} / 3</span>
        </div>

        {step === 1 && (
          <form className="onboarding-form" onSubmit={handleStep1}>
            <h1>Bienvenue dans votre espace réel</h1>
            <p className="onboarding-lead">
              100 % manuel, 0 connexion bancaire, 0 mode démo. Vos données restent chiffrées sur cet appareil.
            </p>
            <label>
              Votre prénom
              <input
                type="text"
                required
                maxLength={40}
                autoFocus
                placeholder="Ex. Awa"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </label>
            <label>
              Devise principale
              <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].label}
                  </option>
                ))}
              </select>
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="submit" className="primary-button touch-target">
                Continuer
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form className="onboarding-form" onSubmit={handleStep2}>
            <h1>Vos comptes de départ</h1>
            <p className="onboarding-lead">
              Indiquez les comptes que vous utilisez au quotidien et leur solde actuel.
            </p>
            <div className="onboarding-accounts">
              {accounts.map((acc) => (
                <div key={acc.id} className="onboarding-account-row">
                  <div className="onboarding-account-info">
                    <strong>{acc.name}</strong>
                    <small>{acc.type === 'cash' ? 'Espèces' : acc.type === 'mobile_money' ? 'Mobile Money' : acc.type === 'card' ? 'Carte' : 'Banque'}</small>
                  </div>
                  <label className="sr-only" htmlFor={`bal-${acc.id}`}>Solde de {acc.name}</label>
                  <input
                    id={`bal-${acc.id}`}
                    type="number"
                    inputMode="numeric"
                    step="1"
                    value={acc.initialBalance}
                    onChange={(e) => updateAccountBalance(acc.id, e.target.value)}
                    aria-label={`Solde initial ${acc.name}`}
                  />
                  {accounts.length > 1 && (
                    <button
                      type="button"
                      className="icon-button touch-target"
                      onClick={() => removeAccount(acc.id)}
                      aria-label={`Retirer ${acc.name}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="inline-creator">
              <input
                type="text"
                placeholder="Autre compte (ex. Carte Visa)"
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
              />
              <select value={newAccType} onChange={(e) => setNewAccType(e.target.value as AccountType)}>
                <option value="cash">Espèces</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="card">Carte</option>
                <option value="bank">Banque</option>
              </select>
              <input
                type="number"
                inputMode="numeric"
                placeholder="Solde"
                value={newAccBalance}
                onChange={(e) => setNewAccBalance(e.target.value)}
              />
              <button type="button" className="secondary-button touch-target" onClick={addDraftAccount}>
                ＋ Ajouter
              </button>
            </div>

            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="secondary-button touch-target" onClick={() => setStep(1)}>
                Retour
              </button>
              <button type="submit" className="primary-button touch-target">
                Continuer
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form className="onboarding-form" onSubmit={handleFinish}>
            <h1>Première enveloppe & sécurité</h1>
            <p className="onboarding-lead">
              Fixez un premier plafond mensuel (optionnel) et protégez l’ouverture de l’application.
            </p>
            <div className="form-row">
              <label>
                Enveloppe
                <select value={envelopeCategory} onChange={(e) => setEnvelopeCategory(e.target.value)}>
                  {initialData.categories
                    .filter((c) => c.type === 'expense')
                    .map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Budget mensuel ({CURRENCY_META[currency].suffix})
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  placeholder={formatCurrency(100000, currency)}
                  value={envelopeLimit}
                  onChange={(e) => setEnvelopeLimit(e.target.value)}
                />
              </label>
            </div>

            <label>
              Code PIN à l’ouverture (optionnel, 4-6 chiffres)
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="Ex. 1234"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              />
            </label>

            {biometricAvailable && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={enableBiometric}
                  onChange={(e) => setEnableBiometric(e.target.checked)}
                />
                <span>Activer le déverrouillage biométrique (empreinte / Face ID)</span>
              </label>
            )}

            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="secondary-button touch-target" onClick={() => setStep(2)}>
                Retour
              </button>
              <button type="submit" className="primary-button touch-target" disabled={submitting}>
                {submitting ? 'Initialisation…' : 'Entrer dans mon espace'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
