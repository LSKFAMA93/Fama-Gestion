import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import type { AppData, CategorizationRule, CurrencyCode } from '../types/finance'
import { CURRENCY_META } from '../lib/defaults'
import { isBiometricAvailable, registerBiometricCredential } from '../lib/biometrics'
import {
  clearPinCode,
  exportBackupJson,
  exportTransactionsCsv,
  parseBackupJson,
  setPinCode,
} from '../lib/storage'
import { Modal } from './Modal'

interface SettingsModalProps {
  data: AppData
  onClose: () => void
  onUpdate: (updater: (current: AppData) => AppData) => Promise<AppData>
  onResetAll: () => Promise<AppData>
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function SettingsModal({ data, onClose, onUpdate, onResetAll }: SettingsModalProps) {
  const [newPin, setNewPin] = useState('')
  const [ruleKeyword, setRuleKeyword] = useState('')
  const [ruleCategory, setRuleCategory] = useState(data.categories[0]?.name ?? 'Courses')
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    isBiometricAvailable().then(setBiometricAvailable).catch(() => setBiometricAvailable(false))
  }, [])

  async function handlePinSave(event: FormEvent) {
    event.preventDefault()
    if (newPin.length < 4 || newPin.length > 6) {
      setStatus('Le PIN doit contenir entre 4 et 6 chiffres.')
      return
    }
    await setPinCode(newPin)
    await onUpdate((curr) => ({
      ...curr,
      profile: { ...curr.profile, pinEnabled: true },
    }))
    setNewPin('')
    setStatus('Code PIN enregistré.')
  }

  async function handlePinDisable() {
    await clearPinCode()
    await onUpdate((curr) => ({
      ...curr,
      profile: { ...curr.profile, pinEnabled: false },
    }))
    setStatus('Verrouillage PIN désactivé.')
  }

  async function handleBiometricToggle() {
    if (data.profile.biometricEnabled) {
      await onUpdate((curr) => ({
        ...curr,
        profile: { ...curr.profile, biometricEnabled: false, biometricCredentialId: undefined },
      }))
      setStatus('Biométrie désactivée.')
      return
    }
    try {
      const credId = await registerBiometricCredential(data.profile.firstName || 'Fama')
      await onUpdate((curr) => ({
        ...curr,
        profile: { ...curr.profile, biometricEnabled: true, biometricCredentialId: credId },
      }))
      setStatus('Biométrie activée.')
    } catch {
      setStatus('Impossible d’activer la biométrie sur cet appareil.')
    }
  }

  async function handleAddRule(event: FormEvent) {
    event.preventDefault()
    const kw = ruleKeyword.trim()
    if (!kw) return
    const rule: CategorizationRule = {
      id: crypto.randomUUID(),
      keyword: kw,
      category: ruleCategory,
    }
    await onUpdate((curr) => ({
      ...curr,
      rules: [rule, ...curr.rules],
    }))
    setRuleKeyword('')
    setStatus(`Règle ajoutée : « ${kw} » → ${ruleCategory}.`)
  }

  async function handleDeleteRule(id: string) {
    await onUpdate((curr) => ({
      ...curr,
      rules: curr.rules.filter((r) => r.id !== id),
    }))
  }

  function handleExportCsv() {
    const csv = exportTransactionsCsv(data)
    downloadTextFile(`fama-transactions-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8')
    setStatus('Export CSV téléchargé.')
  }

  function handleExportBackup() {
    const json = exportBackupJson(data)
    downloadTextFile(`fama-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json')
    setStatus('Sauvegarde locale téléchargée.')
  }

  async function handleImportBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const imported = parseBackupJson(text)
      await onUpdate(() => imported)
      setStatus('Sauvegarde restaurée avec succès.')
    } catch {
      setStatus('Fichier de sauvegarde invalide ou corrompu.')
    }
  }

  async function handleWipeAll() {
    await onResetAll()
    onClose()
  }

  return (
    <Modal title="Paramètres, sécurité & sauvegardes" onClose={onClose}>
      <div className="settings-sections">
        <section className="settings-block">
          <h3>Profil & devise</h3>
          <div className="form-row">
            <label>
              Prénom
              <input
                type="text"
                value={data.profile.firstName}
                onChange={(e) =>
                  onUpdate((curr) => ({
                    ...curr,
                    profile: { ...curr.profile, firstName: e.target.value },
                  }))
                }
              />
            </label>
            <label>
              Devise
              <select
                value={data.profile.currency}
                onChange={(e) =>
                  onUpdate((curr) => ({
                    ...curr,
                    profile: { ...curr.profile, currency: e.target.value as CurrencyCode },
                  }))
                }
              >
                {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="settings-block">
          <h3>Sécurité locale (AES-256)</h3>
          <form className="inline-creator" onSubmit={handlePinSave}>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder={data.profile.pinEnabled ? 'Nouveau PIN (4-6)' : 'Définir un PIN (4-6)'}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            />
            <button type="submit" className="primary-button touch-target">
              {data.profile.pinEnabled ? 'Modifier PIN' : 'Activer PIN'}
            </button>
            {data.profile.pinEnabled && (
              <button type="button" className="secondary-button touch-target" onClick={handlePinDisable}>
                Désactiver
              </button>
            )}
          </form>
          {biometricAvailable && (
            <button type="button" className="secondary-button touch-target" onClick={handleBiometricToggle}>
              {data.profile.biometricEnabled ? 'Désactiver la biométrie' : 'Activer la biométrie'}
            </button>
          )}
        </section>

        <section className="settings-block">
          <h3>Règles de catégorisation</h3>
          <form className="inline-creator" onSubmit={handleAddRule}>
            <input
              type="text"
              placeholder="Mot-clé (ex. Carrefour)"
              value={ruleKeyword}
              onChange={(e) => setRuleKeyword(e.target.value)}
            />
            <select value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value)}>
              {data.categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
            <button type="submit" className="secondary-button touch-target">
              ＋ Règle
            </button>
          </form>
          {data.rules.length > 0 && (
            <ul className="rules-list">
              {data.rules.map((rule) => (
                <li key={rule.id}>
                  <span>
                    <strong>{rule.keyword}</strong> → {rule.category}
                  </span>
                  <button
                    type="button"
                    className="icon-button touch-target"
                    onClick={() => handleDeleteRule(rule.id)}
                    aria-label={`Supprimer règle ${rule.keyword}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="settings-block">
          <h3>Alertes locales</h3>
          <div className="form-row">
            <label>
              Seuil enveloppe (%)
              <input
                type="number"
                inputMode="numeric"
                min="50"
                max="100"
                value={data.alertSettings.envelopeThresholdPercent}
                onChange={(e) =>
                  onUpdate((curr) => ({
                    ...curr,
                    alertSettings: {
                      ...curr.alertSettings,
                      envelopeThresholdPercent: Math.min(100, Math.max(50, Number(e.target.value) || 80)),
                    },
                  }))
                }
              />
            </label>
            <label>
              Rappel charge due (jours)
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="14"
                value={data.alertSettings.recurringReminderDays}
                onChange={(e) =>
                  onUpdate((curr) => ({
                    ...curr,
                    alertSettings: {
                      ...curr.alertSettings,
                      recurringReminderDays: Math.min(14, Math.max(1, Number(e.target.value) || 3)),
                    },
                  }))
                }
              />
            </label>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={data.alertSettings.inactivityReminderOptIn}
              onChange={(e) =>
                onUpdate((curr) => ({
                  ...curr,
                  alertSettings: {
                    ...curr.alertSettings,
                    inactivityReminderOptIn: e.target.checked,
                  },
                }))
              }
            />
            <span>Rappel doux si aucune saisie depuis {data.alertSettings.inactivityDays} jours (opt-in)</span>
          </label>
        </section>

        <section className="settings-block">
          <h3>Sauvegarde & export (vos données vous appartiennent)</h3>
          <div className="backup-actions">
            <button type="button" className="secondary-button touch-target" onClick={handleExportCsv}>
              Exporter en CSV
            </button>
            <button type="button" className="secondary-button touch-target" onClick={handleExportBackup}>
              Sauvegarde JSON
            </button>
            <label className="secondary-button touch-target file-upload-label">
              Restaurer JSON
              <input type="file" accept="application/json" onChange={handleImportBackup} className="sr-only" />
            </label>
          </div>
        </section>

        <section className="settings-block danger-zone">
          <h3>RGPD — Suppression définitive</h3>
          {!confirmWipe ? (
            <button type="button" className="delete-action touch-target" onClick={() => setConfirmWipe(true)}>
              Supprimer toutes mes données locales
            </button>
          ) : (
            <div className="inline-creator">
              <span>Confirmer l’effacement irréversible ?</span>
              <button type="button" className="delete-action touch-target" onClick={handleWipeAll}>
                Oui, tout supprimer
              </button>
              <button type="button" className="secondary-button touch-target" onClick={() => setConfirmWipe(false)}>
                Annuler
              </button>
            </div>
          )}
        </section>

        {status && <p className="settings-status" role="status">{status}</p>}
      </div>
    </Modal>
  )
}
