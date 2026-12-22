import { useMemo, useState, type FormEvent } from 'react'
import { isValidIsoDate, roundCurrency } from '../lib/finance'
import type {
  Account,
  AccountType,
  CategorizationRule,
  Category,
  CurrencyCode,
  HabitEntry,
  Transaction,
  TransactionSplit,
  TransactionType,
} from '../types/finance'
import { CURRENCY_META, formatCurrency, todayIso } from '../lib/defaults'
import { suggestCategory } from '../lib/categorization'
import { Modal } from './Modal'

export interface QuickTransactionSubmitPayload {
  transaction: Transaction
  newCategory?: Category
  newAccount?: Account
  newRule?: CategorizationRule
}

interface QuickTransactionModalProps {
  initialTransaction?: Partial<Transaction> | null
  currency: CurrencyCode
  accounts: Account[]
  categories: Category[]
  rules: CategorizationRule[]
  habits: HabitEntry[]
  defaultAccountId?: string
  onClose: () => void
  onSave: (payload: QuickTransactionSubmitPayload) => Promise<void> | void
}

export function QuickTransactionModal({
  initialTransaction,
  currency,
  accounts,
  categories,
  rules,
  habits,
  defaultAccountId,
  onClose,
  onSave,
}: QuickTransactionModalProps) {
  const isEditing = Boolean(initialTransaction?.id)
  const [type, setType] = useState<TransactionType>(initialTransaction?.type ?? 'expense')
  const [amountInput, setAmountInput] = useState(
    initialTransaction?.amount ? String(initialTransaction.amount) : '',
  )
  const [label, setLabel] = useState(initialTransaction?.label ?? '')
  const [category, setCategory] = useState(initialTransaction?.category ?? 'Autre')
  const [manualCategoryTouched, setManualCategoryTouched] = useState(Boolean(initialTransaction?.category))
  const [accountId, setAccountId] = useState(
    initialTransaction?.accountId ?? defaultAccountId ?? accounts[0]?.id ?? '',
  )
  const [date, setDate] = useState(initialTransaction?.date ?? todayIso())

  const [localCategories, setLocalCategories] = useState<Category[]>(categories)
  const [localAccounts, setLocalAccounts] = useState<Account[]>(accounts)
  const [createdCategory, setCreatedCategory] = useState<Category | undefined>()
  const [createdAccount, setCreatedAccount] = useState<Account | undefined>()

  const [showNewCategory, setShowNewCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')

  const [showNewAccount, setShowNewAccount] = useState(false)
  const [newAccountName, setNewAccountName] = useState('')
  const [newAccountType, setNewAccountType] = useState<AccountType>('cash')

  const [isSplitMode, setIsSplitMode] = useState(Boolean(initialTransaction?.splits?.length))
  const [splits, setSplits] = useState<TransactionSplit[]>(
    initialTransaction?.splits?.length
      ? initialTransaction.splits
      : [
          { category: initialTransaction?.category ?? 'Courses', amount: 0 },
          { category: 'Autre', amount: 0 },
        ],
  )
  const [saveAsRule, setSaveAsRule] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const suggestion = useMemo(
    () => suggestCategory(label, rules, habits),
    [label, rules, habits],
  )

  const numericAmount = Number(amountInput)
  const splitSum = splits.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  const splitDelta = (Number.isFinite(numericAmount) ? numericAmount : 0) - splitSum

  function handleLabelChange(value: string) {
    setLabel(value)
    if (!manualCategoryTouched) {
      const next = suggestCategory(value, rules, habits)
      if (next) {
        setCategory(next.category)
        if (next.type) setType(next.type)
      }
    }
  }

  function handleCreateCategory() {
    const trimmed = newCategoryName.trim()
    if (!trimmed) return
    const exists = localCategories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase())
    if (exists) {
      setCategory(exists.name)
      setShowNewCategory(false)
      setNewCategoryName('')
      return
    }
    const created: Category = {
      id: crypto.randomUUID(),
      name: trimmed,
      type,
      color: '#8057e8',
    }
    setLocalCategories((prev) => [...prev, created])
    setCreatedCategory(created)
    setCategory(created.name)
    setManualCategoryTouched(true)
    setShowNewCategory(false)
    setNewCategoryName('')
  }

  function handleCreateAccount() {
    const trimmed = newAccountName.trim()
    if (!trimmed) return
    const created: Account = {
      id: crypto.randomUUID(),
      name: trimmed,
      type: newAccountType,
      initialBalance: 0,
      createdAt: new Date().toISOString(),
    }
    setLocalAccounts((prev) => [...prev, created])
    setCreatedAccount(created)
    setAccountId(created.id)
    setShowNewAccount(false)
    setNewAccountName('')
  }

  function updateSplit(index: number, patch: Partial<TransactionSplit>) {
    setSplits((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)))
  }

  function addSplitRow() {
    setSplits((prev) => [...prev, { category: localCategories[0]?.name ?? 'Autre', amount: Math.max(0, splitDelta) }])
  }

  function removeSplitRow(index: number) {
    if (splits.length <= 2) return
    setSplits((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (isSubmitting) return
    const roundedAmount = roundCurrency(numericAmount, currency)
    if (!Number.isFinite(numericAmount) || roundedAmount <= 0) {
      setError('Entrez un montant supérieur à 0.')
      return
    }
    if (!isValidIsoDate(date)) {
      setError('Entrez une date valide.')
      return
    }
    if (!accountId) {
      setError('Sélectionnez un compte.')
      return
    }
    const trimmedLabel = label.trim() || category
    const roundedSplits = splits
      .map((s) => ({ ...s, amount: roundCurrency(Number(s.amount), currency) }))
      .filter((s) => s.amount > 0)
    if (isSplitMode) {
      if (roundedSplits.length < 2) {
        setError('Un split nécessite au moins 2 lignes avec un montant positif.')
        return
      }
      const roundedSplitSum = roundCurrency(
        roundedSplits.reduce((sum, s) => sum + s.amount, 0),
        currency,
      )
      if (roundedSplitSum !== roundedAmount) {
        setError(`La somme des parts (${formatCurrency(roundedSplitSum, currency)}) doit égaler ${formatCurrency(roundedAmount, currency)}.`)
        return
      }
    }

    setError('')
    const finalCategory = isSplitMode ? roundedSplits[0]?.category ?? category : category
    const transaction: Transaction = {
      id: initialTransaction?.id ?? crypto.randomUUID(),
      label: trimmedLabel,
      category: finalCategory,
      type,
      amount: roundedAmount,
      date,
      accountId: accountId || localAccounts[0]?.id || 'acc-principal',
      splits: isSplitMode ? roundedSplits : undefined,
      createdAt: initialTransaction?.createdAt ?? new Date().toISOString(),
    }

    const newRule: CategorizationRule | undefined =
      saveAsRule && label.trim().length >= 2
        ? {
            id: crypto.randomUUID(),
            keyword: label.trim(),
            category: finalCategory,
            type,
          }
        : undefined

    setIsSubmitting(true)
    try {
      await onSave({
        transaction,
        newCategory: createdCategory,
        newAccount: createdAccount,
        newRule,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal title={isEditing ? 'Modifier la transaction' : 'Saisie express'} onClose={onClose}>
      <form className="modal-form quick-form" onSubmit={handleSubmit}>
        <div className="quick-amount-box">
          <label htmlFor="quick-amount">Montant ({CURRENCY_META[currency].suffix})</label>
          <input
            id="quick-amount"
            name="amount"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            required
            autoFocus
            className="quick-amount-input"
            placeholder="0"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
          />
        </div>

        <div className="type-pills" role="group" aria-label="Type de mouvement">
          {(
            [
              ['expense', 'Dépense'],
              ['income', 'Revenu'],
              ['savings', 'Épargne'],
            ] as const
          ).map(([value, title]) => (
            <button
              key={value}
              type="button"
              className={type === value ? `type-pill active ${value}` : 'type-pill'}
              onClick={() => setType(value)}
            >
              {title}
            </button>
          ))}
        </div>

        <label>
          Libellé / commerçant
          <input
            name="label"
            maxLength={70}
            placeholder="Ex. Carrefour, Yango, Loyer…"
            value={label}
            onChange={(e) => handleLabelChange(e.target.value)}
          />
          {suggestion && (
            <span className="suggestion-hint">
              Suggestion ({suggestion.source === 'rule' ? 'règle' : suggestion.source === 'habit' ? 'habitude' : 'mot-clé'}) :{' '}
              <strong>{suggestion.category}</strong>
            </span>
          )}
        </label>

        {!isSplitMode && (
          <div className="field-with-inline">
            <label>
              Catégorie
              <select
                name="category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value)
                  setManualCategoryTouched(true)
                }}
              >
                {localCategories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary-button touch-target inline-add-btn"
              onClick={() => setShowNewCategory((prev) => !prev)}
            >
              ＋ Catégorie
            </button>
          </div>
        )}

        {showNewCategory && (
          <div className="inline-creator">
            <input
              type="text"
              placeholder="Nom de la catégorie"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
            />
            <button type="button" className="primary-button touch-target" onClick={handleCreateCategory}>
              Créer
            </button>
          </div>
        )}

        <div className="split-toggle-row">
          <button
            type="button"
            className="text-button touch-target"
            onClick={() => setIsSplitMode((prev) => !prev)}
          >
            {isSplitMode ? '← Revenir à une seule catégorie' : '÷ Ventiler sur plusieurs catégories'}
          </button>
        </div>

        {isSplitMode && (
          <div className="split-editor" aria-label="Ventilation par catégorie">
            {splits.map((split, index) => (
              <div key={index} className="split-row">
                <select
                  aria-label={`Catégorie part ${index + 1}`}
                  value={split.category}
                  onChange={(e) => updateSplit(index, { category: e.target.value })}
                >
                  {localCategories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  aria-label={`Montant part ${index + 1}`}
                  value={split.amount || ''}
                  placeholder="Montant"
                  onChange={(e) => updateSplit(index, { amount: Number(e.target.value) || 0 })}
                />
                {splits.length > 2 && (
                  <button
                    type="button"
                    className="icon-button touch-target"
                    onClick={() => removeSplitRow(index)}
                    aria-label="Supprimer cette part"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <div className="split-footer">
              <button type="button" className="text-button touch-target" onClick={addSplitRow}>
                ＋ Ajouter une part
              </button>
              <span className={splitDelta === 0 ? 'split-ok' : 'split-warn'}>
                Reste à répartir : {formatCurrency(splitDelta, currency)}
              </span>
            </div>
          </div>
        )}

        <div className="form-row">
          <div className="field-with-inline">
            <label>
              Compte
              <select name="accountId" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {localAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary-button touch-target inline-add-btn"
              onClick={() => setShowNewAccount((prev) => !prev)}
            >
              ＋ Compte
            </button>
          </div>
          <label>
            Date
            <input name="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        {showNewAccount && (
          <div className="inline-creator">
            <input
              type="text"
              placeholder="Nom du compte"
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
            />
            <select value={newAccountType} onChange={(e) => setNewAccountType(e.target.value as AccountType)}>
              <option value="cash">Espèces</option>
              <option value="mobile_money">Mobile Money</option>
              <option value="card">Carte</option>
              <option value="bank">Banque</option>
            </select>
            <button type="button" className="primary-button touch-target" onClick={handleCreateAccount}>
              Créer
            </button>
          </div>
        )}

        {label.trim().length >= 2 && (
          <label className="checkbox-row">
            <input type="checkbox" checked={saveAsRule} onChange={(e) => setSaveAsRule(e.target.checked)} />
            <span>Toujours classer « {label.trim()} » dans {category}</span>
          </label>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="secondary-button touch-target" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="primary-button touch-target">
            {isEditing ? 'Enregistrer' : 'Valider'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
