import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuickTransactionModal } from '../components/QuickTransactionModal'
import { DEFAULT_CATEGORIES } from '../lib/defaults'

const accounts = [
  { id: 'acc-1', name: 'Espèces', type: 'cash' as const, initialBalance: 0, createdAt: '2026-12-01' },
]

describe('QuickTransactionModal', () => {
  it('focuses numeric amount first and auto-suggests category from merchant', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()

    render(
      <QuickTransactionModal
        currency="XOF"
        accounts={accounts}
        categories={DEFAULT_CATEGORIES}
        rules={[]}
        habits={[]}
        defaultAccountId="acc-1"
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )

    const amountInput = screen.getByLabelText(/Montant/i)
    expect(amountInput).toHaveFocus()
    expect(amountInput).toHaveAttribute('inputmode', 'numeric')

    await user.type(amountInput, '4500')
    await user.type(screen.getByLabelText(/Libellé/i), 'Carrefour')
    expect(screen.getByText(/Suggestion/i)).toHaveTextContent('Courses')

    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0].transaction).toMatchObject({
      amount: 4500,
      label: 'Carrefour',
      category: 'Courses',
      accountId: 'acc-1',
    })
  })

  it('allows creating a category on the fly without leaving the modal', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()

    render(
      <QuickTransactionModal
        currency="XOF"
        accounts={accounts}
        categories={DEFAULT_CATEGORIES}
        rules={[]}
        habits={[]}
        defaultAccountId="acc-1"
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )

    await user.type(screen.getByLabelText(/Montant/i), '10000')
    await user.click(screen.getByRole('button', { name: /＋ Catégorie/i }))
    await user.type(screen.getByPlaceholderText('Nom de la catégorie'), 'Cadeaux')
    await user.click(screen.getByRole('button', { name: 'Créer' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0].newCategory?.name).toBe('Cadeaux')
    expect(onSave.mock.calls[0][0].transaction.category).toBe('Cadeaux')
  })

  it('validates split transaction sum equals total amount', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()

    render(
      <QuickTransactionModal
        currency="XOF"
        accounts={accounts}
        categories={DEFAULT_CATEGORIES}
        rules={[]}
        habits={[]}
        defaultAccountId="acc-1"
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )

    await user.type(screen.getByLabelText(/Montant \(FCFA\)/i), '10000')
    await user.click(screen.getByRole('button', { name: /Ventiler sur plusieurs catégories/i }))
    await user.type(screen.getByLabelText('Montant part 1'), '6000')
    await user.type(screen.getByLabelText('Montant part 2'), '3000')
    await user.click(screen.getByRole('button', { name: 'Valider' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/doit égaler/i)
    expect(onSave).not.toHaveBeenCalled()
  })
})
