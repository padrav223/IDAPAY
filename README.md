# IDAPay

**IDAPay** est un laboratoire pédagogique open source pour apprendre et tester des intégrations de paiement Mobile Money dans un environnement sandbox.

> **Sandbox uniquement :** IDAPay ne traite aucun paiement réel, ne déplace aucun fonds et ne remplace pas l'API officielle d'un opérateur ou d'un agrégateur.

## État actuel

Le dépôt contient une interface web responsive, une première API serveur et un stockage PostgreSQL pour les simulations qui passent par l'API avec une clé serveur valide.

### Fonctions disponibles

- Interface web responsive : tableau de bord de démonstration, simulateur, historique local, API Explorer pédagogique, documentation et écran Webhooks informatif.
- Route serveur `POST /api/v1/payments`.
- Authentification Bearer par clés de test configurées côté serveur via `IDAPAY_TEST_API_KEYS`.
- Validation stricte des montants, devise XOF, fournisseurs, numéros fictifs et champs autorisés.
- Quatre résultats simulés : `success`, `failed`, `pending`, `timeout`.
- Persistance PostgreSQL des transactions et des réponses d'idempotence.
- Clé d'idempotence via l'en-tête `Idempotency-Key` ; même clé et même requête rejouent la réponse enregistrée, même clé et contenu différent renvoient `409`.
- Empreintes cryptographiques des clés API et numéros de téléphone ; les valeurs brutes ne sont pas enregistrées dans les tables de transactions.
- Contrôle CORS par liste exacte d'origines et TLS PostgreSQL avec validation du certificat.
- Route `GET /api/v1/health` pour vérifier l'accès à PostgreSQL.

## Limites actuelles — à lire avant utilisation

- Le tableau de bord et son historique sont une démonstration côté navigateur ; les statistiques affichées ne sont pas un tableau de bord multi-utilisateur alimenté par PostgreSQL.
- Le formulaire de clé de test génère une clé locale fictive non reconnue par le serveur.
- Pour appeler l'API serveur depuis le simulateur, il faut saisir une clé valide déjà configurée dans `IDAPAY_TEST_API_KEYS` côté serveur.
- Il n'existe pas encore d'API de gestion des comptes développeur ni de création/révocation de clés par utilisateur. La liste des transactions est disponible par clé API, mais pas encore de route de détail.
- Les webhooks sortants, leurs signatures opérationnelles, les tentatives de livraison et leur journal ne sont pas implémentés.
- Les limites de débit et les contrôles anti-abus avancés doivent être ajoutés avant une ouverture publique à grande échelle.
- L'idempotence et les transactions sont testées par tests automatisés ; une campagne d'intégration dédiée sur PostgreSQL réel reste à renforcer.
- La licence open source doit être choisie et ajoutée avant de présenter le dépôt comme réutilisable sous une licence précise.

Ne présentez donc pas encore IDAPay comme une plateforme complète de paiement ou comme un service prêt pour des paiements réels.

## Démarrage local

Prérequis : Node.js 20 ou supérieur.

```bash
npm install
cp .env.example .env
npm test
```

Renseignez uniquement des clés fictives longues et une base de test dans le fichier local `.env`. Ne commitez jamais ce fichier.

## Exemple d'appel API

```bash
curl -X POST https://idapay-padrav.vercel.app/api/v1/payments \
  -H "Authorization: Bearer idp_test_YOUR_LONG_RANDOM_TEST_KEY" \
  -H "Idempotency-Key: order-001-attempt-1" \
  -H "Content-Type: application/json" \
  -d '{"amount":1500,"currency":"XOF","provider":"orange_money","phone":"70000000","reference":"ORDER-001","scenario":"success"}'
```

Les numéros doivent être fictifs. Les réponses portent toujours les marqueurs `sandbox: true` et `simulated: true`. Le scénario `timeout` renvoie HTTP 504 mais reste une simulation enregistrée.

## Routes

| Méthode | Route | Fonction |
|---|---|---|
| GET | `/api/v1/health` | Vérification de la connexion PostgreSQL |
| POST | `/api/v1/payments` | Créer une simulation authentifiée et persistée |

## Documentation technique

- [Sécurité](SECURITY.md)
- [Architecture cryptographique](CRYPTOGRAPHIC_SECURITY.md)
- [Idempotence et protection anti-rejeu](docs/IDEMPOTENCY_AND_REPLAY.md)
- [État du déploiement et limites](DEPLOYMENT.md)
- [Variables d'environnement](.env.example)

## Principes de sécurité

- Utiliser exclusivement des données fictives et des clés de test.
- Ne jamais demander de vrais PIN ou identifiants Mobile Money.
- Ne jamais présenter une réponse sandbox comme une preuve de paiement réel.
- Ne jamais exposer de secrets dans le navigateur ou dans le dépôt.
- Conserver le code, les données et les sauvegardes exportables et migrables.

## Licence

Aucune licence open source n'est encore déclarée. Le dépôt reste sans licence explicite jusqu'à décision du mainteneur.
