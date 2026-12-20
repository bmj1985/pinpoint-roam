// node balance/run.cjs <move|none> <rounds> <parallel> <outfile>
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const [movement, rounds, par, out] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]]
const dist = path.join(__dirname, 'dist')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' }
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  const hosts = {}
  page.on('request', (r) => { const u = new URL(r.url()); const k = u.host + u.pathname.split('/').slice(0, 4).join('/'); hosts[k] = (hosts[k] || 0) + 1 })
  await page.route('http://localhost:5173/**', (route) => {
    let p = new URL(route.request().url()).pathname; if (p === '/') p = '/index.html'
    const f = path.join(dist, p)
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' })
    route.fulfill({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) })
  })
  await page.goto('http://localhost:5173/')
  await page.waitForFunction(() => window.ready)
  await page.evaluate(() => window.ready)
  const places = await page.evaluate((m) => window.places(m), movement)
  const results = []
  const t0 = Date.now()
  let next = 0
  async function worker() {
    while (next < rounds) {
      next++
      const r = await page.evaluate((m) => window.round(m).catch((e) => ({ error: String(e) })), movement)
      results.push(r)
      if (results.length % 100 === 0) {
        const calls = await page.evaluate(() => window.calls)
        console.log(`${results.length}/${rounds} ${(Date.now() - t0) / 1000 | 0}s calls=${calls}`)
        fs.writeFileSync(out, JSON.stringify({ movement, places, results, calls, hosts }))
      }
    }
  }
  await Promise.all(Array.from({ length: par }, worker))
  const calls = await page.evaluate(() => window.calls)
  fs.writeFileSync(out, JSON.stringify({ movement, places, results, calls, hosts }))
  console.log('done', results.length, 'calls', calls, 'secs', (Date.now() - t0) / 1000 | 0)
  console.log(JSON.stringify(hosts, null, 1))
  await browser.close()
})()
