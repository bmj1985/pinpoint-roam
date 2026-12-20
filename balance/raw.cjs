const { chromium } = require('playwright'); const fs = require('fs'), path = require('path')
const pts = JSON.parse(process.argv[2]); const dist = path.join(__dirname, 'dist'); const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' }); const page = await browser.newPage()
  await page.route('http://localhost:5173/**', (route) => { let p = new URL(route.request().url()).pathname; if (p === '/') p = '/index.html'; const f = path.join(dist, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' }); route.fulfill({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) })
  await page.goto('http://localhost:5173/'); await page.evaluate(() => window.ready)
  for (const p of pts) console.log(JSON.stringify(p), JSON.stringify(await page.evaluate((p) => window.raw(...p), p)))
  await browser.close()
})()
