import { Route, Switch, useLocation, useParams } from 'wouter'
import { Navigate } from './lib/routerCompat'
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

function PublicSite() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/a-propos" component={About} />
        <Route path="/faq" component={Faq} />
        <Route path="/personnel/:slug" component={PersonnelDetail} />
        <Route path="/personnel" component={Personnel} />
        <Route path="/galerie" component={Gallery} />
        <Route path="/gallery" component={Gallery} />
        <Route path="/offres/emploi/:slug" component={JobOfferDetail} />
        <Route path="/offres/emploi" component={JobOffers} />
        <Route path="/offres/formation/:slug" component={FormationDetail} />
        <Route path="/offres/formation" component={Formations} />
        <Route path="/offres" component={LegacyOffersRedirect} />
        <Route path="/blog/:slug" component={BlogPost} />
        <Route path="/blog" component={Blog} />
        <Route path="/newsletter" component={Newsletter} />
        <Route path="/services/solution-cafe">
          <Navigate to="/projets/solution-cafe" replace />
        </Route>
        <Route path="/domaines" component={Services} />
        <Route path="/domaines/:slug" component={ServiceDetail} />
        <Route path="/services/:slug" component={LegacyServiceRedirect} />
        <Route path="/services">
          <Navigate to="/domaines" replace />
        </Route>
        <Route path="/projets/construction" component={Projects} />
        <Route path="/projets/agriculture" component={Projects} />
        <Route path="/projets/agricoles" component={Projects} />
        <Route path="/projets/wash" component={Projects} />
        <Route path="/projets/:slug" component={ProjectDetail} />
        <Route path="/projets" component={Projects} />
        <Route path="/formations/:slug" component={LegacyFormationRedirect} />
        <Route path="/formations" component={LegacyFormationRedirect} />
        <Route path="/partenariats" component={Partnerships} />
        <Route path="/devis" component={QuoteRequest} />
        <Route path="/contact" component={Contact} />
        <Route path="/compte" component={Account} />
        <Route path="/mentions-legales" component={Legal} />
        <Route path="*" component={NotFound} />
      </Switch>
    </Layout>
  )
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <OfflineNotice />
      <Switch>
        <Route path="/my-account-login" component={AuthAdmin} />
        <Route path="/auth-admin/panel" component={AdminPanel} />
        <Route path="/auth-admin/panel/:moduleSlug" component={AdminPanel} />
        <Route path="/assistant-chat" component={ChatbotStandalone} />
        <Route path="/candidature-carte" component={CardApplication} />
        <Route component={PublicSite} />
      </Switch>
    </>
  )
}
