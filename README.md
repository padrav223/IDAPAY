# IDAPay

**IDAPay** est un simulateur de paiement Mobile Money destiné aux développeurs qui souhaitent apprendre, intégrer et tester des parcours de paiement dans un environnement sandbox, avant une intégration auprès d'un véritable opérateur.

> **Sandbox uniquement :** IDAPay ne traite aucun paiement réel, ne déplace aucun fonds et ne remplace pas une API officielle d'opérateur ou d'agrégateur.

## Objectifs

- Comprendre le cycle de vie d'une transaction de paiement.
- Tester les réponses de paiement (en attente, succès, échec).
- Expérimenter les notifications webhook et leur signature HMAC.
- Tester les remboursements et les scénarios d'erreur.
- Donner aux développeurs juniors et expérimentés un environnement pratique d'apprentissage.

## État du projet

Le dépôt contient une première implémentation Node.js et une démonstration HTML. Les tests fournis dans cette version ont été exécutés : **22 tests réussis, 0 échec**.

Cette réussite confirme le comportement couvert par ces tests ; elle ne constitue pas une certification de sécurité ni une validation pour un déploiement public.

## Architecture actuelle et limites connues

Cette version est un prototype de départ :

- Le serveur utilise actuellement un stockage en mémoire. Les transactions ne sont donc pas persistantes entre redémarrages et cette architecture ne convient pas telle quelle à un déploiement serverless multi-instance.
- La démonstration HTML comporte une simulation côté navigateur ; elle doit être reliée proprement à l'API serveur pour devenir un véritable espace de test intégré.
- Les routes de développement et la validation des URL webhook doivent être sécurisées avant toute exposition publique.
- Les clés de test, les autorisations, les limites de débit et la séparation des projets devront être renforcées avant un usage partagé.

**Ne déployez pas cette version telle quelle en production ou sur une instance publique ouverte.**

## Démarrage local

Prérequis : Node.js.

```bash
npm install
npm start
```

Lancer les tests :

```bash
node test.js
```

Consultez les fichiers du projet et les scripts disponibles avant d'exposer le serveur sur un réseau public.

## Principes de sécurité

- Utiliser uniquement des données fictives et des clés de test.
- Ne jamais saisir de vrais identifiants Mobile Money.
- Ne jamais considérer une réponse sandbox comme une confirmation de paiement réel.
- Garder les secrets côté serveur et les fournir via des variables d'environnement.
- N'exposer aucune route de diagnostic ou de rejeu sans authentification et autorisation adaptées.

## Feuille de route

- [ ] Renommer et harmoniser toute l'interface sous la marque IDAPay.
- [ ] Corriger les risques SSRF liés aux URL webhook et bloquer les destinations réseau privées.
- [ ] Protéger ou désactiver les routes de développement.
- [ ] Ajouter un stockage persistant adapté à l'hébergement serverless.
- [ ] Relier la démonstration à l'API réelle.
- [ ] Renforcer l'authentification, les autorisations, les limites de débit et la validation des entrées.
- [ ] Ajouter une documentation API et des exemples d'intégration.
- [ ] Améliorer l'expérience mobile et l'accessibilité.

## Contribution

Les contributions sont les bienvenues. Avant de proposer une modification, décrivez le problème, les changements effectués et les tests exécutés.

## Licence

La licence du projet reste à définir. Aucune licence open source n'est encore déclarée dans ce dépôt.
