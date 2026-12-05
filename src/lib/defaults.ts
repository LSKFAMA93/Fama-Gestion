import type { AppData, Category, CurrencyCode } from '../types/finance'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-salaire', name: 'Salaire', type: 'income', color: '#56a98a', isDefault: true },
  { id: 'cat-logement', name: 'Logement', type: 'expense', color: '#8057e8', isDefault: true },
  { id: 'cat-courses', name: 'Courses', type: 'expense', color: '#e3b857', isDefault: true },
  { id: 'cat-transport', name: 'Transport', type: 'expense', color: '#64a2b8', isDefault: true },
  { id: 'cat-factures', name: 'Factures', type: 'expense', color: '#ec806b', isDefault: true },
  { id: 'cat-loisirs', name: 'Loisirs', type: 'expense', color: '#a78af2', isDefault: true },
  { id: 'cat-sante', name: 'Santé', type: 'expense', color: '#56a98a', isDefault: true },
  { id: 'cat-epargne', name: 'Épargne', type: 'savings', color: '#56a98a', isDefault: true },
  { id: 'cat-credits', name: 'Crédits', type: 'expense', color: '#ec806b', isDefault: true },
  { id: 'cat-autre', name: 'Autre', type: 'expense', color: '#898895', isDefault: true },
]

export const CURRENCY_META: Record<CurrencyCode, { label: string; suffix: string; decimals: number }> = {
  XOF: { label: 'Franc CFA (FCFA)', suffix: 'FCFA', decimals: 0 },
  EUR: { label: 'Euro (€)', suffix: '€', decimals: 2 },
  USD: { label: 'Dollar ($)', suffix: '$', decimals: 2 },
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'XOF'): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.XOF
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: meta.decimals,
    minimumFractionDigits: 0,
  }).format(amount)
  return `${formatted} ${meta.suffix}`
}

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function todayIso(): string {
  const now = new Date()
  return `${monthKey(now)}-${String(now.getDate()).padStart(2, '0')}`
}

export function dateOffset(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`
}

export function addMonthToDate(value: string): string {
  const date = new Date(`${value}T12:00:00`)
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + 1)
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()))
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`
}

export function createEmptyAppData(currency: CurrencyCode = 'XOF'): AppData {
  return {
    version: 3,
    profile: {
      firstName: '',
      currency,
      onboardingCompleted: false,
      pinEnabled: false,
      biometricEnabled: false,
    },
    accounts: [],
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
    transactions: [],
    goals: [],
    loans: [],
    envelopes: [],
    recurring: [],
    alertSettings: {
      envelopeThresholdPercent: 80,
      negativeBalanceAlertDays: 30,
      recurringReminderDays: 3,
      inactivityReminderOptIn: false,
      inactivityDays: 2,
    },
    rules: [],
    habits: [],
  }
}
