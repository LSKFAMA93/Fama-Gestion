import type { AppData, Goal, Loan, Transaction } from '../types/finance'
import { formatCurrency } from './defaults'
import { computeEnvelopeStatuses, forecastBalance30Days } from './forecast'

export function computeLoggingStreak(
  transactions: Transaction[],
  referenceDate = new Date(),
): number {
  if (transactions.length === 0) return 0
  const dateSet = new Set(transactions.map((tx) => tx.date))

  const cursor = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  )
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  if (!dateSet.has(toIso(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!dateSet.has(toIso(cursor))) return 0
  }

  let streak = 0
  while (dateSet.has(toIso(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function computeGoalMilestones(goal: Goal): {
  percent: number
  reachedMilestones: number[]
  nextMilestone: number | null
} {
  const percent = goal.target > 0 ? Math.min(100, Math.round((goal.saved / goal.target) * 100)) : 0
  const thresholds = [25, 50, 75, 100]
  const reachedMilestones = thresholds.filter((t) => percent >= t)
  const nextMilestone = thresholds.find((t) => percent < t) ?? null
  return { percent, reachedMilestones, nextMilestone }
}

export function computeDebtCountdown(loans: Loan[]): {
  totalRemaining: number
  estimatedMonthsLeft: number | null
  payoffLabel: string
} {
  const active = loans.filter((l) => l.remaining > 0)
  const totalRemaining = active.reduce((sum, l) => sum + l.remaining, 0)
  if (totalRemaining === 0) {
    return { totalRemaining: 0, estimatedMonthsLeft: 0, payoffLabel: 'Aucune dette active' }
  }
  const totalMonthly = active.reduce((sum, l) => sum + Math.max(0, l.monthlyPayment), 0)
  if (totalMonthly <= 0) {
    return {
      totalRemaining,
      estimatedMonthsLeft: null,
      payoffLabel: 'Définissez une mensualité pour estimer la fin de dette',
    }
  }
  const estimatedMonthsLeft = Math.ceil(totalRemaining / totalMonthly)
  return {
    totalRemaining,
    estimatedMonthsLeft,
    payoffLabel: `Fin de dette estimée dans ${estimatedMonthsLeft} mois`,
  }
}

export interface CategoryVariance {
  category: string
  current: number
  previous: number
  deltaAmount: number
  deltaPercent: number | null
}

export interface MonthlyRecap {
  month: string
  previousMonth: string
  income: number
  expenses: number
  savings: number
  savingsRate: number
  previousExpenses: number
  expenseDeltaPercent: number | null
  categoryVariances: CategoryVariance[]
}

function getPreviousMonthKey(month: string): string {
  const [yStr, mStr] = month.split('-')
  const date = new Date(Number(yStr), Number(mStr) - 1, 1)
  date.setMonth(date.getMonth() - 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function sumExpensesByCategory(transactions: Transaction[], month: string): Record<string, number> {
  const map: Record<string, number> = {}
  for (const tx of transactions) {
    if (!tx.date.startsWith(month) || tx.type !== 'expense') continue
    if (tx.splits?.length) {
      for (const s of tx.splits) {
        map[s.category] = (map[s.category] ?? 0) + s.amount
      }
    } else {
      map[tx.category] = (map[tx.category] ?? 0) + tx.amount
    }
  }
  return map
}

export function computeMonthlyRecap(data: AppData, month: string): MonthlyRecap {
  const previousMonth = getPreviousMonthKey(month)
  const currentTxs = data.transactions.filter((tx) => tx.date.startsWith(month))
  const prevTxs = data.transactions.filter((tx) => tx.date.startsWith(previousMonth))

  const income = currentTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expenses = currentTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const savings = currentTxs.filter((t) => t.type === 'savings').reduce((s, t) => s + t.amount, 0)
  const savingsRate = income > 0 ? Math.round((savings / income) * 100) : 0

  const previousExpenses = prevTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const expenseDeltaPercent =
    previousExpenses > 0 ? Math.round(((expenses - previousExpenses) / previousExpenses) * 100) : null

  const currByCat = sumExpensesByCategory(data.transactions, month)
  const prevByCat = sumExpensesByCategory(data.transactions, previousMonth)
  const allCats = new Set([...Object.keys(currByCat), ...Object.keys(prevByCat)])

  const categoryVariances: CategoryVariance[] = Array.from(allCats)
    .map((category) => {
      const current = currByCat[category] ?? 0
      const previous = prevByCat[category] ?? 0
      const deltaAmount = current - previous
      const deltaPercent = previous > 0 ? Math.round((deltaAmount / previous) * 100) : null
      return { category, current, previous, deltaAmount, deltaPercent }
    })
    .toSorted((a, b) => Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount))

  return {
    month,
    previousMonth,
    income,
    expenses,
    savings,
    savingsRate,
    previousExpenses,
    expenseDeltaPercent,
    categoryVariances,
  }
}

export interface DecisionSimulation {
  verdict: 'yes' | 'caution' | 'no'
  minForecastAfter: number
  endForecastAfter: number
  envelopeAfterPercent: number | null
  explanation: string
}

export function simulatePurchaseDecision(
  data: AppData,
  amount: number,
  category: string,
  month: string,
  referenceDate = new Date(),
): DecisionSimulation {
  const currency = data.profile.currency
  const points = forecastBalance30Days(data, referenceDate)
  const minForecastAfter = Math.min(...points.map((p) => p.balance - amount))
  const endForecastAfter = (points[points.length - 1]?.balance ?? 0) - amount

  const envStatus = computeEnvelopeStatuses(data.envelopes, data.transactions, month).find(
    (s) => s.envelope.category === category,
  )
  const envelopeAfterPercent =
    envStatus && envStatus.envelope.monthlyLimit > 0
      ? Math.round(((envStatus.spent + amount) / envStatus.envelope.monthlyLimit) * 100)
      : null

  if (minForecastAfter < 0) {
    return {
      verdict: 'no',
      minForecastAfter,
      endForecastAfter,
      envelopeAfterPercent,
      explanation: `Cette dépense ferait passer votre solde prévu à ${formatCurrency(minForecastAfter, currency)} dans les 30 prochains jours.`,
    }
  }

  if (envelopeAfterPercent !== null && envelopeAfterPercent > 100) {
    return {
      verdict: 'caution',
      minForecastAfter,
      endForecastAfter,
      envelopeAfterPercent,
      explanation: `Votre solde reste positif (min. ${formatCurrency(minForecastAfter, currency)}), mais l’enveloppe ${category} passerait à ${envelopeAfterPercent} %.`,
    }
  }

  return {
    verdict: 'yes',
    minForecastAfter,
    endForecastAfter,
    envelopeAfterPercent,
    explanation: `Oui, votre solde prévu reste positif sur 30 jours (min. ${formatCurrency(minForecastAfter, currency)}).`,
  }
}

export function exportMonthlyReportCsv(data: AppData, month: string): string {
  const recap = computeMonthlyRecap(data, month)
  const lines = [
    `Rapport mensuel Fama-Gestion,${month}`,
    `Devise,${data.profile.currency}`,
    `Revenus,${recap.income}`,
    `Dépenses,${recap.expenses}`,
    `Épargne,${recap.savings}`,
    `Taux d'épargne,${recap.savingsRate}%`,
    '',
    'Catégorie,Mois en cours,Mois précédent,Écart',
    ...recap.categoryVariances.map(
      (v) => `"${v.category}",${v.current},${v.previous},${v.deltaAmount}`,
    ),
  ]
  return lines.join('\n')
}

export function buildMonthlyReportHtml(data: AppData, month: string): string {
  const recap = computeMonthlyRecap(data, month)
  const currency = data.profile.currency
  const rows = recap.categoryVariances
    .map(
      (v) =>
        `<tr><td>${v.category}</td><td>${formatCurrency(v.current, currency)}</td><td>${formatCurrency(v.previous, currency)}</td><td>${v.deltaAmount >= 0 ? '+' : ''}${formatCurrency(v.deltaAmount, currency)}</td></tr>`,
    )
    .join('')

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>Bilan Fama-Gestion · ${month}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #17151e; padding: 32px; max-width: 780px; margin: 0 auto; }
  h1 { margin-bottom: 4px; }
  .meta { color: #62606d; margin-bottom: 24px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #dcdbe3; border-radius: 10px; padding: 12px; }
  .kpi span { font-size: 12px; color: #62606d; display: block; }
  .kpi strong { font-size: 18px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px; border-bottom: 1px solid #ecebf0; }
</style>
</head>
<body>
  <h1>Bilan mensuel — ${month}</h1>
  <p class="meta">Espace personnel de ${data.profile.firstName || 'l’utilisateur'} · 100 % local</p>
  <div class="kpis">
    <div class="kpi"><span>Revenus</span><strong>${formatCurrency(recap.income, currency)}</strong></div>
    <div class="kpi"><span>Dépenses</span><strong>${formatCurrency(recap.expenses, currency)}</strong></div>
    <div class="kpi"><span>Épargne</span><strong>${formatCurrency(recap.savings, currency)}</strong></div>
    <div class="kpi"><span>Taux d’épargne</span><strong>${recap.savingsRate} %</strong></div>
  </div>
  <h2>Comparaison par catégorie (${month} vs ${recap.previousMonth})</h2>
  <table>
    <thead><tr><th>Catégorie</th><th>Ce mois</th><th>Mois dernier</th><th>Écart</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4">Aucune dépense enregistrée</td></tr>'}</tbody>
  </table>
</body>
</html>`
}
