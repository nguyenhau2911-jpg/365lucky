// Design lab for the group fund's deposit history. It draws the real card with made-up deposits, so the states a test
// wallet is not in (waiting, failed, many deposits, long amounts, a stranger paying) can be looked at without signing anything.
// It is NOT part of the app: it lives under docs/ and is only served by the dev server.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { arcTestnet, mainnet } from 'viem/chains'
import { createConfig, http, WagmiProvider } from 'wagmi'
import { connect } from 'wagmi/actions'
import { mock } from 'wagmi/connectors'
import { GroupDepositHistory } from '@/components/GroupDepositHistory'
import { ThemedConnectKit } from '@/components/ThemedConnectKit'
import type { GroupEvents } from '@/hooks/useGroupEvents'
import { I18nProvider } from '@/i18n'
import { attemptsKey, type DepositAttempt } from '@/lib/groupDeposits'
import '@/index.css'

const ME = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const OTHERS = ['0x1111111111111111111111111111111111111111', '0x22222222222222222222222222222222222222ab', '0x3333333333333333333333333333333333333cd3']
const q = new URLSearchParams(location.search)
const state = q.get('state') ?? 'mixed'
const width = Number(q.get('width') ?? 1054)
const hash = (n: number) => `0x${(n * 7919 + 1234567).toString(16).padStart(64, 'a')}` as `0x${string}`

const now = Math.floor(Date.now() / 1000)
const amounts = ['10000000', '2500000', '19230769', '1000000', '5000000', '123456789', '750000', '3000000', '12692308', '40000000', '500000', '8000000', '6500000']
const events = Array.from({ length: state === 'few' ? 2 : state === 'none' || state === 'loading' ? 0 : 13 }, (_, i) => ({
  type: 'Deposited',
  fundId: 1,
  args: { member: i % 4 === 0 ? ME : OTHERS[i % 3], received: amounts[i % amounts.length], depositBalance: '0' },
  block: 1000 - i,
  logIndex: 0,
  ts: now - i * 86_400 - (i % 5) * 3_700,
  tx: hash(i + 1),
}))

const attempts: DepositAttempt[] =
  state === 'mixed' || state === 'few'
    ? [
        { fundId: 1, hash: hash(901), member: ME, amount: '5000000', at: Date.now() - 4_000, status: 'pending' },
        { fundId: 1, hash: hash(902), member: ME, amount: '2000000', at: Date.now() - 3_600_000, status: 'failed' },
      ]
    : []
localStorage.setItem(attemptsKey(ME), JSON.stringify(attempts))

function Providers({ children }: { children: ReactNode }) {
  const config = createConfig({ chains: [arcTestnet, mainnet], connectors: [mock({ accounts: [ME] })], transports: { [arcTestnet.id]: http(), [mainnet.id]: http() } })
  void connect(config, { connector: config.connectors[0] })
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={new QueryClient()}>
        <ThemedConnectKit>
          <I18nProvider>{children}</I18nProvider>
        </ThemedConnectKit>
      </QueryClientProvider>
    </WagmiProvider>
  )
}

createRoot(document.getElementById('lab')!).render(
  <StrictMode>
    <Providers>
      <div id="lab-row" className="page-container" style={{ width }}>
        <div className="sw-grid">
          <GroupDepositHistory fundId={1} me={ME} events={{ events, scanning: state === 'loading', error: null, progress: null, refresh: async () => {} } as unknown as GroupEvents} />
        </div>
      </div>
    </Providers>
  </StrictMode>,
)
