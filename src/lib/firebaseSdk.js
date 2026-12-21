/**
 * The Firebase library itself. It's more than half of everything the game
 * downloads, and nothing on the start screen needs it, so only firebase.js
 * imports this file, and only once it's asked to: the browser then fetches it
 * on its own, after the game is on screen.
 */
export { initializeApp } from 'firebase/app'
export { GoogleAuthProvider, getAuth, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signInWithRedirect, signOut, updateProfile } from 'firebase/auth'
export * as database from 'firebase/database'
