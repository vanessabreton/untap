import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/alegreya/400.css'
import '@fontsource/alegreya/400-italic.css'
import '@fontsource/alegreya/500.css'
import '@fontsource/alegreya/600.css'
import '@fontsource/alegreya/700.css'
import '@fontsource/im-fell-english/400.css'
import '@fontsource/oswald/500.css'
import '@fontsource/oswald/700.css'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'

// A new version takes over as soon as it is downloaded: the page reloads itself instead of showing the old one.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
