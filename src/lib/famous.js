/** The "Famous places" region's key. On its own so that knowing it doesn't take the whole list (famousPlaces.js). */
export const FAMOUS = 'famous'

/** The list of landmarks, fetched only when a game needs it. */
export const loadFamousPlaces = () => import('./famousPlaces.js')
