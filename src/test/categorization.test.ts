import { describe, expect, it } from 'vitest'
import { recordHabit, suggestCategory } from '../lib/categorization'
import type { CategorizationRule, HabitEntry } from '../types/finance'

describe('categorization', () => {
  it('suggests built-in categories from French/local keywords', () => {
    expect(suggestCategory('Courses Carrefour', [], [])?.category).toBe('Courses')
    expect(suggestCategory('Trajet Yango', [], [])?.category).toBe('Transport')
    expect(suggestCategory('Facture Senelec', [], [])?.category).toBe('Factures')
  })

  it('prioritizes custom user rules over habits and keywords', () => {
    const rules: CategorizationRule[] = [
      { id: 'r1', keyword: 'Carrefour', category: 'Loisirs', type: 'expense' },
    ]
    const habits: HabitEntry[] = [
      { normalizedLabel: 'carrefour', category: 'Courses', type: 'expense', count: 5, updatedAt: '2026-12-01' },
    ]
    const result = suggestCategory('Carrefour Market', rules, habits)
    expect(result?.category).toBe('Loisirs')
    expect(result?.source).toBe('rule')
  })

  it('learns user habits and suggests them for subsequent entries', () => {
    let habits: HabitEntry[] = []
    habits = recordHabit(habits, 'Boutique Ali', 'Courses', 'expense')
    habits = recordHabit(habits, 'Boutique Ali', 'Courses', 'expense')

    const result = suggestCategory('Boutique Ali', [], habits)
    expect(result?.category).toBe('Courses')
    expect(result?.source).toBe('habit')
  })
})
