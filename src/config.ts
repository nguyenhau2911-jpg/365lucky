/**
 * wagmi configuration
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { mainnet } from 'wagmi/chains'
import { arcTestnet } from 'viem/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, arcTestnet.rpcUrls.default.http[0])

export const config = createConfig({
  chains: [arcTestnet, mainnet], // mainnet needed for ENS resolution
  connectors: [injected()],
  // Reads made at nearly the same moment travel as one multicall, and other calls as one JSON-RPC batch.
  batch: { multicall: { wait: 16, batchSize: 8192 } },
  transports: {
    [arcTestnet.id]: http(undefined, { batch: { wait: 16, batchSize: 50 } }),
    [mainnet.id]: http(undefined, { batch: { wait: 16, batchSize: 20 } }), // ENS resolution uses mainnet
  },
})
