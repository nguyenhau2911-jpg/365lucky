import { useCallback, useState } from 'react'
import { loadTransfers, saveTransfers, type TransferRecord } from '@/lib/transfers'

/** Transfers sent from this app, newest first, kept in this browser per wallet address. */
export function useTransferHistory(address: string | undefined) {
  // Re-read when the connected wallet changes: state is keyed by address.
  const [state, setState] = useState<{ address: string | undefined; records: TransferRecord[] }>(() => ({
    address,
    records: loadTransfers(address),
  }))
  const records = state.address === address ? state.records : loadTransfers(address)

  const add = useCallback(
    (record: TransferRecord) => {
      if (!address) return
      const next = [record, ...loadTransfers(address).filter((r) => r.hash !== record.hash)]
      saveTransfers(address, next)
      setState({ address, records: next })
    },
    [address],
  )

  /** Adds, changes or clears (empty text) the note of one transfer. */
  const setNote = useCallback(
    (hash: string, note: string) => {
      if (!address) return
      const text = note.trim()
      const next = loadTransfers(address).map((r) => {
        if (r.hash !== hash) return r
        const { note: _old, ...rest } = r
        return text === '' ? rest : { ...rest, note: text }
      })
      saveTransfers(address, next)
      setState({ address, records: next })
    },
    [address],
  )

  return { records, add, setNote }
}
