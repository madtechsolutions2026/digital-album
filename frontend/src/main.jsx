import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import AlbumPage from './pages/AlbumPage'
import './index.css'

// Client albums live outside the studio console:
//   /e/<slug>  - share link sent to the couple / guests
//   /gallery   - open an album with event code + password
const path = window.location.pathname

// Old invite links (/register?event_code=XXXX, from earlier QR codes) now
// forward to that event's client album instead of the sign-up form.
const legacyCode = /^\/register\/?$/i.test(path) && new URLSearchParams(window.location.search).get('event_code')
if (legacyCode) {
  const apiBase = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '')
  // Asks for this one code only; the full event list is studio-only.
  fetch(`${apiBase}/api/gallery/legacy/${encodeURIComponent(legacyCode)}`)
    .then((r) => r.json())
    .then((d) => {
      const slug = d?.data?.share_slug
      window.location.replace(slug ? `/e/${slug}` : '/gallery')
    })
    .catch(() => window.location.replace('/gallery'))
}
const albumMatch = path.match(/^\/e\/([^/]+)\/?$/)
const route = albumMatch
  ? { album: true, slug: decodeURIComponent(albumMatch[1]) }
  : { album: /^\/gallery\/?$/.test(path), slug: undefined }

if (!legacyCode) ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {route.album ? <AlbumPage slug={route.slug} /> : <App />}
  </React.StrictMode>
)
