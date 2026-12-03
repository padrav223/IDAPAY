# IDAPay

**IDAPay** est un laboratoire pédagogique open source en préparation : il aide les développeurs à apprendre et tester des parcours d'intégration de paiement Mobile Money dans un environnement sandbox.

> **Sandbox uniquement :** IDAPay ne traite aucun paiement réel, ne déplace aucun fonds et ne remplace pas l'API officielle d'un opérateur ou d'un agrégateur.

## Aperçu disponible

Une première interface web responsive est publiée dans ce dépôt :

- Tableau de bord développeur.
- Simulateur local de scénarios (succès, refus, attente, délai dépassé).
- Historique conservé dans la session du navigateur.
- Explorateur d'exemples API.
- Exemples de structure webhook.
- Générateur de clé de démonstration locale.
- Interface adaptée aux écrans mobiles.

**Limite fonctionnelle actuelle :** le simulateur et les clés de démonstration fonctionnent uniquement dans le navigateur. Ils ne sont pas raccordés à un serveur de paiement, à une base de données ou à un opérateur. Les extraits API et webhook sont documentaires et ne constituent pas des endpoints actifs.

## État du projet

Le dépôt contient l'interface de démonstration, les premières briques cryptographiques, les migrations PostgreSQL et les tests automatisés de ces briques. L'intégration backend complète reste à réaliser avant de présenter IDAPay comme une plateforme d'intégration exploitable.

Éléments restant à construire et vérifier :

1. API serveur de paiement sandbox et validation stricte des entrées.
2. Persistance PostgreSQL et intégration effective des migrations.
3. Authentification développeur et stockage hashé des clés API.
4. Idempotence branchée sur les routes de paiement.
5. Livraison webhook signée, anti-rejeu et journalisée.
6. Tests d'intégration API et base de données.
7. Documentation des endpoints réellement disponibles.
8. Vérification de déploiement Vercel avec variables d'environnement et tests de bout en bout.

## Sécurité

- [Politique de sécurité](SECURITY.md)
- [Architecture cryptographique](CRYPTOGRAPHIC_SECURITY.md)
- [Idempotence et protection anti-rejeu PostgreSQL](docs/IDEMPOTENCY_AND_REPLAY.md)
- [Exigences de déploiement](DEPLOYMENT.md)
- [Modèle de variables d'environnement](.env.example)

Les primitives cryptographiques et la chaîne d'audit présentes dans le dépôt sont des composants de base. Leur présence ne signifie pas que toutes les routes applicatives les utilisent déjà. Les migrations SQL doivent être exécutées et testées sur une instance PostgreSQL avant tout usage réel.

## Déploiement de l'interface

Le dépôt inclut une configuration Vercel pour servir l'interface statique. Un déploiement à ce stade expose uniquement la démonstration navigateur décrite ci-dessus, pas une API de paiement complète.

## Principes non négociables

- Utiliser exclusivement des données fictives et des clés de test.
- Ne jamais demander de vrais PIN ou identifiants Mobile Money.
- Ne jamais présenter une réponse sandbox comme une preuve de paiement réel.
- Ne jamais exposer de secrets dans le navigateur ou dans le dépôt.
- Prévoir une base PostgreSQL persistante avant tout usage multi-utilisateur.
- Garder le code, les données et les sauvegardes exportables et migrables.

## Tests

Avec Node.js 20 ou supérieur :

```bash
npm test
```

## Licence

La licence reste à définir par le mainteneur. Aucune licence open source n'est déclarée pour le moment.
