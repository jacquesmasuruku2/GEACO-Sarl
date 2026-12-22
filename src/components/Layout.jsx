import { useLayoutEffect, useState } from 'react'
import { useLocation } from '../lib/routerCompat'
import { Header } from './Header'
import { Footer } from './Footer'
import { JsonLdOrganization } from './JsonLdOrganization'
import { GeacoChatbot } from './GeacoChatbot'

export function Layout({ children }) {
  const { pathname } = useLocation()
  const [transition, setTransition] = useState(() => ({ pathname, direction: 'bottom' }))
  const direction =
    pathname === transition.pathname
      ? transition.direction
      : transition.direction === 'bottom'
        ? 'top'
        : 'bottom'

  useLayoutEffect(() => {
    if (pathname === transition.pathname) return
    setTransition({ pathname, direction })
  }, [direction, pathname, transition.pathname])

  return (
    <>
      <JsonLdOrganization />
      <Header />
      <main className={`site-main${pathname === '/' ? ' site-main--home' : ''}`}>
        <div key={pathname} className={`page-transition page-transition--from-${direction}`}>
          {children}
        </div>
      </main>
      <Footer />
      <GeacoChatbot />
    </>
  )
}
