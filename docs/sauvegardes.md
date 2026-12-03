# Sauvegardes de la base de prod

Deux niveaux de protection :

1. **Restauration Neon** : retour à n'importe quel instant de la fenêtre
   d'historique du projet, depuis la console Neon. Premier recours pour une
   erreur récente.
2. **Sauvegarde externe quotidienne** : `.github/workflows/backup.yml` dumpe la
   base chaque nuit, la chiffre (AES-256) et l'envoie dans le bucket Backblaze B2
   `pull-lover-backups` (région UE), hors de Neon. Recours si Neon est
   indisponible, si le projet est supprimé ou si l'erreur est plus ancienne que
   la fenêtre Neon.

| Dossier du bucket | Contenu | Conservation (Lifecycle Settings B2) |
| --- | --- | --- |
| `daily/` | Une sauvegarde par jour | 35 jours |
| `monthly/` | La sauvegarde du 1er du mois | 365 jours |

Un client supprimé de la base reste présent dans les sauvegardes jusqu'à leur
expiration (au plus 1 an) ; en cas de restauration, il faut le supprimer à
nouveau.

Les images produits (Cloudflare R2) ne sont pas dans ces sauvegardes : seules
leurs URL le sont.

## Restaurer

À faire **sur une branche Neon neuve**, jamais directement sur `production`.

```bash
# 1. Télécharger la sauvegarde voulue depuis le bucket (console Backblaze ou aws s3 cp)
# 2. Déchiffrer (la phrase de passe est dans le gestionnaire de mots de passe)
gpg --decrypt pull-lover-2026-12-04T0217Z.pgcustom.gpg > dump.pgcustom
# 3. Créer une branche Neon vide (« schema only » ou nouvelle branche), puis :
pg_restore --no-owner --no-privileges --clean --if-exists \
  --dbname="postgresql://…@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require" \
  dump.pgcustom
# 4. Vérifier les données, puis basculer DATABASE_URL de Vercel (Production) sur
#    cette branche (ou la promouvoir en branche par défaut dans Neon).
rm dump.pgcustom
```

`pg_restore` doit être en version ≥ celle du serveur. Le port 5432 étant bloqué
sur le poste de dev, la restauration se fait depuis un autre réseau ou un runner
GitHub Actions.

## Tester

Une fois par trimestre : restaurer la dernière sauvegarde sur une branche Neon
de test, vérifier le nombre de commandes et de clients, supprimer la branche.
Noter la date du test ici.

| Date du test | Sauvegarde restaurée | Résultat |
| --- | --- | --- |
| | | |
