import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { routeFailedAuthLink } from './context/AuthContext'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'

/** Boots the app. Loaded by main.jsx whenever the visitor is not a logged-out guest on "/". */
routeFailedAuthLink()

// Entry animations play on the first screen of a session only (AUDIT V9):
// every tab switch used to replay the whole staggered fade-up.
const SEEN_KEY = 'runko_seen'
if (sessionStorage.getItem(SEEN_KEY)) document.documentElement.classList.add('motion-seen')
else setTimeout(() => {
  sessionStorage.setItem(SEEN_KEY, '1')
  document.documentElement.classList.add('motion-seen')
}, 1500)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
