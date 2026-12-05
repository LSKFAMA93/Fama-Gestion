import { Line } from 'react-chartjs-2'
import type { AppData } from '../types/finance'
import { CURRENCY_META, formatCurrency } from '../lib/defaults'
import { forecastBalance30Days } from '../lib/forecast'

interface ForecastPanelProps {
  data: AppData
  dark: boolean
}

export function ForecastPanel({ data, dark }: ForecastPanelProps) {
  const currency = data.profile.currency
  const points = forecastBalance30Days(data)
  const endBalance = points[points.length - 1]?.balance ?? 0
  const minPoint = points.reduce(
    (lowest, current) => (current.balance < lowest.balance ? current : lowest),
    points[0],
  )

  const lineColor = minPoint.balance < 0 ? '#ec806b' : dark ? '#7fd1b0' : '#56a98a'
  const chartData = {
    labels: points.map((p) => p.label),
    datasets: [
      {
        label: 'Solde prévu',
        data: points.map((p) => p.balance),
        borderColor: lineColor,
        backgroundColor: minPoint.balance < 0 ? 'rgba(236, 128, 107, 0.14)' : 'rgba(86, 169, 138, 0.14)',
        fill: true,
        tension: 0.3,
        pointRadius: (ctx: { dataIndex: number }) => (points[ctx.dataIndex]?.events.length ? 4 : 0),
        pointHoverRadius: 5,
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
          label: (ctx: { dataIndex: number; raw: unknown }) => {
            const point = points[ctx.dataIndex]
            const base = ` ${formatCurrency(Number(ctx.raw), currency)}`
            return point?.events.length ? `${base} (${point.events.join(', ')})` : base
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          maxTicksLimit: 6,
          color: dark ? '#aaa7b2' : '#898895',
          font: { family: 'DM Sans', size: 10 },
        },
      },
      y: {
        grid: { color: dark ? '#34333a' : '#ecebf0', drawTicks: false },
        border: { display: false },
        ticks: {
          maxTicksLimit: 4,
          color: dark ? '#aaa7b2' : '#898895',
          callback: (value: string | number) =>
            `${new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(Number(value))} ${CURRENCY_META[currency].suffix}`,
          font: { family: 'DM Sans', size: 9 },
        },
      },
    },
  }

  return (
    <article className="panel forecast-panel">
      <div className="panel-heading">
        <div>
          <h2>Prévision de solde à 30 jours</h2>
          <p>Solde actuel + récurrences − rythme de vos enveloppes</p>
        </div>
        <div className="forecast-summary">
          <span>
            J+30 : <strong>{formatCurrency(endBalance, currency)}</strong>
          </span>
          <span className={minPoint.balance < 0 ? 'forecast-risk' : ''}>
            Point bas : <strong>{formatCurrency(minPoint.balance, currency)}</strong> ({minPoint.label})
          </span>
        </div>
      </div>
      <div className="line-chart">
        <Line data={chartData} options={options} aria-label="Prévision de solde sur 30 jours" role="img" />
      </div>
    </article>
  )
}
