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

// The Firebase library (see firebaseSdk.js) and the game's app in it, once loadFirebase has fetched them.
let sdk
let app
let loading

/**
 * The database's functions (ref, get, update, onValue…), or null until the
 * library is in. Anyone signed in has it: the sign-in comes from the library.
 */
export let database = null

/**
 * Fetches the Firebase library, once, and starts watching who's signed in.
 * The game asks as soon as its first screen is up (main.js); signing in and
 * ensureUser ask too, in case that hasn't finished. Fails without the settings.
 */
export function loadFirebase() {
  if (!firebaseConfigured) return Promise.reject(new Error('Online play is not set up yet.'))
  loading ??= import('./firebaseSdk.js').then((library) => {
    sdk = library
    database = library.database
    app = sdk.initializeApp(config)
    sdk.onAuthStateChanged(sdk.getAuth(app), (user) => {
      currentUser.value = isGoogle(user)
        ? {
            uid: user.uid,
            ...namesOf(user.displayName),
            photoURL: user.photoURL ?? '',
          }
        : null
      authReady.value = true
    })
    return sdk
  })
  loading.catch(() => (loading = undefined)) // a failed download can be tried again
  return loading
}

export function getDb() {
  if (!firebaseConfigured) throw new Error('Online play is not set up yet.')
  if (!sdk) throw new Error('Online play is still loading. Please try again in a moment.')
  return database.getDatabase(app)
}

/**
 * The signed-in Google user, as { uid, name, firstName, photoURL }, or null.
 * `authReady` turns true once Firebase has restored any earlier sign-in.
 * Email addresses are deliberately left out: the game never saves them, and
 * only Settings shows one, to its owner (accountDetails).
 */
export const currentUser = ref(null)
export const authReady = ref(!firebaseConfigured)

const namesOf = (name) => ({ name: name ?? 'Player', firstName: (name ?? 'Player').split(/\s+/)[0] })
const googleNameOf = (user) => user.providerData.find((p) => p.providerId === 'google.com')?.displayName ?? 'Player'

/** The signed-in player's own { email, googleName }, for Settings only, or null. */
export function accountDetails() {
  const user = sdk?.getAuth(app).currentUser
  return isGoogle(user) ? { email: user.email ?? '', googleName: googleNameOf(user) } : null
}

/** The name each account chose on this device, in case signing in again brings the Google name back. */
const nameKey = (uid) => `pinpoint-roam:name:${uid}`
function rememberName(uid, name) {
  try {
    if (name) localStorage.setItem(nameKey(uid), name)
    else localStorage.removeItem(nameKey(uid))
  } catch {}
}
function rememberedName(uid) {
  try {
    return localStorage.getItem(nameKey(uid))
  } catch {
    return null
  }
}

/**
 * Changes the name the player goes by. It's saved with their Firebase account
 * and so in their sign-in, which the database rules check every name against.
 */
export async function saveName(name) {
  const user = await ensureUser()
  await sdk.updateProfile(user, { displayName: name })
  await user.getIdToken(true) // a sign-in that carries the new name
  rememberName(user.uid, name === googleNameOf(user) ? null : name)
  if (currentUser.value?.uid === user.uid) Object.assign(currentUser.value, namesOf(name))
}

/**
 * Has Google check it's really them, which Firebase wants before an account
 * can be deleted. False if they closed Google's window.
 */
export async function confirmGoogle() {
  const user = await ensureUser()
  const provider = new sdk.GoogleAuthProvider()
  provider.setCustomParameters({ login_hint: user.email ?? '' })
  try {
    await sdk.reauthenticateWithPopup(user, provider)
    return true
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return false
    if (e.code === 'auth/user-mismatch') throw new Error('That was a different Google account. Pick the one you play with.')
    if (e.code === 'auth/popup-blocked') throw new Error('Allow pop-ups for this site, then try again: Google needs to check it’s you.')
    throw e
  }
}

/** Deletes the sign-in itself (name, photo and email), which also signs out. Right after confirmGoogle. */
export async function deleteAccount() {
  await (await ensureUser()).delete()
}

async function restoreName() {
  const user = sdk.getAuth(app).currentUser
  const name = user && rememberedName(user.uid)
  if (name && user.displayName === googleNameOf(user) && name !== user.displayName) await saveName(name).catch(() => {})
}

function isGoogle(user) {
  return Boolean(user && !user.isAnonymous && user.providerData.some((p) => p.providerId === 'google.com'))
}

/** Whether Google's sign-in is open. The page mustn't reload meanwhile, or the sign-in is lost. */
export const signingIn = ref(false)

/** Opens Google's sign-in popup, or a full-page redirect if the browser blocks popups. */
export async function signInWithGoogle() {
  const { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await loadFirebase()
  const auth = getAuth(app)
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  signingIn.value = true
  try {
    await signInWithPopup(auth, provider)
    await restoreName()
  } catch (e) {
    if (e.code === 'auth/popup-blocked') return signInWithRedirect(auth, provider)
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return
    throw e
  } finally {
    signingIn.value = false
  }
}

export async function signOutUser() {
  const { getAuth, signOut } = await loadFirebase()
  return signOut(getAuth(app))
}

/** The signed-in Google user's Firebase user, or an error asking them to sign in. */
export async function ensureUser() {
  const { getAuth } = await loadFirebase()
  const auth = getAuth(app)
  await auth.authStateReady()
  if (!isGoogle(auth.currentUser)) throw new Error('Please sign in with Google to play challenges.')
  return auth.currentUser
}
