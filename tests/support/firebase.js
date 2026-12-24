import { ref } from 'vue'

/** Stands in for src/lib/firebase.js: a made-up player, signed in unless a test says otherwise. */
const GOOGLE_NAME = 'Test Player'
const savedName = sessionStorage.getItem('test:name') ?? GOOGLE_NAME
const ME = { uid: 'me', name: savedName, firstName: savedName.split(' ')[0], photoURL: '' }
const signedOut = () => sessionStorage.getItem('test:signed-out') === 'yes'

export const firebaseConfigured = true
export const currentUser = ref(null)
export const authReady = ref(false)
export const signingIn = ref(false)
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
/** Like the real thing, the new name goes with the account, so a reload keeps it. */
export async function saveName(name) {
  if (sessionStorage.getItem('test:refuse-name') === 'yes') throw new Error('No connection')
  sessionStorage.setItem('test:name', name)
  Object.assign(ME, { name, firstName: name.split(' ')[0] })
  Object.assign(currentUser.value, ME)
}
export const accountDetails = () => (currentUser.value ? { email: 'test@example.com', googleName: GOOGLE_NAME } : null)
/** Google's "is it you?" popup before deleting: closed without an answer if a test says so. */
export const confirmGoogle = async () => sessionStorage.getItem('test:close-popup') !== 'yes'
export async function deleteAccount() {
  sessionStorage.setItem('test:account-deleted', 'yes')
  await signOutUser()
}
