import { CheckCircle2, ThumbsDown, ThumbsUp, TimerOff } from 'lucide-react'
import { FriendlyTime } from '@/components/FriendlyTime'
import { useNow } from '@/hooks/useNow'
import { useI18n } from '@/i18n'

export interface BallotData {
  deadline: bigint | number
  yes: number
  no: number
  needed: number
  eligible: number
}

interface Props {
  ballot: BallotData
  /** True while the item is still open for votes. */
  open: boolean
  canVote: boolean
  voted: boolean
  busy: boolean
  onYes: () => void
  onNo: () => void
  /** Shown when the deadline has passed and the item is still open. */
  onClose?: () => void
  /** Hide the vote buttons, for example when the item is already settled. */
  hideButtons?: boolean
  stale?: boolean
}

/** Vote counts, deadline and the two vote buttons shared by rule changes, violations and spending. */
export function GroupBallot({ ballot, open, canVote, voted, busy, onYes, onNo, onClose, hideButtons, stale }: Props) {
  const { t } = useI18n()
  const now = useNow(30)
  const deadlineMs = Number(ballot.deadline) * 1000
  const expired = open && deadlineMs <= now
  // One block per eligible voter: green for each yes, red for each no. The gold ring marks the block that makes a majority.
  const blocks = Math.max(0, Math.min(ballot.eligible, 40))
  return (
    <div className="mt-3 space-y-2.5">
      <div className="gf-seg" role="img" aria-label={t('gf.v.counts', { yes: ballot.yes, no: ballot.no, needed: ballot.needed, eligible: ballot.eligible })}>
        {Array.from({ length: blocks }, (_, i) => (
          <span key={i} data-v={i < ballot.yes ? 'yes' : i >= ballot.yes && i < ballot.yes + ballot.no ? 'no' : undefined} data-need={i === ballot.needed - 1 ? '1' : undefined} />
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
        <span>{t('gf.v.counts', { yes: ballot.yes, no: ballot.no, needed: ballot.needed, eligible: ballot.eligible })}</span>
        {open && (
          <span>
            {expired ? (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--danger)' }}>
                <TimerOff className="size-3.5" aria-hidden /> {t('gf.v.expired')}
              </span>
            ) : (
              <>
                {t('gf.v.expires')}: <FriendlyTime at={deadlineMs} />
              </>
            )}
          </span>
        )}
      </p>
      {stale && open && (
        <p className="text-xs" style={{ color: 'var(--pending)' }}>
          {t('gf.v.stale')}
        </p>
      )}
      {open && !hideButtons && (
        <div className="flex flex-wrap items-center gap-2">
          {voted ? (
            <span className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--paid)' }}>
              <CheckCircle2 className="size-4" aria-hidden /> {t('gf.v.voted')}
            </span>
          ) : (
            canVote &&
            !expired && (
              <>
                <button type="button" className="btn-primary inline-flex !w-auto items-center gap-1.5 px-5" disabled={busy} onClick={onYes}>
                  <ThumbsUp className="size-4" aria-hidden /> {t('gf.v.yes')}
                </button>
                <button type="button" className="btn-ghost inline-flex items-center gap-1.5" disabled={busy} onClick={onNo}>
                  <ThumbsDown className="size-4" aria-hidden /> {t('gf.v.no')}
                </button>
              </>
            )
          )}
          {(expired || stale) && onClose && (
            <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>
              {t('gf.v.close')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
