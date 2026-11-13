---
name: Compatibilité Node des dépendances transitives
description: Pourquoi vérifier les moteurs transitifs lors des mises à jour de sécurité.
---

Vérifier les exigences Node de toutes les dépendances transitives, pas seulement celles des dépendances directes, avant de livrer une mise à jour.

**Why:** Lors de la remise à niveau de sécurité, une mise à jour corrective d'Octokit déclarant encore Node 20 a introduit indirectement une version de `content-type` exigeant Node 22. La compilation réussissait malgré cet avertissement ; elle ne prouvait donc pas la compatibilité déclarée de l'installation.

**How to apply:** Comparer les moteurs du fichier de verrouillage au runtime réellement configuré. Si une version compatible sans vulnérabilité est disponible, préférer ce choix ciblé à une migration implicite du runtime. Réévaluer les contraintes temporaires lors d'une migration Node explicitement prévue.
