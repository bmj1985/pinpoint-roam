import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'
import { getDatabase } from 'firebase/database'
import { ref } from 'vue'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

/** False until the Firebase settings are filled in, in which case online play is hidden. */
export const firebaseConfigured = Boolean(config.apiKey && config.databaseURL && config.projectId && config.appId)

let app

function firebaseApp() {
  if (!firebaseConfigured) throw new Error('Online play is not set up yet.')
  app ??= initializeApp(config)
  return app
}

export function getDb() {
  return getDatabase(firebaseApp())
}

/**
 * The signed-in Google user, as { uid, name, firstName, photoURL }, or null.
 * `authReady` turns true once Firebase has restored any earlier sign-in.
 * Email addresses are deliberately left out: they're never stored or shown.
 */
export const currentUser = ref(null)
export const authReady = ref(!firebaseConfigured)

function isGoogle(user) {
  return Boolean(user && !user.isAnonymous && user.providerData.some((p) => p.providerId === 'google.com'))
}

if (firebaseConfigured) {
  onAuthStateChanged(getAuth(firebaseApp()), (user) => {
    currentUser.value = isGoogle(user)
      ? {
          uid: user.uid,
          name: user.displayName ?? 'Player',
          firstName: (user.displayName ?? 'Player').split(/\s+/)[0],
          photoURL: user.photoURL ?? '',
        }
      : null
    authReady.value = true
  })
}

/** Opens Google's sign-in popup, or a full-page redirect if the browser blocks popups. */
export async function signInWithGoogle() {
  const auth = getAuth(firebaseApp())
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    await signInWithPopup(auth, provider)
  } catch (e) {
    if (e.code === 'auth/popup-blocked') return signInWithRedirect(auth, provider)
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return
    throw e
  }
}

export function signOutUser() {
  return signOut(getAuth(firebaseApp()))
}

/** The signed-in Google user's Firebase user, or an error asking them to sign in. */
export async function ensureUser() {
  const auth = getAuth(firebaseApp())
  await auth.authStateReady()
  if (!isGoogle(auth.currentUser)) throw new Error('Please sign in with Google to play family challenges.')
  return auth.currentUser
}
