# Fiscalité automobile française — vérification du 17 octobre 2026

## Sources et périmètre

- [Service Public — tarifs régionaux 2026](https://www.service-public.gouv.fr/particuliers/actualites/A18021), publié le 26 février 2026.
- [Prix du cheval fiscal par département](https://www.service-public.gouv.fr/simulateur/calcul/PrixCV), vérifié le 16 mars 2026.
- [Malus CO₂ et historique import](https://www.service-public.gouv.fr/particuliers/vosdroits/F35947), vérifié le 21 février 2026.
- [Malus masse](https://www.service-public.gouv.fr/particuliers/vosdroits/F35950).
- [Réductions pour familles nombreuses](https://www.service-public.gouv.fr/particuliers/vosdroits/F35951), vérifié le 24 mars 2026.
- [CIBS, article L421-7-2](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000044595989/LEGISCTA000051179568) : décote, version du 01/03/2025 au 01/01/2027, ancienneté arrondie au mois supérieur.
- [Simulateur administratif complet](https://www.service-public.gouv.fr/simulateur/calcul/cout-certificat-immatriculation) pour les situations non couvertes.

Le calcul intégré concerne une première immatriculation française entre le **1er avril et le 31 décembre 2026**, pour des voitures particulières réceptionnées UE, émissions **WLTP**, première immatriculation d’origine **2021–2026**. Les tarifs régionaux sont ceux de cette période, DROM inclus. Cette borne évite d’appliquer rétroactivement la majoration francilienne de mars ou le tarif Hauts-de-France d’avril. Aucun tarif régional historique ou 2027 n’est extrapolé.

Les véhicules antérieurs au 1er janvier 2015 ont un malus nul. Pour 2015–2020 (hors exonération), NEDC ou absence de réception UE, le total est bloqué et le visiteur est dirigé vers le simulateur officiel. Les transformations et situations de personnes morales ne sont pas couvertes. Ces limites sont visibles dans le formulaire.

## Points à préserver lors d’une actualisation

- Le barème CO₂ est choisi à la **première immatriculation d’origine**, pas à l’importation. Le barème 2024 court jusqu’au **28 février 2025** ; le barème 2025 débute le **1er mars 2025**. En revanche, les règles masse 2025 commencent en janvier.
- Les tables CO₂ sont au gramme près, sans interpolation : seuil 108 g et plafond 80 000 € à 192 g pour 2026. Le barème 2024 atteint déjà son plafond de 60 000 € à 194 g ; ne pas simplement décaler l’intégralité de la table 2026.
- La page CO₂ de Service Public contient une coquille « 1115 g » entre 114 g et 116 g dans la table 2026 ; il s’agit de la ligne 115 g / 210 €.
- Le kilogramme au seuil est **taxé** : 1 500 kg → 10 € en 2026. Exemple officiel : 1 950 kg → 6 775 €. En 2025, 1 950 kg → 4 520 €.
- Plafonner la somme CO₂ + masse selon le barème d’origine, puis appliquer la décote aux montants. Un mois commencé est compté ; les anniversaires sont calendaires (y compris fins de mois).
- E85 : réduction de 40 % des **émissions**, uniquement si émissions initiales ≤ 250 g/km, jamais réduction de 40 % du montant.
- PHEV avec autonomie électrique urbaine homologuée **strictement supérieure à 50 km** : exonération masse avant 2025, puis abattement de 200 kg limité à 15 % de la masse. Autres hybrides : 100 kg à partir de 2024.
- Famille nombreuse : 20 g et 200 kg **par enfant**, à partir de trois enfants, sous les conditions de la fiche administrative. Le remboursement éventuel est affiché séparément : le malus complet reste à payer à l’immatriculation.
- Les exonérations de malus électriques/hydrogène et handicap ne suppriment pas automatiquement la taxe régionale. Hauts-de-France : réduction régionale électrique/hydrogène de 50 % sur la période couverte.
- Taxe régionale arrondie à l’euro ; demi-tarif pour les voitures de plus de dix ans. Frais fixes 11 € + 2,76 €. Les montants de malus après décote restent au centime, conformément aux exemples de Service Public.

## Vérification

```sh
node scripts/test-french-registration.cjs
node scripts/test-belgian-registration.cjs
npx tsc --noEmit
npm run build
```

Le test navigateur `scripts/test-french-registration-browser.cjs` nécessite le workflow Server et Chromium avec `--remote-debugging-port=9222`. Il contrôle les dates, un exemple officiel d’import, le remboursement familial, les erreurs explicites, le changement de pays et la largeur mobile. Le moteur belge n’est pas modifié.
