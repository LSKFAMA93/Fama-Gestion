import type { AppData, BudgetEnvelope, CurrencyCode, Transaction } from '../types/finance'
import { monthKey } from './defaults'
import { computeTotalBalance, roundCurrency, sumExpensesByCategory } from './finance'

export interface EnvelopeStatus {
  envelope: BudgetEnvelope
  spent: number
  remaining: number
  percent: number
}

export function computeEnvelopeStatuses(
  envelopes: BudgetEnvelope[],
  transactions: Transaction[],
  month: string,
  currency: CurrencyCode = 'XOF',
): EnvelopeStatus[] {
  const spentByCategory = sumExpensesByCategory(transactions, month, currency)

  return envelopes.map((envelope) => {
    const spent = spentByCategory[envelope.category] ?? 0
    const remaining = roundCurrency(envelope.monthlyLimit - spent, currency)
    const percent = envelope.monthlyLimit > 0 ? Math.round((spent / envelope.monthlyLimit) * 100) : 0
    return { envelope, spent, remaining, percent }
  })
}

export interface ForecastPoint {
  dayOffset: number
  date: string
  label: string
  balance: number
  events: string[]
}

function clampDay(year: number, monthIndex: number, day: number): number {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  return Math.min(Math.max(1, day), daysInMonth)
}

export function forecastBalance30Days(
  data: AppData,
  referenceDate = new Date(),
): ForecastPoint[] {
  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  )
  let runningBalance = computeTotalBalance(data.accounts, data.transactions, data.profile.currency)

  const totalMonthlyEnvelopes = data.envelopes.reduce((sum, env) => sum + env.monthlyLimit, 0)
  let dailyVariableExpense: number
  if (totalMonthlyEnvelopes > 0) {
    dailyVariableExpense = Math.round(totalMonthlyEnvelopes / 30)
  } else {
    const thirtyDaysAgo = new Date(start)
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const minIso = `${monthKey(thirtyDaysAgo)}-${String(thirtyDaysAgo.getDate()).padStart(2, '0')}`
    const recentExpenses = data.transactions
      .filter((tx) => tx.type === 'expense' && tx.date >= minIso)
      .reduce((sum, tx) => sum + tx.amount, 0)
    dailyVariableExpense = Math.round(recentExpenses / 30)
  }

  const points: ForecastPoint[] = []

  for (let offset = 0; offset <= 30; offset += 1) {
    const current = new Date(start)
    current.setDate(start.getDate() + offset)
    const y = current.getFullYear()
    const m = current.getMonth()
    const d = current.getDate()
    const mKey = `${y}-${String(m + 1).padStart(2, '0')}`
    const iso = `${mKey}-${String(d).padStart(2, '0')}`
    const events: string[] = []

    if (offset > 0) {
      runningBalance -= dailyVariableExpense
    }

    for (const rec of data.recurring) {
      if (!rec.active) continue
      const targetDay = clampDay(y, m, rec.dayOfMonth)
      if (targetDay !== d) continue
      if (offset === 0 && rec.lastGeneratedMonth === mKey) continue

      if (rec.type === 'income') {
        runningBalance += rec.amount
        events.push(`+${rec.label}`)
      } else {
        runningBalance -= rec.amount
        events.push(`−${rec.label}`)
      }
    }

    points.push({
      dayOffset: offset,
      date: iso,
      label: new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(current),
      balance: runningBalance,
      events,
    })
  }

  return points
}
