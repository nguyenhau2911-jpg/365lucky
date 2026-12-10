// D7: pictures and measurements of the Splurge wallet page in a real browser (both themes, both languages).
// The wallet is a stand-in that only answers account and network questions; it never signs and never sends.
// Chain reads are real (public Arc Testnet RPC).
// Usage: PLAYWRIGHT_CORE=... CHROME=... BASE_URL=http://localhost:4174 OUT=docs/d7/before bun docs/d7/shots.mjs
// Options: SIZES=1920x1080,390x844  THEMES=dark,light  LANGS=vi,en  ACCOUNT=0x...  TAG=prefix  FULL=1
import { mkdirSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4174'
const OUT = process.env.OUT ?? 'docs/d7/shots'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = (process.env.SIZES ?? '1920x1080,1440x900,1366x768,390x844').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const LANGS = (process.env.LANGS ?? 'vi').split(',')
const TAG = process.env.TAG ?? ''
const NAV = { vi: { free: 'Ví hoang phí', menu: 'Menu chính' }, en: { free: 'Splurge wallet', menu: 'Main menu' } }
mkdirSync(OUT, { recursive: true })

const provider = ({ account }) => {
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account]
      if (method === 'eth_chainId') return '0x4cef52'
      if (method === 'wallet_switchEthereumChain') return null
      if (method === 'eth_sendTransaction' || method.startsWith('personal_sign') || method.startsWith('eth_sign')) throw new Error('never signs')
      const res = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) })
      const json = await res.json()
      if (json.error) throw new Error(json.error.message)
      return json.result
    },
    on() {},
    removeListener() {},
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const rows = []
for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const [w, h] of SIZES) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
      await context.addInitScript(provider, { account: ACCOUNT })
      await context.addInitScript(({ lang, theme }) => {
        localStorage.setItem('lucky365-lang', lang)
        localStorage.setItem('lucky365-theme', theme)
        localStorage.setItem('lucky365-tour-seen', '1')
        localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
      }, { lang, theme })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
      page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::/.test(m.text()) && errors.push(m.text().slice(0, 160)))
      await page.goto(BASE, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 20000 })
      await page.getByText('Browser Wallet').click({ timeout: 20000 })
      await page.waitForTimeout(2500)
      if (w < 640) await page.getByRole('button', { name: NAV[lang].menu }).first().click()
      await page.getByRole('button', { name: NAV[lang].free }).first().click()
      await page.waitForTimeout(3500)
      await page.evaluate(() => document.fonts.ready)
      const name = `${TAG}${w}x${h}-${theme}-${lang}`
      await page.screenshot({ path: `${OUT}/${name}-fold.png` })
      if (process.env.FULL) await page.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true })
      const m = await page.evaluate(() => {
        const de = document.documentElement
        const clipped = [...document.querySelectorAll('main *')].filter((el) => {
          const cs = getComputedStyle(el)
          return el.scrollWidth > el.clientWidth + 1 && ['hidden', 'clip'].includes(cs.overflowX) && el.clientWidth > 0 && !el.closest('[data-scroll-ok]') && cs.textOverflow !== 'ellipsis'
        }).length
        return { sideways: de.scrollWidth > window.innerWidth + 1, scrollW: de.scrollWidth, innerW: window.innerWidth, pageH: de.scrollHeight, clipped }
      })
      rows.push({ size: `${w}x${h}`, theme, lang, ...m, errors })
      console.log(`${w}x${h} ${theme} ${lang}: sideways=${m.sideways} (${m.scrollW}/${m.innerW}) height=${m.pageH} clipped=${m.clipped}${errors.length ? ' ERRORS ' + errors.join('|') : ''}`)
      await context.close()
    }
  }
}
await browser.close()
process.exit(rows.some((r) => r.sideways || r.errors.length) ? 1 : 0)
