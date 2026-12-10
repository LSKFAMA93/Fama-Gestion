import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LockScreen } from '../components/LockScreen'
import { setPinCode, wipeAllData } from '../lib/storage'

describe('LockScreen', () => {
  beforeEach(async () => {
    await wipeAllData()
  })

  it('rejects a PIN shorter than 4 digits', async () => {
    const user = userEvent.setup()
    const onUnlock = vi.fn()
    render(<LockScreen firstName="Moussa" biometricEnabled={false} onUnlock={onUnlock} />)

    const input = screen.getByPlaceholderText(/••••/i)
    await user.type(input, '12')
    await user.click(screen.getByRole('button', { name: /déverrouiller/i }))

    expect(screen.getByText(/4 à 6 chiffres/i)).toBeInTheDocument()
    expect(onUnlock).not.toHaveBeenCalled()
  })

  it('unlocks when the configured PIN is entered and rejects wrong PINs', async () => {
    const user = userEvent.setup()
    await setPinCode('2468')
    const onUnlock = vi.fn()
    render(<LockScreen firstName="Moussa" biometricEnabled={false} onUnlock={onUnlock} />)

    const input = screen.getByPlaceholderText(/••••/i)
    await user.type(input, '9999')
    await user.click(screen.getByRole('button', { name: /déverrouiller/i }))

    await waitFor(() => {
      expect(screen.getByText(/code pin incorrect/i)).toBeInTheDocument()
    })
    expect(onUnlock).not.toHaveBeenCalled()

    await user.type(input, '2468')
    await user.click(screen.getByRole('button', { name: /déverrouiller/i }))

    await waitFor(() => {
      expect(onUnlock).toHaveBeenCalledTimes(1)
    })
  })
})
