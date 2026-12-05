import { useState, type FormEvent } from 'react'
import type { Account, Category, CurrencyCode, RecurringItem, TransactionType } from '../types/finance'
import { formatCurrency } from '../lib/defaults'

interface RecurringViewProps {
  recurring: RecurringItem[]
  categories: Category[]
  accounts: Account[]
  currency: CurrencyCode
  onSaveRecurring: (item: RecurringItem) => Promise<void>
  onToggleRecurring: (id: string) => Promise<void>
  onDeleteRecurring: (id: string) => Promise<void>
}

export function RecurringView({
  recurring,
  categories,
  accounts,
  currency,
  onSaveRecurring,
  onToggleRecurring,
  onDeleteRecurring,
}: RecurringViewProps) {
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<TransactionType>('expense')
  const [category, setCategory] = useState('Logement')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [dayOfMonth, setDayOfMonth] = useState('5')

  const accountMap = new Map(accounts.map((a) => [a.id, a.name]))

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const numericAmount = Number(amount)
    const numericDay = Number(dayOfMonth)
    if (!label.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return

    await onSaveRecurring({
      id: crypto.randomUUID(),
      label: label.trim(),
      amount: numericAmount,
      type,
      category,
      accountId: accountId || accounts[0]?.id || 'acc-principal',
      dayOfMonth: Math.min(31, Math.max(1, numericDay || 1)),
      active: true,
    })

    setLabel('')
    setAmount('')
  }

  return (
    <section className="recurring-section">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Déclarer une charge ou un revenu récurrent</h2>
            <p>Saisissez-le une seule fois : l’application le génère automatiquement chaque mois.</p>
          </div>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-row">
            <label>
              Libellé
              <input
                type="text"
                required
                placeholder="Ex. Loyer, Salaire, Fibre"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <label>
              Montant
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                required
                placeholder="150 000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          </div>

          <div className="form-row">
            <label>
              Type
              <select value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
                <option value="expense">Charge fixe (dépense)</option>
                <option value="income">Revenu fixe</option>
                <option value="savings">Épargne programmée</option>
              </select>
            </label>
            <label>
              Catégorie
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label>
              Compte
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Jour du mois (1-31)
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                required
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
              />
            </label>
          </div>

          <div className="modal-actions">
            <button type="submit" className="primary-button touch-target">
              ＋ Ajouter la récurrence
            </button>
          </div>
        </form>
      </div>

      {recurring.length ? (
        <div className="recurring-list">
          {recurring.map((item) => (
            <article className={`panel recurring-card ${item.active ? '' : 'paused'}`} key={item.id}>
              <div className="recurring-info">
                <strong>{item.label}</strong>
                <small>
                  Le {item.dayOfMonth} de chaque mois · {item.category} · {accountMap.get(item.accountId) ?? 'Principal'}
                </small>
              </div>
              <div className="recurring-right">
                <strong className={`amount-cell ${item.type}`}>
                  {item.type === 'income' ? '+' : '−'}
                  {formatCurrency(item.amount, currency)}
                </strong>
                <div className="entity-actions">
                  <button type="button" onClick={() => onToggleRecurring(item.id)}>
                    {item.active ? 'Mettre en pause' : 'Activer'}
                  </button>
                  <button type="button" className="delete-action" onClick={() => onDeleteRecurring(item.id)}>
                    Supprimer
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel empty-state">
          <span>↻</span>
          <strong>Aucune récurrence déclarée</strong>
          <p>Ajoutez votre loyer, vos abonnements ou votre salaire pour alimenter la prévision sur 30 jours.</p>
        </div>
      )}
    </section>
  )
}
