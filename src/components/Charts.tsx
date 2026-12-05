import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { Doughnut, Line } from 'react-chartjs-2'
import type { CurrencyCode, Transaction } from '../types/finance'
import { CURRENCY_META, formatCurrency } from '../lib/defaults'

ChartJS.register(
  ArcElement,
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
)

const CHART_COLORS = ['#8057e8', '#e3b857', '#56a98a', '#ec806b', '#64a2b8']

export function getExpenseGroups(transactions: Transaction[]): Array<[string, number]> {
  const grouped = transactions
    .filter((item) => item.type === 'expense')
    .reduce<Record<string, number>>((result, item) => {
      if (item.splits?.length) {
        for (const split of item.splits) {
          result[split.category] = (result[split.category] ?? 0) + split.amount
        }
      } else {
        result[item.category] = (result[item.category] ?? 0) + item.amount
      }
      return result
    }, {})

  const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1])
  if (sorted.length <= 5) return sorted
  const visible = sorted.slice(0, 4)
  const otherAmount = sorted.slice(4).reduce((total, [, amount]) => total + amount, 0)
  return [...visible, ['Autres', otherAmount]]
}

export function CategoryChart({
  transactions,
  dark,
  currency,
}: {
  transactions: Transaction[]
  dark: boolean
  currency: CurrencyCode
}) {
  const entries = getExpenseGroups(transactions)
  const total = entries.reduce((sum, [, amount]) => sum + amount, 0)
  const data = {
    labels: entries.length ? entries.map(([category]) => category) : ['Aucune dépense'],
    datasets: [
      {
        data: entries.length ? entries.map(([, amount]) => amount) : [1],
        backgroundColor: entries.length
          ? CHART_COLORS.slice(0, entries.length)
          : [dark ? '#34333a' : '#ecebf0'],
        borderWidth: 0,
        hoverOffset: 3,
      },
    ],
  }
  const options = {
    responsive: false,
    maintainAspectRatio: false,
    cutout: '78%',
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: entries.length > 0,
        callbacks: {
          label: (context: { label: string; raw: unknown }) =>
            ` ${context.label} : ${formatCurrency(Number(context.raw), currency)}`,
        },
      },
    },
  }

  return (
    <div className="donut-wrap">
      <Doughnut
        className="donut"
        width={142}
        height={142}
        data={data}
        options={options}
        aria-label={`Répartition de ${formatCurrency(total, currency)} de dépenses par catégorie`}
        role="img"
      />
      <div className="donut-center">
        <strong>{new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(total)}</strong>
        <span>CE MOIS</span>
      </div>
    </div>
  )
}

export function CategoryLegend({
  transactions,
  currency,
}: {
  transactions: Transaction[]
  currency: CurrencyCode
}) {
  const entries = getExpenseGroups(transactions)
  if (!entries.length) return <p className="legend-empty">Vos dépenses apparaîtront ici.</p>
  return (
    <>
      {entries.map(([category, amount], index) => (
        <div className="legend-row" key={category}>
          <span>
            <i style={{ backgroundColor: CHART_COLORS[index] }} />
            {category}
          </span>
          <strong>{formatCurrency(amount, currency)}</strong>
        </div>
      ))}
    </>
  )
}

export function BalanceChart({
  transactions,
  initialBalanceTotal,
  dark,
  currency,
}: {
  transactions: Transaction[]
  initialBalanceTotal: number
  dark: boolean
  currency: CurrencyCode
}) {
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date()
    date.setDate(1)
    date.setMonth(date.getMonth() - 5 + index)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const value =
      initialBalanceTotal +
      transactions
        .filter((item) => item.date.slice(0, 7) <= key)
        .reduce((sum, item) => sum + (item.type === 'income' ? item.amount : -item.amount), 0)
    return {
      label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(date).replace('.', ''),
      value,
    }
  })

  const color = dark ? '#a78af2' : '#8057e8'
  const data = {
    labels: months.map((item) => item.label),
    datasets: [
      {
        label: 'Solde net',
        data: months.map((item) => item.value),
        borderColor: color,
        backgroundColor: dark ? 'rgba(167,138,242,.12)' : 'rgba(128,87,232,.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: dark ? '#202025' : '#fff',
        pointBorderWidth: 2,
        borderWidth: 2,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: 'index' as const },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: { raw: unknown }) => ` ${formatCurrency(Number(context.raw), currency)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: dark ? '#aaa7b2' : '#898895', font: { family: 'DM Sans', size: 10 } },
      },
      y: {
        beginAtZero: true,
        grid: { color: dark ? '#34333a' : '#ecebf0', drawTicks: false },
        border: { display: false, dash: [3, 5] },
        ticks: {
          color: dark ? '#aaa7b2' : '#898895',
          padding: 8,
          maxTicksLimit: 4,
          callback: (value: string | number) =>
            `${new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(Number(value))} ${CURRENCY_META[currency].suffix}`,
          font: { family: 'DM Sans', size: 9 },
        },
      },
    },
  }

  return (
    <div className="line-chart">
      <Line data={data} options={options} aria-label="Évolution mensuelle du solde net" role="img" />
    </div>
  )
}
