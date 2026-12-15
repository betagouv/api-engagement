# Cas n°2 : Votre site internet ne permet pas de recueillir les candidatures



Si vos candidatures sont déposées sur une démarche [Démarche Numérique](https://demarche.numerique.gouv.fr) (ex-Démarches Simplifiées), vous n'avez ni JSTag à installer, ni prestataire web à mobiliser. API Engagement lit en lecture seule les dossiers déposés sur votre démarche et compte comme candidatures ceux qui viennent des missions qu'elle diffuse, notamment sur TrouveTaMission.gouv.fr.

> **Votre seule action : ajouter la personne chargée de votre compte API Engagement comme co-administrateur de chacune de vos démarches.** Elle réalise ensuite elle-même le paramétrage, les tests et le suivi dans la durée, sans vous solliciter.

### Comment fonctionne le suivi

1. Une personne clique sur une de vos missions diffusées par l'API Engagement.
2. Elle arrive directement sur votre démarche. Un identifiant de suivi est inscrit dans une **annotation privée** du dossier : la personne candidate ne le voit pas et ne peut pas le modifier.
3. Toutes les 6 heures, API Engagement relit les dossiers de votre démarche. Un dossier est compté comme candidature dès qu'il est **déposé**, et il est rattaché à la mission d'origine grâce à l'identifiant de suivi.

### Qui fait quoi

| Étape                                                          | Qui s'en charge                                                  |
| -------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1. Ajouter un co-administrateur sur chaque démarche            | **Vous**                                                         |
| 2. Créer l'annotation privée « Identifiant de la redirection » | La personne chargée de votre compte                              |
| 3. Créer le jeton API en lecture seule                         | La personne chargée de votre compte                              |
| 4. Faire pointer les liens de candidature vers la démarche     | La personne chargée de votre compte ou vous, à convenir ensemble |
| 5. Tester le parcours et confirmer l'activation                | La personne chargée de votre compte                              |
| Renouveler le jeton chaque année                               | La personne chargée de votre compte                              |

### Étape 1 : Ajouter la personne chargée de votre compte comme co-administrateur

**Qui : vous.**

Pour chaque démarche utilisée pour recueillir des candidatures :

1. connectez-vous à Démarche Numérique avec un compte administrateur de la démarche ;
2. dans « Mes démarches », ouvrez la démarche concernée ;
3. dans la rubrique « Administrateurs », ajoutez l'adresse e-mail que vous a communiquée la personne chargée de votre compte API Engagement.

Envoyez-lui ensuite la démarche qui recueille les candidatures avec l'**URL publique** (celle utilisée par les personnes candidates, qui commence par `https://demarche.numerique.gouv.fr/commencer/...`). \
Ne transmettez pas l'URL de la page d'administration.

> **Pourquoi une adresse nominative ?** Les équipes de Démarche Numérique recommandent d'ajouter une personne identifiée plutôt qu'une adresse générique. C'est aussi ce qui nous permet d'assurer le paramétrage et le renouvellement annuel du jeton sans dépendre de vos équipes.

Vous ne pouvez pas ajouter de co-administrateur externe (règles d'accès de votre organisation) ? Reportez-vous à la section « Si vous ne pouvez pas ajouter de co-administrateur », plus bas sur cette page.

### Étape 2 : Créer l'annotation privée « Identifiant de la redirection »

**Qui : la personne chargée de votre compte.**

Elle ajoute à chaque démarche une **annotation privée** :

* de type **« Texte court »** ;
* intitulée exactement **« Identifiant de la redirection »** ;
* laissée **facultative**.

Si la démarche est déjà publiée, la modification est publiée pour s'appliquer aux nouveaux dossiers. Le formulaire vu par les personnes candidates ne change pas : une annotation privée n'est visible que des administrateurs et des instructeurs.

### Étape 3 : Créer le jeton API en lecture seule

**Qui : la personne chargée de votre compte.**

Le jeton permet à API Engagement de lire les dossiers déposés sur vos démarches. Il est en **lecture seule** (API Engagement n'écrit rien dans vos dossiers), limité aux démarches concernées et utilisable uniquement depuis l'**adresse IP fixe** de nos serveurs : même s'il fuitait, il ne fonctionnerait pas ailleurs.

Il est valable **1 an**. Dès sa création, la personne chargée de votre compte note sa date d'expiration et programme un rappel pour le renouveler à temps.

### Étape 4 : Faire pointer les liens de candidature directement vers la démarche

**Qui : à convenir avec la personne chargée de votre compte.** Selon la façon dont vos missions sont publiées, elle peut s'en charger pour vous, ou vous demander de mettre à jour vos liens. Échangez avec elle pour savoir si cette étape dépend de vous.

Pour chaque mission et chaque campagne diffusées, le lien de candidature doit être **l'URL publique de la démarche** où la personne dépose son dossier, par exemple (exemple fictif comme cette démarche est fictive mais le lien est de la forme `https://demarche.numerique.gouv.fr/commencer/recrutement-spv`).

> **Le lien ne doit pas redirigé vers votre site.** Si la personne arrive d'abord sur une page de votre site, même avec un bouton « Postuler » qui mène ensuite à la démarche numérique, l'identifiant de suivi sera perdu : le dossier sera bien déposé, mais la candidature n'est pas comptée.

Le lien doit aussi pointer vers **la même démarche** que celle déclarée à l'étape 1. Une démarche dupliquée ou recréée a une nouvelle URL : elle doit être déclarée à son tour.

### Étape 5 : Tester le parcours et confirmer l'activation

**Qui : la personne chargée de votre compte.**

Elle associe vos démarches à votre compte API Engagement, vérifie que l'identifiant de suivi est bien inscrit à l'arrivée sur la démarche, puis dépose une candidature test pour s'assurer qu'elle remonte. Ce test crée un dossier dans votre démarche : vous en êtes prévenu.

Le suivi n'est opérationnel qu'**après sa confirmation**.

### Dans la durée

* **Renouvellement du jeton.** Le jeton expire au bout d'un an. La personne chargée de votre compte le renouvelle avant cette date, grâce au rappel programmé à l'étape 3. Un jeton expiré ou révoqué interrompt le suivi : les candidatures déposées pendant l'interruption risquent de ne pas être comptées.
* **Changement d'interlocuteur chez nous.** En cas de départ ou de changement de portefeuille, la personne qui passe le relais ajoute son collègue comme co-administrateur de vos démarches, vérifie qu'il y a bien accès et lui transmet le rappel de renouvellement. Vous êtes prévenu et pouvez ensuite retirer l'ancien co-administrateur.
* **Changement chez vous.** Prévenez la personne chargée de votre compte avant de retirer un co-administrateur, de créer une nouvelle démarche ou d'en remplacer une : sans cela, le suivi s'arrête.

### Si vous ne pouvez pas ajouter de co-administrateur

Si les règles d'accès de votre organisation ne permettent pas d'ajouter une personne extérieure, nous convenons ensemble de la personne qui, chez vous, réalise le paramétrage et assure le renouvellement annuel du jeton. Cette personne :

1. crée l'annotation privée et le jeton API en suivant le guide pas à pas [Connecter vos démarches Démarche Numérique](https://doc.api-engagement.beta.gouv.fr/api-reference/demarche-numerique/connexion) ;
2. transmet le jeton à la personne chargée de votre compte par un canal sécurisé (jamais en clair dans un e-mail ou un ticket partagé), avec l'URL publique de chaque démarche ;
3. programme un rappel pour créer et transmettre un nouveau jeton **avant** l'expiration de l'ancien.

Les étapes 4 et 5 restent identiques.

### Ce que nous récupérons

API Engagement lit les dossiers en lecture seule et ne compte que ceux qui arrivent depuis une mission qu'elle diffuse. Pour chacun, elle conserve :

* le numéro du dossier et sa date de dépôt ;
* si votre formulaire les demande : l'âge de la personne candidate, sa civilité, son pays et son code postal.

La date de naissance sert uniquement à calculer l'âge au jour du dépôt : elle n'est pas conservée.

### Bon à savoir

* **Délai d'affichage** : une candidature apparaît dans vos statistiques jusqu'à 6 heures après le dépôt, datée du jour réel du dépôt.
* **Déposé ne veut pas dire accepté** : nous comptons le dépôt du dossier, pas l'issue de son instruction.
* **Dossiers déposés tardivement** : seuls les dossiers créés dans les 30 derniers jours sont relus. Un dossier commencé puis déposé plus de 30 jours après sa création n'est pas compté.
* **Nouveau dossier hors de nos liens** : si une personne recommence un dossier sans repasser par le lien de la mission, ce dossier n'est pas attribué à l'API Engagement.

### Checklist

Votre intervention est terminée lorsque :

* la personne chargée de votre compte est co-administrateur de **chaque** démarche concernée ;
* l'URL publique de chaque démarche lui a été transmise ;
* vous avez convenu avec elle de qui met à jour les liens de candidature, et ces liens pointent directement vers la démarche ;
* la personne chargée de votre compte vous a confirmé l'activation du suivi.
