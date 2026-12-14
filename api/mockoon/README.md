# Mockoon partenaire

Ce dossier est l'espace de travail de l'equipe API Engagement pour produire le mock offline livre aux partenaires.

Le contenu effectivement livre est dans `package/`. Il est volontairement minimal : l'environnement Mockoon, les fixtures, les exemples, le compose Docker, un smoke test et un README partenaire.

Le contrat fonctionnel detaille reste documente dans `docs/api/reference/openapi.yaml` et dans la documentation GitBook. Il ne doit pas etre duplique ici.

## Generer l'archive partenaire

Depuis la racine du depot :

```bash
api/mockoon/build-archive.sh
```

Le script :

- exporte l'image Docker `mockoon/cli:9.6.1` ;
- ajoute `docs/api/reference/openapi.yaml` au livrable ;
- genere l'archive dans `docs/api/reference/mockoon/`.

Le fichier produit est :

```text
docs/api/reference/mockoon/api-engagement-latest.tar.gz
```

## Tester localement

Depuis `api/mockoon/package` :

```bash
docker compose -f docker-compose.mock.yml up
```

Dans un autre terminal :

```bash
api/mockoon/package/smoke-test.sh
```

Si le port `3002` est deja utilise, lancer temporairement le conteneur avec un autre port hote et passer `BASE_URL` au smoke test.
