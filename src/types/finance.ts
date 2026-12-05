export type TransactionType = 'income' | 'expense' | 'savings'

export type AccountType = 'cash' | 'mobile_money' | 'bank' | 'card' | 'other'

export type CurrencyCode = 'XOF' | 'EUR' | 'USD'

export interface Account {
  id: string
  name: string
  type: AccountType
  initialBalance: number
  createdAt: string
}

export interface Category {
  id: string
  name: string
  type: TransactionType
  color: string
  isDefault?: boolean
}

export interface TransactionSplit {
  category: string
  amount: number
}

export interface Transaction {
  id: string
  label: string
  category: string
  type: TransactionType
  amount: number
  date: string
  accountId: string
  splits?: TransactionSplit[]
  createdAt: string
}

export interface Goal {
  id: string
  name: string
  target: number
  saved: number
  monthly: number
  dueDate: string
}

export interface Loan {
  id: string
  lender: string
  purpose: string
  principal: number
  remaining: number
  monthlyPayment: number
  nextPaymentDate: string
  dueDate: string
}

export interface BudgetEnvelope {
  id: string
  category: string
  monthlyLimit: number
}

export interface RecurringItem {
  id: string
  label: string
  amount: number
  category: string
  type: TransactionType
  accountId: string
  dayOfMonth: number
  active: boolean
  lastGeneratedMonth?: string
}

export interface AlertSettings {
  envelopeThresholdPercent: number
  negativeBalanceAlertDays: number
  recurringReminderDays: number
  inactivityReminderOptIn: boolean
  inactivityDays: number
}

export interface CategorizationRule {
  id: string
  keyword: string
  category: string
  type?: TransactionType
}

export interface HabitEntry {
  normalizedLabel: string
  category: string
  type: TransactionType
  count: number
  updatedAt: string
}

export interface UserProfile {
  firstName: string
  currency: CurrencyCode
  onboardingCompleted: boolean
  lastAccountId?: string
  pinEnabled: boolean
  biometricEnabled: boolean
  biometricCredentialId?: string
}

export interface AppData {
  version: number
  profile: UserProfile
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  goals: Goal[]
  loans: Loan[]
  envelopes: BudgetEnvelope[]
  recurring: RecurringItem[]
  alertSettings: AlertSettings
  rules: CategorizationRule[]
  habits: HabitEntry[]
}
