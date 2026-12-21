import { watch } from 'vue'
import { currentUser, database, getDb } from './firebase'
import { dayOf, deviceOf, isLiveSite } from './usage'

/**
 * Which pages signed-in players open, and from where, for "Where players go"
 * on the admin page: pageViews/DAY/UID/ID, by the days in usage.js. Only the
 * page's name is saved (pageNames.js), never a challenge's code. The database
 * refuses the owner's own. If saving fails, the game carries on.
 */

/** The first day with any, for Delete my data. */
export const FIRST_VIEWS = '2026-12-21'
/** What `from` says for the first page of a visit. */
export const ENTRY = 'entry'

/** Follows `page()`, which gives { path, invited, card } (`card`: sent Home by the daily's card), or a null path while nothing is on screen yet. */
export function watchPages(page) {
  if (!isLiveSite()) return
  let last = ENTRY
  let refused = false

  async function save(uid, { path, invited, card }, from) {
    try {
      const list = `pageViews/${dayOf()}/${uid}`
      const { key } = database.push(database.ref(getDb(), list))
      await database.update(database.ref(getDb(), `${list}/${key}`), {
        path, from, device: deviceOf(), at: database.serverTimestamp(), ...(invited && { invited: true }), ...(card && { card: true }),
      })
    } catch (e) {
      if (/permission/i.test(e?.message)) refused = true // the owner, whose pages aren't counted: no need to keep asking
    }
  }

  watch([() => page().path, () => currentUser.value?.uid], ([path, uid], [, before]) => {
    if (uid !== before) {
      last = ENTRY
      refused = false
    }
    if (!path || !uid || path === last) return
    const from = last
    last = path
    if (!refused) save(uid, page(), from)
  }, { immediate: true })
}
