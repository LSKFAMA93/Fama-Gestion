import type { CurrencyCode, Goal } from '../types/finance'
import { formatCurrency, monthKey } from '../lib/defaults'
import { computeGoalMilestones } from '../lib/insights'

interface GoalListProps {
  goals: Goal[]
  currency: CurrencyCode
  onAdd: (goalId: string) => void
  onEdit: (goal: Goal) => void
  onDelete: (id: string) => void
  expanded?: boolean
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(
    new Date(`${value}T12:00:00`),
  )
}

function formatMonthOffset(months: number): string {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() + months)
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(`${monthKey(date)}-02T12:00:00`),
  )
}

export function GoalList({
  goals,
  currency,
  onAdd,
  onEdit,
  onDelete,
  expanded = false,
}: GoalListProps) {
  if (!goals.length) {
    return (
      <div className="empty-state">
        <span>◎</span>
        <strong>Aucun projet pour le moment</strong>
        <p>Créez un objectif pour commencer à planifier.</p>
      </div>
    )
  }

  return (
    <div className={expanded ? 'goal-list expanded' : 'goal-list'}>
      {goals.map((goal, index) => {
        const { percent: progress, reachedMilestones } = computeGoalMilestones(goal)
        const remaining = Math.max(0, goal.target - goal.saved)
        const monthsLeft = goal.monthly > 0 ? Math.ceil(remaining / goal.monthly) : null
        return (
          <article className={`goal-item goal-${index % 2}`} key={goal.id}>
            <div className="goal-top">
              <span className="goal-icon">{index % 2 ? '⌂' : '✳'}</span>
              <div className="goal-title">
                <strong>{goal.name}</strong>
                <small>Date souhaitée · {formatDate(goal.dueDate)}</small>
              </div>
              <button
                type="button"
                className="icon-button add-fund touch-target"
                onClick={() => onAdd(goal.id)}
                title="Ajouter un fonds"
                aria-label={`Ajouter un fonds pour ${goal.name}`}
              >
                ＋
              </button>
            </div>
            <div className="goal-amounts">
              <strong>
                {formatCurrency(goal.saved, currency)} <small>épargnés</small>
              </strong>
              <span>
                sur {formatCurrency(goal.target, currency)}
                {goal.monthly > 0 && ` · ${formatCurrency(goal.monthly, currency)}/mois`}
              </span>
            </div>
            <div className="progress-track">
              <span style={{ width: `${progress}%` }} />
            </div>
            {reachedMilestones.length > 0 && (
              <div className="milestone-pills">
                {reachedMilestones.map((m) => (
                  <span key={m} className="milestone-pill reached">
                    Palier {m} %
                  </span>
                ))}
              </div>
            )}
            <div className="goal-bottom">
              <span>{progress} % atteint</span>
              <span>
                {remaining === 0
                  ? 'Objectif atteint'
                  : monthsLeft
                    ? `Atteinte estimée · ${formatMonthOffset(monthsLeft)}`
                    : 'Définissez un versement mensuel'}
              </span>
            </div>
            <div className="entity-actions">
              <button type="button" onClick={() => onEdit(goal)}>
                Modifier
              </button>
              <button type="button" className="delete-action" onClick={() => onDelete(goal.id)}>
                Supprimer
              </button>
            </div>
          </article>
        )
      })}
    </div>
  )
}
