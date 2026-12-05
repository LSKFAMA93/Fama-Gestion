import type { AppData } from '../types/finance'
import { formatCurrency } from './defaults'
import { computeEnvelopeStatuses, forecastBalance30Days } from './forecast'
import { getUpcomingRecurringItems } from './recurring'

export interface LocalAlert {
  id: string
  severity: 'warning' | 'danger' | 'info'
  title: string
  detail: string
}

export function computeLocalAlerts(
  data: AppData,
  month: string,
  referenceDate = new Date(),
): LocalAlert[] {
  const alerts: LocalAlert[] = []
  const settings = data.alertSettings
  const currency = data.profile.currency

  const envelopeStatuses = computeEnvelopeStatuses(data.envelopes, data.transactions, month)
  for (const status of envelopeStatuses) {
    if (status.percent >= settings.envelopeThresholdPercent) {
      alerts.push({
        id: `env-${status.envelope.id}`,
        severity: status.percent >= 100 ? 'danger' : 'warning',
        title: `Enveloppe ${status.envelope.category} à ${status.percent} %`,
        detail:
          status.remaining >= 0
            ? `Il reste ${formatCurrency(status.remaining, currency)} sur ${formatCurrency(status.envelope.monthlyLimit, currency)}.`
            : `Dépassement de ${formatCurrency(Math.abs(status.remaining), currency)}.`,
      })
    }
  }

  const forecast = forecastBalance30Days(data, referenceDate)
  const negativePoint = forecast.find(
    (point) => point.dayOffset <= settings.negativeBalanceAlertDays && point.balance < 0,
  )
  if (negativePoint) {
    alerts.push({
      id: 'forecast-negative',
      severity: 'danger',
      title: `Solde prévu négatif dans ${negativePoint.dayOffset} jour${negativePoint.dayOffset > 1 ? 's' : ''}`,
      detail: `Prévision de ${formatCurrency(negativePoint.balance, currency)} le ${negativePoint.label}.`,
    })
  }

  const upcoming = getUpcomingRecurringItems(
    data.recurring,
    settings.recurringReminderDays,
    referenceDate,
  )
  for (const entry of upcoming) {
    if (entry.item.type === 'income') continue
    alerts.push({
      id: `rec-${entry.item.id}`,
      severity: 'info',
      title: `Charge à venir : ${entry.item.label}`,
      detail:
        entry.daysUntil === 0
          ? `Prévue aujourd’hui (${formatCurrency(entry.item.amount, currency)}).`
          : `Due dans ${entry.daysUntil} jour${entry.daysUntil > 1 ? 's' : ''} (${formatCurrency(entry.item.amount, currency)}).`,
    })
  }

  if (settings.inactivityReminderOptIn && data.transactions.length > 0) {
    const latestDate = data.transactions
      .map((tx) => tx.date)
      .toSorted((a, b) => b.localeCompare(a))[0]
    if (latestDate) {
      const last = new Date(`${latestDate}T12:00:00`)
      const today = new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate(),
        12,
      )
      const diffDays = Math.floor((today.getTime() - last.getTime()) / 86_400_000)
      if (diffDays >= settings.inactivityDays) {
        alerts.push({
          id: 'inactivity-reminder',
          severity: 'info',
          title: `Aucune saisie depuis ${diffDays} jours`,
          detail: 'Pensez à noter vos dernières dépenses pour garder votre prévision à jour.',
        })
      }
    }
  }

  return alerts
}
