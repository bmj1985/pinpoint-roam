import { beforeEach, describe, expect, test, vi } from 'vitest'

const auth = vi.hoisted(() => ({ currentUser: null, authStateReady: async () => {}, tell: null, popup: null, redirect: null, signOut: null, updateProfile: null, reauth: null }))
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }))
const { initializeApp } = await import('firebase/app')
vi.mock('firebase/database', () => ({ getDatabase: () => 'db' }))
vi.mock('firebase/auth', () => ({
  getAuth: () => auth,
  onAuthStateChanged: (_, fn) => (auth.tell = fn),
  GoogleAuthProvider: class { setCustomParameters() {} },
  signInWithPopup: (...args) => auth.popup(...args),
  signInWithRedirect: (...args) => auth.redirect(...args),
  signOut: (...args) => auth.signOut(...args),
  updateProfile: (...args) => auth.updateProfile(...args),
  reauthenticateWithPopup: (...args) => auth.reauth(...args),
}))

/** The game's Firebase module, with the library itself fetched too unless `fetched` is false. */
async function load(configured = true, fetched = configured) {
  vi.resetModules()
  if (configured) for (const key of ['API_KEY', 'DATABASE_URL', 'PROJECT_ID', 'APP_ID']) vi.stubEnv(`VITE_FIREBASE_${key}`, 'test')
  else vi.unstubAllEnvs()
  const firebase = await import('../../src/lib/firebase')
  if (fetched) await firebase.loadFirebase()
  return firebase
}
const user = (extra) => ({ uid: 'u1', displayName: 'Ana de Armas', photoURL: 'photo', email: 'ana@example.com', providerData: [{ providerId: 'google.com' }], ...extra })

beforeEach(() => {
  Object.assign(auth, { currentUser: null, tell: null, popup: vi.fn(), redirect: vi.fn(), signOut: vi.fn(), reauth: vi.fn(),
    updateProfile: vi.fn(async (who, { displayName }) => { who.displayName = displayName }),
  })
  const kept = {}
  vi.stubGlobal('localStorage', { getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v), removeItem: (k) => delete kept[k] })
  initializeApp.mockClear()
})

test('without settings, online play is off', async () => {
  const firebase = await load(false)
  expect(firebase.firebaseConfigured).toBe(false)
  expect(firebase.authReady.value).toBe(true)
  expect(firebase.getDb).toThrow('Online play is not set up yet.')
})

describe('the Firebase library is most of the download, so it is fetched apart from the game', () => {
  test('nothing of it runs until it is asked for', async () => {
    const firebase = await load(true, false)
    expect(auth.tell).toBeNull()
    expect(firebase.authReady.value).toBe(false)
    expect(firebase.database).toBeNull()
    expect(firebase.getDb).toThrow('Online play is still loading. Please try again in a moment.')
    await firebase.loadFirebase()
    await firebase.loadFirebase() // asking again changes nothing
    expect(initializeApp).toHaveBeenCalledTimes(1)
    expect(auth.tell).toBeInstanceOf(Function)
    expect(firebase.getDb()).toBe('db')
    expect(firebase.database.getDatabase()).toBe('db')
  })
  test('signing in, or checking who is signed in, fetches it first', async () => {
    const firebase = await load(true, false)
    await firebase.signInWithGoogle()
    expect(auth.popup).toHaveBeenCalledTimes(1)
    const again = await load(true, false)
    auth.currentUser = user()
    expect((await again.ensureUser()).uid).toBe('u1')
  })
  test('without settings there is nothing to fetch', async () => {
    const firebase = await load(false)
    await expect(firebase.loadFirebase()).rejects.toThrow('Online play is not set up yet.')
  })
})

describe('who is signed in', () => {
  test('name and photo are kept, never the email address', async () => {
    const { authReady, currentUser } = await load()
    expect(authReady.value).toBe(false)
    auth.tell(user())
    expect(authReady.value).toBe(true)
    expect(currentUser.value).toEqual({ uid: 'u1', name: 'Ana de Armas', firstName: 'Ana', photoURL: 'photo' })
    auth.tell(user({ displayName: null, photoURL: null }))
    expect(currentUser.value).toEqual({ uid: 'u1', name: 'Player', firstName: 'Player', photoURL: '' })
    auth.tell(null)
    expect(currentUser.value).toBeNull()
  })
  test.each([['anonymous', { isAnonymous: true }], ['from elsewhere', { providerData: [] }]])("accounts that are %s don't count", async (_, extra) => {
    const { currentUser, ensureUser } = await load()
    auth.currentUser = user(extra)
    auth.tell(auth.currentUser)
    expect(currentUser.value).toBeNull()
    await expect(ensureUser()).rejects.toThrow('Please sign in with Google to play challenges.')
  })
  test('a Google account can play challenges', async () => {
    const { ensureUser, getDb } = await load()
    auth.currentUser = user()
    expect((await ensureUser()).uid).toBe('u1')
    expect(getDb()).toBe('db')
  })
})

describe('signing in', () => {
  test('uses a popup, or a redirect if the browser blocks it', async () => {
    const { signInWithGoogle, signOutUser } = await load()
    await signInWithGoogle()
    expect(auth.redirect).not.toHaveBeenCalled()
    auth.popup.mockRejectedValue({ code: 'auth/popup-blocked' })
    await signInWithGoogle()
    expect(auth.redirect).toHaveBeenCalledTimes(1)
    await signOutUser()
    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })
  test('closing the popup is not an error, but anything else is', async () => {
    const { signInWithGoogle } = await load()
    auth.popup.mockRejectedValue({ code: 'auth/popup-closed-by-user' })
    await expect(signInWithGoogle()).resolves.toBeUndefined()
    auth.popup.mockRejectedValue(new Error('offline'))
    await expect(signInWithGoogle()).rejects.toThrow('offline')
  })
})

describe('choosing a name in Settings', () => {
  const google = [{ providerId: 'google.com', displayName: 'Ana de Armas' }]
  const signedIn = async () => {
    const firebase = await load()
    auth.currentUser = user({ providerData: google, getIdToken: vi.fn() })
    auth.tell(auth.currentUser)
    return firebase
  }
  test("it's saved with the account, and the sign-in renewed: the database checks names against it", async () => {
    const { currentUser, saveName } = await signedIn()
    await saveName('Annie A.')
    expect(auth.updateProfile).toHaveBeenCalledWith(auth.currentUser, { displayName: 'Annie A.' })
    expect(auth.currentUser.getIdToken).toHaveBeenCalledWith(true)
    expect(currentUser.value).toMatchObject({ uid: 'u1', name: 'Annie A.', firstName: 'Annie' })
  })
  test("a name that couldn't be saved changes nothing", async () => {
    const { currentUser, saveName } = await signedIn()
    auth.updateProfile.mockRejectedValue(new Error('offline'))
    await expect(saveName('Annie A.')).rejects.toThrow('offline')
    expect(currentUser.value.name).toBe('Ana de Armas')
  })
  test('if signing in again brings the Google name back, the chosen one is put back', async () => {
    const { currentUser, saveName, signInWithGoogle } = await signedIn()
    await saveName('Annie A.')
    auth.popup.mockImplementation(async () => {
      auth.currentUser.displayName = 'Ana de Armas'
      auth.tell(auth.currentUser)
    })
    await signInWithGoogle()
    expect(currentUser.value.name).toBe('Annie A.')
    await saveName('Ana de Armas') // back to the Google name: nothing left to put back
    auth.updateProfile.mockClear()
    await signInWithGoogle()
    expect(auth.updateProfile).not.toHaveBeenCalled()
  })
  test('the email address and Google name are only handed to the page that asks', async () => {
    const { accountDetails, saveName } = await signedIn()
    await saveName('Annie A.')
    expect(accountDetails()).toEqual({ email: 'ana@example.com', googleName: 'Ana de Armas' })
    auth.currentUser = null
    expect(accountDetails()).toBeNull()
  })
})

describe('deleting an account', () => {
  test('Google first asks who it is; closing that, or another account, stops it', async () => {
    const { confirmGoogle } = await load()
    auth.currentUser = user()
    expect(await confirmGoogle()).toBe(true)
    auth.reauth.mockRejectedValue({ code: 'auth/popup-closed-by-user' })
    expect(await confirmGoogle()).toBe(false)
    auth.reauth.mockRejectedValue({ code: 'auth/user-mismatch' })
    await expect(confirmGoogle()).rejects.toThrow('different Google account')
    auth.reauth.mockRejectedValue({ code: 'auth/popup-blocked' })
    await expect(confirmGoogle()).rejects.toThrow('Allow pop-ups')
    auth.reauth.mockRejectedValue(new Error('offline'))
    await expect(confirmGoogle()).rejects.toThrow('offline')
  })
  test('removes the sign-in itself', async () => {
    const { deleteAccount } = await load()
    auth.currentUser = user({ delete: vi.fn() })
    await deleteAccount()
    expect(auth.currentUser.delete).toHaveBeenCalledTimes(1)
  })
})
