# Modération des partenaires "diffuseur"

Certains diffuseurs de l'API Engagement pratiquent une modération supplémentaire sur les missions qu'ils récupèrent via l'API, avant de les diffuser sur leur plateforme.

Dans ce cas, des champs supplémentaires sont ajoutés aux missions pour connaître le statut de la modération. Tous ces champs suivent le format `moderation_{identifiant_du_diffuseur}_{champ}` et sont accessibles par API avec la route : \[ROUTE]

| Nom du champ              | Type     | Description                                                                                                                                                                                       |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moderation_{id}_status`  | `String` | Statut de la modération, parmi ces valeurs : `ACCEPTED` (mission acceptée), `REFUSED` (mission refusée), `PENDING` (mission en attente de modération), `ONGOING` (mission en cours de modération) |
| `moderation_{id}_comment` | `String` | Motif du refus si la mission est refusée                                                                                                                                                          |
| `moderation_{id}_title`   | `String` | Si le titre est modifié, nouveau titre choisi par le partenaire                                                                                                                                   |

Ces informations sont également visibles dans le dashboard "Partager des Missions" > Flux de Mission.

#### Exemple de modération

```json
// Mission refusée
{
    "title": "La meilleure mission de bénévolat",
    "startAt": "2012-12-21T00:00:00.000Z"
    ...
    "moderation_5f5931496c7ea5xxxxxxxxxx_comment": "La mission est refusée car la date de création est trop ancienne (> 6 mois)",
    "moderation_5f5931496c7ea5xxxxxxxxxx_status": "REFUSED",
    "moderation_5f5931496c7ea5xxxxxxxxxx_title": ""
}
// Mission acceptée
{
    "title": "La meilleure mission de bénévolat",
    ...
    "moderation_5f5931496c7eaxxxxxxxxxxx_comment": "",
    "moderation_5f5931496c7eaxxxxxxxxxxx_status": "ACCEPTED",
    "moderation_5f5931496c7eaxxxxxxxxxxx_title": "L'une des meilleures missions de bénévolat"
}
```

### Règles de modération de JeVeuxAider.gouv.fr

JeVeuxAider.gouv.fr modère manuellement les missions qu'il récupère via l'API Engagement. Cette modération est réalisée par l'équipe nationale de JeVeuxAider.gouv.fr : l'API Engagement sert de passerelle et n'intervient pas dans ces règles, qui peuvent évoluer selon les orientations de la plateforme.

La version de référence est publiée sur notre site : [Règles de modération de JeVeuxAider.gouv.fr](https://api-engagement.beta.gouv.fr/regles-de-moderation-de-jeveuxaider-gouv-fr/).

#### Règles générales

| Règle                             | Ce qui est attendu                                                                                                      | Conséquence en cas de non-respect                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Type de mission                   | La mission doit être une mission de **bénévolat d'intérêt général**.                                                    | Refus de toute autre forme d'engagement : emploi, volontariat international, service civique, stage, mécénat de compétences. |
| Finalité                          | La mission doit servir l'intérêt général et ne pas se résumer à un don en nature ou financier.                          | Refus si la mission se limite à un don.                                                                                      |
| Non-substitution à un emploi      | La mission ne doit pas remplacer un poste rémunéré.                                                                     | Refus si la mission se substitue à un emploi.                                                                                |
| Coordonnées et liens              | La mission ne doit contenir ni lien externe (formulaire, site internet) ni coordonnée directe (téléphone, nom, e-mail). | Refus si l'un de ces éléments est présent.                                                                                   |
| Organisation conforme à la charte | L'organisation doit respecter la charte de la Réserve Civique.                                                          | Refus de **toutes les missions** de l'organisation.                                                                          |
| Identification de l'organisation  | Les informations de l'organisation (nom, champ d'action, statut, RNA, etc.) doivent permettre de l'identifier.          | Refus des missions de l'organisation si elle ne peut pas être identifiée.                                                    |
| Décision du référent territorial  | Le référent territorial peut donner des orientations sur son champ d'action.                                            | Une mission, ou l'ensemble des missions d'une organisation, peut être acceptée ou refusée à sa demande.                      |

#### Traitements complémentaires de l'équipe nationale

| Règle                | Ce qui est appliqué                                                                                                                                                                                                                                    | Conséquence                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Titre                | Le titre peut être réécrit selon la charte éditoriale de JeVeuxAider.gouv.fr : à la première personne et en précisant le contenu (ex. « Je participe à un ramassage de déchets sur la plage le 23 avril 2024 »).                                       | Le nouveau titre est renvoyé dans le champ `moderation_{id}_title`.  |
| Doublon              | Les organisations et missions publiées directement sur JeVeuxAider.gouv.fr sont privilégiées par rapport à leurs doublons reçus via l'API, sauf pour les organisations qui disposent de leur propre plateforme d'engagement déployée pour leur réseau. | Une mission en doublon peut être refusée.                            |
| Contenu              | Le descriptif doit être suffisamment détaillé et explicite.                                                                                                                                                                                            | Une mission au descriptif insuffisant n'est ni acceptée ni affichée. |
| Date de début proche | La date de début de la mission est à moins d'une semaine au moment de la modération.                                                                                                                                                                   | Refus possible.                                                      |
| Ancienneté           | La mission a été créée il y a plus de 6 mois.                                                                                                                                                                                                          | Refus automatique.                                                   |



Ces informations sont également visibles dans le dashboard "Partager des Missions" > Flux de Mission

<figure><img src="../../.gitbook/assets/image (7).png" alt=""><figcaption></figcaption></figure>
