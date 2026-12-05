import { useEffect, useRef } from 'react'
import { useAccount, useSwitchChain } from 'wagmi'
import { useI18n } from '@/i18n'
import { toast } from '@/lib/toast'
import { CHAIN_ID } from '@/lib/savings'

/** A warning that stays while your wallet is on another network, with a button to switch. It clears itself once you switch. */
export function useNetworkToast(): void {
  const { isConnected, chainId } = useAccount()
  const { switchChain } = useSwitchChain()
  const { t } = useI18n()
  const latest = useRef({ t, switchChain })
  useEffect(() => {
    latest.current = { t, switchChain }
  })

  const wrong = isConnected && chainId !== CHAIN_ID
  useEffect(() => {
    if (!wrong) {
      toast.dismiss('network')
      return
    }
    const { t: tr, switchChain: doSwitch } = latest.current
    toast.show({
      id: 'network',
      tone: 'warning',
      title: tr('fn.net.title'),
      body: tr('fn.net.body'),
      actions: [{ label: tr('fn.net.switch'), onClick: () => doSwitch({ chainId: CHAIN_ID }) }],
    })
  }, [wrong])
}
