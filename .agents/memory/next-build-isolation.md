---
name: Isolation des compilations Next.js
description: Pourquoi les compilations de développement et de production doivent rester séparées.
---

Conserver des dossiers de compilation distincts pour l’aperçu et la production.

**Why:** Le 2026-10-08, l’aperçu actif chargeait des fichiers de production dans son dossier partagé : fichiers JS/CSS en 404, module de compilation manquant et Stock Europe en erreur 500. Redémarrer seul restaure temporairement le service sans prévenir une nouvelle collision.

**How to apply:** Lors des changements de configuration ou de scripts de nettoyage, préserver cette isolation et ne jamais supprimer les fichiers générés utilisés par un serveur actif. Vérifier les ressources JS/CSS, pas uniquement la réponse HTML.
