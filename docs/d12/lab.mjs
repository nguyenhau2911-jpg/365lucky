// D12 lab helpers: a stand-in wallet and a real browser, shared by the screenshot run and the smoke test.
// The wallet answers account and network questions only. It refuses to sign and counts the attempts in window.__sent.
// Nothing is signed or sent.
export const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
export const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
export const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
export const L = {
  en: { settings: 'Settings', savings: 'Savings', free: 'Splurge wallet', send: 'Send money', rank: 'Leaderboard', menu: 'Main menu' },
  vi: { settings: 'Cài đặt', savings: 'Ví tiết kiệm 365', free: 'Ví hoang phí', send: 'Chuyển tiền', rank: 'Xếp hạng', menu: 'Menu chính' },
}

export const provider = ({ account }) => {
  window.__sent = 0
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction') {
        window.__sent++
        throw new Error('stand-in wallet: never signs')
      }
      if (method.startsWith('personal_sign') || method.startsWith('eth_sign')) throw new Error('never signs')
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
export const SIZES = { '1920x1080': [1920, 1080], '1440x900': [1440, 900], '1366x768': [1366, 768], '390x844': [390, 844] }

export async function goTo(page, lang, key) {
  if (page.viewportSize().width < 640) await page.getByRole('button', { name: L[lang].menu }).first().click()
  await page.getByRole('button', { name: L[lang][key] }).first().click()
  await page.waitForTimeout(900)
}

/** Opens the app with a stand-in wallet (or none) and lands on Settings. `seed` writes extra browser-storage keys first. */
export async function open(lang, o = {}) {
  const [w, h] = SIZES[o.size ?? '1440x900']
  const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
  await context.addInitScript(provider, { account: ACCOUNT })
  const base = { 'lucky365-lang': lang, 'lucky365-theme': o.theme ?? 'dark', 'lucky365-tour-seen': '1', 'lucky365-mascot-prefs': JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }) }
  await context.addInitScript((store) => {
    if (sessionStorage.getItem('d12-init')) return
    sessionStorage.setItem('d12-init', '1')
    for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v)
  }, { ...base, ...(o.seed ?? {}) })
  if (o.delay) await context.route('https://rpc.testnet.arc.io/**', async (route) => { await new Promise((r) => setTimeout(r, o.delay)); await route.continue() })
  const page = await context.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e).slice(0, 160)))
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1500)
  if (o.connect !== false) {
    await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
    await page.getByText('Browser Wallet').click({ timeout: 20000 })
    await page.waitForTimeout(2000)
  }
  await goTo(page, lang, 'settings')
  await page.waitForTimeout(o.settle ?? 1500)
  return { context, page }
}

/** What the page measures right now: sideways scroll, anything poking out of the window, and the saved settings. */
export const snap = (page) =>
  page.evaluate(() => {
    const over = [...document.querySelectorAll('main *, [class*=splurge] *')].filter((e) => {
      const r = e.getBoundingClientRect()
      return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)
    })
    const keys = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k.startsWith('lucky365-') && !k.includes('board') && !k.includes('state')) keys[k] = localStorage.getItem(k)
    }
    return {
      sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
      over: over.slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`),
      theme: document.documentElement.dataset.theme ?? document.body.dataset.theme ?? null,
      keys,
      sent: window.__sent ?? 0,
      text: document.body.innerText.replace(/\s+/g, ' ').trim(),
    }
  })
