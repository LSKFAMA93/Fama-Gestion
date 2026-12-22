import type { Account, CurrencyCode, Transaction } from '../types/finance'
import { formatCurrency } from '../lib/defaults'

interface TransactionTableProps {
  items: Transaction[]
  accounts: Account[]
  currency: CurrencyCode
  onEdit: (item: Transaction) => void
  onRepeat: (item: Transaction) => void
  onDelete: (id: string) => void
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(
    new Date(`${value}T12:00:00`),
  )
}

export function TransactionTable({
  items,
  accounts,
  currency,
  onEdit,
  onRepeat,
  onDelete,
}: TransactionTableProps) {
  const accountMap = new Map(accounts.map((acc) => [acc.id, acc.name]))

  if (!items.length) {
    return (
      <div className="empty-state">
        <span>↔</span>
        <strong>Aucune transaction pour cette période</strong>
        <p>Appuyez sur ＋ pour enregistrer un mouvement en moins de 5 secondes.</p>
      </div>
    )
  }

  return (
    <>
      <div className="transaction-cards" aria-label="Liste des transactions">
        {items.map((item) => (
          <article className="transaction-card" key={item.id}>
            <div className="transaction-card-top">
              <div className="transaction-card-title">
                <span className={`transaction-type-icon ${item.type}`} aria-hidden="true">
                  {item.type === 'income' ? '↙' : item.type === 'savings' ? '✳' : '↗'}
                </span>
                <strong className="transaction-name">{item.label}</strong>
              </div>
              <strong className={`amount-cell ${item.type}`}>
                {item.type === 'income' ? '+' : '−'}
                {formatCurrency(item.amount, currency)}
              </strong>
            </div>
            <div className="transaction-card-meta">
              {item.splits?.length ? (
                <span
                  className="category-tag split"
                  title={item.splits.map((s) => `${s.category}: ${s.amount}`).join(', ')}
                >
                  Split ({item.splits.length})
                </span>
              ) : (
                <span className={`category-tag ${item.category.toLowerCase().replaceAll('é', 'e')}`}>
                  {item.category}
                </span>
              )}
              <span className="date-cell">{accountMap.get(item.accountId) ?? 'Principal'}</span>
              <span className="date-cell">{formatDate(item.date)}</span>
            </div>
            <div className="transaction-card-actions">
              <button
                type="button"
                className="touch-target"
                title="Refaire cette transaction"
                aria-label={`Refaire ${item.label}`}
                onClick={() => onRepeat(item)}
              >
                ↻
              </button>
              <button
                type="button"
                className="touch-target"
                title="Modifier"
                aria-label={`Modifier ${item.label}`}
                onClick={() => onEdit(item)}
              >
                ↗
              </button>
              <button
                type="button"
                className="touch-target"
                title="Supprimer"
                aria-label={`Supprimer ${item.label}`}
                onClick={() => onDelete(item.id)}
              >
                ×
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>TRANSACTION</th>
            <th>CATÉGORIE</th>
            <th>COMPTE</th>
            <th>DATE</th>
            <th className="amount-heading">MONTANT</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <span className={`transaction-type-icon ${item.type}`}>
                  {item.type === 'income' ? '↙' : item.type === 'savings' ? '✳' : '↗'}
                </span>
                <strong className="transaction-name">{item.label}</strong>
              </td>
              <td>
                {item.splits?.length ? (
                  <span className="category-tag split" title={item.splits.map((s) => `${s.category}: ${s.amount}`).join(', ')}>
                    Split ({item.splits.length})
                  </span>
                ) : (
                  <span className={`category-tag ${item.category.toLowerCase().replaceAll('é', 'e')}`}>
                    {item.category}
                  </span>
                )}
              </td>
              <td className="date-cell">{accountMap.get(item.accountId) ?? 'Principal'}</td>
              <td className="date-cell">{formatDate(item.date)}</td>
              <td className={`amount-cell ${item.type}`}>
                {item.type === 'income' ? '+' : '−'}
                {formatCurrency(item.amount, currency)}
              </td>
              <td>
                <div className="row-actions">
                  <button
                    type="button"
                    className="touch-target"
                    title="Refaire cette transaction"
                    aria-label={`Refaire ${item.label}`}
                    onClick={() => onRepeat(item)}
                  >
                    ↻
                  </button>
                  <button
                    type="button"
                    className="touch-target"
                    title="Modifier"
                    aria-label={`Modifier ${item.label}`}
                    onClick={() => onEdit(item)}
                  >
                    ↗
                  </button>
                  <button
                    type="button"
                    className="touch-target"
                    title="Supprimer"
                    aria-label={`Supprimer ${item.label}`}
                    onClick={() => onDelete(item.id)}
                  >
                    ×
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )
}
