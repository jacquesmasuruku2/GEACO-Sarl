import { useEffect, useState } from 'react'
import { useSearchParams, Link } from '../lib/routerCompat.jsx'
import { useI18n } from '../i18n/useI18n'
import { Seo } from '../components/Seo'
import { ContactThanksBanner } from '../components/ContactThanksBanner'
import { PersonnelApplicationForm } from '../components/PersonnelApplicationForm'
import { LanguageToggle } from '../components/LanguageToggle'
import { supabase, isSupabaseConfigured } from '../lib/supabase'

/**
 * Page de candidature carte accessible par lien d’invitation.
 */
export function CardApplication() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const token = params.get('access')?.trim() ?? ''
  const merci = params.get('merci') === '1'
  const [accessStatus, setAccessStatus] = useState('checking')

  useEffect(() => {
    if (merci) {
      setAccessStatus('valid')
      return undefined
    }
    if (!token) {
      setAccessStatus('missing')
      return undefined
    }
    if (!isSupabaseConfigured || !supabase) {
      setAccessStatus('error')
      return undefined
    }

    let active = true
    setAccessStatus('checking')
    async function verifyInvitation() {
      try {
        const { data, error } = await supabase.rpc('is_personnel_application_link_valid', {
          p_token: token,
        })
        if (!active) return
        setAccessStatus(error ? 'error' : data === true ? 'valid' : 'invalid')
      } catch {
        if (active) setAccessStatus('error')
      }
    }
    verifyInvitation()

    return () => {
      active = false
    }
  }, [merci, token])

  return (
    <>
      <Seo
        title={t('cardApplication.metaTitle')}
        description={t('cardApplication.metaDesc')}
        path="/candidature-carte"
        noindex
      />

      <div className="gform-page">
        <div className="gform-page__banner" aria-hidden="true" />
        <div className="gform-page__inner">
          <header className="gform-card gform-card--header">
            <div className="gform-card__accent" aria-hidden="true" />
            <div className="gform-card__top">
              <p className="gform-card__brand">GEACO SARL</p>
              <LanguageToggle className="gform-lang" />
            </div>
            <h1 className="gform-card__title">{t('cardApplication.title')}</h1>
            <p className="gform-card__desc">{t('cardApplication.lead')}</p>
            <p className="gform-card__note">{t('cardApplication.approvalNote')}</p>
            <p className="gform-card__required-hint">{t('cardApplication.requiredHint')}</p>
          </header>

          {merci ? (
            <div className="gform-card gform-card--thanks">
              <ContactThanksBanner
                title={t('cardApplication.thanksTitle')}
                body={t('cardApplication.thanksBody')}
                closing={t('cardApplication.thanksClosing')}
                brand={t('cardApplication.thanksBrand')}
              />
              <p className="gform-card__back">
                <Link to="/">{t('cardApplication.backHome')}</Link>
              </p>
            </div>
          ) : accessStatus === 'checking' ? (
            <div className="gform-card" role="status">
              <p>{t('cardApplication.invitationChecking')}</p>
            </div>
          ) : accessStatus === 'valid' ? (
            <PersonnelApplicationForm
              variant="gform"
              accessToken={token}
              redirectTo={`/candidature-carte?${new URLSearchParams({ access: token, merci: '1' })}`}
            />
          ) : (
            <div className="gform-card" role="alert">
              <h2 className="gform-card__title">{t('cardApplication.invitationRequiredTitle')}</h2>
              <p className="gform-card__desc">
                {accessStatus === 'error'
                  ? t('cardApplication.invitationError')
                  : t('cardApplication.invitationRequiredBody')}
              </p>
            </div>
          )}

          <footer className="gform-page__footer">
            <p>{t('cardApplication.formFooter')}</p>
            <Link to="/">{t('cardApplication.backHome')}</Link>
          </footer>
        </div>
      </div>
    </>
  )
}
