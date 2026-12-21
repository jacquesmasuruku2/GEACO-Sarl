import { Route, Routes, Navigate, useLocation, useParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ScrollToTop } from './components/ScrollToTop'
import { Home } from './pages/Home'
import { About } from './pages/About'
import { Faq } from './pages/Faq'
import { Services } from './pages/Services'
import { ServiceDetail } from './pages/ServiceDetail'
import { Projects } from './pages/Projects'
import { ProjectDetail } from './pages/ProjectDetail'
import { Partnerships } from './pages/Partnerships'
import { Contact } from './pages/Contact'
import { QuoteRequest } from './pages/QuoteRequest'
import { Legal } from './pages/Legal'
import { Blog } from './pages/Blog'
import { BlogPost } from './pages/BlogPost'
import { Newsletter } from './pages/Newsletter'
import { Personnel } from './pages/Personnel'
import { PersonnelDetail } from './pages/PersonnelDetail'
import { Gallery } from './pages/Gallery'
import { Formations } from './pages/Formations'
import { FormationDetail } from './pages/FormationDetail'
import { JobOffers } from './pages/JobOffers'
import { JobOfferDetail } from './pages/JobOfferDetail'
import { CardApplication } from './pages/CardApplication'
import { Account } from './pages/Account'
import { ChatbotStandalone } from './pages/ChatbotStandalone'
import { AuthAdmin } from './pages/admin/AuthAdmin'
import { AdminPanel } from './pages/admin/AdminPanel'
import { NotFound } from './pages/NotFound'
import { OfflineNotice } from './components/OfflineNotice'
import { formationPath } from './lib/formationDisplay'

function LegacyServiceRedirect() {
  const { slug } = useParams()
  return <Navigate to={slug ? `/domaines/${slug}` : '/domaines'} replace />
}

function LegacyOffersRedirect() {
  const location = useLocation()
  return <Navigate to={`/offres/emploi${location.search}${location.hash}`} replace />
}

function LegacyFormationRedirect() {
  const { slug } = useParams()
  const location = useLocation()
  const path = slug ? formationPath(slug) : '/offres/formation'
  return <Navigate to={`${path}${location.search}${location.hash}`} replace />
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <OfflineNotice />
      <Routes>
        <Route path="/my-account-login" element={<AuthAdmin />} />
        <Route path="/auth-admin/panel" element={<AdminPanel />} />
        <Route path="/auth-admin/panel/:moduleSlug" element={<AdminPanel />} />
        <Route path="/assistant-chat" element={<ChatbotStandalone />} />
        <Route path="/candidature-carte" element={<CardApplication />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/a-propos" element={<About />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/personnel/:slug" element={<PersonnelDetail />} />
          <Route path="/personnel" element={<Personnel />} />
          <Route path="/galerie" element={<Gallery />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/offres/emploi/:slug" element={<JobOfferDetail />} />
          <Route path="/offres/emploi" element={<JobOffers />} />
          <Route path="/offres/formation/:slug" element={<FormationDetail />} />
          <Route path="/offres/formation" element={<Formations />} />
          <Route path="/offres" element={<LegacyOffersRedirect />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/newsletter" element={<Newsletter />} />
          <Route path="/services/solution-cafe" element={<Navigate to="/projets/solution-cafe" replace />} />
          <Route path="/domaines" element={<Services />} />
          <Route path="/domaines/:slug" element={<ServiceDetail />} />
          <Route path="/services/:slug" element={<LegacyServiceRedirect />} />
          <Route path="/services" element={<Navigate to="/domaines" replace />} />
          <Route path="/projets/construction" element={<Projects />} />
          <Route path="/projets/agriculture" element={<Projects />} />
          <Route path="/projets/agricoles" element={<Projects />} />
          <Route path="/projets/wash" element={<Projects />} />
          <Route path="/projets/:slug" element={<ProjectDetail />} />
          <Route path="/projets" element={<Projects />} />
          <Route path="/formations/:slug" element={<LegacyFormationRedirect />} />
          <Route path="/formations" element={<LegacyFormationRedirect />} />
          <Route path="/partenariats" element={<Partnerships />} />
          <Route path="/devis" element={<QuoteRequest />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/compte" element={<Account />} />
          <Route path="/mentions-legales" element={<Legal />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}
