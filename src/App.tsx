import { AlertTriangle } from 'lucide-react'
import { ConnectKitButton } from 'connectkit'
import { useState, type ReactNode } from 'react'
import { useAccount } from 'wagmi'
import { Accordion } from '@/components/Accordion'
import { Achievements } from '@/components/Achievements'
import { AppShell } from '@/components/AppShell'
import { CardSkeleton } from '@/components/CardSkeleton'
import { DrawCard } from '@/components/DrawCard'
import { FreeSavingsPanel } from '@/components/FreeSavingsPanel'
import { Greeting } from '@/components/Greeting'
import { ProgressChart } from '@/components/ProgressChart'
import { HistoryCard } from '@/components/HistoryCard'
import { NumberBoard } from '@/components/NumberBoard'
import { Onboarding } from '@/components/Onboarding'
import { ProgressCard } from '@/components/ProgressCard'
import { SendPanel } from '@/components/SendPanel'
import { Leaderboard } from '@/components/Leaderboard'
import { Mascot } from '@/components/Mascot'
import { GroupFunds } from '@/components/GroupFunds'
import { SharedWallets } from '@/components/SharedWallets'
import { SettingsPage } from '@/components/SettingsPage'
import type { Page } from '@/components/SideNav'
import { TestnetBanner } from '@/components/TestnetBanner'
import { ToastRegion } from '@/components/ToastRegion'
import { useAchievements } from '@/hooks/useAchievements'
import { useDrawReminder } from '@/hooks/useDrawReminder'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { SIDEBAR_QUERY, useMediaQuery } from '@/hooks/useMediaQuery'
import { useNetworkToast } from '@/hooks/useNetworkToast'
import { useResumeSync } from '@/hooks/useResumeSync'
import { useSavings } from '@/hooks/useSavings'
import { useSavingsTx } from '@/hooks/useSavingsTx'
import { useTxToasts } from '@/hooks/useTxToasts'
import { I18nProvider, useI18n } from '@/i18n'
import { CHAIN_ID, DrawState, PlanStatus, SAVINGS_ADDRESS } from '@/lib/savings'
import '@/lib/wallet-events'

function AppContent() {
  const { t } = useI18n()
  const view = useSavings()
  const { isConnected, chainId } = useAccount()
  const actions = useSavingsTx(view.refetchAll)
  // Every transaction and network problem is shown as a notification at the top of the screen.
  useTxToasts({ tx: actions.tx, scope: 'tx:savings', onRetry: () => void actions.retry() })
  useNetworkToast()
  // Come back to the tab, or switch account or network: refresh in place, never reload.
  useResumeSync(view.refetchAll)
  const { plan, drawState, address } = view
  const achievements = useAchievements({ plan, draws: view.draws, planId: view.planId, user: address })
  const wide = useIsDesktop()
  // From 1024px the navigation is a fixed column on the left; below that it is a drawer behind the menu button.
  const sidebarFits = useMediaQuery(SIDEBAR_QUERY)
  // An invite link (?quy=...) opens the group fund page straight away.
  const [page, setPage] = useState<Page>(() => (new URLSearchParams(window.location.search).has('quy') ? 'group' : 'savings'))
  useDrawReminder({ drawState, nextDayStart: view.nextDayStart, instantDraws: view.instantDraws })

  if (!SAVINGS_ADDRESS) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm" style={{ color: 'var(--danger)' }}>
          {t('app.missingContract')}
        </p>
      </main>
    )
  }

  const showProgress = isConnected && chainId === CHAIN_ID
  // First load of this account: show the shape of each card instead of an empty screen.
  const loadingCards = showProgress && view.isLoading
  // The plan could not be read (the network failed). Without this the cards would say "Not started" and "No history yet", which looks like having no plan.
  const loadFailed = showProgress && !view.isLoading && view.isError && view.plan === undefined
  const todayIndex = view.nextDayStart > 0 ? view.nextDayStart / 86_400 - 1 : 0
  const planLive = plan !== undefined && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)

  // The mascot only learns about timing: when today's turn ends and whether it is finished. No amounts, notes or addresses.
  const turnOpen = drawState === DrawState.ReadyToDraw || drawState === DrawState.DepositDue || drawState === DrawState.WaitingForBlock || drawState === DrawState.NeedsCommit
  const mascotContext = { dayEndsAt: showProgress && turnOpen && view.nextDayStart > 0 ? view.nextDayStart : null, doneToday: showProgress && drawState === DrawState.DoneToday }

  const drawCard = <DrawCard view={view} actions={actions} hero={showProgress ? <Greeting view={view} todayDay={todayIndex} /> : undefined} />
  const progressCard = (
    <ProgressCard
      plan={plan}
      draws={view.draws}
      remainingSet={view.remainingSet}
      todayDay={todayIndex}
      targetRaw={view.targetRaw}
      vndPerUsdc={view.vndPerUsdc}
      busy={actions.busy}
      onWithdrawAll={(completed) => void actions.withdrawAll(completed)}
    />
  )
  const historyCard = (
    <HistoryCard
      plan={plan}
      draws={view.draws}
      todayDay={todayIndex}
      planId={view.planId}
      user={address}
      cta={!isConnected ? 'connect' : planLive ? 'draw' : 'start'}
      onAction={() => document.getElementById('draw-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
    />
  )
  const boardCard = (
    <Accordion title={t('progress.board')} summary={t('progress.left', { n: view.remainingSet.size })} defaultOpen={wide} titleClassName="!text-xs">
      <NumberBoard plan={plan} draws={view.draws} remainingSet={view.remainingSet} todayIndex={todayIndex} planId={view.planId} user={address} />
    </Accordion>
  )

  const loadErrorCard = (
    <section className="card flex flex-col items-start gap-3 p-5 sm:p-6" role="alert">
      <p className="flex items-start gap-2 text-sm font-semibold">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--danger)' }} aria-hidden /> {t('err.network')}
      </p>
      <button type="button" className="btn-ghost !w-auto px-5" onClick={() => void view.refetchAll()}>
        {t('tx.retry')}
      </button>
    </section>
  )

  const connectPrompt = (
    <section className="card space-y-3 p-6 text-center">
      <h2 className="display text-xl font-bold">{t('draw.connect.title')}</h2>
      <p className="mx-auto max-w-md text-pretty text-sm" style={{ color: 'var(--muted)' }}>
        {t('draw.connect.body')}
      </p>
      <div className="flex justify-center">
        <ConnectKitButton />
      </div>
    </section>
  )

  const pages: Record<Page, ReactNode> = {
    savings: (
      // The first row fits itself to the room the content area really has; the rows below stay one column (capped) until the window is 1280px wide.
      <div className="w-full space-y-5">
        {/* The first card holds the greeting, today's state and the main action. */}
        {/* From 1280px the two cards sit side by side, 7 columns for the draw card and 5 for the progress card, and share one height. */}
        <div className="page-grid-fit">
          <div className="fit-7 [&>section]:h-full">{drawCard}</div>
          <div className="fit-5 [&>section]:h-full">{loadingCards ? <CardSkeleton rows={4} tall /> : loadFailed ? loadErrorCard : progressCard}</div>
        </div>
        {showProgress && !loadFailed && (
          // The chart (7 columns) and the badges (5) sit side by side like the rows above and below, and share one height.
          // Folded on a phone and a tablet; open by default when there is room.
          <div className="page-grid-fit">
            <div className="fit-7 [&>section]:h-full">
              <Accordion title={t('chart.title')} defaultOpen={wide} titleClassName="!text-xs" fill>
                <ProgressChart plan={plan} draws={view.draws} todayDay={todayIndex} />
              </Accordion>
            </div>
            <div className="fit-5 [&>section]:h-full">
              <Accordion
                title={t('ach.title')}
                summary={t('ach.summary', { n: achievements.list.filter((a) => a.unlocked).length, total: achievements.list.length })}
                defaultOpen={wide}
                titleClassName="!text-xs"
              >
                <Achievements list={achievements.list} onShare={(id) => void achievements.share(id)} />
              </Accordion>
            </div>
          </div>
        )}
        {showProgress && !loadFailed && (
          // The number board (7 columns) and the history (5) sit side by side once the content area is wide enough, and share one height.
          <div className="page-grid-fit">
            {/* On a phone the history comes first and the big number board folds away below it. */}
            {wide ? <div className="fit-7 [&>section]:h-full">{boardCard}</div> : null}
            <div className="fit-5 history-fill">{loadingCards ? <CardSkeleton rows={5} /> : loadFailed ? null : historyCard}</div>
            {wide ? null : <div className="fit-7 [&>section]:h-full">{boardCard}</div>}
          </div>
        )}
      </div>
    ),
    free: showProgress ? (
      <FreeSavingsPanel />
    ) : (
      connectPrompt
    ),
    send: showProgress ? <SendPanel balance={view.balance} onTransferred={view.refetchAll} /> : connectPrompt,
    shared: <SharedWallets connected={showProgress} connectPrompt={connectPrompt} />,
    group: <GroupFunds connected={showProgress} connectPrompt={connectPrompt} />,
    rank: <Leaderboard onGoDraw={() => setPage('savings')} />,
    settings: (
      <SettingsPage
        balance={view.balance}
        busy={actions.busy}
        instantDraws={view.instantDraws}
        onToggleInstant={(next: boolean) => void actions.setInstantDraws(next)}
        tx={actions.tx}
      />
    ),
  }

  return (
    <>
      <TestnetBanner />
      <ToastRegion />
      <Onboarding />
      <AppShell page={page} onNavigate={setPage} balance={view.balance} phone={!sidebarFits} updating={view.isFetching}>
        <Mascot context={mascotContext} />
        {pages[page]}
      </AppShell>
    </>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  )
}
