import { useEffect, useState, type ReactNode } from 'react'
import { ChevronRight, Plus, Users } from 'lucide-react'
import { copyInviteLink, GroupFundCreate } from '@/components/GroupFundCreate'
import { GroupFundDetail } from '@/components/GroupFundDetail'
import { GroupFundJoin } from '@/components/GroupFundJoin'
import { GROUP_ADDRESS, useGroupEvents } from '@/hooks/useGroupEvents'
import { useGroupFund, useGroupWallet } from '@/hooks/useGroupFund'
import { saveGroupChoice } from '@/hooks/useGroupIdentity'
import { useMoney } from '@/hooks/useMoney'
import { useTxToasts } from '@/hooks/useTxToasts'
import { useI18n } from '@/i18n'
import { FUND_STATUS, parseInviteParams, type InviteParams } from '@/lib/groupFund'
import { saveInviteCode } from '@/lib/groupInvite'
import type { GroupChoice } from '@/lib/groupProfiles'
import { fundTexts } from '@/lib/groupText'
import { MASKED, useHideBalance } from '@/lib/prefs'

type View = { kind: 'list' } | { kind: 'new' } | { kind: 'join'; fundId: number; code?: `0x${string}` } | { kind: 'fund'; id: number }

/** What the address bar says right now: an invite link opens the join screen. */
function initialView(): View {
  const invite: InviteParams | null = parseInviteParams(window.location.search)
  return invite ? { kind: 'join', fundId: invite.fundId, code: invite.code } : { kind: 'list' }
}

function clearInviteParams(): void {
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.has('quy') || url.searchParams.has('ma')) {
      url.searchParams.delete('quy')
      url.searchParams.delete('ma')
      window.history.replaceState(null, '', url.toString())
    }
  } catch {
    /* address bar not available */
  }
}

function FundRow({ id, name, onOpen }: { id: bigint; name: string; onOpen: () => void }) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const { fund, isLoading } = useGroupFund(id)
  if (isLoading || !fund) return <li className="inner h-16 animate-pulse" aria-hidden />
  const total = BigInt(fund.pool) + BigInt(fund.totalDeposits)
  return (
    <li>
      <button type="button" onClick={onOpen} className="inner flex min-h-[72px] w-full items-center justify-between gap-3 p-3 text-left">
        <span className="min-w-0">
          <span className="block truncate font-semibold">{name || `#${id}`}</span>
          <span className="block truncate text-xs" style={{ color: 'var(--muted)' }}>
            {t('gf.card.members', { n: Number(fund.memberCount), max: Number(fund.maxMembers) })}
            {fund.status === FUND_STATUS.Closed ? ` · ${t('gf.closedChip')}` : ''}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right text-sm font-bold tabular-nums">{hidden ? MASKED : money.usdc(total)}</span>
          <ChevronRight className="size-4" style={{ color: 'var(--subtle)' }} aria-hidden />
        </span>
      </button>
    </li>
  )
}

/** The "Quỹ nhóm" page: your funds, create one, join from an invite link, open one. */
export function GroupFunds({ connected, connectPrompt }: { connected: boolean; connectPrompt: ReactNode }) {
  const { t } = useI18n()
  const wallet = useGroupWallet()
  const events = useGroupEvents()
  useTxToasts({ tx: wallet.tx, scope: 'tx:group', onRetry: () => void wallet.retry() })

  const [view, setView] = useState<View>(initialView)
  const [codeFund, setCodeFund] = useState('')
  const [codeText, setCodeText] = useState('')
  // Fund count and invite code when "create" was pressed, to open the new fund once it shows up.
  const [creating, setCreating] = useState<{ before: number; code?: `0x${string}`; choice: GroupChoice } | null>(null)
  const newId = view.kind === 'new' && creating && wallet.fundIds.length > creating.before ? Number(wallet.fundIds[0]) : null

  // The new fund has its number now: keep its invite code and what you chose to show in it.
  useEffect(() => {
    if (newId === null || !creating) return
    if (creating.code) saveInviteCode(newId, creating.code)
    if (wallet.address) saveGroupChoice(wallet.address, newId, creating.choice)
  }, [newId, creating, wallet.address])

  const leaveInvite = () => {
    clearInviteParams()
    setView({ kind: 'list' })
  }

  if (GROUP_ADDRESS === ('' as string)) {
    return (
      <section className="card p-5" role="alert" style={{ color: 'var(--danger)' }}>
        {t('gf.missing')}
      </section>
    )
  }
  if (!connected) return <>{connectPrompt}</>

  if (view.kind === 'new') {
    if (newId !== null) {
      return (
        <section className="card space-y-4 p-5 sm:p-6">
          <h2 className="display text-lg font-bold">{t('gf.c.created')}</h2>
          {creating?.code && (
            <button type="button" className="btn-primary" onClick={() => void copyInviteLink(newId, creating.code as `0x${string}`, t('gf.copied'))}>
              {t('gf.copyLink')}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={() => (setCreating(null), setView({ kind: 'fund', id: newId }))}>
            {t('gf.j.open')}
          </button>
        </section>
      )
    }
    return <GroupFundCreate wallet={wallet} onBack={() => setView({ kind: 'list' })} onCreated={(code, choice) => setCreating({ before: wallet.fundIds.length, code, choice })} />
  }
  if (view.kind === 'join') {
    return <GroupFundJoin fundId={view.fundId} code={view.code} wallet={wallet} events={events} onBack={leaveInvite} onJoined={() => (clearInviteParams(), setView({ kind: 'fund', id: view.fundId }))} />
  }
  if (view.kind === 'fund') {
    return <GroupFundDetail id={view.id} wallet={wallet} events={events} onBack={() => setView({ kind: 'list' })} />
  }

  const openByCode = () => {
    const id = Number(codeFund)
    if (!Number.isInteger(id) || id < 1) return
    const code = /^0x[0-9a-fA-F]{32,128}$/.test(codeText.trim()) ? (codeText.trim() as `0x${string}`) : undefined
    setView({ kind: 'join', fundId: id, code })
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display flex items-center gap-2 text-lg font-bold">
            <Users className="size-5" style={{ color: 'var(--accent)' }} aria-hidden /> {t('gf.title')}
          </h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            {t('gf.intro')}
          </p>
        </div>
        <button type="button" className="btn-primary !w-auto inline-flex items-center gap-1 px-5" onClick={() => setView({ kind: 'new' })}>
          <Plus className="size-4" aria-hidden /> {t('gf.create')}
        </button>
      </div>

      <div className="mt-5">
        {wallet.isLoading ? (
          <ul className="space-y-2" aria-busy="true">
            <li className="inner h-16 animate-pulse" />
            <li className="inner h-16 animate-pulse" />
          </ul>
        ) : wallet.fundIds.length === 0 ? (
          <p className="inner p-4 text-sm" style={{ color: 'var(--muted)' }}>
            {t('gf.empty')}
          </p>
        ) : (
          <>
            <h3 className="label mb-2">{t('gf.mine')}</h3>
            <ul className="space-y-2" role="list">
              {wallet.fundIds.map((id) => (
                <FundRow key={id.toString()} id={id} name={fundTexts(events.events, Number(id)).name} onOpen={() => setView({ kind: 'fund', id: Number(id) })} />
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
        <h3 className="label">{t('gf.joinWithCode')}</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
          <input inputMode="numeric" value={codeFund} onChange={(e) => setCodeFund(e.target.value.replace(/\D/g, '').slice(0, 9))} placeholder={t('gf.codeId')} aria-label={t('gf.codeId')} className="inner min-h-[48px] bg-transparent px-3 outline-none" style={{ color: 'var(--ink)' }} />
          <input value={codeText} onChange={(e) => setCodeText(e.target.value)} placeholder={t('gf.codeCode')} aria-label={t('gf.codeCode')} spellCheck={false} className="inner min-h-[48px] bg-transparent px-3 font-mono text-sm outline-none" style={{ color: 'var(--ink)' }} />
          <button type="button" className="btn-ghost" disabled={!codeFund} onClick={openByCode}>
            {t('gf.codeOpen')}
          </button>
        </div>
      </div>
    </section>
  )
}
