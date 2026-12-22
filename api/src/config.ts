import crypto from "crypto";

process.env.TZ = "Europe/Paris";

export const PORT = process.env.PORT || 4000;
export const PORT_WORKER = process.env.PORT_WORKER || 4001;
export const ENV = process.env.ENV || "development";
// Workspace de déploiement (production/staging/sandbox). Distinct de ENV : le workspace sandbox tourne
// avec ENV=production, donc c'est le workspace qui identifie l'environnement dans les notifications cron.
export const WORKSPACE = process.env.WORKSPACE || ENV;
const DEFAULT_SECRET = "not-so-secret";

export const ensureJwtSecretIsConfigured = () => {
  if (ENV !== "development" && (!process.env.SECRET || process.env.SECRET === DEFAULT_SECRET)) {
    throw new Error("SECRET must be configured with a non-default value when ENV is not development");
  }
};

export const SECRET = process.env.SECRET || DEFAULT_SECRET;

// Délai pendant lequel une alerte « Ignorée » ne rouvre pas d'alerte ni ne notifie (valeur unique pour tous les types)
export const WARNING_IGNORE_DELAY_DAYS = 90;
// Sépare cryptographiquement les JWT à portée limitée des tokens d'accès lus par Passport.
const deriveJwtSecret = (domain: string) => crypto.createHmac("sha256", SECRET).update(`api-engagement:${domain}`).digest("hex");
export const MFA_TOKEN_SECRET = deriveJwtSecret("mfa-challenge");
export const MFA_DEVICE_SECRET = deriveJwtSecret("mfa-device");
// Clé AES-256 (32 octets) pour chiffrer en base les secrets qu'on doit pouvoir relire (cf. utils/encryption).
export const ENCRYPTION_KEY = crypto.createHmac("sha256", SECRET).update("api-engagement:encryption").digest();
export const IMAGE_VERSION = process.env.IMAGE_VERSION || "unknown";

export const MFA_ENABLED = process.env.MFA_ENABLED !== "false";

// La liste v2 est active par défaut ; false rétablit l'alias de lecture vers v0.
export const MISSION_V2_LIST_ENABLED = process.env.MISSION_V2_LIST_ENABLED !== "false";

export const APP_URL = process.env.APP_URL || "http://localhost:3000";
export const API_URL = process.env.API_URL || "http://localhost:4000";
export const PLATEFORM_URL = process.env.PLATEFORM_URL || "http://localhost:3005";
export const BENEVOLAT_URL = process.env.BENEVOLAT_URL || "http://localhost:3001";
export const VOLONTARIAT_URL = process.env.VOLONTARIAT_URL || "http://localhost:3001";
export const ASSOCIATION_URL = process.env.ASSOCIATION_URL || "http://localhost:4001";
export const JVA_URL = "https://www.jeveuxaider.gouv.fr";
export const ADMIN_SNU_URL = "https://admin.snu.gouv.fr";

export const METABASE_SCW_TOKEN = process.env.METABASE_SCW_TOKEN;
export const METABASE_URL = process.env.METABASE_URL || (METABASE_SCW_TOKEN ? "" : "https://reserve-civique-metabase.osc-secnum-fr1.scalingo.io");
export const METABASE_API_KEY = process.env.METABASE_API_KEY;

export const MISSION_INDEX = "mission";
export const ASSOS_INDEX = "association";
export const STATS_INDEX = "stats";

export const SENDINBLUE_APIKEY = process.env.SENDINBLUE_APIKEY;
export const BREVO_WEBHOOK_TOKEN = process.env.BREVO_WEBHOOK_TOKEN;
export const ALERTS_WEBHOOK_TOKEN = process.env.ALERTS_WEBHOOK_TOKEN;
export const INBOUND_EMAIL_DOMAIN = process.env.INBOUND_EMAIL_DOMAIN;

export const SENTRY_DSN_API = process.env.SENTRY_DSN_API;
export const SENTRY_DSN_JOBS = process.env.SENTRY_DSN_JOBS;
export const COCKPIT_METRICS_OTLP_URL = process.env.COCKPIT_METRICS_OTLP_URL || "";
export const COCKPIT_METRICS_TOKEN = process.env.COCKPIT_METRICS_TOKEN || "";

// Bucket storage
export const SCW_ACCESS_KEY = process.env.SCW_ACCESS_KEY;
export const SCW_SECRET_KEY = process.env.SCW_SECRET_KEY;
export const SCW_HOST = process.env.SCW_HOST || "https://s3.fr-par.scw.cloud";
export const BUCKET_NAME = process.env.BUCKET_NAME || "api-engagement-bucket-staging";
export const REGION = process.env.REGION || "fr-par";
export const RDB_BACKUP_INSTANCE_ID = process.env.RDB_BACKUP_INSTANCE_ID || "";
export const RDB_BACKUP_DATABASE_NAME = process.env.RDB_BACKUP_DATABASE_NAME || "";
export const RDB_BACKUP_RETENTION_DAYS = Number.parseInt(process.env.RDB_BACKUP_RETENTION_DAYS || "7", 10);
export const RDB_BACKUP_S3_BUCKET = process.env.RDB_BACKUP_S3_BUCKET || "";
export const RDB_BACKUP_S3_REGION = process.env.RDB_BACKUP_S3_REGION || "fr-par";
export const RDB_BACKUP_S3_ACCESS_KEY = process.env.RDB_BACKUP_S3_ACCESS_KEY || "";
export const RDB_BACKUP_S3_SECRET_KEY = process.env.RDB_BACKUP_S3_SECRET_KEY || "";
export const RDB_BACKUP_S3_ENDPOINT = process.env.RDB_BACKUP_S3_ENDPOINT || `https://s3.${RDB_BACKUP_S3_REGION}.scw.cloud`;

// Worker Queue
export const SCW_QUEUE_ENDPOINT = process.env.SCW_QUEUE_ENDPOINT || "https://sqs.mnq.fr-par.scaleway.com";
export const SCW_QUEUE_ACCESS_KEY = process.env.SCW_QUEUE_ACCESS_KEY ?? SCW_ACCESS_KEY ?? "";
export const SCW_QUEUE_SECRET_KEY = process.env.SCW_QUEUE_SECRET_KEY ?? SCW_SECRET_KEY ?? "";

// Slack
export const SLACK_TOKEN = process.env.SLACK_TOKEN;
export const SLACK_SIGNING_SECRET = process.env.SLACK_SIGNING_SECRET;
// Channels fixés par environnement (variables terraform) : sans ID, rien n'est posté (voir services/slack.ts).
export const SLACK_WARNING_CHANNEL_ID = process.env.SLACK_WARNING_CHANNEL_ID ?? "";
export const SLACK_LBC_CHANNEL_ID = process.env.SLACK_LBC_CHANNEL_ID ?? "";
export const SLACK_CRON_CHANNEL_ID = process.env.SLACK_CRON_CHANNEL_ID ?? "";
export const SLACK_JOBTEASER_CHANNEL_ID = process.env.SLACK_JOBTEASER_CHANNEL_ID ?? "";

export const DATA_SUBVENTION_TOKEN = process.env.DATA_SUBVENTION_TOKEN;

// Albert API
export const ALBERT_API_KEY = process.env.ALBERT_API_KEY;
export const ALBERT_BASE_URL = process.env.ALBERT_BASE_URL || "https://albert.api.etalab.gouv.fr";
export const MISSION_ENRICHMENT_PROVIDER = process.env.MISSION_ENRICHMENT_PROVIDER || "llm";
// Version de prompt active pour l'enrichissement/scoring (clé du PROMPT_REGISTRY). Permet de tester
// un couple prompt/modèle différent par environnement (ex. v4/Albert en staging). Défaut : "v3".
export const MISSION_ENRICHMENT_PROMPT_VERSION = process.env.MISSION_ENRICHMENT_PROMPT_VERSION || "v3";
// Version active du moteur de matching (clé de MATCHING_ENGINE_VERSIONS). Permet d'activer un jeu de
// pondérations de taxonomies différent par environnement (ex. m4/nouvelles taxos en staging). Défaut : "m3".
export const MATCHING_ENGINE_VERSION = process.env.MATCHING_ENGINE_VERSION || "m3";

// Rate limit
export const RATE_LIMIT_PUBLISHER_MAX = Number(process.env.RATE_LIMIT_PUBLISHER_MAX) || 600;
export const RATE_LIMIT_IP_MAX = Number(process.env.RATE_LIMIT_IP_MAX) || 120;
export const RATE_LIMIT_DISABLED = process.env.RATE_LIMIT_DISABLED === "true";
export const BENCH_RATE_LIMIT_TOKEN = process.env.BENCH_RATE_LIMIT_TOKEN;

// Ids (ISO prod / staging)
export const PUBLISHER_IDS = {
  ADIE: "619fb52a7d373e07aea8be35",
  API_ENGAGEMENT: "63da29db7d356a87a4e35d4a",
  BENEVOLT: "5f592d415655a711feb4460e",
  BOUYGUES_TELECOM: "616fefd119fb03075a0b0843",
  ECTI: "619faeb97d373e07aea8be24",
  EGEE: "619faf257d373e07aea8be27",
  GENDARMERIE: "65d770d5c0d3764cbed3ac85",
  GRIMPIO: ENV === "production" ? "9ccdd7fdb2715f6c766fd989" : "237ff477c3c4bc897e81c249",
  HELLOWORK: "7ef137428fe2fd354ef806b1",
  FONDATION_RAOUL_FOLLEREAU: "634e641783b660072d4c597e",
  JAGIS_POUR_LA_NATURE: "5f59305b6c7ea514150a818e",
  JEVEUXAIDER: "5f5931496c7ea514150a818f",
  JOBIJOBA: "67f3f35075ca51206375b575",
  JOBTEASER: "66ffce58f95ec99387109053",
  LEBONCOIN: "60cd04a0d2321e05a743fa8d",
  LETUDIANT: "65251e076c0781cafb6ba76d",
  LINKEDIN: "5f8b3c7552a1412baaa0cd44",
  MEDECINS_DU_MONDE: "619fae737d373e07aea8be23",
  PREVENTION_ROUTIERE: "619fab857d373e07aea8be1e",
  SERVICE_CIVIQUE: "5f99dbe75eb1ad767733b206",
  TALENT: ENV === "production" ? "6891e7994a3ae7f2f0c9d71a" : "6891e7ecb804a451c68368eb",
  VACANCES_ET_FAMILLES: "619fb1e17d373e07aea8be32",
  VILLE_DE_NANTES: "6347be8883b660072d4c1c53",
  ROC: "65d7715cc0d3764cbed3afaf",
  PLATEFORME_ENGAGEMENT: "6c6a6ed4cf9795a1d770c1e2",
  POLICE: "65f07ba338b232a6341ed1e2",
};

export const DEFAULT_AVATAR = "https://api-engagement-bucket.s3.fr-par.scw.cloud/img/default.jpg";
export const JVA_LOGO_URL = "https://api-engagement-bucket.s3.fr-par.scw.cloud/img/jva-logo.png";
export const JVA_100_LOGO_URL = "https://api-engagement-bucket.s3.fr-par.scw.cloud/img/jva-logo-100x100.png";
export const ASC_LOGO_URL = "https://api-engagement-bucket.s3.fr-par.scw.cloud/img/asc-logo.png";
export const ASC_100_LOGO_URL = "https://api-engagement-bucket.s3.fr-par.scw.cloud/img/asc-logo-100x100.png";

// Piloty job boards
export const PILOTY_BASE_URL = process.env.PILOTY_BASE_URL || "https://sandbox-api.piloty.fr";
export const LETUDIANT_PILOTY_TOKEN = process.env.LETUDIANT_PILOTY_TOKEN || "";

// Démarches Simplifiées (API GraphQL)
export const DEMARCHES_SIMPLIFIEES_TOKEN = process.env.DEMARCHES_SIMPLIFIEES_TOKEN;

// Proxy public à IP de sortie fixe (cf. terraform/modules/public-proxy), optionnel.
// URL avec identifiants (compte htpasswd du proxy) : https://utilisateur:motdepasse@proxy.exemple.fr:443
export const PUBLIC_PROXY_URL = process.env.PUBLIC_PROXY_URL || "";

// Typesense
export const TYPESENSE_HOST = process.env.TYPESENSE_HOST || "localhost";
export const TYPESENSE_PORT = parseInt(process.env.TYPESENSE_PORT || "8108", 10);
export const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY || "xyz";
export const TYPESENSE_MISSION_COLLECTION = process.env.TYPESENSE_MISSION_COLLECTION || "missions";
