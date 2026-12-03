# IDAPay

**IDAPay** est un laboratoire pédagogique open source en préparation : il aide les développeurs à apprendre et tester des parcours d'intégration de paiement Mobile Money dans un environnement sandbox.

> **Sandbox uniquement :** IDAPay ne traite aucun paiement réel, ne déplace aucun fonds et ne remplace pas l'API officielle d'un opérateur ou d'un agrégateur.

## Ce qui est disponible

- Interface web responsive : tableau de bord, simulateur local, historique de session, explorateur, documentation et clés de démonstration.
- Première route API serveur : `POST /api/v1/payments`.
- Authentification par clé sandbox transmise dans `Authorization: Bearer ...`.
- Validation stricte du montant, de la devise XOF, du fournisseur, du numéro fictif et des champs autorisés.
- Scénarios de test : `success`, `failed`, `pending`, `timeout`.
- Contrôle CORS par liste exacte d'origines.
- Primitives cryptographiques, schéma PostgreSQL et tests automatisés.

## Limites importantes

La route de paiement produit une réponse simulée et ne contacte aucun opérateur. Les transactions ne sont pas encore persistées : ne considérez pas cette API comme un service de paiement complet ou multi-utilisateur. Les clés doivent être configurées dans les variables d'environnement du serveur, jamais dans le navigateur.

L'idempotence PostgreSQL, les clés gérées par compte, les webhooks sortants signés, la persistance des transactions, les limites de débit et les tests sur une vraie instance PostgreSQL restent à intégrer avant une ouverture publique plus large.

## Tester l'API

Configurer une clé sandbox longue dans `IDAPAY_TEST_API_KEYS` et une origine autorisée dans `CORS_ORIGINS`.

```bash
curl -X POST http://localhost:3000/api/v1/payments \
  -H "Authorization: Bearer idp_test_YOUR_LONG_RANDOM_TEST_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":1500,"currency":"XOF","provider":"orange_money","phone":"70000000","scenario":"success"}'
```

Réponses : `201` pour succès simulé, `200` pour refus simulé, `202` pour attente, `504` pour délai dépassé simulé. Chaque réponse contient `sandbox: true` et `simulated: true`.

## Variables d'environnement

Voir [.env.example](.env.example). Sur Vercel, ajouter les variables dans les paramètres du projet, puis redéployer.

## Tests

Avec Node.js 20 ou supérieur :

```bash
npm test
```

## Sécurité et architecture

- [Politique de sécurité](SECURITY.md)
- [Architecture cryptographique](CRYPTOGRAPHIC_SECURITY.md)
- [Idempotence et protection anti-rejeu PostgreSQL](docs/IDEMPOTENCY_AND_REPLAY.md)
- [Exigences de déploiement](DEPLOYMENT.md)

Les migrations et primitives cryptographiques sont des briques de base. Leur présence ne signifie pas que toutes sont déjà raccordées aux routes applicatives. Les migrations SQL doivent être exécutées et testées sur PostgreSQL avant d'activer une persistance partagée.

## Principes non négociables

- Utiliser exclusivement des données fictives et des clés de test.
- Ne jamais demander de vrais PIN ou identifiants Mobile Money.
- Ne jamais présenter une réponse sandbox comme une preuve de paiement réel.
- Ne jamais exposer de secrets dans le navigateur ou dans le dépôt.
- Garder le code, les données et les sauvegardes exportables et migrables.

## Licence

La licence reste à définir par le mainteneur. Aucune licence open source n'est déclarée pour le moment.
