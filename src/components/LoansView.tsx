import type { CurrencyCode, Loan } from '../types/finance'
import { formatCurrency } from '../lib/defaults'

interface LoansViewProps {
  loans: Loan[]
  currency: CurrencyCode
  onAdd: () => void
  onEdit: (loan: Loan) => void
  onDelete: (id: string) => void
  onRepay: (id: string) => void
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(
    new Date(`${value}T12:00:00`),
  )
}

export function LoansView({ loans, currency, onAdd, onEdit, onDelete, onRepay }: LoansViewProps) {
  const activeLoans = loans.filter((loan) => loan.remaining > 0)
  const totalBorrowed = loans.reduce((total, loan) => total + loan.principal, 0)
  const totalRemaining = activeLoans.reduce((total, loan) => total + loan.remaining, 0)
  const monthlyTotal = activeLoans.reduce((total, loan) => total + loan.monthlyPayment, 0)
  const nextDeadline = activeLoans.toSorted((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate))[0]

  return (
    <section className="loans-section">
      <div className="loan-summary-grid">
        <article className="loan-summary-card">
          <span>Capital emprunté</span>
          <strong>{formatCurrency(totalBorrowed, currency)}</strong>
          <small>
            {loans.length} emprunt{loans.length > 1 ? 's' : ''} déclaré{loans.length > 1 ? 's' : ''}
          </small>
        </article>
        <article className="loan-summary-card remaining">
          <span>Reste à rembourser</span>
          <strong>{formatCurrency(totalRemaining, currency)}</strong>
          <small>
            {activeLoans.length} crédit{activeLoans.length > 1 ? 's' : ''} en cours
          </small>
        </article>
        <article className="loan-summary-card">
          <span>Mensualités prévues</span>
          <strong>{formatCurrency(monthlyTotal, currency)}</strong>
          <small>Total mensuel des crédits actifs</small>
        </article>
        <article className="loan-summary-card deadline">
          <span>Prochaine échéance</span>
          <strong>{nextDeadline ? formatDate(nextDeadline.nextPaymentDate) : 'Aucune'}</strong>
          <small>{nextDeadline ? nextDeadline.lender : 'Ajoutez un emprunt pour commencer'}</small>
        </article>
      </div>

      <div className="loan-section-heading">
        <div>
          <h2>Mes crédits personnels</h2>
          <p>Les remboursements sont ajoutés à vos transactions.</p>
        </div>
        <button type="button" className="secondary-button touch-target" onClick={onAdd}>
          ＋ Déclarer un emprunt
        </button>
      </div>

      {loans.length ? (
        <div className="loan-list">
          {loans.map((loan) => {
            const progress =
              loan.principal > 0
                ? Math.min(100, Math.round(((loan.principal - loan.remaining) / loan.principal) * 100))
                : 0
            return (
              <article className="loan-card" key={loan.id}>
                <div className="loan-card-top">
                  <span className="loan-icon">↻</span>
                  <div className="loan-name">
                    <strong>{loan.lender}</strong>
                    <small>{loan.purpose}</small>
                  </div>
                  <span className={loan.remaining > 0 ? 'loan-status active' : 'loan-status paid'}>
                    {loan.remaining > 0 ? 'En cours' : 'Remboursé'}
                  </span>
                </div>
                <div className="loan-balance">
                  <div>
                    <span>Capital restant dû</span>
                    <strong>{formatCurrency(loan.remaining, currency)}</strong>
                  </div>
                  <div>
                    <span>Montant initial</span>
                    <strong>{formatCurrency(loan.principal, currency)}</strong>
                  </div>
                </div>
                <div className="progress-track loan-progress">
                  <span style={{ width: `${progress}%` }} />
                </div>
                <div className="loan-card-meta">
                  <span>{progress} % remboursé</span>
                  <span>{formatCurrency(loan.monthlyPayment, currency)} / mois</span>
                </div>
                <div className="loan-dates">
                  <span>
                    Prochaine échéance{' '}
                    <strong>{loan.remaining > 0 ? formatDate(loan.nextPaymentDate) : 'Terminée'}</strong>
                  </span>
                  <span>
                    Fin prévue <strong>{formatDate(loan.dueDate)}</strong>
                  </span>
                </div>
                {loan.remaining > 0 && (
                  <button
                    type="button"
                    className="loan-pay-button touch-target"
                    onClick={() => onRepay(loan.id)}
                  >
                    ＋ Enregistrer un remboursement
                  </button>
                )}
                <div className="entity-actions">
                  <button type="button" onClick={() => onEdit(loan)}>
                    Modifier
                  </button>
                  <button type="button" className="delete-action" onClick={() => onDelete(loan.id)}>
                    Supprimer
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="panel loan-empty">
          <span className="loan-icon">↻</span>
          <strong>Aucun emprunt déclaré</strong>
          <p>Ajoutez vos crédits personnels pour suivre les sommes restantes et les dates de remboursement.</p>
          <button type="button" className="primary-button touch-target" onClick={onAdd}>
            ＋ Déclarer un emprunt
          </button>
        </div>
      )}

      <p className="loans-disclaimer">
        Suivi personnel uniquement. Les montants et échéances sont renseignés par vos soins ; vérifiez-les auprès de
        votre créancier.
      </p>
    </section>
  )
}
