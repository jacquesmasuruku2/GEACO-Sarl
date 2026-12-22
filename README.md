# Site vitrine GEACO SARL

Application [React](https://react.dev/) + [Vite](https://vite.dev/), structurée pour un déploiement statique sur [Vercel](https://vercel.com/).

Toutes les pages publiques utilisent un préfixe de langue : `/fr/...` ou `/en/...`. La racine et les anciennes URL sans préfixe redirigent vers la langue enregistrée dans le navigateur (français par défaut). Le sélecteur de langue conserve le chemin courant. Le déploiement doit servir les fichiers/dossiers présents avant le fallback SPA.

## Démarrage local

```bash
npm install
npm run dev
```

## Déploiement Vercel

1. Pousser le dépôt GitHub et lier le projet dans Vercel.
2. **Root Directory** : si le dépôt contient plusieurs dossiers, régler sur **`geaco-sarl`** (là où se trouvent `package.json` et `vite.config.js`).
3. **Framework Preset** : **Vite**. Build : `npm run build`, sortie : **`dist`**.
4. **Variables d’environnement** (Settings → Environment Variables), pour **Production** (et Preview si besoin) — elles sont injectées **au moment du build** pour les clés `VITE_*` :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_PUBLIC_SITE_URL` (URL exacte du site, ex. `https://votre-projet.vercel.app`) pour les formulaires / SEO.
5. Redéployer après toute modification des variables (`VITE_*`).

**Projet Supabase GEACO** (réf. `hopqewazhhhqdgprllpw`) : récupérer **Project URL** et la clé **anon public** dans le dashboard → [API / clés](https://supabase.com/dashboard/project/hopqewazhhhqdgprllpw/settings/api). Les mêmes valeurs doivent figurer dans le fichier **`.env` local** (non versionné) et être **recopiées à l’identique** dans Vercel (Production), car Vite les intègre **au build** — le chat ou un e-mail ne configure pas Vercel tout seul.

Pour les aperçus sociaux des articles et des formations, les fonctions Vercel `/api/blog-preview/[slug]` et `/api/formation-preview/[slug]` lisent aussi ces identifiants à l’exécution. Elles acceptent `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` ou leurs équivalents `SUPABASE_URL` / `SUPABASE_ANON_KEY` ; seule la clé anon publique est nécessaire, jamais la clé `service_role`.

Après avoir rempli `.env`, lancer **`npm run check:env`** pour valider la présence des variables sans afficher les secrets.

Pour `/blog/:slug` et `/offres/formation/:slug`, `vercel.json` envoie les robots des médias sociaux vers les fonctions correspondantes, qui retournent les balises Open Graph et Twitter avec l’image publiée de l’article ou de la formation. Les anciens liens `/formations/:slug` restent compatibles et pointent vers leur nouvelle URL canonique. Les visiteurs continuent d’utiliser l’application SPA ; le fichier `vercel.json` renvoie ses routes vers `index.html` **sans** intercepter `/assets/*` ni les favicons.

Sur un hébergement statique Nginx, `npm run build` génère aussi des fichiers `index.html` avec les métadonnées sociales des contenus publiés (blog, équipe, emplois, formations et projets). Le build nécessite `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, ainsi que l’URL publique dans `VITE_PUBLIC_SITE_URL`. Nginx doit avoir `index index.html;` et `try_files $uri $uri/ /index.html;` afin de servir les pages générées avant le fallback SPA. Déployer tout le dossier `dist` après chaque publication de contenu ; sinon les robots sociaux ne verront que le HTML générique de l’application. Les crawlers peuvent mettre leurs aperçus en cache : après déploiement, rafraîchir l’URL avec le débogueur de partage du réseau concerné ou partager une URL mise à jour.

### Formulaires Contact & Partenariats

Les envois passent par **Supabase** : **contact** dans `public.site_lead_messages` (migration `005_site_lead_messages.sql`), **partenariat** dans `public.site_partnership_messages` (migration `006_site_partnership_messages.sql`). Exécuter `005` puis `006` après `001`–`004`. Les messages sont disponibles dans la boîte de réception admin et les policies `SELECT` sont réservées aux comptes `app_admins`. Pour que le panneau admin puisse enregistrer les logos des partenaires, appliquer `supabase/migrations/009_site_partners_logo_url.sql`. Si l’administration affiche `Could not find the 'logo_url' column of 'site_partners' in the schema cache`, exécuter `supabase/migrations/027_site_partners_logo_url_schema_cache.sql` dans le SQL Editor du même projet Supabase, puis réessayer après le rechargement du schéma API.

Le formulaire partenariat peut joindre une image JPEG, PNG ou WebP de 2 Mo maximum. Appliquer aussi `supabase/migrations/026_partnership_request_images.sql` après `006` et `007` : cette migration crée le bucket privé de téléversement et le champ de pièce jointe visible dans la boîte de réception admin.

### Comptes candidats, chatbot et newsletter

Appliquer `supabase/migrations/030_member_services.sql` après les migrations `001` à `029`. Cette migration active le suivi des candidatures aux formations et aux emplois, le stockage privé des PDF, le chat candidat et le quota du chatbot.

Les Edge Functions utilisent des secrets côté serveur uniquement. Dans le projet Supabase, configurer `GEMINI_API_KEY`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `SITE_URL` (URL publique exacte du site) et `NEWSLETTER_TOKEN_SECRET` (valeur aléatoire longue, générée indépendamment). `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont les variables fournies par Supabase; ne jamais exposer la clé `service_role` dans Vite.

`BREVO_API_KEY` doit être une clé API v3 active de Brevo (et non un identifiant ou mot de passe SMTP), et `BREVO_SENDER_EMAIL` doit être une adresse expéditeur vérifiée dans Brevo. Une réponse Brevo 401 indique généralement que la clé est invalide, révoquée ou mal copiée : remplacez-la dans les secrets Supabase, sans la mettre dans le code ou dans le dépôt.

Déployer `geaco-chatbot`, `newsletter-subscription` et `newsletter-campaign` avec le CLI Supabase. Le fichier `supabase/config.toml` laisse les deux routes publiques sans JWT pour permettre les questions du visiteur et les liens de confirmation/désinscription; la campagne exige un JWT et vérifie aussi le rôle admin. La clé Brevo doit autoriser l’envoi depuis l’adresse configurée comme expéditeur. Le chatbot reçoit le répertoire des pages officielles et des contenus publiés, puis fournit des références sous forme de liens cliquables.

L’inscription à la newsletter est activée dès que le formulaire est envoyé avec le consentement coché ; aucun lien de validation par e-mail n’est nécessaire. Les liens de confirmation déjà envoyés restent utilisables pour les anciens abonnements en attente.

Depuis le panneau Newsletter, une campagne peut réunir plusieurs projets, articles de blog, offres d’emploi et formations publiés dans un seul e-mail. Les contenus sont présentés séparément avec leur catégorie, titre d’affichage personnalisable, résumé, lien et image de couverture lorsqu’elle est disponible ; leur ordre peut être ajusté avant l’envoi. L’objet est proposé automatiquement, peut être personnalisé et est visible dans l’aperçu téléphone/ordinateur. Sans personnalisation, il est adapté à la langue du destinataire ; un objet personnalisé est envoyé tel quel à tous les abonnés.

Pour les tests avec un Supabase local, `supabase/config.toml` désactive explicitement la confirmation (`auth.email.enable_confirmations = false`). Sur le projet Supabase hébergé, ce fichier ne change pas les réglages à distance : désactiver **Confirm email** dans **Authentication → Sign In / Providers → Email**. Dans les deux cas, une inscription réussie ouvre directement une session et les adresses e-mail ne sont pas vérifiées.

Pour un test entièrement local, démarrer Supabase avec le CLI et Docker (`supabase start`), récupérer l’URL API et la clé anon locales avec `supabase status`, puis les utiliser comme `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans `.env` avant de redémarrer Vite. Si l’application pointe encore vers l’URL hébergée, le réglage local ne s’applique pas.

Si une inscription antérieure a déjà créé un utilisateur non confirmé, désactiver ce réglage ne garantit pas que cet ancien compte obtiendra une session. Dans **Authentication → Users**, vérifiez l’utilisateur concerné : confirmez-le manuellement si l’option est disponible, ou supprimez uniquement ce compte de test avant de refaire l’inscription.

### Page blanche ou « rien » sur mobile / ordinateur

1. Vercel → **Deployments** → dernier déploiement : statut **Ready** ? Ouvrir les **Build Logs** (erreur de build = site vide).
2. Sur le téléphone, ouvrir les **outils développeur** (Chrome à distance) ou tester l’URL `/` en **navigation privée** (cache).
3. Vérifier qu’aucune extension ne bloque les scripts ; vérifier la **4G** (le premier chargement du bundle peut prendre quelques secondes).
4. Confirmer les variables `VITE_*` ci-dessus pour la cible **Production**.

## Scripts

- `npm run dev` — serveur de développement
- `npm run build` — build production
- `npm run preview` — prévisualisation du build
- `npm run lint` — ESLint
- `npm run check:env` — vérifie que `.env` contient bien `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (sans afficher les clés)

### Compte administrateur du panel (`/auth-admin`)

Le panel vérifie la table Supabase `public.app_admins` (voir migration `supabase/migrations/001_site_content.sql`).

1. Dans le dashboard Supabase : **Settings → API**, copier **service_role** (secret, jamais côté navigateur).
2. Renseigner `.env` : `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL` (déjà utilisé par le site).
3. Se placer dans le dossier du projet, puis exécuter :

```bash
cd geaco-sarl
npm run admin:create-user
```

Sous Windows, si vous restez dans `C:\Users\jacqu` (sans `cd`), npm échoue car il ne trouve pas `package.json`. Alternative sans `cd` :

```bash
npm run admin:create-user --prefix "C:\Users\jacqu\geaco-sarl"
```

(Remplacez le chemin par celui de votre clone.) Vous pouvez aussi lancer directement :

```bash
node "C:\Users\jacqu\geaco-sarl\scripts\create-admin-user.mjs"
```

Par défaut le script crée ou met à jour **`jacquesmasuruku2@gmail.com`** avec le mot de passe **`Jacques12`**, confirme l’e-mail, et ajoute l’UUID dans **`app_admins`**. Surcharge possible :

```bash
set ADMIN_EMAIL=autre@mail.com
set ADMIN_PASSWORD=VotreMotDePasse
set SUPABASE_SERVICE_ROLE_KEY=eyJ...
npm run admin:create-user
```

(PowerShell : `$env:ADMIN_EMAIL="..."` etc.) En production, changez le mot de passe après la première connexion et ne commitez pas la clé service_role.
