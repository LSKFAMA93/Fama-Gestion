import { describe, expect, it } from 'vitest'
import { createEmptyAppData } from '../lib/defaults'
import {
  computeAccountInitialBalanceTotal,
  computePeriodTotals,
  computeTotalBalance,
  getCurrencyDecimals,
  isValidIsoDate,
  roundCurrency,
  sanitizeAmount,
  sumExpensesByCategory,
} from '../lib/finance'
import { forecastBalance30Days } from '../lib/forecast'
import { computeMonthlyRecap } from '../lib/insights'
import type { Account, Transaction } from '../types/finance'

function makeAccount(initialBalance = 0): Account {
  return {
    id: 'acc-1',
    name: 'Principal',
    type: 'bank',
    initialBalance,
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

function makeTx(
  id: string,
  type: Transaction['type'],
  amount: number,
  date = '2026-03-10',
  category = 'Général',
): Transaction {
  return {
    id,
    label: `Opération ${id}`,
    category,
    type,
    amount,
    date,
    accountId: 'acc-1',
    createdAt: '2026-03-10T10:00:00.000Z',
  }
}

describe('Fiabilité financière (src/lib/finance.ts)', () => {
  it('1 & 2. enregistre une recette et une dépense dans les totaux', () => {
    const txs = [
      makeTx('1', 'income', 150000, '2026-03-01', 'Salaire'),
      makeTx('2', 'expense', 45000, '2026-03-02', 'Courses'),
    ]
    const totals = computePeriodTotals(txs, '2026-03', 'XOF')
    expect(totals.income).toBe(150000)
    expect(totals.expenses).toBe(45000)
    expect(totals.net).toBe(105000)
  })

  it('3. calcule le solde exact après plusieurs opérations', () => {
    const accounts = [makeAccount(50000)]
    const txs = [
      makeTx('1', 'income', 100000, '2026-03-01'),
      makeTx('2', 'expense', 30000, '2026-03-05'),
      makeTx('3', 'savings', 20000, '2026-03-06'),
    ]
    expect(computeTotalBalance(accounts, txs, 'XOF')).toBe(100000)
  })

  it('4 & 5 & 10. actualise le solde et les totaux après modification et suppression', () => {
    const accounts = [makeAccount(10000)]
    let txs = [
      makeTx('1', 'income', 50000, '2026-03-01'),
      makeTx('2', 'expense', 15000, '2026-03-02'),
    ]
    expect(computeTotalBalance(accounts, txs, 'XOF')).toBe(45000)

    // Modification d'un montant existant
    txs = txs.map((t) => (t.id === '2' ? { ...t, amount: 25000 } : t))
    expect(computeTotalBalance(accounts, txs, 'XOF')).toBe(35000)
    expect(computePeriodTotals(txs, '2026-03', 'XOF').expenses).toBe(25000)

    // Suppression d'une opération
    txs = txs.filter((t) => t.id !== '2')
    expect(computeTotalBalance(accounts, txs, 'XOF')).toBe(60000)
    expect(computePeriodTotals(txs, '2026-03', 'XOF').expenses).toBe(0)
  })

  it('6. filtre correctement les calculs sur une période déterminée', () => {
    const txs = [
      makeTx('1', 'income', 100000, '2026-02-15'),
      makeTx('2', 'expense', 20000, '2026-03-10'),
      makeTx('3', 'income', 50000, '2026-03-12'),
    ]
    const march = computePeriodTotals(txs, '2026-03', 'XOF')
    expect(march.income).toBe(50000)
    expect(march.expenses).toBe(20000)

    const year2026 = computePeriodTotals(txs, '2026', 'XOF')
    expect(year2026.income).toBe(150000)
    expect(year2026.expenses).toBe(20000)
  })

  it('7. gère les montants nuls, négatifs, NaN ou dates invalides', () => {
    expect(sanitizeAmount(0, 'XOF')).toBe(0)
    expect(sanitizeAmount(-500, 'XOF')).toBe(0)
    expect(sanitizeAmount(Number.NaN, 'XOF')).toBe(0)
    expect(sanitizeAmount(Number.POSITIVE_INFINITY, 'EUR')).toBe(0)
    expect(isValidIsoDate('2026-02-29')).toBe(false)
    expect(isValidIsoDate('2026-03-15')).toBe(true)
  })

  it('8. gère les arrondis selon la devise (EUR/USD 2 décimales, XOF 0 décimale)', () => {
    expect(getCurrencyDecimals('XOF')).toBe(0)
    expect(getCurrencyDecimals('EUR')).toBe(2)
    expect(roundCurrency(10.1 + 20.2, 'EUR')).toBe(30.3)
    expect(roundCurrency(1234.56, 'XOF')).toBe(1235)
    const eurTxs = [
      makeTx('1', 'expense', 0.1, '2026-03-01'),
      makeTx('2', 'expense', 0.2, '2026-03-02'),
    ]
    expect(computePeriodTotals(eurTxs, '2026-03', 'EUR').expenses).toBe(0.3)
  })

  it('9. garantit la cohérence entre rapports (recap/forecast) et données sources', () => {
    const data = createEmptyAppData('XOF')
    data.accounts = [makeAccount(25000)]
    data.transactions = [
      makeTx('1', 'income', 120000, '2026-03-01', 'Salaire'),
      makeTx('2', 'expense', 35000, '2026-03-05', 'Courses'),
      makeTx('3', 'savings', 15000, '2026-03-10', 'Épargne'),
    ]

    const sourceTotals = computePeriodTotals(data.transactions, '2026-03', 'XOF')
    const recap = computeMonthlyRecap(data, '2026-03')
    expect(recap.income).toBe(sourceTotals.income)
    expect(recap.expenses).toBe(sourceTotals.expenses)
    expect(recap.savings).toBe(sourceTotals.savings)

    const sourceBalance = computeTotalBalance(data.accounts, data.transactions, 'XOF')
    const forecast = forecastBalance30Days(data, new Date('2026-03-15T12:00:00'))
    expect(forecast[0]?.balance).toBe(sourceBalance)
  })

  it('10. agrège les dépenses par catégorie avec splits et arrondis sans duplication', () => {
    const txs = [
      makeTx('1', 'expense', 10.1, '2026-03-01', 'Courses'),
      {
        ...makeTx('2', 'expense', 0.2, '2026-03-02', 'Courses'),
        splits: [
          { category: 'Courses', amount: 0.1 },
          { category: 'Transport', amount: 0.1 },
        ],
      },
      makeTx('3', 'income', 500, '2026-03-03', 'Salaire'),
    ]

    const grouped = sumExpensesByCategory(txs, '2026-03', 'EUR')
    expect(grouped).toEqual({
      Courses: 10.2,
      Transport: 0.1,
    })

    const initialTotal = computeAccountInitialBalanceTotal(
      [makeAccount(100.1), makeAccount(Number.NaN), makeAccount(200.2)],
      'EUR',
    )
    expect(initialTotal).toBe(300.3)
  })
})
