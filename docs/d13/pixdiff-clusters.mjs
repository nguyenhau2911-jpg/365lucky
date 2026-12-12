// D9: how much of each before/after picture really differs? Loads both pictures into a canvas and counts the pixels that differ by more than 12 in any colour channel.
// Usage: PLAYWRIGHT_CORE=... CHROME=... bun docs/d10/pixdiff.mjs docs/d10/pages
import { readdirSync, readFileSync } from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const dir = process.argv[2] ?? 'docs/d10/pages'
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] })
const page = await browser.newPage()
const files = readdirSync(dir).filter((f) => f.startsWith('before-') && f.endsWith('.png'))
for (const f of files) {
  const after = f.replace('before-', 'after-')
  const a = readFileSync(`${dir}/${f}`).toString('base64')
  const b = readFileSync(`${dir}/${after}`).toString('base64')
  const r = await page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s })
    const [x, y] = await Promise.all([load(a), load(b)])
    if (x.width !== y.width || x.height !== y.height) return { size: `${x.width}x${x.height} vs ${y.width}x${y.height}` }
    const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data }
    const p = px(x), q = px(y)
    let d = 0, minY = 1e9, maxY = -1
    const rowsHit = new Map()
    for (let i = 0; i < p.length; i += 4) {
      if (Math.abs(p[i] - q[i]) > 12 || Math.abs(p[i + 1] - q[i + 1]) > 12 || Math.abs(p[i + 2] - q[i + 2]) > 12) {
        d++
        const row = Math.floor(i / 4 / x.width)
        rowsHit.set(row, (rowsHit.get(row) ?? 0) + 1)
        if (row < minY) minY = row
        if (row > maxY) maxY = row
      }
    }
    const keys = [...rowsHit.keys()].sort((m, n) => m - n)
    const clusters = []
    for (const k of keys) { const c = clusters[clusters.length - 1]; if (c && k - c.to <= 24) { c.to = k; c.px += rowsHit.get(k) } else clusters.push({ from: k, to: k, px: rowsHit.get(k) }) }
    return { clusters: clusters.map((c) => `${c.from}-${c.to}:${c.px}`), percent: +((d / (p.length / 4)) * 100).toFixed(3), pixels: d, rows: d ? `${minY}-${maxY}` : '-' }
  }, [a, b])
  console.log(f.replace('before-', '').replace('.png', ''), JSON.stringify(r))
}
await browser.close()
