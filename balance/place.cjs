// node balance/place.cjs <name> <movement> <rounds>
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path')
const [name, movement, n] = [process.argv[2], process.argv[3], +process.argv[4]]
const dist = path.join(__dirname, 'dist'); const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' }); const page = await browser.newPage()
  await page.route('http://localhost:5173/**', (route) => { let p = new URL(route.request().url()).pathname; if (p === '/') p = '/index.html'; const f = path.join(dist, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' }); route.fulfill({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) })
  await page.goto('http://localhost:5173/'); await page.evaluate(() => window.ready)
  for (let i = 0; i < n; i++) console.log(JSON.stringify(await page.evaluate(([a, b]) => window.tryPlace(a, b), [name, movement])))
  await browser.close()
})()
