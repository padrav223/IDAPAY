# IDAPay — état du déploiement

## Environnement

- Application : Vercel
- Base : PostgreSQL Supabase via pooler TLS
- Production : https://idapay-padrav.vercel.app
- Contrôle de santé : https://idapay-padrav.vercel.app/api/v1/health

La route de santé doit répondre exactement avec un état équivalent à :

```json
{"status":"ok","database":"reachable"}
```

Une réponse de santé valide confirme l'ouverture d'une connexion PostgreSQL et l'exécution de `SELECT 1`. Elle ne prouve pas à elle seule que toutes les fonctions métier sont prêtes.

## Fonctionnalités serveur présentes

1. `GET /api/v1/health` vérifie PostgreSQL.
2. `POST /api/v1/payments` exige une clé sandbox configurée dans `IDAPAY_TEST_API_KEYS`.
3. Le serveur valide les entrées et ne contacte aucun opérateur.
4. Les quatre scénarios de test sont enregistrés dans `idapay_payment_transactions`.
5. Les réponses d'idempotence sont enregistrées dans `idapay_request_idempotency` avec une durée de validité de 24 heures.
6. Les clés et numéros sont stockés sous forme d'empreintes dans les tables de transactions.

## Fonctions non implémentées

- Authentification et comptes développeurs multi-utilisateurs.
- Gestion serveur des clés API par utilisateur (création, consultation, révocation).
- API de liste et détail des transactions.
- Webhooks sortants réellement livrés, signés, retentés et journalisés.
- Limitation de débit distribuée et protections anti-abus avancées.
- Historique dashboard partagé et statistiques calculées depuis PostgreSQL.
- Sauvegarde/restauration automatisée documentée et testée.

Les écrans de gestion des clés et Webhooks dans l'interface sont pédagogiques et ne doivent pas être présentés comme des fonctions serveur actives.

## Vérifications automatisées

Le workflow GitHub Actions exécute :

- installation des dépendances ;
- tests Node.js des primitives de sécurité, de la route de santé et du traitement des paiements ;
- vérification HTTP de la connexion PostgreSQL de production.

Les tests unitaires avec base simulée ne remplacent pas les tests d'intégration sur une instance PostgreSQL réelle.

## Conditions avant une ouverture publique plus large

- [ ] Confirmer le workflow CI vert après le dernier rétablissement de la base.
- [ ] Effectuer une transaction sandbox réelle via `POST /api/v1/payments` avec une clé serveur de test, puis vérifier la ligne persistée en PostgreSQL.
- [ ] Tester les relectures idempotentes et le conflit de payload sur PostgreSQL réel.
- [ ] Ajouter une API sécurisée de consultation des transactions.
- [ ] Mettre en place la gestion des clés développeur par compte et leur révocation.
- [ ] Implémenter les webhooks avec signature HMAC, anti-rejeu, validation SSRF, délais et journal de livraison.
- [ ] Ajouter des limites de débit et une surveillance des abus.
- [ ] Tester les sauvegardes et la restauration.
- [ ] Choisir et ajouter une licence avant d'annoncer le dépôt comme open source sous une licence déterminée.

## Sécurité et limites

IDAPay est un environnement de simulation uniquement. Il ne doit jamais traiter de vrais paiements, stocker des PIN Mobile Money ou faire croire qu'une réponse simulée confirme un transfert réel.
