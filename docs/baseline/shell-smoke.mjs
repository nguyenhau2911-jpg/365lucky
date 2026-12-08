// Clicks through the shell in a real browser: every page opens from the sidebar (or the drawer), the sidebar folds and
// stays folded after a reload, and no page scrolls sideways. Same setup as layout-audit.mjs (stand-in wallet, never signs).
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const ACCOUNT = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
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
const PAGES = ['Ví tiết kiệm 365', 'Ví hoang phí', 'Ví chung', 'Quỹ nhóm', 'Chuyển tiền', 'Xếp hạng', 'Cài đặt']
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
let failures = 0
const check = (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what)
  if (!ok) failures++
}
const open = async (width, height) => {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'vi-VN' })
  await context.addInitScript(provider, { account: ACCOUNT })
  await context.addInitScript(() => {
    localStorage.setItem('lucky365-lang', 'vi')
    localStorage.setItem('lucky365-tour-seen', '1')
    localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'rare' }))
  })
  const page = await context.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Connect Wallet/i }).first().click({ timeout: 15000 })
  await page.getByText('Browser Wallet').click({ timeout: 15000 })
  await page.waitForTimeout(2500)
  return { context, page }
}
const h1 = (page) => page.locator('main h1').first().innerText()
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)

// Desktop: 1366 wide.
{
  const { context, page } = await open(1366, 768)
  for (const name of PAGES) {
    await page.locator('nav').getByRole('button', { name }).click()
    await page.waitForTimeout(1200)
    check((await h1(page)).length > 0 && !(await sideways(page)), `1366: "${name}" opens, heading "${(await h1(page)).replace(/\s+/g, ' ')}", no sideways scroll`)
  }
  await page.locator('nav').getByRole('button', { name: 'Ví tiết kiệm 365' }).click()
  await page.getByRole('button', { name: 'Thu gọn thanh bên' }).click()
  await page.waitForTimeout(500)
  check((await page.locator('nav').evaluate((n) => Math.round(n.getBoundingClientRect().width))) === 72, 'sidebar folds to 72px')
  check((await page.locator('nav').getByRole('button', { name: 'Quỹ nhóm' }).count()) === 1, 'folded sidebar keeps every page reachable by its name (tooltip and label)')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  check((await page.locator('nav').evaluate((n) => Math.round(n.getBoundingClientRect().width))) === 72, 'the sidebar stays folded after a reload')
  await page.getByRole('button', { name: 'Mở rộng thanh bên' }).click()
  await page.waitForTimeout(500)
  check((await page.locator('nav').evaluate((n) => Math.round(n.getBoundingClientRect().width))) === 248, 'sidebar opens again to 248px')
  // The header repeats your name only off the home page.
  await page.locator('nav').getByRole('button', { name: 'Cài đặt' }).click()
  await page.waitForTimeout(800)
  check((await page.locator('main header button[title]').count()) >= 1, 'the profile chip is in the header on Settings')
  await context.close()
}
// Tablet: 768 wide, drawer.
{
  const { context, page } = await open(768, 1024)
  check((await page.locator('nav').count()) === 0, '768: no fixed sidebar')
  for (const name of PAGES) {
    await page.locator('button[aria-controls="app-drawer"]').click()
    await page.waitForTimeout(400)
    await page.locator('#app-drawer').getByRole('button', { name }).click()
    await page.waitForTimeout(1000)
    check((await page.locator('#app-drawer').count()) === 0 && !(await sideways(page)), `768: "${name}" opens from the drawer and the drawer closes`)
  }
  await page.locator('button[aria-controls="app-drawer"]').click()
  await page.waitForTimeout(300)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  check((await page.locator('#app-drawer').count()) === 0, '768: Escape closes the drawer')
  await context.close()
}
await browser.close()
console.log(failures === 0 ? 'SMOKE_OK' : `SMOKE_FAILED ${failures}`)
process.exit(failures === 0 ? 0 : 1)
