import type { AppData, RecurringItem, Transaction } from '../types/finance'
import { monthKey } from './defaults'

function clampDay(year: number, monthIndex: number, day: number): number {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  return Math.min(Math.max(1, day), daysInMonth)
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

export function applyDueRecurringItems(
  data: AppData,
  referenceDate = new Date(),
): { updatedData: AppData; generatedCount: number } {
  const currentMonth = monthKey(referenceDate)
  const year = referenceDate.getFullYear()
  const monthIndex = referenceDate.getMonth()
  const todayDay = referenceDate.getDate()

  const generatedTransactions: Transaction[] = []
  let generatedCount = 0

  const nextRecurring = data.recurring.map((item) => {
    if (!item.active || item.lastGeneratedMonth === currentMonth) {
      return item
    }
    const targetDay = clampDay(year, monthIndex, item.dayOfMonth)
    if (todayDay < targetDay) {
      return item
    }

    generatedCount += 1
    generatedTransactions.push({
      id: crypto.randomUUID(),
      label: item.label,
      category: item.category,
      type: item.type,
      amount: item.amount,
      date: toIsoDate(year, monthIndex, targetDay),
      accountId: item.accountId,
      createdAt: new Date().toISOString(),
    })

    return {
      ...item,
      lastGeneratedMonth: currentMonth,
    }
  })

  if (generatedCount === 0) {
    return { updatedData: data, generatedCount: 0 }
  }

  return {
    generatedCount,
    updatedData: {
      ...data,
      recurring: nextRecurring,
      transactions: [...generatedTransactions, ...data.transactions],
    },
  }
}

export interface UpcomingRecurring {
  item: RecurringItem
  dueDate: string
  daysUntil: number
}

export function getUpcomingRecurringItems(
  recurring: RecurringItem[],
  withinDays: number,
  referenceDate = new Date(),
): UpcomingRecurring[] {
  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  )
  const results: UpcomingRecurring[] = []

  for (const item of recurring) {
    if (!item.active) continue

    for (let offsetMonth = 0; offsetMonth <= 1; offsetMonth += 1) {
      const candidateMonthDate = new Date(
        startOfToday.getFullYear(),
        startOfToday.getMonth() + offsetMonth,
        1,
      )
      const y = candidateMonthDate.getFullYear()
      const m = candidateMonthDate.getMonth()
      const targetDay = clampDay(y, m, item.dayOfMonth)
      const dueDateObj = new Date(y, m, targetDay)
      const diffMs = dueDateObj.getTime() - startOfToday.getTime()
      const daysUntil = Math.round(diffMs / 86_400_000)

      if (daysUntil >= 0 && daysUntil <= withinDays) {
        const currentMonth = `${y}-${String(m + 1).padStart(2, '0')}`
        if (daysUntil === 0 && item.lastGeneratedMonth === currentMonth) {
          continue
        }
        results.push({
          item,
          dueDate: toIsoDate(y, m, targetDay),
          daysUntil,
        })
        break
      }
    }
  }

  return results.toSorted((a, b) => a.daysUntil - b.daysUntil)
}
