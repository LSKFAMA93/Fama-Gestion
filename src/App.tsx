import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useFinanceData } from './hooks/useFinanceData'
import { addMonthToDate, dateOffset, formatCurrency, monthKey, todayIso } from './lib/defaults'
import { recordHabit } from './lib/categorization'
import { computeLocalAlerts } from './lib/alerts'
import { applyDueRecurringItems } from './lib/recurring'
import { AlertsBanner } from './components/AlertsBanner'
import { BalanceChart, CategoryChart, CategoryLegend } from './components/Charts'
import { ForecastPanel } from './components/ForecastPanel'
import { LockScreen } from './components/LockScreen'
import { Modal } from './components/Modal'
import { OnboardingFlow } from './components/OnboardingFlow'
import { QuickTransactionModal, type QuickTransactionSubmitPayload } from './components/QuickTransactionModal'
import { TransactionTable } from './components/TransactionTable'
import type { BudgetEnvelope, Goal, Loan, RecurringItem, Transaction } from './types/finance'
import './App.css'

const GoalList = lazy(() => import('./components/GoalsView').then((m) => ({ default: m.GoalList })))
const LoansView = lazy(() => import('./components/LoansView').then((m) => ({ default: m.LoansView })))
const EnvelopesView = lazy(() => import('./components/EnvelopesView').then((m) => ({ default: m.EnvelopesView })))
const RecurringView = lazy(() => import('./components/RecurringView').then((m) => ({ default: m.RecurringView })))
const InsightsView = lazy(() => import('./components/InsightsView').then((m) => ({ default: m.InsightsView })))
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })))

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function formatMonth(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(`${value}-02T12:00:00`),
  )
}

export function App() {
  const { data, isLoading, updateData, resetAllData } = useFinanceData()
  const [unlocked, setUnlocked] = useState(false)
  const [page, setPage] = useState<'dashboard' | 'transactions' | 'envelopes' | 'recurring' | 'insights' | 'projects' | 'loans'>('dashboard')
  const recurringCheckedRef = useRef(false)
  const [month, setMonth] = useState(monthKey())
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  const [transactionModal, setTransactionModal] = useState<Partial<Transaction> | null>(null)
  const [goalModal, setGoalModal] = useState<Partial<Goal> | null>(null)
  const [fundGoal, setFundGoal] = useState<string | null>(null)
  const [loanModal, setLoanModal] = useState<Partial<Loan> | null>(null)
  const [repaymentLoan, setRepaymentLoan] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState('')

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installHelp, setInstallHelp] = useState(false)
  const [isInstalled, setIsInstalled] = useState(
    () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
  )

  const [filterType, setFilterType] = useState('all')
  const [filterCategory, setFilterCategory] = useState('all')
  const [filterPeriod, setFilterPeriod] = useState('month')
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
        .catch(() => {})
    }
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => {
      setIsInstalled(true)
      setInstallPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!data || !data.profile.onboardingCompleted || recurringCheckedRef.current) return
    const requiresPin = data.profile.pinEnabled || data.profile.biometricEnabled
    if (requiresPin && !unlocked) return

    recurringCheckedRef.current = true
    const { updatedData, generatedCount } = applyDueRecurringItems(data)
    if (generatedCount > 0) {
      updateData(() => updatedData).then(() => {
        setToast(`${generatedCount} opération${generatedCount > 1 ? 's' : ''} récurrente${generatedCount > 1 ? 's' : ''} générée${generatedCount > 1 ? 's' : ''}.`)
      })
    }
  }, [data, unlocked, updateData])

  const monthTransactions = useMemo(
    () => (data?.transactions ?? []).filter((item) => item.date.startsWith(month)),
    [data?.transactions, month],
  )

  const totals = useMemo(
    () =>
      monthTransactions.reduce(
        (result, item) => {
          if (item.type === 'income') result.income += item.amount
          else if (item.type === 'savings') result.savings += item.amount
          else result.expenses += item.amount
          return result
        },
        { income: 0, expenses: 0, savings: 0 },
      ),
    [monthTransactions],
  )

  if (isLoading || !data) {
    return (
      <div className="loading-screen" role="status">
        <p>Déchiffrement de votre espace…</p>
      </div>
    )
  }

  const requiresLock = data.profile.pinEnabled || data.profile.biometricEnabled
  if (requiresLock && !unlocked) {
    return (
      <LockScreen
        firstName={data.profile.firstName}
        biometricEnabled={data.profile.biometricEnabled}
        biometricCredentialId={data.profile.biometricCredentialId}
        onUnlock={() => setUnlocked(true)}
      />
    )
  }

  if (!data.profile.onboardingCompleted) {
    return (
      <OnboardingFlow
        initialData={data}
        onComplete={async (nextData) => {
          await updateData(() => nextData)
          setUnlocked(true)
        }}
      />
    )
  }

  const currency = data.profile.currency
  const alerts = computeLocalAlerts(data, month)
  const initialBalanceTotal = data.accounts.reduce((sum, acc) => sum + acc.initialBalance, 0)
  const balance =
    initialBalanceTotal +
    data.transactions.reduce((total, item) => total + (item.type === 'income' ? item.amount : -item.amount), 0)

  const filteredTransactions = data.transactions
    .filter((item) => item.date.startsWith(filterPeriod === 'year' ? month.slice(0, 4) : month))
    .filter((item) => filterType === 'all' || item.type === filterType)
    .filter(
      (item) =>
        filterCategory === 'all' ||
        item.category === filterCategory ||
        item.splits?.some((s) => s.category === filterCategory),
    )
    .filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date))

  async function handleQuickTransactionSave(payload: QuickTransactionSubmitPayload) {
    const { transaction, newCategory, newAccount, newRule } = payload
    await updateData((current) => {
      const exists = current.transactions.some((item) => item.id === transaction.id)
      const nextTransactions = exists
        ? current.transactions.map((item) => (item.id === transaction.id ? transaction : item))
        : [transaction, ...current.transactions]

      return {
        ...current,
        profile: {
          ...current.profile,
          lastAccountId: transaction.accountId,
        },
        categories: newCategory ? [...current.categories, newCategory] : current.categories,
        accounts: newAccount ? [...current.accounts, newAccount] : current.accounts,
        rules: newRule ? [newRule, ...current.rules] : current.rules,
        habits: recordHabit(current.habits, transaction.label, transaction.category, transaction.type),
        transactions: nextTransactions,
      }
    })
    setTransactionModal(null)
    setToast('Transaction enregistrée.')
  }

  async function handleRepeatTransaction(item: Transaction) {
    const duplicated: Transaction = {
      ...item,
      id: crypto.randomUUID(),
      date: todayIso(),
      createdAt: new Date().toISOString(),
    }
    await updateData((current) => ({
      ...current,
      transactions: [duplicated, ...current.transactions],
    }))
    setToast(`« ${item.label} » refaite aujourd’hui.`)
  }

  async function deleteTransaction(id: string) {
    await updateData((current) => ({
      ...current,
      transactions: current.transactions.filter((item) => item.id !== id),
    }))
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const goal: Goal = {
      id: goalModal?.id ?? crypto.randomUUID(),
      name: String(formData.get('name') ?? '').trim(),
      target: Number(formData.get('target')),
      saved: Number(formData.get('saved')) || 0,
      monthly: Number(formData.get('monthly')) || 0,
      dueDate: String(formData.get('dueDate') ?? ''),
    }
    await updateData((current) => ({
      ...current,
      goals: goalModal?.id
        ? current.goals.map((item) => (item.id === goal.id ? goal : item))
        : [...current.goals, goal],
    }))
    setGoalModal(null)
  }

  async function deleteGoal(id: string) {
    await updateData((current) => ({
      ...current,
      goals: current.goals.filter((item) => item.id !== id),
    }))
  }

  async function saveContribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(new FormData(event.currentTarget).get('amount'))
    if (!Number.isFinite(amount) || amount <= 0 || !fundGoal) return
    await updateData((current) => {
      const goal = current.goals.find((item) => item.id === fundGoal)
      const contribution = Math.min(amount, Math.max(0, (goal?.target ?? 0) - (goal?.saved ?? 0)))
      if (!goal || contribution === 0) return current
      return {
        ...current,
        goals: current.goals.map((item) =>
          item.id === fundGoal ? { ...item, saved: item.saved + contribution } : item,
        ),
        transactions: [
          {
            id: crypto.randomUUID(),
            label: `Versement · ${goal.name}`,
            category: 'Épargne',
            type: 'savings',
            amount: contribution,
            date: dateOffset(0),
            accountId: current.profile.lastAccountId ?? current.accounts[0]?.id ?? 'acc-principal',
            createdAt: new Date().toISOString(),
          },
          ...current.transactions,
        ],
      }
    })
    setFundGoal(null)
  }

  async function saveLoan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const principal = Number(formData.get('principal'))
    const rawRemaining = String(formData.get('remaining') ?? '')
    const loan: Loan = {
      id: loanModal?.id ?? crypto.randomUUID(),
      lender: String(formData.get('lender') ?? '').trim(),
      purpose: String(formData.get('purpose') ?? '').trim(),
      principal,
      remaining:
        rawRemaining === ''
          ? loanModal?.id
            ? (loanModal.remaining ?? principal)
            : principal
          : Math.min(principal, Math.max(0, Number(rawRemaining))),
      monthlyPayment: Number(formData.get('monthlyPayment')),
      nextPaymentDate: String(formData.get('nextPaymentDate') ?? ''),
      dueDate: String(formData.get('dueDate') ?? ''),
    }
    await updateData((current) => {
      const isEditing = Boolean(loanModal?.id)
      return {
        ...current,
        loans: isEditing
          ? current.loans.map((item) => (item.id === loan.id ? loan : item))
          : [loan, ...current.loans],
        transactions: isEditing
          ? current.transactions
          : [
              {
                id: crypto.randomUUID(),
                label: `Emprunt reçu · ${loan.lender}`,
                category: 'Crédits',
                type: 'income',
                amount: loan.principal,
                date: dateOffset(0),
                accountId: current.profile.lastAccountId ?? current.accounts[0]?.id ?? 'acc-principal',
                createdAt: new Date().toISOString(),
              },
              ...current.transactions,
            ],
      }
    })
    setLoanModal(null)
  }

  async function saveLoanRepayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const amount = Number(formData.get('amount'))
    if (!Number.isFinite(amount) || amount <= 0 || !repaymentLoan) return
    await updateData((current) => {
      const loan = current.loans.find((item) => item.id === repaymentLoan)
      const payment = Math.min(amount, loan?.remaining ?? 0)
      if (!loan || payment === 0) return current
      return {
        ...current,
        loans: current.loans.map((item) =>
          item.id === repaymentLoan
            ? {
                ...item,
                remaining: item.remaining - payment,
                nextPaymentDate: addMonthToDate(item.nextPaymentDate),
              }
            : item,
        ),
        transactions: [
          {
            id: crypto.randomUUID(),
            label: `Remboursement · ${loan.lender}`,
            category: 'Crédits',
            type: 'expense',
            amount: payment,
            date: String(formData.get('date') ?? todayIso()),
            accountId: current.profile.lastAccountId ?? current.accounts[0]?.id ?? 'acc-principal',
            createdAt: new Date().toISOString(),
          },
          ...current.transactions,
        ],
      }
    })
    setRepaymentLoan(null)
  }

  async function deleteLoan(id: string) {
    await updateData((current) => ({
      ...current,
      loans: current.loans.filter((item) => item.id !== id),
    }))
  }

  async function saveEnvelope(envelope: BudgetEnvelope) {
    await updateData((current) => {
      const exists = current.envelopes.some((e) => e.id === envelope.id)
      return {
        ...current,
        envelopes: exists
          ? current.envelopes.map((e) => (e.id === envelope.id ? envelope : e))
          : [...current.envelopes, envelope],
      }
    })
    setToast(`Enveloppe ${envelope.category} enregistrée.`)
  }

  async function deleteEnvelope(id: string) {
    await updateData((current) => ({
      ...current,
      envelopes: current.envelopes.filter((e) => e.id !== id),
    }))
  }

  async function saveRecurring(item: RecurringItem) {
    await updateData((current) => ({
      ...current,
      recurring: [item, ...current.recurring],
    }))
    setToast(`Récurrence « ${item.label} » ajoutée.`)
  }

  async function toggleRecurring(id: string) {
    await updateData((current) => ({
      ...current,
      recurring: current.recurring.map((r) => (r.id === id ? { ...r, active: !r.active } : r)),
    }))
  }

  async function deleteRecurring(id: string) {
    await updateData((current) => ({
      ...current,
      recurring: current.recurring.filter((r) => r.id !== id),
    }))
  }

  async function installApp() {
    if (!installPrompt) {
      setInstallHelp(true)
      return
    }
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    setInstallPrompt(null)
    if (choice.outcome === 'accepted') setIsInstalled(true)
  }

  const initials = (data.profile.firstName || 'MP').slice(0, 2).toUpperCase()

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="sidebar">
        <a className="brand" href="#dashboard" onClick={() => setPage('dashboard')}>
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>fama<span className="brand-light">.</span></span>
        </a>
        <div className="side-label">ESPACE PERSONNEL</div>
        <nav className="side-nav" aria-label="Navigation principale">
          <button
            type="button"
            className={page === 'dashboard' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('dashboard')}
          >
            <span className="nav-icon">◫</span>Vue d’ensemble
          </button>
          <button
            type="button"
            className={page === 'transactions' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('transactions')}
          >
            <span className="nav-icon">↔</span>Transactions
          </button>
          <button
            type="button"
            className={page === 'envelopes' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('envelopes')}
          >
            <span className="nav-icon">◧</span>Enveloppes
          </button>
          <button
            type="button"
            className={page === 'recurring' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('recurring')}
          >
            <span className="nav-icon">⟲</span>Récurrences
          </button>
          <button
            type="button"
            className={page === 'insights' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('insights')}
          >
            <span className="nav-icon">✦</span>Analyses & Décisions
          </button>
          <button
            type="button"
            className={page === 'projects' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('projects')}
          >
            <span className="nav-icon">◎</span>Mes projets
          </button>
          <button
            type="button"
            className={page === 'loans' ? 'nav-item active touch-target' : 'nav-item touch-target'}
            onClick={() => setPage('loans')}
          >
            <span className="nav-icon">↻</span>Mes emprunts
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-note">
            <span className="privacy-dot" />Chiffré AES-256
            <br />sur cet appareil
          </div>
          <button
            className="profile touch-target"
            type="button"
            aria-label="Paramètres, sécurité et sauvegardes"
            onClick={() => setSettingsOpen(true)}
          >
            <span className="avatar">{initials}</span>
            <span className="profile-text">
              <strong>{data.profile.firstName || 'Mon espace'}</strong>
              <small>Sécurité & exports</small>
            </span>
            <span className="profile-menu">···</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            {data.profile.firstName || 'Mon espace'} <span>/</span>{' '}
            <strong>
              {page === 'dashboard'
                ? 'Vue d’ensemble'
                : page === 'transactions'
                  ? 'Transactions'
                  : page === 'envelopes'
                    ? 'Enveloppes'
                    : page === 'recurring'
                      ? 'Récurrences'
                      : page === 'insights'
                        ? 'Analyses & Décisions'
                        : page === 'projects'
                        ? 'Mes projets'
                        : 'Mes emprunts'}
            </strong>
          </div>
          <div className="topbar-actions">
            <label className="month-picker">
              <span className="sr-only">Mois affiché</span>
              <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
              <span className="month-label">{formatMonth(month)}</span>
            </label>
            {!isInstalled && (
              <button
                className="install-button touch-target"
                type="button"
                onClick={installApp}
                title="Installer Fama-Gestion"
                aria-label="Installer Fama-Gestion"
              >
                <span aria-hidden="true">↓</span>
                <span className="install-label">Installer</span>
              </button>
            )}
            <button
              className="theme-toggle touch-target"
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Ouvrir les paramètres"
              title="Paramètres & sauvegardes"
            >
              ⚙
            </button>
            <button
              className="theme-toggle touch-target"
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label={theme === 'light' ? 'Activer le thème sombre' : 'Activer le thème clair'}
              title="Changer de thème"
            >
              ◐
            </button>
          </div>
        </header>

        <div className="page-wrap">
          <section className="page-heading">
            <div>
              <p className="eyebrow">{page === 'loans' ? 'SUIVI PERSONNEL DES DETTES' : 'VOTRE SANTÉ FINANCIÈRE'}</p>
              <h1>
                {page === 'dashboard'
                  ? 'Mon budget'
                  : page === 'transactions'
                    ? 'Mes transactions'
                    : page === 'envelopes'
                      ? 'Mes enveloppes'
                      : page === 'recurring'
                        ? 'Charges & revenus fixes'
                        : page === 'insights'
                          ? 'Analyses & décisions'
                          : page === 'projects'
                          ? 'Mes projets'
                          : 'Mes emprunts'}
              </h1>
              <p className="heading-subtitle">
                {page === 'dashboard'
                  ? 'Voici où vous en êtes pour '
                  : page === 'transactions'
                    ? 'Retrouvez et gérez tous vos mouvements.'
                    : page === 'envelopes'
                      ? 'Suivez en temps réel ce qu’il reste dans chaque enveloppe.'
                      : page === 'recurring'
                        ? 'Déclarez vos charges fixes une seule fois.'
                        : page === 'insights'
                          ? 'Simulateur d’achat, récap mensuel et victoires réelles.'
                          : page === 'projects'
                          ? 'Chaque petit pas vous rapproche de vos envies.'
                          : 'Les montants restants et les prochaines échéances.'}
                {page === 'dashboard' && <span className="capitalize">{formatMonth(month)}</span>}
              </p>
            </div>
            {page === 'loans' ? (
              <button type="button" className="primary-button touch-target" onClick={() => setLoanModal({})}>
                <span>＋</span> Déclarer un emprunt
              </button>
            ) : (
              <button
                type="button"
                className="primary-button touch-target"
                onClick={() => setTransactionModal({ type: 'expense', date: todayIso() })}
              >
                <span>＋</span> Saisie express
              </button>
            )}
          </section>

          {(page === 'dashboard' || page === 'transactions') && (
            <section className="kpi-grid" aria-label="Indicateurs clés">
              <article className="kpi-card balance-card">
                <div className="kpi-top">
                  <span>Solde net suivi</span>
                  <span className="kpi-symbol">↗</span>
                </div>
                <strong className="kpi-value">{formatCurrency(balance, currency)}</strong>
                <div className="kpi-foot">
                  <span className="status-dot" />
                  {data.accounts.length} compte{data.accounts.length > 1 ? 's' : ''} suivi{data.accounts.length > 1 ? 's' : ''}
                </div>
              </article>
              <article className="kpi-card">
                <div className="kpi-top">
                  <span>Revenus du mois</span>
                  <span className="kpi-symbol income-symbol">↙</span>
                </div>
                <strong className="kpi-value">{formatCurrency(totals.income, currency)}</strong>
                <div className="kpi-foot">Entrées d’argent</div>
              </article>
              <article className="kpi-card">
                <div className="kpi-top">
                  <span>Dépenses du mois</span>
                  <span className="kpi-symbol expense-symbol">↗</span>
                </div>
                <strong className="kpi-value">{formatCurrency(totals.expenses, currency)}</strong>
                <div className="kpi-foot">Hors épargne</div>
              </article>
              <article className="kpi-card savings-card">
                <div className="kpi-top">
                  <span>Épargne ce mois</span>
                  <span className="kpi-symbol savings-symbol">✳</span>
                </div>
                <strong className="kpi-value">{formatCurrency(totals.savings, currency)}</strong>
                <div className="kpi-foot">
                  {totals.income
                    ? `${Math.round((totals.savings / totals.income) * 100)} % de vos revenus`
                    : 'Aucun revenu ce mois'}
                </div>
              </article>
            </section>
          )}

          {page === 'dashboard' && (
            <>
              <AlertsBanner alerts={alerts} onOpenSettings={() => setSettingsOpen(true)} />
              <ForecastPanel data={data} dark={theme === 'dark'} />
              <section className="chart-grid">
                <article className="panel trend-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Évolution du solde</h2>
                      <p>Vos revenus et dépenses, mois par mois</p>
                    </div>
                    <span className="legend">
                      <i /> Solde net
                    </span>
                  </div>
                  <BalanceChart
                    transactions={data.transactions}
                    initialBalanceTotal={initialBalanceTotal}
                    dark={theme === 'dark'}
                    currency={currency}
                  />
                </article>
                <article className="panel category-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Répartition des dépenses</h2>
                      <p>Par catégorie · {formatMonth(month)}</p>
                    </div>
                  </div>
                  <CategoryChart transactions={monthTransactions} dark={theme === 'dark'} currency={currency} />
                  <div className="category-legend">
                    <CategoryLegend transactions={monthTransactions} currency={currency} />
                  </div>
                </article>
              </section>
              <section className="lower-grid">
                <article className="panel recent-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Activité récente</h2>
                      <p>Vos derniers mouvements</p>
                    </div>
                    <button type="button" className="text-button touch-target" onClick={() => setPage('transactions')}>
                      Tout voir <span>→</span>
                    </button>
                  </div>
                  <TransactionTable
                    items={filteredTransactions.slice(0, 5)}
                    accounts={data.accounts}
                    currency={currency}
                    onEdit={(item) => setTransactionModal(item)}
                    onRepeat={handleRepeatTransaction}
                    onDelete={deleteTransaction}
                  />
                </article>
                <article className="panel goals-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Projets en cours</h2>
                      <p>Les objectifs qui vous tiennent à cœur</p>
                    </div>
                    <button
                      type="button"
                      className="icon-button touch-target"
                      onClick={() => setGoalModal({})}
                      aria-label="Ajouter un objectif"
                      title="Ajouter un objectif"
                    >
                      ＋
                    </button>
                  </div>
                  <Suspense fallback={<p>Chargement…</p>}>
                    <GoalList
                      goals={data.goals.slice(0, 2)}
                      currency={currency}
                      onAdd={setFundGoal}
                      onEdit={(goal) => setGoalModal(goal)}
                      onDelete={deleteGoal}
                    />
                  </Suspense>
                </article>
              </section>
            </>
          )}

          {page === 'transactions' && (
            <section className="panel transactions-panel">
              <div className="panel-heading transaction-tools">
                <div>
                  <h2>Historique</h2>
                  <p>
                    {filteredTransactions.length} mouvement{filteredTransactions.length > 1 ? 's' : ''} en{' '}
                    {filterPeriod === 'year' ? month.slice(0, 4) : formatMonth(month)}
                  </p>
                </div>
                <div className="filters">
                  <label className="search-box">
                    <span>⌕</span>
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher…" />
                  </label>
                  <select
                    aria-label="Filtrer par période"
                    value={filterPeriod}
                    onChange={(event) => setFilterPeriod(event.target.value)}
                  >
                    <option value="month">Ce mois</option>
                    <option value="year">Cette année</option>
                  </select>
                  <select
                    aria-label="Filtrer par type"
                    value={filterType}
                    onChange={(event) => setFilterType(event.target.value)}
                  >
                    <option value="all">Tous les types</option>
                    <option value="income">Revenus</option>
                    <option value="expense">Dépenses</option>
                    <option value="savings">Épargne</option>
                  </select>
                  <select
                    aria-label="Filtrer par catégorie"
                    value={filterCategory}
                    onChange={(event) => setFilterCategory(event.target.value)}
                  >
                    <option value="all">Toutes catégories</option>
                    {data.categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <TransactionTable
                items={filteredTransactions}
                accounts={data.accounts}
                currency={currency}
                onEdit={(item) => setTransactionModal(item)}
                onRepeat={handleRepeatTransaction}
                onDelete={deleteTransaction}
              />
            </section>
          )}

          {page === 'envelopes' && (
            <Suspense fallback={<p>Chargement…</p>}>
              <EnvelopesView
                envelopes={data.envelopes}
                categories={data.categories}
                transactions={data.transactions}
                month={month}
                currency={currency}
                onSaveEnvelope={saveEnvelope}
                onDeleteEnvelope={deleteEnvelope}
              />
            </Suspense>
          )}

          {page === 'recurring' && (
            <Suspense fallback={<p>Chargement…</p>}>
              <RecurringView
                recurring={data.recurring}
                categories={data.categories}
                accounts={data.accounts}
                currency={currency}
                onSaveRecurring={saveRecurring}
                onToggleRecurring={toggleRecurring}
                onDeleteRecurring={deleteRecurring}
              />
            </Suspense>
          )}

          {page === 'insights' && (
            <Suspense fallback={<p>Chargement…</p>}>
              <InsightsView data={data} month={month} />
            </Suspense>
          )}

          {page === 'projects' && (
            <section className="projects-section">
              <div className="projects-intro">
                <span className="project-sparkle">✳</span>
                <div>
                  <h2>Construisez la suite</h2>
                  <p>Un objectif à la fois, à votre rythme.</p>
                </div>
                <button type="button" className="secondary-button touch-target" onClick={() => setGoalModal({})}>
                  ＋ Ajouter un projet
                </button>
              </div>
              <Suspense fallback={<p>Chargement…</p>}>
                <GoalList
                  goals={data.goals}
                  currency={currency}
                  onAdd={setFundGoal}
                  onEdit={(goal) => setGoalModal(goal)}
                  onDelete={deleteGoal}
                  expanded
                />
              </Suspense>
            </section>
          )}

          {page === 'loans' && (
            <Suspense fallback={<p>Chargement…</p>}>
              <LoansView
                loans={data.loans}
                currency={currency}
                onAdd={() => setLoanModal({})}
                onEdit={(loan) => setLoanModal(loan)}
                onDelete={deleteLoan}
                onRepay={setRepaymentLoan}
              />
            </Suspense>
          )}

          <footer className="page-footer">
            <span>Fama-Gestion</span>
            <span>Vos finances, en toute simplicité.</span>
            <span>100 % manuel · Chiffré sur votre appareil</span>
          </footer>
        </div>
      </main>

      <button
        type="button"
        className="fab-add touch-target"
        aria-label="Saisie express d’une transaction"
        title="Nouvelle transaction"
        onClick={() => setTransactionModal({ type: 'expense', date: todayIso() })}
      >
        ＋
      </button>

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {transactionModal && (
        <QuickTransactionModal
          initialTransaction={transactionModal}
          currency={currency}
          accounts={data.accounts}
          categories={data.categories}
          rules={data.rules}
          habits={data.habits}
          defaultAccountId={data.profile.lastAccountId}
          onClose={() => setTransactionModal(null)}
          onSave={handleQuickTransactionSave}
        />
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            data={data}
            onClose={() => setSettingsOpen(false)}
            onUpdate={updateData}
            onResetAll={resetAllData}
          />
        </Suspense>
      )}

      {goalModal && (
        <Modal title={goalModal.id ? 'Modifier le projet' : 'Créer un projet'} onClose={() => setGoalModal(null)}>
          <form className="modal-form" onSubmit={saveGoal}>
            <label>
              Nom du projet
              <input name="name" required maxLength={60} placeholder="Ex. Fonds d’urgence" defaultValue={goalModal.name ?? ''} autoFocus />
            </label>
            <div className="form-row">
              <label>
                Montant cible
                <input name="target" type="number" inputMode="numeric" min="1" step="1" required placeholder="500 000" defaultValue={goalModal.target ?? ''} />
              </label>
              <label>
                Déjà épargné
                <input name="saved" type="number" inputMode="numeric" min="0" step="1" defaultValue={goalModal.saved ?? 0} />
              </label>
            </div>
            <div className="form-row">
              <label>
                Versement mensuel
                <input name="monthly" type="number" inputMode="numeric" min="0" step="1" required placeholder="20 000" defaultValue={goalModal.monthly ?? ''} />
              </label>
              <label>
                Échéance souhaitée
                <input name="dueDate" type="date" required defaultValue={goalModal.dueDate ?? ''} />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="secondary-button touch-target" onClick={() => setGoalModal(null)}>
                Annuler
              </button>
              <button className="primary-button touch-target" type="submit">
                {goalModal.id ? 'Enregistrer' : 'Créer le projet'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {loanModal && (
        <Modal title={loanModal.id ? 'Modifier l’emprunt' : 'Déclarer un emprunt'} onClose={() => setLoanModal(null)}>
          <form className="modal-form" onSubmit={saveLoan}>
            <label>
              Créancier
              <input name="lender" required maxLength={70} placeholder="Ex. Banque, proche" defaultValue={loanModal.lender ?? ''} autoFocus />
            </label>
            <label>
              Objet de l’emprunt
              <input name="purpose" required maxLength={70} placeholder="Ex. Travaux, équipement" defaultValue={loanModal.purpose ?? ''} />
            </label>
            <div className="form-row">
              <label>
                Montant emprunté
                <input name="principal" type="number" inputMode="numeric" min="1" step="1" required placeholder="500 000" defaultValue={loanModal.principal ?? ''} />
              </label>
              <label>
                Capital restant dû
                <input name="remaining" type="number" inputMode="numeric" min="0" step="1" defaultValue={loanModal.id ? loanModal.remaining : ''} placeholder={loanModal.id ? '' : 'Laisser vide si identique'} />
              </label>
            </div>
            <label>
              Mensualité prévue
              <input name="monthlyPayment" type="number" inputMode="numeric" min="1" step="1" required placeholder="50 000" defaultValue={loanModal.monthlyPayment ?? ''} />
            </label>
            <div className="form-row">
              <label>
                Prochaine échéance
                <input name="nextPaymentDate" type="date" required defaultValue={loanModal.nextPaymentDate ?? dateOffset(30)} />
              </label>
              <label>
                Échéance finale prévue
                <input name="dueDate" type="date" required defaultValue={loanModal.dueDate ?? dateOffset(365)} />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="secondary-button touch-target" onClick={() => setLoanModal(null)}>
                Annuler
              </button>
              <button className="primary-button touch-target" type="submit">
                {loanModal.id ? 'Enregistrer' : 'Enregistrer l’emprunt'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {repaymentLoan && (
        <Modal title="Enregistrer un remboursement" onClose={() => setRepaymentLoan(null)}>
          <form className="modal-form" onSubmit={saveLoanRepayment}>
            <p className="loan-payment-context">
              Capital restant :{' '}
              <strong>
                {formatCurrency(data.loans.find((loan) => loan.id === repaymentLoan)?.remaining ?? 0, currency)}
              </strong>
            </p>
            <label>
              Montant remboursé
              <input
                name="amount"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                max={data.loans.find((loan) => loan.id === repaymentLoan)?.remaining}
                required
                placeholder="50 000"
                autoFocus
              />
            </label>
            <label>
              Date du remboursement
              <input name="date" type="date" required defaultValue={dateOffset(0)} />
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button touch-target" onClick={() => setRepaymentLoan(null)}>
                Annuler
              </button>
              <button className="primary-button touch-target" type="submit">
                Confirmer le remboursement
              </button>
            </div>
          </form>
        </Modal>
      )}

      {fundGoal && (
        <Modal
          title={`Ajouter un fonds · ${data.goals.find((goal) => goal.id === fundGoal)?.name ?? ''}`}
          onClose={() => setFundGoal(null)}
        >
          <form className="modal-form" onSubmit={saveContribution}>
            <label>
              Montant à ajouter
              <input name="amount" type="number" inputMode="numeric" min="1" step="1" required placeholder="25 000" autoFocus />
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button touch-target" onClick={() => setFundGoal(null)}>
                Annuler
              </button>
              <button className="primary-button touch-target" type="submit">
                Ajouter au projet
              </button>
            </div>
          </form>
        </Modal>
      )}

      {installHelp && (
        <Modal title="Installer Fama-Gestion" onClose={() => setInstallHelp(false)}>
          <div className="install-guide">
            <section>
              <h3>Android</h3>
              <p>Ouvrez le menu de votre navigateur, puis choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>
            </section>
            <section>
              <h3>iPhone ou iPad</h3>
              <p>Ouvrez cette page dans Safari, touchez « Partager », puis « Sur l’écran d’accueil ».</p>
            </section>
            <p className="install-privacy">Vos données de budget restent enregistrées sur cet appareil.</p>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default App
