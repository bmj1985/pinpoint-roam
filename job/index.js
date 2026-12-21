/**
 * Sets Google's daily limit on map and Street View loads so that loads left
 * over on quiet days carry forward:
 *
 *   (9,000 - this month's loads before today) / days left, counting today
 *
 * Google Cloud Scheduler runs it every hour (see README.md in this folder).
 * The limit changes once a day, just after midnight Pacific, when Google's
 * daily count starts again. The other runs put right a failed one, and tell
 * the game how many loads Google has counted today.
 */

// Google counts map and Street View loads together towards one daily limit.
// Free each month: 10,000 maps and 5,000 Street View. In normal play every
// Street View load comes with a map load, so 9,000 together stays within both.
const MONTH = 9000
// Even if the job stopped with the limit at its highest, normal play would
// take ten days to use up a month's free loads.
const DAY_MOST = 1000
// The limit without a count from Google: the one that used to be set by hand.
const DAY_UNKNOWN = 300

const SERVICE = 'maps-backend.googleapis.com'
const METRIC = `${SERVICE}/billable_default`
const USAGE = 'https://serviceusage.googleapis.com/v1beta1'
const TOKEN = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'
const DATABASE_SCOPES = 'https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/firebase.database'

/** The limit for a day. `used` is null when Google gave no count. */
export function dailyLimit({ used, daysLeft }) {
  const share = Math.floor((MONTH - (used ?? 0)) / daysLeft)
  return Math.max(0, Math.min(share, used === null ? DAY_UNKNOWN : DAY_MOST))
}

const pacific = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' })
const dayOf = (time) => pacific.format(time)

/** Midnight Pacific at the start of a day: 07:00 UTC in summer, 08:00 in winter. */
function midnight(y, m, d) {
  const summer = Date.UTC(y, m - 1, d, 7)
  return dayOf(summer) === dayOf(summer + 3_600_000) ? summer : summer + 3_600_000
}

/** Today in California, when it and its month started, and the days left counting today. */
export function monthSoFar(now) {
  const day = dayOf(now)
  const [y, m, d] = day.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { day, daysLeft: days - d + 1, monthStart: midnight(y, m, 1), dayStart: midnight(y, m, d) }
}

/** One run. With `dry`, works everything out and changes nothing. */
export async function run({ project, database, now = Date.now(), dry = false, fetch = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  async function ask(url, { token, method = 'GET', body, headers } = {}) {
    const answer = await fetch(url, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }), ...headers },
      ...(body && { body: JSON.stringify(body) }),
    })
    if (!answer.ok) throw new Error(`${method} ${new URL(url).hostname}: ${answer.status} ${await answer.text()}`)
    return answer.json()
  }
  // Google gives the job its own short-lived passes, so there's no key to store.
  const pass = async (scopes) =>
    (await ask(scopes ? `${TOKEN}?scopes=${encodeURIComponent(scopes)}` : TOKEN, { headers: { 'Metadata-Flavor': 'Google' } })).access_token
  const token = await pass()

  const byDay = {} // loads by Google's name for them and by day, for a trial run
  /**
   * Google's own count between two moments, or null if it has none. Asked for
   * in short steps, and only steps that end inside the time are added up: one
   * long step can bring in loads from before it.
   */
  async function loads(from, to, step) {
    if (to - from < 60_000) return 0
    const query = new URLSearchParams({
      filter: `metric.type="serviceruntime.googleapis.com/quota/rate/net_usage" AND resource.labels.service="${SERVICE}" AND metric.labels.quota_metric="${METRIC}"`,
      'interval.startTime': new Date(from).toISOString(),
      'interval.endTime': new Date(to).toISOString(),
      'aggregation.alignmentPeriod': `${step}s`,
      'aggregation.perSeriesAligner': 'ALIGN_SUM',
    })
    let total = null
    let page = ''
    do {
      if (page) query.set('pageToken', page)
      const { timeSeries = [], nextPageToken } = await ask(`https://monitoring.googleapis.com/v3/projects/${project}/timeSeries?${query}`, { token })
      for (const { metric, points = [] } of timeSeries) {
        const days = (byDay[metric?.labels?.method ?? 'unknown'] ??= {})
        for (const { interval, value } of points) {
          const end = Date.parse(interval.endTime)
          if (end <= from || end > to) continue
          const n = Number(value.int64Value ?? value.doubleValue ?? 0)
          total = (total ?? 0) + n
          const day = dayOf(end - 1)
          if (n) days[day] = (days[day] ?? 0) + n
        }
      }
      page = nextPageToken
    } while (page)
    return total === null ? null : Math.round(total)
  }

  const { day, daysLeft, monthStart, dayStart } = monthSoFar(now)
  const usedBefore = await loads(monthStart, dayStart, 3600)
  const usedToday = (await loads(dayStart, now, 60)) ?? 0
  const limit = dailyLimit({ used: usedBefore, daysLeft })

  const quota = await ask(`${USAGE}/projects/${project}/services/${SERVICE}/consumerQuotaMetrics/${encodeURIComponent(METRIC)}/limits/${encodeURIComponent('/d/project')}`, { token })
  const [bucket] = quota.quotaBuckets
  const was = Number(bucket.effectiveLimit)
  const changed = !dry && was !== limit
  if (changed) {
    const set = bucket.consumerOverride
    // Google refuses to lower a limit by more than a tenth unless told to.
    let work = await ask(`${USAGE}/${set ? set.name : `${quota.name}/consumerOverrides`}?force=true`, {
      token, method: set ? 'PATCH' : 'POST', body: { overrideValue: String(limit) },
    })
    for (let tries = 0; !work.done && tries < 15; tries++) {
      await wait(2000)
      work = await ask(`${USAGE}/${work.name}`, { token })
    }
    if (work.error) throw new Error(`Google refused the new limit: ${work.error.message}`)
    if (!work.done) throw new Error('Google took too long to set the new limit')
  }
  if (!dry) {
    await ask(`${database.replace(/\/$/, '')}/stats/limit.json`, {
      token: await pass(DATABASE_SCOPES), method: 'PUT', body: {
        day, loads: limit, used: usedToday, month: usedBefore === null ? null : usedBefore + usedToday, at: { '.sv': 'timestamp' },
      },
    })
  }
  return { day, daysLeft, usedBefore, usedToday, was, limit, changed, ...(dry && { byDay }) }
}

/** What Google Cloud calls. Send { "dry": true } for a trial run. */
export async function rollingLimit(req, res) {
  try {
    const result = await run({ project: process.env.MAPS_PROJECT, database: process.env.GAME_DATABASE, dry: req.body?.dry === true })
    console.log(JSON.stringify({ message: 'Daily limit', ...result }))
    res.status(200).json(result)
  } catch (e) {
    // A failed run has to look failed: that's what sends the email.
    console.error(e)
    res.status(500).json({ error: e.message })
  }
}
