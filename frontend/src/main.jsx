import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import AlbumPage from './pages/AlbumPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import PlatformPage from './pages/PlatformPage'
import LandingPage from './pages/LandingPage'
import LegalPage from './pages/LegalPage'
import { LEGAL } from './content/legal'
import { authAPI } from './lib/api'
import { albumStore } from './lib/albumStore'
import { applyStudio } from './config/studio'
import './index.css'

// Mad Album routes:
//   /                         - Mad Album landing page
//   /privacy, /terms, ...    - policies (content/legal.js)
//   /login                    - sign in (studios and the MadTech owner)
//   /register                 - a new studio registers itself
//   /admin                    - studio console (signed-in studio)
//   /platform                 - owner panel (MadTech)
//   /<studio>/<album link>    - client album, in that studio's theme
//   /e/<album link>           - older album links; moved to /<studio>/... on open
//   /gallery                  - open an album with event code + password
const path = window.location.pathname.replace(/\/+$/, '') || '/'
const root = ReactDOM.createRoot(document.getElementById('root'))
const render = (el) => root.render(<React.StrictMode>{el}</React.StrictMode>)

const RESERVED = new Set(['admin', 'api', 'assets', 'e', 'gallery', 'login', 'platform', 'register', 'storage', 'docs'])

async function start() {
  // Old invite QR codes (/register?event_code=XXXX) forward to that album
  const legacyCode = /^\/register$/i.test(path) && new URLSearchParams(window.location.search).get('event_code')
  if (legacyCode) {
    const apiBase = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '')
    try {
      const d = await (await fetch(`${apiBase}/api/gallery/legacy/${encodeURIComponent(legacyCode)}`)).json()
      const { share_slug: slug, studio_slug: studio } = d?.data || {}
      window.location.replace(slug ? (studio ? `/${studio}/${slug}` : `/e/${slug}`) : '/gallery')
    } catch {
      window.location.replace('/gallery')
    }
    return
  }

  if (path === '/') return render(<LandingPage />)
  if (Object.hasOwn(LEGAL, path)) return render(<LegalPage path={path} />)
  if (path === '/login') return render(<LoginPage />)
  if (path === '/register') return render(<RegisterPage />)
  if (path === '/platform' || path.startsWith('/platform/')) return render(<PlatformPage />)

  if (path === '/admin' || path.startsWith('/admin/')) {
    // The console needs to know which studio is signed in before it renders
    let me = null
    try { me = (await authAPI.me()).data?.data } catch { /* treated as signed out */ }
    if (!me || me.role !== 'studio') {
      window.location.replace(me?.home || '/login')
      return
    }
    applyStudio(me.studio)
    albumStore.useStudio(me.studio.slug)
    document.title = `${me.studio.name} | Mad Album`
    return render(<App />)
  }

  if (path === '/gallery') return render(<AlbumPage slug={undefined} />)

  const old = path.match(/^\/e\/([^/]+)$/)
  if (old) return render(<AlbumPage slug={decodeURIComponent(old[1])} />)

  const album = path.match(/^\/([a-z0-9-]+)\/([A-Za-z0-9]+)$/)
  if (album && !RESERVED.has(album[1])) return render(<AlbumPage slug={album[2]} />)

  return render(<LandingPage />)
}

start()
