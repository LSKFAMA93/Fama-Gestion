import { beforeEach, describe, expect, it } from 'vitest'
import { decryptJson, encryptJson, hashPin, verifyPin } from '../lib/crypto'
import {
  exportBackupJson,
  exportTransactionsCsv,
  loadAppData,
  parseBackupJson,
  saveAppData,
  wipeAllData,
} from '../lib/storage'
import { createEmptyAppData } from '../lib/defaults'

describe('crypto & storage', () => {
  beforeEach(async () => {
    await wipeAllData()
  })

  it('encrypts and decrypts JSON with AES-256-GCM and rejects wrong secrets', async () => {
    const payload = { hello: 'fama', amount: 15000 }
    const encrypted = await encryptJson(payload, 'secret-key-1')
    expect(encrypted.ciphertext).not.toContain('fama')

    const decrypted = await decryptJson<typeof payload>(encrypted, 'secret-key-1')
    expect(decrypted).toEqual(payload)

    await expect(decryptJson(encrypted, 'wrong-key')).rejects.toThrow()
  })

  it('hashes and verifies PIN codes securely', async () => {
    const { hash, salt } = await hashPin('1234')
    expect(await verifyPin('1234', hash, salt)).toBe(true)
    expect(await verifyPin('9999', hash, salt)).toBe(false)
  })

  it('persists encrypted AppData in IndexedDB and migrates legacy localStorage', async () => {
    window.localStorage.setItem(
      'fama-gestion-data-v2',
      JSON.stringify({
        transactions: [
          { id: 't1', label: 'Pain', category: 'Courses', type: 'expense', amount: 500, date: '2026-12-01' },
        ],
        goals: [],
        loans: [],
      }),
    )

    const loaded = await loadAppData()
    expect(loaded.transactions).toHaveLength(1)
    expect(loaded.transactions[0].amount).toBe(500)
    expect(loaded.profile.currency).toBe('XOF')
    expect(loaded.profile.onboardingCompleted).toBe(true)
    expect(window.localStorage.getItem('fama-gestion-data-v2')).toBeNull()
  })

  it('exports CSV and JSON backup and restores cleanly', async () => {
    const data = createEmptyAppData('XOF')
    data.accounts = [{ id: 'a1', name: 'Espèces', type: 'cash', initialBalance: 0, createdAt: '2026-12-01' }]
    data.transactions = [
      {
        id: 't1',
        label: 'Carrefour',
        category: 'Courses',
        type: 'expense',
        amount: 12000,
        date: '2026-12-05',
        accountId: 'a1',
        createdAt: '2026-12-05',
      },
    ]
    await saveAppData(data)

    const csv = exportTransactionsCsv(data)
    expect(csv).toContain('Carrefour')
    expect(csv).toContain('12000')
    expect(csv).toContain('XOF')

    const json = exportBackupJson(data)
    const restored = parseBackupJson(json)
    expect(restored.transactions[0].label).toBe('Carrefour')
  })
})
