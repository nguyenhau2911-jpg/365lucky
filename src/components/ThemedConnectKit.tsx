import type { ReactNode } from 'react'
import { ConnectKitProvider } from 'connectkit'
import { useTheme } from '@/lib/theme'

const GOLD = {
  '--ck-font-family': "'DM Sans', sans-serif",
  '--ck-border-radius': '16px',
  '--ck-connectbutton-color': '#0b2545',
  '--ck-connectbutton-hover-color': '#0b2545',
  '--ck-connectbutton-active-color': '#0b2545',
  '--ck-connectbutton-border-radius': '16px',
  '--ck-connectbutton-font-size': '14px',
}

const LIGHT = {
  ...GOLD,
  '--ck-connectbutton-background': '#e8a91d',
  '--ck-connectbutton-hover-background': '#f3bd3f',
  '--ck-connectbutton-active-background': '#d99a10',
}

const DARK = {
  ...GOLD,
  '--ck-connectbutton-color': '#1a1200',
  '--ck-connectbutton-hover-color': '#1a1200',
  '--ck-connectbutton-active-color': '#1a1200',
  '--ck-connectbutton-background': 'linear-gradient(135deg, #f7c65a 0%, #f2a900 100%)',
  '--ck-connectbutton-hover-background': 'linear-gradient(135deg, #f9d37f 0%, #f5b520 100%)',
  '--ck-connectbutton-active-background': 'linear-gradient(135deg, #e8b84f 0%, #dd9b00 100%)',
  '--ck-body-background': '#141b34',
  '--ck-body-color': '#f2f4fa',
  '--ck-body-color-muted': '#9aa4c7',
  '--ck-body-divider': '#25305a',
  '--ck-border-radius': '18px',
}

/** ConnectKit follows the app's light or dark choice, with the gold accent. */
export function ThemedConnectKit({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  return (
    <ConnectKitProvider mode={theme} customTheme={theme === 'dark' ? DARK : LIGHT}>
      {children}
    </ConnectKitProvider>
  )
}
