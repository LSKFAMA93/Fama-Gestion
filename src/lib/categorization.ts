import type { CategorizationRule, HabitEntry, TransactionType } from '../types/finance'

interface KeywordSuggestion {
  category: string
  type: TransactionType
}

const KEYWORD_MAP: Array<[string, KeywordSuggestion]> = [
  ['carrefour', { category: 'Courses', type: 'expense' }],
  ['auchan', { category: 'Courses', type: 'expense' }],
  ['casino', { category: 'Courses', type: 'expense' }],
  ['supermarche', { category: 'Courses', type: 'expense' }],
  ['marche', { category: 'Courses', type: 'expense' }],
  ['boulangerie', { category: 'Courses', type: 'expense' }],
  ['alimentation', { category: 'Courses', type: 'expense' }],
  ['courses', { category: 'Courses', type: 'expense' }],
  ['yango', { category: 'Transport', type: 'expense' }],
  ['uber', { category: 'Transport', type: 'expense' }],
  ['taxi', { category: 'Transport', type: 'expense' }],
  ['essence', { category: 'Transport', type: 'expense' }],
  ['carburant', { category: 'Transport', type: 'expense' }],
  ['transport', { category: 'Transport', type: 'expense' }],
  ['bus', { category: 'Transport', type: 'expense' }],
  ['senelec', { category: 'Factures', type: 'expense' }],
  ['cie', { category: 'Factures', type: 'expense' }],
  ['electricite', { category: 'Factures', type: 'expense' }],
  ['eau', { category: 'Factures', type: 'expense' }],
  ['internet', { category: 'Factures', type: 'expense' }],
  ['fibre', { category: 'Factures', type: 'expense' }],
  ['telephone', { category: 'Factures', type: 'expense' }],
  ['canal', { category: 'Factures', type: 'expense' }],
  ['facture', { category: 'Factures', type: 'expense' }],
  ['loyer', { category: 'Logement', type: 'expense' }],
  ['maison', { category: 'Logement', type: 'expense' }],
  ['appartement', { category: 'Logement', type: 'expense' }],
  ['pharmacie', { category: 'Santé', type: 'expense' }],
  ['hopital', { category: 'Santé', type: 'expense' }],
  ['clinique', { category: 'Santé', type: 'expense' }],
  ['medecin', { category: 'Santé', type: 'expense' }],
  ['restaurant', { category: 'Loisirs', type: 'expense' }],
  ['resto', { category: 'Loisirs', type: 'expense' }],
  ['cinema', { category: 'Loisirs', type: 'expense' }],
  ['cafe', { category: 'Loisirs', type: 'expense' }],
  ['salaire', { category: 'Salaire', type: 'income' }],
  ['prime', { category: 'Salaire', type: 'income' }],
  ['epargne', { category: 'Épargne', type: 'savings' }],
]

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export interface CategorySuggestion {
  category: string
  type?: TransactionType
  source: 'rule' | 'habit' | 'keyword'
}

export function suggestCategory(
  label: string,
  rules: CategorizationRule[],
  habits: HabitEntry[],
): CategorySuggestion | null {
  const normalized = normalizeText(label)
  if (!normalized) return null

  const matchingRules = rules
    .filter((rule) => {
      const kw = normalizeText(rule.keyword)
      return kw.length > 0 && normalized.includes(kw)
    })
    .toSorted((a, b) => b.keyword.length - a.keyword.length)

  if (matchingRules.length > 0) {
    return {
      category: matchingRules[0].category,
      type: matchingRules[0].type,
      source: 'rule',
    }
  }

  const matchingHabits = habits
    .filter((habit) => normalized === habit.normalizedLabel || normalized.includes(habit.normalizedLabel))
    .toSorted((a, b) => b.count - a.count || b.normalizedLabel.length - a.normalizedLabel.length)

  if (matchingHabits.length > 0) {
    return {
      category: matchingHabits[0].category,
      type: matchingHabits[0].type,
      source: 'habit',
    }
  }

  for (const [keyword, suggestion] of KEYWORD_MAP) {
    if (normalized.includes(keyword)) {
      return {
        category: suggestion.category,
        type: suggestion.type,
        source: 'keyword',
      }
    }
  }

  return null
}

export function recordHabit(
  habits: HabitEntry[],
  label: string,
  category: string,
  type: TransactionType,
): HabitEntry[] {
  const normalized = normalizeText(label)
  if (normalized.length < 2) return habits

  const now = new Date().toISOString()
  const existingIndex = habits.findIndex((h) => h.normalizedLabel === normalized)
  if (existingIndex === -1) {
    return [
      { normalizedLabel: normalized, category, type, count: 1, updatedAt: now },
      ...habits,
    ].slice(0, 200)
  }

  const existing = habits[existingIndex]
  const nextCount = existing.category === category ? existing.count + 1 : 1
  const updated: HabitEntry = {
    normalizedLabel: normalized,
    category,
    type,
    count: nextCount,
    updatedAt: now,
  }
  return habits.map((item, idx) => (idx === existingIndex ? updated : item))
}
