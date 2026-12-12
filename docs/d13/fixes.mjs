// D13: check each of the six fixes on its own, in a real browser, with a stand-in wallet and a stand-in network.
// Nothing real is signed or sent. Usage: BASE_URL=http://127.0.0.1:4180 bun docs/d13/fixes.mjs
import { readFileSync, mkdirSync } from 'node:fs'
import { open, goTo, browser, PAGES } from './lib.mjs'

const OUT = process.env.OUT ?? 'docs/d13/fixes'
mkdirSync(OUT, { recursive: true })
let pass = 0
let fail = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (ok) pass++
  else fail++
}
const dict = (f) => Object.fromEntries([...readFileSync(`src/i18n/${f}.ts`, 'utf8').matchAll(/^\s*'([^']+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"),?$/gm)].map((m) => [m[1], (m[2] ?? m[3]).replace(/\\'/g, "'")]))
const T = { en: dict('en'), vi: dict('vi') }
const text = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))
const has = (t, s) => t.includes(s)

/** Contrast measured from the real picture: hide the element's own text, read the pixels under it, compare with its text colour. */
async function pixelRatio(page, locator) {
  const box = await locator.boundingBox()
  const fg = await locator.evaluate((e) => getComputedStyle(e).color)
  // Hide all text on the page (so a refresh of the element cannot get in the way), take the picture, then bring the text back.
  const style = await page.addStyleTag({ content: '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }' })
  await page.waitForTimeout(80)
  const shot = (await page.screenshot({ clip: { x: box.x, y: box.y, width: Math.max(2, box.width), height: Math.max(2, box.height) } })).toString('base64')
  await style.evaluate((n) => n.remove())
  return page.evaluate(async ({ shot, fg }) => {
    const img = new Image()
    await new Promise((r) => { img.onload = r; img.src = 'data:image/png;base64,' + shot })
    const cv = document.createElement('canvas')
    cv.width = img.width
    cv.height = img.height
    const cx = cv.getContext('2d', { willReadFrequently: true })
    cx.drawImage(img, 0, 0)
    const f = fg.match(/[\d.]+/g).map(Number)
    const lum = ([r, g, b]) => 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2
    const rs = []
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
      const d = cx.getImageData(Math.floor(((img.width - 1) * (i + 0.5)) / 8), Math.floor(((img.height - 1) * (j + 0.5)) / 3), 1, 1).data
      const l1 = lum(f), l2 = lum([d[0], d[1], d[2]])
      rs.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05))
    }
    rs.sort((a, b) => a - b)
    return Number(rs[Math.floor(rs.length * 0.25)].toFixed(2))
  }, { shot, fg })
}

// ---- F1 + F2: the Savings page when the network is down, and the state chip while loading
for (const lang of ['en', 'vi']) {
  const t = T[lang]
  const rpc = { down: true }
  const { context, page } = await open(lang, { size: '1440x900', theme: 'dark', rpc })
  await goTo(page, lang, 'savings')
  // The page retries a failed read in the background; between retries it shows the loading shapes. Wait for the error card.
  const card = page.locator('[role=alert]').filter({ hasText: t['err.network'] })
  await card.first().waitFor({ timeout: 30000 }).catch(() => {})
  const down = await text(page)
  const alert = await card.count()
  check(alert >= 1, `${lang}: network down, the Savings page shows the error "${t['err.network']}"`)
  check(!has(down, t['status.notStarted']) && !has(down, t['hero.state.none']) && !has(down, t['history.emptyTitle']), `${lang}: network down, no "${t['hero.state.none']}" and no "${t['history.emptyTitle']}"`)
  await page.screenshot({ path: `${OUT}/F1-savings-down-${lang}.png` })
  rpc.down = false
  await page.evaluate((label) => [...document.querySelectorAll('[role=alert] button')].find((b) => b.innerText.includes(label))?.click(), t['tx.retry'])
  await page.waitForTimeout(8000)
  const back = await text(page)
  const gone = (await page.locator('[role=alert]').filter({ hasText: t['err.network'] }).count()) === 0
  check(gone && /33/.test(back), `${lang}: after Try again with the network back, the error is gone and the plan shows (day 33 found: ${/33/.test(back)})`)
  await page.screenshot({ path: `${OUT}/F1-savings-recovered-${lang}.png`, fullPage: true })
  check(page.errors.filter((e) => !/Failed to load resource|ERR_|net::/.test(e)).length === 0, `${lang}: no page error`)
  await context.close()
}

// F2: while the plan is still loading (slow network) there is no state chip, and a real "no plan" account still gets its chip
{
  const t = T.en
  const { context, page } = await open('en', { size: '1440x900', theme: 'dark', rpc: 4000 })
  await goTo(page, 'en', 'savings')
  await page.waitForTimeout(1200)
  const early = await text(page)
  check(!has(early, t['hero.state.none']) && !has(early, t['status.notStarted']), 'loading (slow network, 1.2 s in): neither "Not started" chip is shown')
  await page.screenshot({ path: `${OUT}/F2-savings-loading-en.png` })
  await page.waitForTimeout(9000)
  check(/Ready to draw|Done for today|Draw/.test(await text(page)), 'loading ended: the real state chip is shown')
  await context.close()
}

// F2b: a wallet with no plan at all (data read fine) still shows "Not started": the chip is hidden only while the plan is unknown
{
  const { context, page } = await open('en', { size: '1440x900', theme: 'dark', account: '0x00000000000000000000000000000000000d13e0' })
  await goTo(page, 'en', 'savings')
  await page.waitForTimeout(5000)
  const t = await text(page)
  check(has(t, T.en['hero.state.none']) && (await page.locator('[role=alert]').filter({ hasText: T.en['err.network'] }).count()) === 0, 'a wallet with no plan: "Not started" is shown and there is no network error card')
  await context.close()
}

// ---- F3: the mobile menu button keeps its size on every page
for (const lang of ['en', 'vi']) {
  const { context, page } = await open(lang, { size: '390x844', theme: 'dark' })
  const sizes = {}
  for (const key of PAGES) {
    await goTo(page, lang, key)
    await page.waitForTimeout(1200)
    const r = await page.locator('button[aria-controls="app-drawer"]').first().boundingBox()
    sizes[key] = `${Math.round(r.width)}x${Math.round(r.height)}`
  }
  check(Object.values(sizes).every((s) => s === '44x44'), `${lang}: menu button is 44x44 on all 7 pages at 390 wide (${JSON.stringify(sizes)})`)
  await page.screenshot({ path: `${OUT}/F3-menu-${lang}.png`, clip: { x: 0, y: 0, width: 390, height: 120 } })
  await context.close()
}

// ---- F4: the page language follows the chosen language
for (const lang of ['en', 'vi']) {
  const { context, page } = await open(lang, { size: '1440x900', theme: 'dark' })
  check((await page.evaluate(() => document.documentElement.lang)) === lang, `${lang}: <html lang> is "${lang}" right after the first load`)
  await goTo(page, lang, 'settings')
  const other = lang === 'en' ? 'vi' : 'en'
  await page.getByRole('radio', { name: other === 'vi' ? 'Tiếng Việt' : 'English' }).click()
  await page.waitForTimeout(600)
  check((await page.evaluate(() => document.documentElement.lang)) === other, `${lang} -> ${other}: <html lang> changes to "${other}" at once`)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  check((await page.evaluate(() => document.documentElement.lang)) === other, `after a reload <html lang> is still "${other}"`)
  await context.close()
}

// ---- F5 + F6: contrast of the test-network banner and of the gold text, measured from the picture
const ratios = {}
for (const theme of ['dark', 'light']) {
  const { context, page } = await open('en', { size: '1440x900', theme })
  const banner = page.locator('.testnet-banner span').first()
  ratios[`banner ${theme}`] = await pixelRatio(page, banner)
  check(ratios[`banner ${theme}`] >= 4.5, `banner text, ${theme} theme: contrast ${ratios[`banner ${theme}`]}:1 (needs 4.5)`)
  if (theme === 'light') await page.screenshot({ path: `${OUT}/F5-banner-light.png`, clip: { x: 0, y: 0, width: 1440, height: 40 } })
  for (const key of ['free', 'send', 'shared', 'group']) {
    await goTo(page, 'en', key)
    await page.waitForTimeout(3500)
    const units = page.locator('main span[style*="var(--accent)"], span[style*="color: var(--accent)"]').filter({ hasText: /USDC|VND/ })
    const n = await units.count()
    if (n === 0) { console.log(`   (${theme} ${key}: no gold unit text on this page in this state)`); continue }
    const el = units.first()
    const color = await el.evaluate((e) => getComputedStyle(e).color)
    const r = await pixelRatio(page, el)
    ratios[`unit ${theme} ${key}`] = r
    check(theme === 'dark' ? /247, 198, 90|rgb\(247/.test(color) || r >= 4.5 : r >= 4.5, `gold unit text on ${key}, ${theme} theme: colour ${color}, contrast ${r}:1`)
    if (theme === 'light' && key === 'free') await page.screenshot({ path: `${OUT}/F6-unit-light-free.png`, clip: { x: 240, y: 90, width: 900, height: 330 } })
  }
  await context.close()
}
console.log('RATIOS', JSON.stringify(ratios))
console.log(`\nSummary: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
