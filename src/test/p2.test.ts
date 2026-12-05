import { describe, expect, it } from 'vitest'
import { createEmptyAppData } from '../lib/defaults'
import {
  buildMonthlyReportHtml,
  computeDebtCountdown,
  computeGoalMilestones,
  computeLoggingStreak,
  computeMonthlyRecap,
  exportMonthlyReportCsv,
  simulatePurchaseDecision,
} from '../lib/insights'

describe('Phase P2 — streak, milestones, debt countdown, recap, simulator & reports', () => {
  it('computes consecutive logging streak accurately', () => {
    const txs = [
      { id: '1', label: 'A', category: 'Courses', type: 'expense' as const, amount: 1000, date: '2026-12-05', accountId: 'a1', createdAt: '' },
      { id: '2', label: 'B', category: 'Courses', type: 'expense' as const, amount: 1000, date: '2026-12-04', accountId: 'a1', createdAt: '' },
      { id: '3', label: 'C', category: 'Courses', type: 'expense' as const, amount: 1000, date: '2026-12-03', accountId: 'a1', createdAt: '' },
      { id: '4', label: 'D', category: 'Courses', type: 'expense' as const, amount: 1000, date: '2026-12-01', accountId: 'a1', createdAt: '' },
    ]
    const streak = computeLoggingStreak(txs, new Date('2026-12-05T12:00:00'))
    expect(streak).toBe(3)
  })

  it('computes goal milestones and debt payoff countdown', () => {
    const milestones = computeGoalMilestones({
      id: 'g1',
      name: 'Fonds urgence',
      target: 100000,
      saved: 60000,
      monthly: 10000,
      dueDate: '2027-06-01',
    })
    expect(milestones.percent).toBe(60)
    expect(milestones.reachedMilestones).toEqual([25, 50])
    expect(milestones.nextMilestone).toBe(75)

    const debt = computeDebtCountdown([
      {
        id: 'l1',
        lender: 'Banque',
        purpose: 'Équipement',
        principal: 300000,
        remaining: 150000,
        monthlyPayment: 50000,
        nextPaymentDate: '2026-12-15',
        dueDate: '2027-03-15',
      },
    ])
    expect(debt.totalRemaining).toBe(150000)
    expect(debt.estimatedMonthsLeft).toBe(3)
  })

  it('computes month-over-month recap and exports CSV/HTML reports', () => {
    const data = createEmptyAppData('XOF')
    data.profile.firstName = 'Awa'
    data.transactions = [
      { id: '1', label: 'Salaire', category: 'Salaire', type: 'income', amount: 400000, date: '2026-12-01', accountId: 'a1', createdAt: '' },
      { id: '2', label: 'Épargne', category: 'Épargne', type: 'savings', amount: 80000, date: '2026-12-02', accountId: 'a1', createdAt: '' },
      { id: '3', label: 'Carrefour', category: 'Courses', type: 'expense', amount: 118000, date: '2026-12-03', accountId: 'a1', createdAt: '' },
      { id: '4', label: 'Carrefour', category: 'Courses', type: 'expense', amount: 100000, date: '2026-11-10', accountId: 'a1', createdAt: '' },
    ]

    const recap = computeMonthlyRecap(data, '2026-12')
    expect(recap.savingsRate).toBe(20)
    expect(recap.expenseDeltaPercent).toBe(18)
    expect(recap.categoryVariances[0]).toMatchObject({
      category: 'Courses',
      deltaAmount: 18000,
      deltaPercent: 18,
    })

    const csv = exportMonthlyReportCsv(data, '2026-12')
    expect(csv).toContain('Taux d\'épargne,20%')
    expect(csv).toContain('"Courses",118000,100000,18000')

    const html = buildMonthlyReportHtml(data, '2026-12')
    expect(html).toContain('Bilan mensuel — 2026-12')
    expect(html).toContain('Awa')
  })

  it('simulates purchase decisions using 30-day forecast and envelopes', () => {
    const data = createEmptyAppData('XOF')
    data.accounts = [{ id: 'a1', name: 'Espèces', type: 'cash', initialBalance: 100000, createdAt: '2026-12-01' }]
    data.envelopes = [{ id: 'e1', category: 'Loisirs', monthlyLimit: 20000 }]

    const ref = new Date('2026-12-05T12:00:00')
    const ok = simulatePurchaseDecision(data, 10000, 'Loisirs', '2026-12', ref)
    expect(ok.verdict).toBe('yes')

    const caution = simulatePurchaseDecision(data, 30000, 'Loisirs', '2026-12', ref)
    expect(caution.verdict).toBe('caution')

    const no = simulatePurchaseDecision(data, 95000, 'Loisirs', '2026-12', ref)
    expect(no.verdict).toBe('no')
  })
})
