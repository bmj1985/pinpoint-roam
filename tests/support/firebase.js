import { ref } from 'vue'

/** Stands in for src/lib/firebase.js: a made-up player, signed in unless a test says otherwise. */
const ME = { uid: 'me', name: 'Test Player', firstName: 'Test', photoURL: '' }
const signedOut = () => sessionStorage.getItem('test:signed-out') === 'yes'

export const firebaseConfigured = true
export const currentUser = ref(null)
export const authReady = ref(false)
export const getDb = () => ({})
export const loadFirebase = async () => {}
/** The database's functions, which the real module hands on once the Firebase library is in. */
export * as database from './database.js'

// Like the real thing, it takes a moment to find out who's signed in.
setTimeout(() => {
  if (!signedOut()) currentUser.value = ME
  authReady.value = true
}, 100)

export async function ensureUser() {
  if (!currentUser.value) throw new Error('Please sign in with Google to play challenges.')
  return { uid: ME.uid, displayName: ME.name, photoURL: null }
}
export async function signInWithGoogle() {
  sessionStorage.removeItem('test:signed-out')
  currentUser.value = ME
}
export async function signOutUser() {
  sessionStorage.setItem('test:signed-out', 'yes')
  currentUser.value = null
}
