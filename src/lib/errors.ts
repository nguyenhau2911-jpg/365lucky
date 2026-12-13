import { BaseError, ContractFunctionRevertedError } from 'viem'
import type { MessageKey } from '@/i18n/en'
import type { TFunction } from '@/i18n'

export type ErrorKind = 'rejected' | 'funds' | 'network' | 'reverted' | 'contract' | 'other'

export interface ParsedError {
  /** True when the person simply closed the wallet prompt. */
  cancelled: boolean
  kind: ErrorKind
  /** What went wrong, in plain words. */
  message: string
  /** What to do next. */
  hint?: string
  /** Trying the same thing again can help (false for rule errors such as "already drawn today"). */
  retryable: boolean
  /** For an error the app does not recognise: the wallet's own words, kept short, so the cause can be read and reported. */
  detail?: string
}

/** The wallet's or node's own message for an error, on one line and short. Never includes the transaction data. */
export function errorDetail(error: unknown): string {
  const parts: string[] = []
  if (error instanceof BaseError) {
    parts.push(error.shortMessage)
    const inner = error.walk()
    if (inner instanceof Error && inner.message && inner.message !== error.shortMessage) parts.push(inner.message)
  } else if (error instanceof Error) {
    parts.push(error.message)
  } else {
    parts.push(String(error))
  }
  const one = parts.join(' | ').replace(/\s+/g, ' ').trim()
  return one.length > 320 ? `${one.slice(0, 317)}...` : one
}

const CONTRACT_ERRORS = new Set([
  'AlreadyDrewToday',
  'DepositPending',
  'NoDepositPending',
  'NoCommitment',
  'InvalidSecret',
  'AnchorTooEarly',
  'AnchorTooOld',
  'BlockHashUnavailable',
  'InvalidNextCommitment',
  'ZeroCommitment',
  'InvalidStatus',
  'NoNumbersRemaining',
  // Shared wallets
  'NotMember',
  'ProposalNotPending',
  'ProposalExpired',
  'AlreadyApproved',
  'InsufficientApprovals',
  'InsufficientBalance',
  'NotProposer',
  'InvalidRecipient',
  'InvalidThreshold',
  'InvalidMemberCount',
  'AlreadyMember',
  'MemberNotFound',
  'ReasonTooLong',
  'InvalidName',
  'InvalidGoalAmount',
  'DuplicateMember',
  'VaultNotFound',
  'ProposalNotFound',
  'InvalidAmount',
  'ZeroAddress',
  'NotFound',
  'WrongStatus',
  'NotAdmin',
  'TextTooLong',
  'InvalidFineRange',
  'InvalidRuleCount',
  'RuleNotActive',
  'NotInvited',
  'DuplicateInvitee',
  'InvalidInviteCode',
  'RulesChanged',
  'MinimumDeposit',
  'DebtOutstanding',
  'OpenCases',
  'AdminCannotExit',
  'VoteExpired',
  'AlreadyVoted',
  'NotEligible',
  'SelfReport',
  'NotAccused',
  'TooEarly',
  'InsufficientVotes',
  'StaleProposal',
  'ReportCooldown',
  'RejoinCooldown',
  'InvalidToken',
])

export function parseTxError(error: unknown, t: TFunction): ParsedError {
  const text = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()

  if (text.includes('user rejected') || text.includes('user denied') || text.includes('rejected the request')) {
    return { cancelled: true, kind: 'rejected', message: t('err.rejected'), hint: t('errhint.rejected'), retryable: true }
  }

  if (error instanceof BaseError) {
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName
      if (name && CONTRACT_ERRORS.has(name)) return { cancelled: false, kind: 'contract', message: t(`err.${name}` as MessageKey), retryable: false }
      if (reverted.reason) return { cancelled: false, kind: 'reverted', message: t('err.reason', { reason: reverted.reason }), hint: t('errhint.reverted'), retryable: true }
    }
  }

  // The wallet's own RPC endpoint for the network is overloaded or broken (MetaMask: "RPC endpoint returned too many errors"). The app cannot fix it, but it can say so.
  if (text.includes('too many errors') || text.includes('different rpc endpoint') || text.includes('rpc endpoint returned') || text.includes('-32002') && text.includes('rpc')) {
    return { cancelled: false, kind: 'network', message: t('err.walletRpc'), hint: t('errhint.walletRpc'), retryable: true }
  }
  if (text.includes('insufficient funds') || text.includes('exceeds balance') || text.includes('transfer amount exceeds')) {
    return { cancelled: false, kind: 'funds', message: t('err.funds'), hint: t('errhint.funds'), retryable: true }
  }
  if (text.includes('reverted')) return { cancelled: false, kind: 'reverted', message: t('err.reverted'), hint: t('errhint.reverted'), retryable: true }
  if (text.includes('network') || text.includes('timeout') || text.includes('fetch')) {
    return { cancelled: false, kind: 'network', message: t('err.network'), hint: t('errhint.network'), retryable: true }
  }
  // Unknown to the app: keep what the wallet said, and write it to the browser console too.
  console.error('[transaction error]', error)
  return { cancelled: false, kind: 'other', message: t('err.generic'), hint: t('errhint.other'), retryable: true, detail: errorDetail(error) }
}
