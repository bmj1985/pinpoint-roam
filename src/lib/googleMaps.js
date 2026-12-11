let loadPromise

/**
 * Loads the Google Maps JavaScript API once and resolves with `google.maps`.
 * Libraries are pulled in on demand with `google.maps.importLibrary(...)`.
 */
export function loadGoogleMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps)
  if (loadPromise) return loadPromise

  const key = import.meta.env.VITE_GOOGLE_MAPS_KEY
  if (!key) {
    return Promise.reject(new Error('VITE_GOOGLE_MAPS_KEY is missing. Copy .env.example to .env.local and add your key.'))
  }

  loadPromise = new Promise((resolve, reject) => {
    const callbackName = '__pinpointGoogleMapsReady'
    window[callbackName] = () => {
      delete window[callbackName]
      resolve(window.google.maps)
    }
    const script = document.createElement('script')
    const params = new URLSearchParams({ key, v: 'weekly', loading: 'async', callback: callbackName })
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`
    script.async = true
    script.onerror = () => {
      loadPromise = undefined
      reject(new Error('Failed to load the Google Maps JavaScript API.'))
    }
    document.head.append(script)
  })
  return loadPromise
}
