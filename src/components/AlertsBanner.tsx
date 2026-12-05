import type { LocalAlert } from '../lib/alerts'

interface AlertsBannerProps {
  alerts: LocalAlert[]
  onOpenSettings: () => void
}

export function AlertsBanner({ alerts, onOpenSettings }: AlertsBannerProps) {
  if (alerts.length === 0) return null

  return (
    <section className="alerts-strip" aria-label="Alertes locales">
      {alerts.map((alert) => (
        <article key={alert.id} className={`alert-card ${alert.severity}`}>
          <div>
            <strong>{alert.title}</strong>
            <p>{alert.detail}</p>
          </div>
          <button
            type="button"
            className="text-button touch-target"
            onClick={onOpenSettings}
            aria-label="Configurer les alertes"
          >
            Régler
          </button>
        </article>
      ))}
    </section>
  )
}
