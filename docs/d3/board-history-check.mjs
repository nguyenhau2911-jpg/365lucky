// Checks the D3 redesign of the number board and the history in a real browser (read-only: the stand-in wallet never signs):
//   - the board shows all 365 numbers in four blocks (100, 100, 100, 65), the cells are big and evenly spaced
//   - the board and the history sit side by side (7:5) and share one height once the content area is wide enough
//   - the history folds runs of missed days but every day is still there (counts match the filter counts)
//   - no sideways scroll, no nested scroll except the history list, nothing cut off
// Usage: BASE_URL=http://localhost:4173 bun docs/d3/board-history-check.mjs   (CHECK=1 makes it exit 1 on any failed rule)
import { mkdirSync, writeFileSync } from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.OUT ?? 'docs/d3/check'
const ACCOUNT = process.env.ACCOUNT ?? '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const SIZES = (process.env.SIZES ?? '1093x620,1229x650,1280x720,1366x768,1440x900,1920x1080').split(',').map((s) => s.split('x').map(Number))
const THEMES = (process.env.THEMES ?? 'dark,light').split(',')
const LANG = process.env.PAGE_LANG ?? 'vi'
const CONTENT_MIN = 944 // the content width where the two columns start (CSS: @container page (min-width: 944px))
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

// What the page looks like right after it settled (nothing clicked yet).
const layout = () => {
  const r = (el) => {
    const b = el.getBoundingClientRect()
    return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height) }
  }
  const rows = [...document.querySelectorAll('.page-grid-fit')]
  const row3 = rows[rows.length - 1]
  const board = row3?.querySelector('.fit-7 > section')
  const history = row3?.querySelector('.fit-5 section')
  const container = document.querySelector('.page-container')
  const cols = row3 ? getComputedStyle(row3).gridTemplateColumns.split(' ').length : 0
  // Elements that scroll on their own (other than the page): only the history list is allowed to.
  const scrollers = [...document.querySelectorAll('main *')]
    .filter((el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1)
    .map((el) => String(el.className).split(/\s+/).filter(Boolean).slice(0, 3).join('.') || el.tagName)
  const scope = [board, history].filter(Boolean)
  const ellipsis = scope.flatMap((root) => [...root.querySelectorAll('*')].filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.clientWidth > 4 && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim().slice(0, 30)))
  const tiny = scope.flatMap((root) =>
    [...root.querySelectorAll('*')]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12)
      .map((el) => `${el.textContent.trim().slice(0, 20)} (${getComputedStyle(el).fontSize})`),
  )
  // Anything in a history line that sits on top of its neighbour (an amount running into the status chip, for example).
  const overlaps = []
  for (const btn of document.querySelectorAll('.timeline li > button')) {
    const kids = [...btn.children].filter((k) => k.getBoundingClientRect().width > 0)
    for (let i = 0; i + 1 < kids.length; i++) {
      const a = kids[i].getBoundingClientRect()
      const b = kids[i + 1].getBoundingClientRect()
      if (a.right > b.left + 1) overlaps.push(`${kids[i].textContent.trim().slice(0, 14)} / ${kids[i + 1].textContent.trim().slice(0, 14)}`)
    }
  }
  return {
    overlaps,
    contentW: container ? Math.round(container.clientWidth) : null,
    gridCols: cols,
    board: board ? r(board) : null,
    history: history ? r(history) : null,
    sideBySide: Boolean(board && history && Math.abs(r(board).y - r(history).y) < 4 && r(history).x > r(board).x + 100),
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    scrollers,
    ellipsis,
    tiny,
  }
}

// Board facts: the four blocks, the cells of the block on screen, how evenly they are spaced.
const boardFacts = () => {
  const cells = [...document.querySelectorAll('#board-zone-panel .board-cell')]
  const rects = cells.map((c) => c.getBoundingClientRect())
  const xs = [...new Set(rects.map((b) => Math.round(b.x)))].sort((a, b) => a - b)
  const ys = [...new Set(rects.map((b) => Math.round(b.y)))].sort((a, b) => a - b)
  const gaps = (list, size) => list.slice(1).map((v, i) => Math.round(v - list[i] - size))
  const w = Math.round(rects[0]?.width ?? 0)
  const hGaps = gaps(xs, w)
  const vGaps = gaps(ys, w)
  return {
    count: cells.length,
    first: cells[0]?.id,
    last: cells[cells.length - 1]?.id,
    columns: xs.length,
    cell: { w: Math.round(Math.min(...rects.map((b) => b.width))), h: Math.round(Math.min(...rects.map((b) => b.height))) },
    hGapSpread: hGaps.length ? Math.max(...hGaps) - Math.min(...hGaps) : 0,
    vGapSpread: vGaps.length ? Math.max(...vGaps) - Math.min(...vGaps) : 0,
    states: Object.fromEntries(['paid', 'pending', 'free'].map((s) => [s, cells.filter((c) => c.dataset.state === s).length])),
  }
}

const connect = async (page) => {
  await page.getByRole('button', { name: /Kết nối ví|Connect Wallet/i }).first().click()
  await page.getByText('Browser Wallet').click()
  await page.waitForSelector('.progress-shell', { timeout: 30000 })
}

const browser = await chromium.launch()
const results = []
const failures = []

for (const [w, h] of SIZES) {
  for (const theme of THEMES) {
    const name = `${w}x${h}-${theme}`
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
    await context.addInitScript(provider, { account: ACCOUNT })
    await context.addInitScript(({ theme, lang }) => {
      localStorage.setItem('lucky365-theme', theme)
      localStorage.setItem('lucky365-lang', lang)
      localStorage.setItem('lucky365-tour-seen', '1')
      localStorage.setItem('lucky365-mascot-prefs', JSON.stringify({ enabled: false, tone: 'fun', frequency: 'normal' }))
    }, { theme, lang: LANG })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('nav[aria-label]', { timeout: 30000 }).catch(() => {})
    await connect(page)
    await page.waitForSelector('#board-zone-panel', { timeout: 20000 })
    await page.waitForSelector('.timeline', { timeout: 20000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1500)

    const issues = []
    const lay = await page.evaluate(layout)
    const boardEl = page.locator('#board-zone-panel').locator('xpath=ancestor::section[1]')
    const row3 = page.locator('.page-grid-fit').last()
    await row3.scrollIntoViewIfNeeded()
    await row3.screenshot({ path: `${OUT}/${name}-row3.png` })

    // ---- board
    const zones = []
    for (let i = 0; i < 4; i++) {
      await page.locator(`#board-zone-tab-${i}`).click()
      await page.waitForTimeout(120)
      zones.push(await page.evaluate(boardFacts))
    }
    const total = zones.reduce((n, z) => n + z.count, 0)
    if (total !== 365) issues.push(`the board has ${total} numbers, not 365`)
    if (zones.map((z) => z.count).join(',') !== '100,100,100,65') issues.push(`blocks hold ${zones.map((z) => z.count).join(',')}, not 100,100,100,65`)
    if (zones[3].last !== 'board-cell-365' || zones[3].first !== 'board-cell-301') issues.push('the last block does not run 301 to 365')
    for (const [i, z] of zones.entries()) {
      if (z.cell.w < 40 || z.cell.h < 40) issues.push(`block ${i + 1}: cells are ${z.cell.w}x${z.cell.h}px (under 40)`)
      if (z.hGapSpread > 1 || z.vGapSpread > 1) issues.push(`block ${i + 1}: uneven spacing (${z.hGapSpread}px across, ${z.vGapSpread}px down)`)
    }
    // the arrow keys move between the four blocks
    await page.locator('#board-zone-tab-0').click()
    await page.keyboard.press('ArrowRight')
    if ((await page.locator('#board-zone-tab-1').getAttribute('aria-selected')) !== 'true') issues.push('the arrow key does not move to the next block')
    await page.keyboard.press('End')
    if ((await page.locator('#board-zone-tab-3').getAttribute('aria-selected')) !== 'true') issues.push('the End key does not move to the last block')
    // pick a number, jump to one, try a bad one, use the filter
    await page.locator('#board-zone-tab-0').click()
    await page.locator('#board-cell-7').click()
    const detail = await page.locator('#board-cell-7').getAttribute('aria-pressed')
    if (detail !== 'true') issues.push('clicking a cell does not select it')
    await page.getByPlaceholder(/.+/).first().fill('365')
    await page.getByRole('button', { name: /^\s*(Đi|Go)\s*$/ }).first().click()
    await page.waitForTimeout(300)
    const jumped = await page.evaluate(() => ({ active: document.activeElement?.id, tab: document.querySelector('[role=tab][aria-selected=true][id^=board-zone-tab]')?.id }))
    if (jumped.active !== 'board-cell-365' || jumped.tab !== 'board-zone-tab-3') issues.push(`jump to 365 landed on ${jumped.active} (${jumped.tab})`)
    await page.getByPlaceholder(/.+/).first().fill('366')
    await page.getByRole('button', { name: /^\s*(Đi|Go)\s*$/ }).first().click()
    if (!(await page.locator('#board-jump-error').count())) issues.push('a bad number gives no error')
    await page.getByRole('tab', { name: /Chưa quay|Not drawn/ }).first().click()
    const dimmed = await page.evaluate(() => document.querySelectorAll('#board-zone-panel .board-cell[data-dim="1"]').length)
    await page.getByRole('tab', { name: /^Tất cả|^All/ }).first().click()
    await page.screenshot({ path: `${OUT}/${name}-board-jump.png`, clip: undefined, fullPage: false }).catch(() => {})

    // ---- history: open every month and every folded run, then count the days
    for (let guard = 0; guard < 12; guard++) {
      const more = page.getByRole('button', { name: /Xem thêm|Show more/i }).first()
      if (!(await more.count())) break
      await more.click()
      await page.waitForTimeout(80)
    }
    const runs = page.locator('li[data-run="1"] > button')
    const runCount = await runs.count()
    const folded = []
    for (let i = 0; i < runCount; i++) {
      const text = (await runs.nth(i).innerText()).replace(/\s+/g, ' ')
      folded.push(Number((text.match(/(\d+)/) ?? [])[1]))
      await runs.nth(i).click() // several runs can be open at once
    }
    await page.waitForTimeout(150)
    const historyFacts = await page.evaluate(() => {
      const section = document.querySelector('.timeline')?.closest('section')
      const rows = [...section.querySelectorAll('li[data-kind]:not([data-run])')]
      const kind = (k) => rows.filter((li) => li.dataset.kind === k).length
      // The filter tabs carry the true counts (they are computed before any folding).
      const tabs = [...section.querySelectorAll('[role=tab]')].map((t) => t.textContent.replace(/\s+/g, ' ').trim())
      return { paid: kind('paid'), pending: kind('pending'), missed: kind('missed'), tabs, runs: section.querySelectorAll('li[data-run]').length }
    })
    const counts = Object.fromEntries(historyFacts.tabs.map((t) => [t.replace(/\d+$/, '').trim(), Number((t.match(/(\d+)$/) ?? [])[1])]))
    const want = { paid: counts['Đã gửi'] ?? counts.Paid, pending: counts['Chờ gửi'] ?? counts.Pending, missed: counts['Bỏ lỡ'] ?? counts.Missed }
    for (const k of ['paid', 'pending', 'missed']) if (want[k] !== undefined && historyFacts[k] !== want[k]) issues.push(`history: ${historyFacts[k]} ${k} days on screen but the filter says ${want[k]}`)
    const nestedInRuns = await page.locator('li[data-run="1"] ul > li[data-kind="missed"]').count()
    if (folded.reduce((a, b) => a + b, 0) !== nestedInRuns) issues.push(`history: runs say ${folded.reduce((a, b) => a + b, 0)} days but ${nestedInRuns} are inside them`)
    await row3.scrollIntoViewIfNeeded()
    await row3.screenshot({ path: `${OUT}/${name}-row3-open.png` })

    // ---- layout rules
    const expectTwo = lay.contentW !== null && lay.contentW >= CONTENT_MIN
    if (expectTwo !== lay.sideBySide) issues.push(`content ${lay.contentW}px: board and history ${lay.sideBySide ? 'are' : 'are not'} side by side`)
    if (lay.sideBySide) {
      if (Math.abs(lay.board.h - lay.history.h) > 2) issues.push(`unequal heights: board ${lay.board.h}, history ${lay.history.h}`)
      const want7 = (7 * (lay.contentW - 11 * 20)) / 12 + 6 * 20
      if (Math.abs(lay.board.w - want7) > 2) issues.push(`board is ${lay.board.w}px wide, 7 columns would be ${Math.round(want7)}px`)
    }
    if (lay.overflowX) issues.push('the page scrolls sideways')
    const bad = lay.scrollers.filter((s) => !s.includes('history-scroll'))
    if (bad.length) issues.push(`nested scroll areas: ${bad.join(', ')}`)
    if (lay.sideBySide === false && lay.scrollers.length) issues.push(`the history scrolls on its own while stacked: ${lay.scrollers.join(', ')}`)
    if (lay.overlaps.length) issues.push(`history lines run into each other: ${lay.overlaps.slice(0, 3).join(' | ')}`)
    if (lay.ellipsis.length) issues.push(`text cut off with an ellipsis: ${lay.ellipsis.join(' | ')}`)
    if (lay.tiny.length) issues.push(`text under 12px: ${lay.tiny.join(' | ')}`)
    if (errors.length) issues.push(`page errors: ${errors.join(' | ')}`)

    results.push({ name, lay, zones: zones.map(({ count, columns, cell, hGapSpread, vGapSpread, states }) => ({ count, columns, cell, hGapSpread, vGapSpread, states })), dimmed, runs: { folded, ...historyFacts }, want, issues })
    console.log(`${name} content=${lay.contentW} side=${lay.sideBySide} board=${lay.board?.w}x${lay.board?.h} history=${lay.history?.w}x${lay.history?.h} cells=${zones.map((z) => `${z.count}@${z.columns}c/${z.cell.w}px`).join(' ')} days(paid/pend/missed)=${historyFacts.paid}/${historyFacts.pending}/${historyFacts.missed} runs=${historyFacts.runs}${issues.length ? ' PROBLEMS: ' + issues.join('; ') : ' ok'}`)
    if (issues.length) failures.push(`${name}: ${issues.join('; ')}`)
    void boardEl
    await context.close()
  }
}

await browser.close()
writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, failures }, null, 2))
if (failures.length) {
  console.log(`FAILED ${failures.length}:\n${failures.join('\n')}`)
  if (process.env.CHECK) process.exit(1)
} else console.log('ALL CHECKS PASSED')
