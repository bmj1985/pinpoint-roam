import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { currentUser, database, getDb } from '../lib/firebase'

/**
 * The challenges a player hid from their own lists (hiddenChallenges/UID, which
 * only they can read). Everyone else still sees them, their links work, and
 * they count in All-time.
 */
export const useHiddenStore = defineStore('hidden', () => {
  const codes = ref({}) // { code: true }
  const loaded = ref(false)
  const last = ref(null) // the one just hidden, { code, name }, to undo
  let stop = null

  watch(currentUser, (user) => {
    stop?.()
    stop = null
    codes.value = {}
    loaded.value = false
    last.value = null
    if (!user) return
    stop = database.onValue(database.ref(getDb(), `hiddenChallenges/${user.uid}`), (snap) => {
      codes.value = snap.val() ?? {}
      loaded.value = true
    }, () => (loaded.value = true)) // without it, the lists simply show everything
  }, { immediate: true })

  const save = (code, value) =>
    database.set(database.ref(getDb(), `hiddenChallenges/${currentUser.value.uid}/${code}`), value)

  async function hide(code, name) {
    await save(code, true)
    last.value = { code, name }
  }
  async function undo() {
    await save(last.value.code, null)
    last.value = null
  }
  /** Puts one back on the lists, however long ago it was hidden. */
  async function unhide(code) {
    await save(code, null)
    if (last.value?.code === code) last.value = null
  }
  const forgetLast = () => (last.value = null)

  return { codes, loaded, last, hide, undo, unhide, forgetLast }
})
