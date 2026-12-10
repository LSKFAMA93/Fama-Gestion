import type { AppData, Category, Transaction } from '../types/finance'
import {
  decryptJson,
  encryptJson,
  generateRandomSecret,
  hashPin,
  verifyPin,
  type EncryptedPayload,
} from './crypto'
import { createEmptyAppData, DEFAULT_CATEGORIES } from './defaults'

const DB_NAME = 'fama-gestion-db'
const DB_VERSION = 1
const STORE_VAULT = 'vault'
const STORE_META = 'meta'

const KEY_APP_DATA = 'appData'
const KEY_DEVICE_SECRET = 'deviceSecret'
const KEY_PIN_AUTH = 'pinAuth'

const LEGACY_STORAGE_V2 = 'fama-gestion-data-v2'
const LEGACY_STORAGE_V1 = 'fama-gestion-data-v1'
const XOF_PER_EUR = 655.957

interface PinAuthRecord {
  hash: string
  salt: string
}

let sessionPinSecret: string | null = null

async function getVaultSecret(): Promise<string> {
  const deviceSecret = await getOrCreateDeviceSecret()
  return sessionPinSecret ? `${deviceSecret}:${sessionPinSecret}` : deviceSecret
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_VAULT)) {
        db.createObjectStore(STORE_VAULT)
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Erreur ouverture IndexedDB'))
  })
}

async function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const req = tx.objectStore(storeName).get(key)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => reject(req.error ?? new Error('Erreur lecture IndexedDB'))
    tx.oncomplete = () => db.close()
  })
}

async function idbSet<T>(storeName: string, key: string, value: T): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    tx.objectStore(storeName).put(value, key)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Erreur écriture IndexedDB'))
    }
  })
}

async function idbClearAll(): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_VAULT, STORE_META], 'readwrite')
    tx.objectStore(STORE_VAULT).clear()
    tx.objectStore(STORE_META).clear()
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Erreur suppression IndexedDB'))
    }
  })
}

async function getOrCreateDeviceSecret(): Promise<string> {
  const existing = await idbGet<string>(STORE_META, KEY_DEVICE_SECRET)
  if (existing) return existing
  const secret = generateRandomSecret(32)
  await idbSet(STORE_META, KEY_DEVICE_SECRET, secret)
  return secret
}

function migrateLegacyLocalStorage(): AppData | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const rawV2 = window.localStorage.getItem(LEGACY_STORAGE_V2)
    const rawV1 = window.localStorage.getItem(LEGACY_STORAGE_V1)
    const raw = rawV2 ?? rawV1
    if (!raw) return null

    const parsed = JSON.parse(raw) as {
      transactions?: Array<Record<string, unknown>>
      goals?: Array<Record<string, unknown>>
      loans?: Array<Record<string, unknown>>
    }
    if (!Array.isArray(parsed.transactions)) return null

    const isV1 = !rawV2 && Boolean(rawV1)
    const convert = (val: unknown) =>
      isV1 ? Math.round(Number(val) * XOF_PER_EUR) : Number(val)

    const defaultAccountId = 'acc-principal'
    const migrated = createEmptyAppData('XOF')
    const validTransactions = parsed.transactions.filter(
      (item) => !String(item.id ?? '').startsWith('sample-'),
    )
    const validGoals = (parsed.goals ?? []).filter(
      (goal) => !['g1', 'g2'].includes(String(goal.id ?? '')),
    )

    migrated.transactions = validTransactions.map((item) => ({
      id: String(item.id ?? crypto.randomUUID()),
      label: String(item.label ?? ''),
      category: String(item.category ?? 'Autre'),
      type: (item.type as Transaction['type']) ?? 'expense',
      amount: convert(item.amount),
      date: String(item.date ?? new Date().toISOString().slice(0, 10)),
      accountId: defaultAccountId,
      createdAt: new Date().toISOString(),
    }))

    migrated.goals = validGoals.map((goal) => ({
      id: String(goal.id ?? crypto.randomUUID()),
      name: String(goal.name ?? ''),
      target: convert(goal.target),
      saved: convert(goal.saved),
      monthly: convert(goal.monthly),
      dueDate: String(goal.dueDate ?? ''),
    }))

    migrated.loans = (parsed.loans ?? []).map((loan) => ({
      id: String(loan.id ?? crypto.randomUUID()),
      lender: String(loan.lender ?? ''),
      purpose: String(loan.purpose ?? ''),
      principal: Number(loan.principal ?? 0),
      remaining: Number(loan.remaining ?? 0),
      monthlyPayment: Number(loan.monthlyPayment ?? 0),
      nextPaymentDate: String(loan.nextPaymentDate ?? ''),
      dueDate: String(loan.dueDate ?? ''),
    }))

    if (migrated.transactions.length > 0 || migrated.goals.length > 0 || migrated.loans.length > 0) {
      migrated.accounts = [
        {
          id: defaultAccountId,
          name: 'Compte principal',
          type: 'cash',
          initialBalance: 0,
          createdAt: new Date().toISOString(),
        },
      ]
      migrated.profile.onboardingCompleted = true
      migrated.profile.lastAccountId = defaultAccountId
    }

    window.localStorage.removeItem(LEGACY_STORAGE_V2)
    window.localStorage.removeItem(LEGACY_STORAGE_V1)
    return migrated
  } catch {
    return null
  }
}

function normalizeAppData(data: Partial<AppData>): AppData {
  const base = createEmptyAppData(data.profile?.currency ?? 'XOF')
  const categories: Category[] = Array.isArray(data.categories) && data.categories.length > 0
    ? data.categories
    : DEFAULT_CATEGORIES.map((c) => ({ ...c }))

  return {
    ...base,
    ...data,
    profile: {
      ...base.profile,
      ...data.profile,
    },
    accounts: Array.isArray(data.accounts) ? data.accounts : [],
    categories,
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    goals: Array.isArray(data.goals) ? data.goals : [],
    loans: Array.isArray(data.loans) ? data.loans : [],
    envelopes: Array.isArray(data.envelopes) ? data.envelopes : [],
    recurring: Array.isArray(data.recurring) ? data.recurring : [],
    alertSettings: {
      ...base.alertSettings,
      ...data.alertSettings,
    },
    rules: Array.isArray(data.rules) ? data.rules : [],
    habits: Array.isArray(data.habits) ? data.habits : [],
  }
}

export async function loadAppData(): Promise<AppData> {
  const encrypted = await idbGet<EncryptedPayload>(STORE_VAULT, KEY_APP_DATA)
  if (encrypted) {
    const secret = await getOrCreateDeviceSecret()
    const decrypted = await decryptJson<Partial<AppData>>(encrypted, secret)
    return normalizeAppData(decrypted)
  }

  const migrated = migrateLegacyLocalStorage()
  if (migrated) {
    await saveAppData(migrated)
    return migrated
  }

  const initial = createEmptyAppData('XOF')
  await saveAppData(initial)
  return initial
}

export async function saveAppData(data: AppData): Promise<void> {
  const secret = await getVaultSecret()
  const encrypted = await encryptJson(data, secret)
  await idbSet(STORE_VAULT, KEY_APP_DATA, encrypted)
}

export async function setPinCode(pin: string): Promise<void> {
  const record = await hashPin(pin)
  await idbSet(STORE_META, KEY_PIN_AUTH, record)
  sessionPinSecret = pin
}

export async function clearPinCode(): Promise<void> {
  sessionPinSecret = null
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite')
    tx.objectStore(STORE_META).delete(KEY_PIN_AUTH)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error ?? new Error('Erreur suppression PIN'))
    }
  })
}

export async function checkPinCode(pin: string): Promise<boolean> {
  const record = await idbGet<PinAuthRecord>(STORE_META, KEY_PIN_AUTH)
  if (!record) return true
  const valid = await verifyPin(pin, record.hash, record.salt)
  if (valid) {
    sessionPinSecret = pin
  }
  return valid
}

export async function hasPinConfigured(): Promise<boolean> {
  const record = await idbGet<PinAuthRecord>(STORE_META, KEY_PIN_AUTH)
  return Boolean(record?.hash)
}

export async function wipeAllData(): Promise<void> {
  sessionPinSecret = null
  await idbClearAll()
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(LEGACY_STORAGE_V2)
    window.localStorage.removeItem(LEGACY_STORAGE_V1)
  }
}

export function exportTransactionsCsv(data: AppData): string {
  const accountMap = new Map(data.accounts.map((a) => [a.id, a.name]))
  const header = ['Date', 'Libellé', 'Type', 'Catégorie', 'Compte', 'Montant', 'Devise', 'Détails split']
  const escapeCsv = (val: string) => `"${val.replaceAll('"', '""')}"`

  const rows = data.transactions
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .map((tx) => {
      const splitSummary = tx.splits?.length
        ? tx.splits.map((s) => `${s.category}:${s.amount}`).join(' | ')
        : ''
      return [
        tx.date,
        escapeCsv(tx.label),
        tx.type,
        escapeCsv(tx.category),
        escapeCsv(accountMap.get(tx.accountId) ?? 'Compte'),
        String(tx.amount),
        data.profile.currency,
        escapeCsv(splitSummary),
      ].join(',')
    })

  return [header.join(','), ...rows].join('\n')
}

export function exportBackupJson(data: AppData): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'fama-gestion',
      version: data.version,
      data,
    },
    null,
    2,
  )
}

export function parseBackupJson(rawJson: string): AppData {
  const parsed = JSON.parse(rawJson) as { data?: Partial<AppData> } | Partial<AppData>
  const candidate = 'data' in parsed && parsed.data ? parsed.data : (parsed as Partial<AppData>)
  if (!candidate || !Array.isArray(candidate.transactions)) {
    throw new Error('Fichier de sauvegarde invalide.')
  }
  return normalizeAppData(candidate)
}
