import { useCallback, useState } from 'react'
import { FREE_SAVINGS_ADDRESS } from '@/hooks/useFreeSavings'
import { addGoal, goalsKey, loadGoals, removeGoal, saveGoals, updateGoal, type Goal } from '@/lib/freeGoals'

function read(address: string | undefined): Goal[] {
  if (!address || typeof localStorage === 'undefined') return []
  return loadGoals(localStorage, goalsKey(FREE_SAVINGS_ADDRESS, address))
}

/** The savings goals of the connected wallet, kept in this browser. */
export function useFreeGoals(address: string | undefined) {
  // Keyed by address so switching wallets shows that wallet's own goals.
  const [state, setState] = useState<{ address: string | undefined; goals: Goal[] }>(() => ({ address, goals: read(address) }))
  const goals = state.address === address ? state.goals : read(address)

  const commit = useCallback(
    (build: (current: Goal[]) => Goal[]) => {
      if (!address) return
      const next = build(read(address))
      saveGoals(localStorage, goalsKey(FREE_SAVINGS_ADDRESS, address), next)
      setState({ address, goals: next })
    },
    [address],
  )

  const add = useCallback(
    (name: string, targetVnd: number) => {
      const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `g${Math.random().toString(36).slice(2)}`
      commit((current) => addGoal(current, { id, name, targetVnd }))
    },
    [commit],
  )
  const update = useCallback((id: string, name: string, targetVnd: number) => commit((current) => updateGoal(current, id, { name, targetVnd })), [commit])
  const remove = useCallback((id: string) => commit((current) => removeGoal(current, id)), [commit])

  return { goals, add, update, remove }
}
