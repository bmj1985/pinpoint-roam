const GOOGLE_PHOTO = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//

/**
 * A profile picture's address if it's one of Google's, or ''. An account can be given a picture from any site, which
 * could then note everyone who sees it on a leaderboard. The database rules only take Google's too.
 */
export const googlePhoto = (url) => (GOOGLE_PHOTO.test(url ?? '') ? url : '')
