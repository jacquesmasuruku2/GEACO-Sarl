insert into public.site_projects (
  slug,
  title,
  tag,
  project_category,
  image_url,
  description,
  impact,
  location,
  sort_order,
  published
)
values (
  'solution-cafe',
  'Solution Café',
  'Agriculture · Café',
  'agricole',
  'https://images.unsplash.com/photo-1447933601408-4c668d815b56?auto=format&fit=crop&w=1800&q=80',
  $description$
<h2>Activité du projet</h2>
<p>Solution Café est un projet agricole opérationnel de GEACO SARL. GEACO achète le café auprès des producteurs et opérateurs locaux, assure son traitement et son décorticage, puis commercialise le café décortiqué.</p>
<h2>Chaîne opérationnelle</h2>
<ol>
  <li><strong>Achat :</strong> approvisionnement auprès des producteurs et opérateurs locaux.</li>
  <li><strong>Traitement et décorticage :</strong> préparation du café pour obtenir un produit décortiqué prêt à la vente.</li>
  <li><strong>Commercialisation :</strong> vente du café décortiqué sur les circuits de marché.</li>
</ol>
<h2>Ce que couvre le projet</h2>
<ul>
  <li>Achat de café</li>
  <li>Traitement et décorticage</li>
  <li>Vente du café décortiqué</li>
  <li>Ancrage agricole au Nord-Kivu</li>
</ul>
$description$,
  'Valorisation locale de la filière café et accès au marché pour le café traité.',
  'Nord-Kivu',
  0,
  true
)
on conflict (slug) do nothing;
