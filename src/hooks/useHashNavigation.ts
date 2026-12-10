import { useCallback, useEffect, useState } from 'react'

export type AppPage = 'dashboard' | 'transactions' | 'envelopes' | 'recurring' | 'insights' | 'projects' | 'loans'

const VALID_PAGES: ReadonlySet<AppPage> = new Set([
  'dashboard',
  'transactions',
  'envelopes',
  'recurring',
  'insights',
  'projects',
  'loans',
])

function readPageFromHash(): AppPage {
  const raw = window.location.hash.replace(/^#/, '') as AppPage
  return VALID_PAGES.has(raw) ? raw : 'dashboard'
}

/**
 * Synchronizes active page state with URL hash and browser/Android back button.
 */
export function useHashNavigation() {
  const [page, setPageState] = useState<AppPage>(readPageFromHash)

  useEffect(() => {
    const onHashChange = () => {
      setPageState(readPageFromHash())
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const setPage = useCallback((next: AppPage) => {
    setPageState(next)
    const targetHash = `#${next}`
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash
    }
  }, [])

  return [page, setPage] as const
}
