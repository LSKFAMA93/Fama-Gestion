import type { Account, CurrencyCode, Transaction } from '../types/finance'

export interface PeriodTotals {
  income: number
  expenses: number
  savings: number
  net: number
}

/**
 * Returns the number of decimal places for a supported currency.
 */
export function getCurrencyDecimals(currency: CurrencyCode = 'XOF'): number {
  return currency === 'XOF' ? 0 : 2
}

/**
 * Rounds a monetary amount according to the currency precision.
 */
export function roundCurrency(amount: number, currency: CurrencyCode = 'XOF'): number {
  if (!Number.isFinite(amount)) return 0
  const decimals = getCurrencyDecimals(currency)
  const factor = 10 ** decimals
  return Math.round((amount + Number.EPSILON) * factor) / factor
}

/**
 * Normalizes an untrusted numeric value into a non-negative monetary amount.
 */
export function sanitizeAmount(value: unknown, currency: CurrencyCode = 'XOF'): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return roundCurrency(num, currency)
}

/**
 * Validates that a string is a real YYYY-MM-DD calendar date.
 */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  )
}

/**
 * Computes the signed cash-flow impact of a single transaction.
 */
export function getTransactionSignedAmount(
  tx: Pick<Transaction, 'type' | 'amount'>,
  currency: CurrencyCode = 'XOF',
): number {
  const amount = sanitizeAmount(tx.amount, currency)
  return tx.type === 'income' ? amount : -amount
}

/**
 * Computes the total initial balance across all accounts.
 */
export function computeAccountInitialBalanceTotal(
  accounts: Account[],
  currency: CurrencyCode = 'XOF',
): number {
  const total = accounts.reduce((sum, acc) => {
    const val = Number.isFinite(acc.initialBalance) ? acc.initialBalance : 0
    return sum + val
  }, 0)
  return roundCurrency(total, currency)
}

/**
 * Computes the total balance across all accounts and transactions.
 */
export function computeTotalBalance(
  accounts: Account[],
  transactions: Transaction[],
  currency: CurrencyCode = 'XOF',
): number {
  const initialTotal = computeAccountInitialBalanceTotal(accounts, currency)

  const txDelta = transactions.reduce(
    (sum, tx) => sum + getTransactionSignedAmount(tx, currency),
    0,
  )

  return roundCurrency(initialTotal + txDelta, currency)
}

/**
 * Aggregates expense amounts by category for an optional YYYY-MM or YYYY prefix,
 * properly handling split transactions and currency rounding.
 */
export function sumExpensesByCategory(
  transactions: Transaction[],
  periodPrefix = '',
  currency: CurrencyCode = 'XOF',
): Record<string, number> {
  const map: Record<string, number> = {}
  for (const tx of transactions) {
    if (periodPrefix && !tx.date.startsWith(periodPrefix)) continue
    if (tx.type !== 'expense') continue
    if (tx.splits?.length) {
      for (const split of tx.splits) {
        const amount = sanitizeAmount(split.amount, currency)
        if (amount > 0) {
          map[split.category] = roundCurrency((map[split.category] ?? 0) + amount, currency)
        }
      }
    } else {
      const amount = sanitizeAmount(tx.amount, currency)
      if (amount > 0) {
        map[tx.category] = roundCurrency((map[tx.category] ?? 0) + amount, currency)
      }
    }
  }
  return map
}

/**
 * Computes income, expenses, savings, and net cash flow for a YYYY-MM or YYYY prefix.
 */
export function computePeriodTotals(
  transactions: Transaction[],
  periodPrefix: string,
  currency: CurrencyCode = 'XOF',
): PeriodTotals {
  let income = 0
  let expenses = 0
  let savings = 0

  for (const tx of transactions) {
    if (periodPrefix && !tx.date.startsWith(periodPrefix)) continue
    const amount = sanitizeAmount(tx.amount, currency)
    if (tx.type === 'income') income += amount
    else if (tx.type === 'savings') savings += amount
    else expenses += amount
  }

  return {
    income: roundCurrency(income, currency),
    expenses: roundCurrency(expenses, currency),
    savings: roundCurrency(savings, currency),
    net: roundCurrency(income - expenses - savings, currency),
  }
}
