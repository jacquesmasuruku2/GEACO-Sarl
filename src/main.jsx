import { StrictMode } from 'react'
import { render } from 'react-dom'
import { Router } from 'wouter'
import { HelmetProvider } from 'react-helmet-async'
import { I18nProvider } from './i18n/I18nProvider'
import { ThemeProvider } from './theme/ThemeProvider'
import { localeBasename } from './i18n/localeRouting'
import './styles/global.css'
import App from './App.jsx'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Application root element not found.')

render(
  <StrictMode>
    <HelmetProvider>
      <Router base={localeBasename(window.location.pathname)}>
        <I18nProvider>
          <ThemeProvider>
            <App />
          </ThemeProvider>
        </I18nProvider>
      </Router>
    </HelmetProvider>
  </StrictMode>,
  rootElement,
)
