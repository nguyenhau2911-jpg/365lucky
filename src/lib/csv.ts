import { formatUnits } from 'viem'
import type { FreeEntry } from '@/lib/freeStats'
import type { TransferRecord } from '@/lib/transfers'

export type Cell = string | number | bigint | null | undefined

/**
 * One CSV cell. Text that a spreadsheet could read as a formula (starts with = + - @ or a tab/return)
 * gets a leading apostrophe, so a note someone typed can never run as a formula. Numbers are left as they are.
 */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return ''
  let text = typeof value === 'string' ? value : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Rows to a CSV text with a byte-order mark, so Excel opens Vietnamese text correctly. */
export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return `\ufeff${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}

export const usdcDecimal = (raw: bigint): string => formatUnits(raw, 6)

/** Whole VND for a raw USDC amount, rounded down. */
export const vndOfRaw = (raw: bigint, rate: bigint): string => ((raw * rate) / 1_000_000n).toString()

const iso = (ms: number) => new Date(ms).toISOString()

export interface CsvDraw {
  number: number
  day: bigint
  revealedAt: bigint
  amount: bigint
  paid: boolean
  paidAt: bigint
}

export function savingsCsv(draws: readonly CsvDraw[], rate: bigint): string {
  const rows: Cell[][] = [['draw', 'utc_date', 'number', 'amount_usdc', 'amount_vnd', 'status', 'drawn_at', 'paid_at']]
  draws.forEach((d, i) => {
    rows.push([
      i + 1,
      new Date(Number(d.day) * 86_400_000).toISOString().slice(0, 10),
      d.number,
      usdcDecimal(d.amount),
      vndOfRaw(d.amount, rate),
      d.paid ? 'paid' : 'pending',
      iso(Number(d.revealedAt) * 1000),
      d.paid ? iso(Number(d.paidAt) * 1000) : '',
    ])
  })
  return toCsv(rows)
}

export function freeCsv(entries: readonly FreeEntry[], rate: bigint): string {
  const rows: Cell[][] = [['entry', 'time', 'type', 'amount_usdc', 'amount_vnd', 'note']]
  entries.forEach((e, i) => {
    rows.push([
      i + 1,
      iso(Number(e.timestamp) * 1000),
      e.isWithdrawal ? 'withdrawal' : 'deposit',
      usdcDecimal(e.amount),
      vndOfRaw(e.amount, rate),
      e.note,
    ])
  })
  return toCsv(rows)
}

export function transfersCsv(records: readonly TransferRecord[], rate: bigint): string {
  const rows: Cell[][] = [['time', 'to', 'amount_usdc', 'amount_vnd', 'status', 'note', 'transaction']]
  for (const r of records) {
    const raw = BigInt(r.amount)
    rows.push([iso(r.at), r.to, usdcDecimal(raw), vndOfRaw(raw, rate), r.ok ? 'success' : 'failed', r.note ?? '', r.hash])
  }
  return toCsv(rows)
}
