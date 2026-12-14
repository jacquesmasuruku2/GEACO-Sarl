# Validation de contenus — GEACO SARL

Document généré lors de la refonte structurelle (12 septembre 2026).  
**Aucune donnée inventée.** Les éléments ci-dessous doivent être confirmés ou corrigés par GEACO avant publication définitive.

## Identité juridique

| Élément | État actuel | Action |
| --- | --- | --- |
| Dénomination | GEACO SARL (site) | Confirmer |
| Page Facebook | Libellé « GEACO ASBL » | Clarifier SARL vs ASBL et liens officiels |
| NIF | `A2614327C` (valeur communiquée par GEACO) | Publié dans les informations légales |
| RCCM | `CD/BBO/RCCM/26-B-570` (valeur communiquée par GEACO) | Publié dans les informations légales |
| ID.NAT | `19-H5300-N78801J` (valeur communiquée par GEACO) | Publié dans les informations légales |
| CNSS | `10133800` (valeur communiquée par GEACO) | Publié dans les informations légales |

## Téléphones (contradiction)

| Numéro | Où il apparaissait | Décision temporaire |
| --- | --- | --- |
| `+243 808 368 955` | Contact, footer, JSON-LD | **Principal** (source unique `siteContact.js`) |
| `+243 836 895 855` | Header topbar, Solution Café | Conservé comme secondaire / TODO |
| `+243 977 472 158` | WhatsApp | Conservé comme WhatsApp Business |

## Implantations

| Lieu | Adresse | Statut |
| --- | --- | --- |
| Goma | 46, Avenue Erengeti, Quartier Kyeshero | Confirmé (siège) |
| Butembo | 275, Cellule MIHAKE, Quartier KAMESI MBONZO | Confirmé (agence) |
| Bweremana (Masisi) | Burora, en face de l’enclos de Mwami | **Confirmé par GEACO (12 sept. 2026)** |

Les chiffres clés affichent **3 implantations** : Goma, Butembo & Bweremana.

## Chiffres clés

| Élément | Décision |
| --- | --- |
| « 99 ans — horizon de la société » | Retiré de l’accueil (durée statutaire ≠ KPI commercial) |
| « 3 domaines d’expertise » | Conservé (Agriculture, Construction, WASH) |
| Implantations | **3** — Goma, Butembo & Bweremana |

## Projets & partenaires

| Élément | Action |
| --- | --- |
| Mention UNICEF (Bukavu) | Vérifier formulation, autorisation de publication, statut (réalisé / en cours / capacité) |
| Partenaires publiés via CMS | OK s’ils sont saisis et marqués publiés |
| Typologies projets illustratives | Ne pas présenter comme réalisations sans preuve éditoriale |

## Galerie

| Élément | Action |
| --- | --- |
| Titres « Image GEACO N » | Remplacés par légendes descriptives génériques (lieu/domaine) ; enrichir via admin CMS |
| Droits de publication des photos terrain | À confirmer |

## Stack technique

- Framework : **Vite + React Router** (pas Next.js App Router)
- i18n : FR / EN via `messages.js`
- CMS : Supabase (`site_*` tables)
