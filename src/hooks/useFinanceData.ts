import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { loadAppData, saveAppData, wipeAllData } from '../lib/storage'
import { createEmptyAppData } from '../lib/defaults'
import type { AppData } from '../types/finance'

export const FINANCE_QUERY_KEY = ['fama-finance-data'] as const

export function useFinanceData() {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: FINANCE_QUERY_KEY,
    queryFn: loadAppData,
    staleTime: Infinity,
    gcTime: Infinity,
  })

  const mutation = useMutation({
    mutationFn: async (updater: AppData | ((current: AppData) => AppData)) => {
      const current = queryClient.getQueryData<AppData>(FINANCE_QUERY_KEY) ?? createEmptyAppData('XOF')
      const next = typeof updater === 'function' ? updater(current) : updater
      await saveAppData(next)
      return next
    },
    onSuccess: (next) => {
      queryClient.setQueryData(FINANCE_QUERY_KEY, next)
    },
  })

  const resetMutation = useMutation({
    mutationFn: async () => {
      await wipeAllData()
      const fresh = createEmptyAppData('XOF')
      await saveAppData(fresh)
      return fresh
    },
    onSuccess: (fresh) => {
      queryClient.setQueryData(FINANCE_QUERY_KEY, fresh)
    },
  })

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    updateData: mutation.mutateAsync,
    isSaving: mutation.isPending,
    resetAllData: resetMutation.mutateAsync,
  }
}
