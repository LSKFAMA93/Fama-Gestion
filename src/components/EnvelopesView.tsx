import { useState, type FormEvent } from 'react'
import type { BudgetEnvelope, Category, CurrencyCode, Transaction } from '../types/finance'
import { formatCurrency } from '../lib/defaults'
import { computeEnvelopeStatuses } from '../lib/forecast'

interface EnvelopesViewProps {
  envelopes: BudgetEnvelope[]
  categories: Category[]
  transactions: Transaction[]
  month: string
  currency: CurrencyCode
  onSaveEnvelope: (envelope: BudgetEnvelope) => Promise<void>
  onDeleteEnvelope: (id: string) => Promise<void>
}

export function EnvelopesView({
  envelopes,
  categories,
  transactions,
  month,
  currency,
  onSaveEnvelope,
  onDeleteEnvelope,
}: EnvelopesViewProps) {
  const expenseCategories = categories.filter((c) => c.type === 'expense')
  const [category, setCategory] = useState(expenseCategories[0]?.name ?? 'Courses')
  const [limit, setLimit] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  const statuses = computeEnvelopeStatuses(envelopes, transactions, month)
  const totalBudget = statuses.reduce((sum, s) => sum + s.envelope.monthlyLimit, 0)
  const totalSpent = statuses.reduce((sum, s) => sum + s.spent, 0)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const amount = Number(limit)
    if (!Number.isFinite(amount) || amount <= 0) return

    const existing = envelopes.find((e) => e.id === editingId || e.category === category)
    await onSaveEnvelope({
      id: existing?.id ?? crypto.randomUUID(),
      category,
      monthlyLimit: amount,
    })
    setLimit('')
    setEditingId(null)
  }

  return (
    <section className="envelopes-section">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Nouvelle enveloppe budgétaire</h2>
            <p>Chaque franc CFA a une mission : fixez un plafond mensuel par catégorie.</p>
          </div>
          <div className="envelope-totals">
            <span>Total alloué : <strong>{formatCurrency(totalBudget, currency)}</strong></span>
            <span>Dépensé : <strong>{formatCurrency(totalSpent, currency)}</strong></span>
          </div>
        </div>

        <form className="inline-creator" onSubmit={handleSubmit}>
          <select
            aria-label="Catégorie de l’enveloppe"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {expenseCategories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            required
            placeholder="Plafond mensuel"
            aria-label="Plafond mensuel"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
          <button type="submit" className="primary-button touch-target">
            {editingId ? 'Mettre à jour' : '＋ Définir l’enveloppe'}
          </button>
        </form>
      </div>

      {statuses.length ? (
        <div className="envelope-grid">
          {statuses.map(({ envelope, spent, remaining, percent }) => {
            const stateClass = percent >= 100 ? 'danger' : percent >= 80 ? 'warning' : 'ok'
            return (
              <article className={`panel envelope-card ${stateClass}`} key={envelope.id}>
                <div className="envelope-card-top">
                  <strong>{envelope.category}</strong>
                  <span className={`envelope-badge ${stateClass}`}>{percent} %</span>
                </div>
                <div className="envelope-amounts">
                  <span>
                    Dépensé : <strong>{formatCurrency(spent, currency)}</strong>
                  </span>
                  <span>
                    Plafond : <strong>{formatCurrency(envelope.monthlyLimit, currency)}</strong>
                  </span>
                </div>
                <div className="progress-track">
                  <span style={{ width: `${Math.min(100, percent)}%` }} />
                </div>
                <div className="envelope-card-foot">
                  <span>
                    {remaining >= 0
                      ? `Reste ${formatCurrency(remaining, currency)}`
                      : `Dépassé de ${formatCurrency(Math.abs(remaining), currency)}`}
                  </span>
                  <div className="entity-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(envelope.id)
                        setCategory(envelope.category)
                        setLimit(String(envelope.monthlyLimit))
                      }}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      className="delete-action"
                      onClick={() => onDeleteEnvelope(envelope.id)}
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="panel empty-state">
          <span>◎</span>
          <strong>Aucune enveloppe définie</strong>
          <p>Créez votre première enveloppe ci-dessus pour suivre votre reste à dépenser en temps réel.</p>
        </div>
      )}
    </section>
  )
}
