import { initializeApp } from 'firebase/app'
import { getAuth, signInAnonymously } from 'firebase/auth'
import { getDatabase } from 'firebase/database'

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

/** Signs in anonymously once; the same user id is kept across reloads in this browser. */
export async function ensureUser() {
  const auth = getAuth(firebaseApp())
  await auth.authStateReady()
  return auth.currentUser ?? (await signInAnonymously(auth)).user
}
