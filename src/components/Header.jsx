import { useState, useLayoutEffect, useEffect } from 'react'
import { NavLink, Link, useLocation } from '../lib/routerCompat.jsx'
import { useI18n } from '../i18n/useI18n'
import { SERVICE_ROUTES, serviceNavLabel } from '../data/servicesNav'
import { formatNavLabel } from '../lib/formatNavLabel'
import { SITE_CONTACT } from '../data/siteContact'
import { ThemeToggle } from './ThemeToggle'
import { LanguageToggle } from './LanguageToggle'
import { SocialFollowBlock } from './SocialFollowBlock'

/** Au-delà de ce décalage vertical, la topbar (ligne RDC + email/tél.) se replie. */
const TOPBAR_HIDE_SCROLL_Y = 36
const HEADER_SCROLL_DELTA = 8

function IconPhone() {
  return (
    <svg className="site-topbar__icon" viewBox="0 0 24 24" aria-hidden="true" width="15" height="15">
      <path
        fill="currentColor"
        d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.02l-2.2 2.19Z"
      />
    </svg>
  )
}

function IconLocation() {
  return (
    <svg className="site-topbar__icon" viewBox="0 0 24 24" aria-hidden="true" width="15" height="15">
      <path
        fill="currentColor"
        d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 10a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z"
      />
    </svg>
  )
}

function IconAccount() {
  return (
    <svg
      className="site-header__account-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      width="20"
      height="20"
      fill="none"
    >
      <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.5 20a6.5 6.5 0 0 1 13 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Header() {
  const { t, locale } = useI18n()
  const [open, setOpen] = useState(false)
  const [mobileAboutOpen, setMobileAboutOpen] = useState(false)
  const [mobileProjectsOpen, setMobileProjectsOpen] = useState(false)
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false)
  const [desktopOffersOpen, setDesktopOffersOpen] = useState(false)
  const [mobileOffersOpen, setMobileOffersOpen] = useState(false)
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false)
  const [isHeaderHidden, setIsHeaderHidden] = useState(false)
  const location = useLocation()

  const servicesActive = location.pathname.startsWith('/services') || location.pathname.startsWith('/domaines')
  const projectsActive = location.pathname.startsWith('/projets')
  const offersActive = location.pathname.startsWith('/offres')
  const aboutActive =
    location.pathname.startsWith('/a-propos') ||
    location.pathname.startsWith('/personnel') ||
    location.pathname.startsWith('/partenariats')
  const resourcesActive =
    location.pathname.startsWith('/blog') ||
    location.pathname === '/newsletter' ||
    location.pathname.startsWith('/galerie') ||
    location.pathname.startsWith('/gallery') ||
    location.pathname === '/faq'

  useLayoutEffect(() => {
    let lastScrollY = window.scrollY

    const sync = () => {
      const currentScrollY = window.scrollY
      document.documentElement.classList.toggle(
        'site-header-topbar-hidden',
        currentScrollY > TOPBAR_HIDE_SCROLL_Y,
      )

      if (currentScrollY <= TOPBAR_HIDE_SCROLL_Y) {
        setIsHeaderHidden(false)
        lastScrollY = currentScrollY
        return
      }

      const scrollDelta = currentScrollY - lastScrollY
      if (Math.abs(scrollDelta) < HEADER_SCROLL_DELTA) return

      setIsHeaderHidden(scrollDelta > 0)
      lastScrollY = currentScrollY
    }

    setIsHeaderHidden(false)
    sync()
    window.addEventListener('scroll', sync, { passive: true })
    return () => {
      window.removeEventListener('scroll', sync)
    }
  }, [location.pathname])

  useEffect(() => {
    setDesktopOffersOpen(false)
    setMobileOffersOpen(false)
    setMobileServicesOpen(false)
    setMobileResourcesOpen(false)
  }, [location.pathname])

  const closeAll = () => {
    setOpen(false)
    setDesktopOffersOpen(false)
    setMobileAboutOpen(false)
    setMobileProjectsOpen(false)
    setMobileServicesOpen(false)
    setMobileOffersOpen(false)
    setMobileResourcesOpen(false)
  }

  const navLabel = (key) => formatNavLabel(t(key), locale)

  return (
    <header
      className={`site-header${location.pathname === '/' ? ' site-header--home' : ''}${isHeaderHidden ? ' site-header--scroll-hidden' : ''}`}
      inert={isHeaderHidden}
    >
      <div className="site-topbar">
        <div className="site-topbar__inner">
          <div className="site-topbar__contact">
            <span className="site-topbar__region">
              <IconLocation />
              <span>{SITE_CONTACT.offices.goma.city} · {SITE_CONTACT.offices.goma.shortAddress}</span>
            </span>
            <a
              className="site-topbar__btn site-topbar__btn--phone"
              href={`tel:${SITE_CONTACT.phonePrimaryTel}`}
              title={SITE_CONTACT.phonePrimaryDisplay}
            >
              <IconPhone />
              <span>{SITE_CONTACT.phonePrimaryDisplay}</span>
            </a>
          </div>
          <div className="site-topbar__welcome">
            <span className="site-topbar__welcome-text">{SITE_CONTACT.legalNameLong}</span>
          </div>
          <div className="site-topbar__social">
            <SocialFollowBlock
              variant="iconsOnly"
              navLabel={t('footer.socialNav')}
              facebookLabel={t('footer.followFacebook')}
              linkedinLabel={t('footer.followLinkedin')}
            />
          </div>
        </div>
      </div>
      <div className="site-header__inner">
        <NavLink to="/" className="site-logo" onClick={closeAll}>
          <img className="site-logo__image" src="/banniere.png" alt={t('brand.long')} />
        </NavLink>

        <nav className="nav-desktop" aria-label="Principal">
          <NavLink to="/" end>
            {navLabel('nav.home')}
          </NavLink>

          <div className={`nav-dropdown${aboutActive ? ' nav-dropdown--active' : ''}`}>
            <NavLink className="nav-dropdown__trigger" to="/a-propos" end={false}>
              {navLabel('nav.about')}
              <span className="nav-dropdown__caret" aria-hidden="true">
                ▾
              </span>
            </NavLink>
            <div className="nav-dropdown__panel" role="menu">
              <Link className="nav-dropdown__link" to="/a-propos" role="menuitem">
                {navLabel('nav.aboutOverview')}
              </Link>
              <Link className="nav-dropdown__link" to="/personnel" role="menuitem">
                {navLabel('nav.personnel')}
              </Link>
              <Link className="nav-dropdown__link" to="/partenariats" role="menuitem">
                {navLabel('nav.partnerships')}
              </Link>
            </div>
          </div>

          <div className={`nav-dropdown${servicesActive ? ' nav-dropdown--active' : ''}`}>
            <NavLink className="nav-dropdown__trigger" to="/domaines" end={false}>
              {navLabel('nav.solutions')}
              <span className="nav-dropdown__caret" aria-hidden="true">
                ▾
              </span>
            </NavLink>
            <div className="nav-dropdown__panel" role="menu">
              {SERVICE_ROUTES.map(({ slug, detailKey }) => (
                <Link
                  key={slug}
                  className="nav-dropdown__link"
                  to={`/domaines/${slug}`}
                  role="menuitem"
                >
                  {formatNavLabel(serviceNavLabel(detailKey, t), locale)}
                </Link>
              ))}
            </div>
          </div>

          <div className={`nav-dropdown${projectsActive ? ' nav-dropdown--active' : ''}`}>
            <NavLink className="nav-dropdown__trigger" to="/projets" end={false}>
              {navLabel('nav.projects')}
              <span className="nav-dropdown__caret" aria-hidden="true">
                ▾
              </span>
            </NavLink>
            <div className="nav-dropdown__panel" role="menu">
              <Link className="nav-dropdown__link" to="/projets/agriculture" role="menuitem">
                {navLabel('nav.projectsAgriculture')}
              </Link>
              <Link className="nav-dropdown__link" to="/projets/solution-cafe" role="menuitem">
                {navLabel('nav.projectsSolutionCafe')}
              </Link>
              <Link className="nav-dropdown__link" to="/projets/construction" role="menuitem">
                {navLabel('nav.projectsConstruction')}
              </Link>
              <Link className="nav-dropdown__link" to="/projets/wash" role="menuitem">
                {navLabel('nav.projectsWash')}
              </Link>
            </div>
          </div>

          <div
            className={`nav-dropdown nav-dropdown--click${offersActive ? ' nav-dropdown--active' : ''}${desktopOffersOpen ? ' nav-dropdown--open' : ''}`}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setDesktopOffersOpen(false)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setDesktopOffersOpen(false)
            }}
          >
            <button
              type="button"
              className="nav-dropdown__trigger"
              aria-haspopup="true"
              aria-expanded={desktopOffersOpen}
              aria-controls="nav-offers-menu"
              onClick={() => setDesktopOffersOpen((value) => !value)}
            >
              {navLabel('nav.offers')}
              <span className="nav-dropdown__caret" aria-hidden="true">
                ▾
              </span>
            </button>
            <div id="nav-offers-menu" className="nav-dropdown__panel" role="menu">
              <Link className="nav-dropdown__link" to="/offres/emploi" role="menuitem">
                {t('offers.jobsTitle')}
              </Link>
              <Link className="nav-dropdown__link" to="/offres/formation" role="menuitem">
                {t('offers.trainingsTitle')}
              </Link>
            </div>
          </div>

          <div className={`nav-dropdown${resourcesActive ? ' nav-dropdown--active' : ''}`}>
            <button type="button" className="nav-dropdown__trigger" aria-haspopup="true">
              {navLabel('nav.resources')}
              <span className="nav-dropdown__caret" aria-hidden="true">
                ▾
              </span>
            </button>
            <div className="nav-dropdown__panel" role="menu">
              <Link className="nav-dropdown__link" to="/blog" role="menuitem">
                {navLabel('nav.blog')}
              </Link>
              <Link className="nav-dropdown__link" to="/newsletter" role="menuitem">
                {navLabel('nav.newsletter')}
              </Link>
              <Link className="nav-dropdown__link" to="/galerie" role="menuitem">
                {navLabel('nav.gallery')}
              </Link>
              <Link className="nav-dropdown__link" to="/faq" role="menuitem">
                {navLabel('nav.faq')}
              </Link>
            </div>
          </div>

          <NavLink to="/contact">{navLabel('nav.contact')}</NavLink>
        </nav>

        <div className="site-header__utility">
          <Link
            className="site-header__account"
            to="/compte"
            aria-label={navLabel('nav.account')}
            title={navLabel('nav.account')}
          >
            <IconAccount />
          </Link>
          <LanguageToggle />
          <ThemeToggle />
        </div>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="nav-mobile"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
        >
          {open ? '×' : '☰'}
        </button>
      </div>

      <nav id="nav-mobile" className={`nav-mobile${open ? ' is-open' : ''}`} aria-label="Mobile">
        <NavLink to="/" end onClick={closeAll}>
          {navLabel('nav.home')}
        </NavLink>

        <div className="nav-mobile__group">
          <button
            type="button"
            className="nav-mobile__group-toggle"
            aria-expanded={mobileAboutOpen}
            onClick={() => setMobileAboutOpen((v) => !v)}
          >
            {navLabel('nav.about')} {mobileAboutOpen ? '▴' : '▾'}
          </button>
          {mobileAboutOpen ? (
            <div className="nav-mobile__sub">
              <NavLink to="/a-propos" onClick={closeAll}>
                {navLabel('nav.aboutOverview')}
              </NavLink>
              <NavLink to="/personnel" onClick={closeAll}>
                {navLabel('nav.personnel')}
              </NavLink>
              <NavLink to="/partenariats" onClick={closeAll}>
                {navLabel('nav.partnerships')}
              </NavLink>
            </div>
          ) : null}
        </div>

        <div className="nav-mobile__group">
          <button
            type="button"
            className="nav-mobile__group-toggle"
            aria-expanded={mobileOffersOpen}
            onClick={() => setMobileOffersOpen((value) => !value)}
          >
            {navLabel('nav.offers')} {mobileOffersOpen ? '▴' : '▾'}
          </button>
          {mobileOffersOpen ? (
            <div className="nav-mobile__sub">
              <NavLink to="/offres/emploi" onClick={closeAll}>
                {t('offers.jobsTitle')}
              </NavLink>
              <NavLink to="/offres/formation" onClick={closeAll}>
                {t('offers.trainingsTitle')}
              </NavLink>
            </div>
          ) : null}
        </div>

        <div className="nav-mobile__group">
          <button
            type="button"
            className="nav-mobile__group-toggle"
            aria-expanded={mobileServicesOpen}
            onClick={() => setMobileServicesOpen((v) => !v)}
          >
            {navLabel('nav.solutions')} {mobileServicesOpen ? '▴' : '▾'}
          </button>
          {mobileServicesOpen ? (
            <div className="nav-mobile__sub">
              <NavLink to="/domaines" onClick={closeAll}>
                {navLabel('nav.solutions')}
              </NavLink>
              {SERVICE_ROUTES.map(({ slug, detailKey }) => (
                <NavLink key={slug} to={`/domaines/${slug}`} onClick={closeAll}>
                  {formatNavLabel(serviceNavLabel(detailKey, t), locale)}
                </NavLink>
              ))}
            </div>
          ) : null}
        </div>

        <div className="nav-mobile__group">
          <button
            type="button"
            className="nav-mobile__group-toggle"
            aria-expanded={mobileProjectsOpen}
            onClick={() => setMobileProjectsOpen((v) => !v)}
          >
            {navLabel('nav.projects')} {mobileProjectsOpen ? '▴' : '▾'}
          </button>
          {mobileProjectsOpen ? (
            <div className="nav-mobile__sub">
              <NavLink to="/projets/agriculture" onClick={closeAll}>
                {navLabel('nav.projectsAgriculture')}
              </NavLink>
              <NavLink to="/projets/solution-cafe" onClick={closeAll}>
                {navLabel('nav.projectsSolutionCafe')}
              </NavLink>
              <NavLink to="/projets/construction" onClick={closeAll}>
                {navLabel('nav.projectsConstruction')}
              </NavLink>
              <NavLink to="/projets/wash" onClick={closeAll}>
                {navLabel('nav.projectsWash')}
              </NavLink>
            </div>
          ) : null}
        </div>

        <div className="nav-mobile__group">
          <button
            type="button"
            className="nav-mobile__group-toggle"
            aria-expanded={mobileResourcesOpen}
            onClick={() => setMobileResourcesOpen((v) => !v)}
          >
            {navLabel('nav.resources')} {mobileResourcesOpen ? '▴' : '▾'}
          </button>
          {mobileResourcesOpen ? (
            <div className="nav-mobile__sub">
              <NavLink to="/blog" onClick={closeAll}>
                {navLabel('nav.blog')}
              </NavLink>
              <NavLink to="/newsletter" onClick={closeAll}>
                {navLabel('nav.newsletter')}
              </NavLink>
              <NavLink to="/galerie" onClick={closeAll}>
                {navLabel('nav.gallery')}
              </NavLink>
              <NavLink to="/faq" onClick={closeAll}>
                {navLabel('nav.faq')}
              </NavLink>
            </div>
          ) : null}
        </div>

        <NavLink to="/contact" onClick={closeAll}>
          {navLabel('nav.contact')}
        </NavLink>
        <NavLink to="/devis" onClick={closeAll}>
          {navLabel('nav.quote')}
        </NavLink>
        <div className="nav-mobile__utilities">
          <NavLink
            className="nav-mobile__account"
            to="/compte"
            onClick={closeAll}
            aria-label={navLabel('nav.account')}
            title={navLabel('nav.account')}
          >
            <IconAccount />
          </NavLink>
          <LanguageToggle className="lang-switch lang-switch--mobile" />
          <ThemeToggle />
        </div>
        <SocialFollowBlock
          variant="iconsOnly"
          navLabel={t('footer.socialNav')}
          facebookLabel={t('footer.followFacebook')}
          linkedinLabel={t('footer.followLinkedin')}
        />
      </nav>
    </header>
  )
}
