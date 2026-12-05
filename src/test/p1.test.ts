import { describe, expect, it } from 'vitest'
import { createEmptyAppData } from '../lib/defaults'
import { applyDueRecurringItems, getUpcomingRecurringItems } from '../lib/recurring'
import { computeEnvelopeStatuses, forecastBalance30Days } from '../lib/forecast'
import { computeLocalAlerts } from '../lib/alerts'

describe('Phase P1 — envelopes, recurring, 30-day forecast & alerts', () => {
  it('generates due recurring items once per month without duplicating', () => {
    const data = createEmptyAppData('XOF')
    data.accounts = [{ id: 'a1', name: 'Espèces', type: 'cash', initialBalance: 200000, createdAt: '2026-12-01' }]
    data.recurring = [
      {
        id: 'r1',
        label: 'Loyer',
        amount: 100000,
        category: 'Logement',
        type: 'expense',
        accountId: 'a1',
        dayOfMonth: 5,
        active: true,
      },
      {
        id: 'r2',
        label: 'Fibre',
        amount: 15000,
        category: 'Factures',
        type: 'expense',
        accountId: 'a1',
        dayOfMonth: 20,
        active: true,
      },
    ]

    const refDate = new Date('2026-12-05T12:00:00')
    const firstRun = applyDueRecurringItems(data, refDate)
    expect(firstRun.generatedCount).toBe(1)
    expect(firstRun.updatedData.transactions[0].label).toBe('Loyer')
    expect(firstRun.updatedData.recurring[0].lastGeneratedMonth).toBe('2026-12')

    const secondRun = applyDueRecurringItems(firstRun.updatedData, refDate)
    expect(secondRun.generatedCount).toBe(0)
  })

  it('computes real-time envelope statuses including split transactions', () => {
    const data = createEmptyAppData('XOF')
    data.envelopes = [{ id: 'e1', category: 'Courses', monthlyLimit: 100000 }]
    data.transactions = [
      {
        id: 't1',
        label: 'Supermarché',
        category: 'Courses',
        type: 'expense',
        amount: 85000,
        date: '2026-12-03',
        accountId: 'a1',
        splits: [
          { category: 'Courses', amount: 80000 },
          { category: 'Loisirs', amount: 5000 },
        ],
        createdAt: '2026-12-03',
      },
    ]

    const statuses = computeEnvelopeStatuses(data.envelopes, data.transactions, '2026-12')
    expect(statuses[0].spent).toBe(80000)
    expect(statuses[0].remaining).toBe(20000)
    expect(statuses[0].percent).toBe(80)
  })

  it('forecasts 30-day balance and triggers local alerts for 80% envelope, negative balance, upcoming charge & inactivity', () => {
    const data = createEmptyAppData('XOF')
    data.accounts = [{ id: 'a1', name: 'Espèces', type: 'cash', initialBalance: 50000, createdAt: '2026-12-01' }]
    data.envelopes = [{ id: 'e1', category: 'Courses', monthlyLimit: 30000 }]
    data.transactions = [
      {
        id: 't1',
        label: 'Courses',
        category: 'Courses',
        type: 'expense',
        amount: 25000,
        date: '2026-12-01',
        accountId: 'a1',
        createdAt: '2026-12-01',
      },
    ]
    data.recurring = [
      {
        id: 'r1',
        label: 'Facture Eau',
        amount: 20000,
        category: 'Factures',
        type: 'expense',
        accountId: 'a1',
        dayOfMonth: 7,
        active: true,
      },
    ]
    data.alertSettings.inactivityReminderOptIn = true
    data.alertSettings.inactivityDays = 2

    const refDate = new Date('2026-12-05T12:00:00')
    const forecast = forecastBalance30Days(data, refDate)
    expect(forecast).toHaveLength(31)
    expect(forecast[0].balance).toBe(25000)
    expect(forecast[2].events).toContain('−Facture Eau')

    const upcoming = getUpcomingRecurringItems(data.recurring, 3, refDate)
    expect(upcoming).toHaveLength(1)
    expect(upcoming[0].daysUntil).toBe(2)

    const alerts = computeLocalAlerts(data, '2026-12', refDate)
    expect(alerts.some((a) => a.id.startsWith('env-'))).toBe(true)
    expect(alerts.some((a) => a.id === 'forecast-negative')).toBe(true)
    expect(alerts.some((a) => a.id.startsWith('rec-'))).toBe(true)
    expect(alerts.some((a) => a.id === 'inactivity-reminder')).toBe(true)
  })
})
