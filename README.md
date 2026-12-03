# IDAPay

**IDAPay** est un projet open source en préparation : un simulateur pédagogique de paiement Mobile Money destiné aux développeurs qui souhaitent apprendre, intégrer et tester des parcours de paiement dans un environnement sandbox.

> **Sandbox uniquement :** IDAPay ne traite aucun paiement réel, ne déplace aucun fonds et ne remplace pas l'API officielle d'un opérateur ou d'un agrégateur.

## Objectif

Construire un véritable espace développeur permettant de simuler les états de transaction (en attente, succès, échec), les remboursements, les webhooks signés et les erreurs d'intégration, avec une interface professionnelle et une documentation exploitable.

## État actuel

Le dépôt est en phase de préparation et **n'est pas encore prêt pour un déploiement public**. Les fichiers de l'application issus de l'archive source d'origine ne sont pas encore présents dans ce dépôt. Les documents de sécurité et de déploiement publiés ici définissent les garde-fous à respecter avant la mise en ligne.

- [Politique de sécurité](SECURITY.md)
- [Exigences de déploiement](DEPLOYMENT.md)
- [Modèle de variables d'environnement](.env.example)
- [Architecture cryptographique](CRYPTOGRAPHIC_SECURITY.md)
- [Idempotence et protection anti-rejeu PostgreSQL](docs/IDEMPOTENCY_AND_REPLAY.md)

## Principes non négociables

- Utiliser exclusivement des données fictives et des clés de test.
- Ne jamais demander de vrais identifiants Mobile Money.
- Ne jamais présenter une réponse sandbox comme une preuve de paiement réel.
- Ne jamais exposer de secrets dans le navigateur ou dans le dépôt.
- Prévoir une base PostgreSQL persistante avant tout usage multi-utilisateur.
- Concevoir l'architecture pour que les données et le code restent exportables et migrables.

## Cible fonctionnelle

1. Tableau de bord développeur.
2. Simulateur de paiement et de remboursement.
3. Explorateur API et exemples de code.
4. Gestion des clés de test.
5. Historique des transactions fictives.
6. Configuration et journal des webhooks.
7. Documentation en français, puis en anglais.

## Développement

La procédure d'installation sera ajoutée lorsque les fichiers applicatifs auront été publiés et vérifiés. Ne tentez pas de déployer ce dépôt comme une application fonctionnelle à ce stade.

## Licence

La licence reste à définir par le mainteneur. Aucune licence open source n'est déclarée pour le moment.
