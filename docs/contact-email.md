# Formulaire de contact : configuration et validation

## Canal choisi et portée de la confirmation

Le propriétaire a choisi sa messagerie professionnelle OVHcloud, offre
MX Plan / Zimbra Starter (SMTP), sans connexion Resend.
Paramètres officiels : `smtp.mail.ovh.net`, port `465`, TLS implicite.
Source : https://help.ovhcloud.com/csm/fr-mx-plan-getting-started?id=kb_article_view&sysparm_article=KB0051931
Le compte, son secret et l'adresse expéditrice autorisée restent à fournir avant activation.
Ne pas déduire un serveur de soumission SMTP des seuls enregistrements MX.

Le destinataire est fixé côté serveur : `m.guilloux@myg-import.com`.
L'expéditeur doit être une adresse autorisée par le compte SMTP ; l'adresse du
visiteur apparaît seulement dans `Reply-To`. Le succès indique uniquement que
le serveur SMTP a accepté le message, pas son arrivée en boîte de réception.
Aucun message n'est archivé par l'application.

## Paramètres à fournir via le gestionnaire de configuration/secrets

Configurer pour l'aperçu **et** la production, sans publier les valeurs dans Git :

| Variable | Rôle |
| --- | --- |
| `CONTACT_SMTP_HOST` | Serveur de soumission communiqué par l'hébergeur |
| `CONTACT_SMTP_PORT` | `465` (TLS implicite) ou `587` (STARTTLS obligatoire) |
| `CONTACT_SMTP_USER` | Identifiant de connexion, à saisir comme secret |
| `CONTACT_SMTP_PASSWORD` | Secret SMTP / mot de passe d'application, jamais le partager dans le chat |
| `CONTACT_SMTP_FROM` | Adresse expéditrice autorisée, sans nom d'affichage |
| `CONTACT_FORM_SECRET` | Secret aléatoire d'au moins 32 caractères ; sinon utilisation de `SESSION_SECRET` |

Toutes les instances doivent partager la même clé de formulaire. Le serveur
refuse l'envoi si les paramètres manquent. La page conserve alors le texte et
affiche téléphone / WhatsApp. Aucun repli silencieux vers `mailto`.
Certaines offres de messagerie désactivent l'authentification SMTP par mot de
passe : vérifier la méthode autorisée avec le propriétaire avant de configurer.
Ne jamais affaiblir TLS ou désactiver la vérification des certificats.

## Protections et limites

- JSON limité à 32 Ko pendant la lecture, champs bornés et validés côté serveur.
- Destinataire et enveloppe fixes ; aucune URL ni pièce jointe fournie au transport.
- Vérification d'origine, champ piège et jeton HMAC de formulaire, signé et daté,
  valide entre 3 secondes et 1 heure, vérifiable sur toutes les instances.
- Protection supplémentaire par instance : 5 tentatives / 15 minutes / adresse
  réseau annoncée par le proxy, avec table bornée. **Ce n'est pas une limite
  globale autoscale**, et une adresse de proxy falsifiable ne constitue pas une identité.
- Les jetons ne sont pas à usage unique entre instances. Les protections
  statistiques ne bloquent pas un robot déterminé. Activer des quotas d'envoi
  chez l'hébergeur ; prévoir un contrôle anti-robot ou une limitation distribuée
  si le formulaire reçoit du spam. Ne pas présenter ces limites comme une
  garantie anti-abus ou anti-doublons.
- Bouton bloqué pendant l'envoi ; aucune relance automatique. En cas de délai
  dépassé, une acceptation tardive reste possible : contacter MYG avant de
  réessayer pour éviter un doublon.
- Délais : lecture 5 s, connexion et accueil SMTP 8 s, inactivité 15 s,
  délai SMTP total 25 s, attente navigateur 35 s.
- Journaux : uniquement événement, code technique et référence aléatoire.
  Aucun texte, email client, identifiant ou réponse SMTP brute.

## Vérifications automatisées, sans vrais emails

`node --test scripts/test-contact.cjs`

Vérifie validation, injection, piège, origine, taille réelle, jetons entre
instances, paramètres absents, refus, timeout, TLS, enveloppe, Reply-To et
confirmation seulement après acceptation. Les transports sont simulés.

## Validation réelle effectuée et contrôles de publication restants

Le 2026-11-13 :

- La connexion TLS et l'authentification OVHcloud ont réussi, sans envoi initial.
- Après accord explicite, un unique test a été envoyé via `POST /api/contact`.
- Le serveur SMTP a accepté le message ; le propriétaire a ensuite confirmé
  sa réception **dans sa boîte de réception**, et non dans les indésirables.
- Référence de test : `75ad3ae4-1ace-4a59-9e2e-9f2eb9ecd2fe`.
- Le destinataire réel a donc été vérifié depuis l'aperçu. Le `Reply-To`
  est couvert par les tests automatisés ; aucune réponse manuelle du
  propriétaire n'a été vérifiée.
- Les paramètres partagés et la présence des secrets nécessaires à la
  production ont été vérifiés sans afficher leurs valeurs.
- Aucune publication n'a été déclenchée par l'agent. Les quotas du compte
  et le comportement de la version publique après publication restent à contrôler.

Pour une future vérification :

1. Confirmer l'hébergeur, la méthode d'authentification, l'expéditeur autorisé,
   ses quotas et les paramètres de production avec le propriétaire.
2. Demander l'autorisation explicite d'un unique message de test à destination
   de `m.guilloux@myg-import.com`. Identifier l'objet comme test et garder sa
   référence. Ne pas envoyer de test réel depuis les tests automatisés.
3. Contrôler l'acceptation SMTP, puis demander au propriétaire de confirmer
   l'arrivée effective et la réponse à l'adresse de test. Vérifier aussi les
   indésirables/quarantaines s'il ne le voit pas.
4. Distinguer dans le compte rendu : tests locaux, acceptation SMTP, réception
   confirmée. Tant que l'étape 3 n'est pas confirmée, la réception est **non validée**.
5. Publier uniquement après autorisation, puis vérifier le formulaire public.

## Autres adresses publiques — inchangées, transfert non présumé

`contact@myg-import.com` est encore utilisé dans :

- `src/components/Layout.tsx` (pied de page partagé) ;
- `src/components/VerticalSelector.tsx` (page d'entrée) ;
- `src/app/a-propos/page.tsx` (informations légales) ;
- `src/i18n/locales/fr.json` et `en.json` (texte des CGV).

Demander au propriétaire s'il veut conserver cet alias, en vérifier le transfert
ou remplacer les liens. Ne pas modifier ces adresses, la boîte mail, les règles
de transfert ou les DNS sans accord explicite.
