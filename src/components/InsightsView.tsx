import { useState } from 'react'
import type { AppData } from '../types/finance'
import { formatCurrency } from '../lib/defaults'
import {
  buildMonthlyReportHtml,
  computeDebtCountdown,
  computeGoalMilestones,
  computeLoggingStreak,
  computeMonthlyRecap,
  exportMonthlyReportCsv,
  simulatePurchaseDecision,
} from '../lib/insights'

interface InsightsViewProps {
  data: AppData
  month: string
}

export function InsightsView({ data, month }: InsightsViewProps) {
  const currency = data.profile.currency
  const expenseCategories = data.categories.filter((c) => c.type === 'expense')

  const [simAmount, setSimAmount] = useState('')
  const [simCategory, setSimCategory] = useState(expenseCategories[0]?.name ?? 'Courses')

  const streak = computeLoggingStreak(data.transactions)
  const debtCountdown = computeDebtCountdown(data.loans)
  const recap = computeMonthlyRecap(data, month)

  const numericSimAmount = Number(simAmount)
  const simulation =
    Number.isFinite(numericSimAmount) && numericSimAmount > 0
      ? simulatePurchaseDecision(data, numericSimAmount, simCategory, month)
      : null

  function handleExportCsv() {
    const csv = exportMonthlyReportCsv(data, month)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `fama-bilan-${month}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function handleExportPdf() {
    const html = buildMonthlyReportHtml(data, month)
    const win = window.open('', '_blank', 'noopener,noreferrer')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  return (
    <section className="insights-section">
      <div className="victories-grid" aria-label="Victoires et progression réelle">
        <article className="panel victory-card">
          <span className="victory-label">Série de saisie</span>
          <strong>
            {streak} jour{streak > 1 ? 's' : ''}
          </strong>
          <small>
            {streak >= 7
              ? 'Régularité remarquable !'
              : streak > 0
                ? 'Continuez votre suivi quotidien.'
                : 'Enregistrez une opération aujourd’hui.'}
          </small>
        </article>

        <article className="panel victory-card">
          <span className="victory-label">Compte à rebours dette</span>
          <strong>
            {debtCountdown.totalRemaining === 0
              ? '0 dette'
              : formatCurrency(debtCountdown.totalRemaining, currency)}
          </strong>
          <small>{debtCountdown.payoffLabel}</small>
        </article>

        <article className="panel victory-card">
          <span className="victory-label">Taux d’épargne ({month})</span>
          <strong>{recap.savingsRate} %</strong>
          <small>{formatCurrency(recap.savings, currency)} mis de côté</small>
        </article>
      </div>

      <article className="panel simulator-panel">
        <div className="panel-heading">
          <div>
            <h2>Puis-je me permettre cette dépense ?</h2>
            <p>Simulation basée sur votre prévision de solde à 30 jours et vos enveloppes.</p>
          </div>
        </div>

        <div className="form-row">
          <label>
            Montant envisagé
            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              placeholder="Ex. 45 000"
              value={simAmount}
              onChange={(e) => setSimAmount(e.target.value)}
            />
          </label>
          <label>
            Catégorie concernée
            <select value={simCategory} onChange={(e) => setSimCategory(e.target.value)}>
              {expenseCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {simulation && (
          <div className={`simulation-result ${simulation.verdict}`} role="status">
            <strong>
              {simulation.verdict === 'yes'
                ? 'Oui, c’est soutenable'
                : simulation.verdict === 'caution'
                  ? 'Possible, avec dépassement d’enveloppe'
                  : 'Non recommandé pour le moment'}
            </strong>
            <p>{simulation.explanation}</p>
          </div>
        )}
      </article>

      <article className="panel recap-panel">
        <div className="panel-heading">
          <div>
            <h2>Récap mensuel intelligent ({month} vs {recap.previousMonth})</h2>
            <p>
              {recap.expenseDeltaPercent === null
                ? 'Comparez vos dépenses dès que le mois précédent est renseigné.'
                : recap.expenseDeltaPercent > 0
                  ? `Dépenses totales en hausse de +${recap.expenseDeltaPercent} % vs mois dernier.`
                  : `Dépenses totales en baisse de ${recap.expenseDeltaPercent} % vs mois dernier.`}
            </p>
          </div>
          <div className="backup-actions">
            <button type="button" className="secondary-button touch-target" onClick={handleExportCsv}>
              Export CSV
            </button>
            <button type="button" className="primary-button touch-target" onClick={handleExportPdf}>
              Export PDF
            </button>
          </div>
        </div>

        {recap.categoryVariances.length > 0 ? (
          <div className="variance-list">
            {recap.categoryVariances.map((v) => (
              <div key={v.category} className="variance-row">
                <div>
                  <strong>{v.category}</strong>
                  <small>
                    {formatCurrency(v.current, currency)} ce mois · {formatCurrency(v.previous, currency)} le mois dernier
                  </small>
                </div>
                <span className={v.deltaAmount > 0 ? 'variance-up' : 'variance-down'}>
                  {v.deltaAmount >= 0 ? '+' : ''}
                  {formatCurrency(v.deltaAmount, currency)}
                  {v.deltaPercent !== null && ` (${v.deltaPercent >= 0 ? '+' : ''}${v.deltaPercent} %)`}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="legend-empty">Aucune dépense enregistrée sur ces deux mois.</p>
        )}
      </article>

      {data.goals.length > 0 && (
        <article className="panel">
          <div className="panel-heading">
            <div>
              <h2>Paliers d’épargne</h2>
              <p>Chaque palier franchi rapproche vos projets de la réalité.</p>
            </div>
          </div>
          <div className="milestones-list">
            {data.goals.map((goal) => {
              const { percent, reachedMilestones, nextMilestone } = computeGoalMilestones(goal)
              return (
                <div key={goal.id} className="milestone-row">
                  <div>
                    <strong>{goal.name}</strong>
                    <small>
                      {percent} % atteint
                      {nextMilestone ? ` · Prochain palier : ${nextMilestone} %` : ' · Objectif accompli !'}
                    </small>
                  </div>
                  <div className="milestone-pills">
                    {[25, 50, 75, 100].map((m) => (
                      <span
                        key={m}
                        className={reachedMilestones.includes(m) ? 'milestone-pill reached' : 'milestone-pill'}
                      >
                        {m} %
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </article>
      )}
    </section>
  )
}
