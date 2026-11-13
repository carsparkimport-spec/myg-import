---
name: Polices sans réseau à la compilation
description: Pourquoi les polices du site doivent rester disponibles localement.
---

Conserver les polices et leurs licences dans le projet, sans téléchargement Google Fonts pendant la compilation.

**Why:** Le 2026-11-13, une publication a échoué dans le chargeur Google Fonts de Next.js : son extraction d’extension de fichier retournait `null`. La disponibilité du réseau ne suffit donc pas à rendre cette étape fiable ; le format des réponses externes peut aussi casser la compilation.

**How to apply:** Lors d’un changement typographique, utiliser des fichiers locaux autorisés et conserver leurs licences. Vérifier la compilation de production et le chargement des polices depuis le serveur du site.
