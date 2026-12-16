import { beforeEach, describe, expect, test, vi } from 'vitest'

const auth = vi.hoisted(() => ({ currentUser: null, authStateReady: async () => {}, tell: null, popup: null, redirect: null, signOut: null }))
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }))
vi.mock('firebase/database', () => ({ getDatabase: () => 'db' }))
vi.mock('firebase/auth', () => ({
  getAuth: () => auth,
  onAuthStateChanged: (_, fn) => (auth.tell = fn),
  GoogleAuthProvider: class { setCustomParameters() {} },
  signInWithPopup: (...args) => auth.popup(...args),
  signInWithRedirect: (...args) => auth.redirect(...args),
  signOut: (...args) => auth.signOut(...args),
}))

async function load(configured = true) {
  vi.resetModules()
  if (configured) for (const key of ['API_KEY', 'DATABASE_URL', 'PROJECT_ID', 'APP_ID']) vi.stubEnv(`VITE_FIREBASE_${key}`, 'test')
  return import('../../src/lib/firebase')
}
const user = (extra) => ({ uid: 'u1', displayName: 'Ana de Armas', photoURL: 'photo', email: 'ana@example.com', providerData: [{ providerId: 'google.com' }], ...extra })

beforeEach(() => Object.assign(auth, { currentUser: null, tell: null, popup: vi.fn(), redirect: vi.fn(), signOut: vi.fn() }))

test('without settings, online play is off', async () => {
  const firebase = await load(false)
  expect(firebase.firebaseConfigured).toBe(false)
  expect(firebase.authReady.value).toBe(true)
  expect(firebase.getDb).toThrow('Online play is not set up yet.')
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
