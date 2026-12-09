import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import AlbumPage from './pages/AlbumPage'
import './index.css'

// Client albums live outside the studio console:
//   /e/<slug>  - share link sent to the couple / guests
//   /gallery   - open an album with event code + password
const path = window.location.pathname
const albumMatch = path.match(/^\/e\/([^/]+)\/?$/)
const route = albumMatch
  ? { album: true, slug: decodeURIComponent(albumMatch[1]) }
  : { album: /^\/gallery\/?$/.test(path), slug: undefined }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {route.album ? <AlbumPage slug={route.slug} /> : <App />}
  </React.StrictMode>
)
