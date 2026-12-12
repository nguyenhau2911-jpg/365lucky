// D13 QA helpers: a real browser, a stand-in wallet and a stand-in network. Nothing is signed or sent.
// The stand-in wallet answers account and network questions. For signing it follows window.__mode:
//   'refuse' (default): throws "never signs"   'reject': throws a user-rejected error (code 4001)
//   window.__delay (ms): the wallet waits this long before answering (a slow wallet window)
//   'hang': never answers (a request that stays pending)   'ok': returns a made-up hash that never reaches the chain
// Every signing request is counted in window.__sent.
export const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
export const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
export const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
export const EMPTY_ACCOUNT = '0x00000000000000000000000000000000000d13e0'
export const PAGES = ['savings', 'free', 'send', 'shared', 'group', 'rank', 'settings']
export const L = {
  en: { savings: 'Savings', free: 'Splurge wallet', send: 'Send money', shared: 'Shared wallets', group: 'Group fund', rank: 'Leaderboard', settings: 'Settings', menu: 'Main menu' },
  vi: { savings: 'Ví tiết kiệm 365', free: 'Ví hoang phí', send: 'Chuyển tiền', shared: 'Ví chung', group: 'Quỹ nhóm', rank: 'Xếp hạng', settings: 'Cài đặt', menu: 'Menu chính' },
}
export const SIZES = { '1920x1080': [1920, 1080], '1440x900': [1440, 900], '1366x768': [1366, 768], '768x1024': [768, 1024], '390x844': [390, 844] }

export const provider = ({ account }) => {
  window.__sent = 0
  window.__mode = 'refuse'
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction' || method.startsWith('personal_sign') || method.startsWith('eth_sign')) {
        window.__sent++
        if (window.__delay) await new Promise((r) => setTimeout(r, window.__delay))
        if (window.__mode === 'hang') return new Promise(() => {})
        if (window.__mode === 'ok') return '0x' + 'd1'.repeat(32)
        if (window.__mode === 'reject') throw Object.assign(new Error('User rejected the request.'), { code: 4001 })
        throw new Error('stand-in wallet: never signs')
      }
      const res = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) })
      const json = await res.json()
      if (json.error) throw new Error(json.error.message)
      return json.result
    },
    on() {},
    removeListener() {},
  }
}

export const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })

/** Goes to one page. Uses the menu button first when the sidebar is collapsed. */
export async function goTo(page, lang, key) {
  const btn = page.getByRole('button', { name: L[lang][key], exact: false }).first()
  if (!(await btn.isVisible().catch(() => false))) await page.getByRole('button', { name: L[lang].menu }).first().click()
  await page.getByRole('button', { name: L[lang][key], exact: false }).first().click()
  await page.waitForTimeout(900)
}

/** Opens the app. o: size, theme, account, connect=false, seed (storage), rpc ('abort' | ms delay), settle. */
export async function open(lang, o = {}) {
  const [w, h] = SIZES[o.size ?? '1440x900']
  const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
  await context.addInitScript(provider, { account: o.account ?? ACCOUNT })
  const base = { 'lucky365-lang': lang, 'lucky365-theme': o.theme ?? 'dark', 'lucky365-tour-seen': '1', 'lucky365-mascot-prefs': JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }) }
  await context.addInitScript((store) => {
    if (sessionStorage.getItem('d13-init')) return
    sessionStorage.setItem('d13-init', '1')
    for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v)
  }, { ...base, ...(o.seed ?? {}) })
  if (o.rpc) {
    // o.rpc: 'abort' (network down), a number of milliseconds (slow network), or an object { down } the test can switch while the page is open.
    const mode = () => (typeof o.rpc === 'object' ? (o.rpc.down ? 'abort' : 0) : o.rpc)
    const handler = async (route) => {
      if (mode() === 'abort') return route.abort('failed')
      if (Number(mode())) await new Promise((r) => setTimeout(r, Number(mode())))
      return route.continue()
    }
    await context.route('https://rpc.testnet.arc.io/**', handler)
    await context.route('https://rpc.testnet.arc.io', handler)
  }
  const page = await context.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e).slice(0, 200)))
  page.on('console', (m) => m.type() === 'error' && page.errors.push('console: ' + m.text().slice(0, 160)))
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1500)
  if (o.connect !== false) {
    await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
    await page.getByText('Browser Wallet').click({ timeout: 20000 })
    await page.waitForTimeout(2000)
  }
  return { context, page }
}

/** What a page measures right now. */
export const snap = (page) =>
  page.evaluate(() => {
    const inScroller = (e) => {
      for (let p = e.parentElement; p; p = p.parentElement) {
        const s = getComputedStyle(p)
        if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return true
      }
      return false
    }
    const over = [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect()
      return r.width > 0 && getComputedStyle(e).position !== 'fixed' && (r.right > window.innerWidth + 1 || r.left < -1) && !inScroller(e)
    })
    const keys = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k.startsWith('lucky365-') && !k.includes('board') && !k.includes('state')) keys[k] = localStorage.getItem(k)
    }
    return {
      sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
      over: over.slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`),
      theme: document.documentElement.dataset.theme ?? null,
      keys,
      sent: window.__sent ?? 0,
      text: document.body.innerText.replace(/\s+/g, ' ').trim(),
    }
  })
