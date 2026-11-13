# Mises à jour de sécurité des dépendances

## Périmètre

Les deux fichiers de verrouillage sont concernés : celui du site Next.js et
celui du sandbox Vite. Les dépendances du sandbox ne sont pas ignorées sous
prétexte qu'il ne sert pas le site public.

Audit de référence du 2026-11-13 : **117 signalements**
(4 critiques, 59 élevés, 47 modérés, 7 faibles).
Après mises à jour et résolution des dépendances transitives :
**0 signalement** au même audit de dépendances.
Cela ne constitue pas un audit du code, des secrets ou de l'infrastructure.

## Choix de compatibilité

- Next.js reste dans la branche 15, version 15.5.29 ou ultérieure compatible,
  avec la configuration ESLint correspondante. Pas de migration vers Next.js 16.
- Le sandbox reste dans la branche Vite 7, à partir de 7.3.8.
- Zod passe à la branche corrigée 4 (à partir de 4.6.7). Aucun composant du
  sandbox ne l'importait lors de cette mise à jour ; les maquettes n'ont pas été
  redessinées ou remplacées.
- PostCSS est forcé vers une version corrigée compatible 8.5.32 ou ultérieure :
  Next.js 15 déclare encore une ancienne version exacte vulnérable.
- Les consommateurs de minimatch 7–10 sont orientés vers minimatch 11.0.8
  ou ultérieur pour couvrir également la faille d'amplification sans correctif
  dans leur ancienne branche. La compilation et ESLint vérifient leurs usages.
- `@octokit/request` est fixé à **10.0.14**, sans signalement à l'audit.
  Les versions 10.0.15 et suivantes introduisent `content-type` 3, dont le
  moteur déclaré nécessite Node.js 22, alors que le projet utilise Node.js 20.
  Le test du client GitHub simule une réponse sans accès au compte ni réseau.
  Réévaluer ce verrou lors d'une migration explicite du moteur Node.js ;
  ne pas supprimer la contrainte sans vérifier les moteurs transitifs.
- Les autres dépendances transitives sont actualisées via leurs parents et
  les fichiers de verrouillage, sans ajout de dépendances directes inutilisées.

## Vérifications

- `npm run build`
- `BASE_PATH=/__mockup/ PORT=23636 npm --prefix artifacts/mockup-sandbox run build`
- `node --test scripts/test-contact.cjs scripts/test-belgian-registration.cjs scripts/test-belgian-vehicle-prefill.cjs scripts/test-french-registration.cjs`
- `node --test scripts/test-dependency-compatibility.cjs`
- Audit de dépendances des deux fichiers de verrouillage.
- Démarrage de production et contrôles HTTP des routes principales, des
  ressources locales et du traitement des images.

Les tests de formulaire utilisent un transport simulé : ne pas réenvoyer
d'email réel sans autorisation. La réception réelle du formulaire avait déjà
été confirmée séparément par le propriétaire.

## Publication

Ces corrections doivent être republiées pour protéger la version publique.
L'agent ne déclenche pas de publication. Le succès local ne démontre pas que
la version publique utilise déjà les nouvelles dépendances.
