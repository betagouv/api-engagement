{% macro acquisition_channel(
  referring_domain_column,
  is_from_campaign_column,
  utm_source_column,
  utm_medium_column
) %}
{#-
  Canal d'acquisition d'une session, sur le modèle du rapport « Type de canal »
  de Matomo. Codes en minuscules, libellés posés dans Metabase.
  L'ORDRE DES BRANCHES COMPTE :
  - Les UTM hors référentiel de campagnes passent AVANT le referrer : ChatGPT
    ne transmet pas de referrer (`$direct`) mais ajoute
    `utm_source=chatgpt.com`, et des liens d'e-mails portent `utm_medium=email`
    sans `utm_campaign` (HubSpot, Substack), donc sans campagne.
  - `email` et `ai_assistant` passent AVANT `search` : `mail.google.com`,
    `com.google.android.gm` (Gmail) et `gemini.google.com` sont des domaines
    Google qui ne sont pas des moteurs de recherche.
  - Les applis Android transmettent un nom de package (`com.google.android.gm`,
    `com.linkedin.android`), pas un domaine.
  Comparaison en `lower()`, regex ancrées pour éviter les faux positifs. Listes
  volontairement dans la macro et non dans un seed : un changement de seed
  impose un `seed --full-refresh` manuel en prod.
-#}
  {%- set domain = 'lower(' ~ referring_domain_column ~ ')' -%}
  {%- set utm_source = 'lower(' ~ utm_source_column ~ ')' -%}
  {%- set utm_medium = 'lower(' ~ utm_medium_column ~ ')' -%}
  {%- set ai_assistant_domains = [
    'chatgpt.com',
    'chat.openai.com',
    'perplexity.ai',
    'www.perplexity.ai',
    'claude.ai',
    'gemini.google.com',
    'copilot.microsoft.com',
    'chat.mistral.ai'
  ] -%}
  {%- set social_android_packages = [
    'com.linkedin.android',
    'com.google.android.youtube',
    'com.facebook.katana',
    'com.facebook.orca',
    'com.instagram.android',
    'com.instagram.barcelona',
    'com.twitter.android',
    'com.zhiliaoapp.musically',
    'com.snapchat.android',
    'com.whatsapp',
    'org.telegram.messenger'
  ] -%}
case
  -- 1. Session attribuée à une campagne (lien tracké ou UTM du référentiel).
  when {{ is_from_campaign_column }} then 'campaign'
  -- 2. UTM hors référentiel, lus avant le referrer. Assistants IA : ChatGPT
  --    ajoute `utm_source=chatgpt.com` et ne transmet aucun referrer.
  when {{ utm_source }} in ('{{ ai_assistant_domains | join("', '") }}')
    then 'ai_assistant'
  -- 3. Liens d'e-mails porteurs d'UTM sans `utm_campaign`.
  when {{ utm_medium }} in ('email', 'e-mail', 'e_mail', 'mail', 'newsletter')
    then 'email'
  -- 4. Sans referrer (QR code, favori, applis et messageries qui n'en
  --    transmettent pas) ou navigation depuis nos propres domaines.
  when
    {{ referring_domain_column }} is null
    or {{ domain }} in ('', '$direct')
    {% for pattern in var('TROUVE_TA_MISSION_HOST_PATTERNS') %}
      or {{ domain }} like '{{ pattern }}'
    {% endfor %}
    then 'direct'
  -- 5. Webmails, applis mail et relais de liens d'e-mails (routeurs Brevo,
  --    anti-spam Mailinblack et Vade).
  when
    {{ domain }} in (
      'mail.google.com',
      'com.google.android.gm',
      'outlook.live.com',
      'outlook.office.com',
      'outlook.office365.com'
    )
    or {{ domain }} ~ '(^|\.)(webmail|webmel|messagerie|mail|zimbra)[0-9]*\.'
    or {{ domain }}
    ~ '(^|\.)(mailinblack\.com|vadesecure\.com|sendib[mt][0-9]*\.com)$'
    or {{ domain }} ~ '(^|[.-])brevo\.net$'
    then 'email'
  -- 6. Assistants IA conversationnels (referrer).
  when {{ domain }} in ('{{ ai_assistant_domains | join("', '") }}')
    then 'ai_assistant'
  -- 7. Moteurs de recherche : Google (`google.<tld>`, `www.google.<tld>`,
  --    appli Android), puis les autres moteurs et leurs sous-domaines.
  when
    {{ domain }} ~ '^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$'
    or {{ domain }} in (
      'com.google.android.googlequicksearchbox',
      'search.brave.com',
      'search.yahoo.com'
    )
    or {{ domain }} ~ (
      '(^|\.)(bing|qwant|qwantjunior|duckduckgo|ecosia|yahoo|lilo|kagi'
      || '|startpage|privacywall)\.[a-z]{2,3}$'
    )
    then 'search'
  -- 8. Réseaux sociaux et messageries sociales (`l.` / `m.` / `lm.` inclus
  --    par le préfixe `(^|\.)`), puis leurs applis Android.
  when
    {{ domain }} ~ (
      '(^|\.)(facebook\.com|instagram\.com|linkedin\.com|lnkd\.in|t\.co'
      || '|x\.com|twitter\.com|tiktok\.com|youtube\.com|youtu\.be'
      || '|snapchat\.com|whatsapp\.com|threads\.com|threads\.net|t\.me)$'
    )
    or {{ domain }} in ('{{ social_android_packages | join("', '") }}')
    then 'social'
  -- 9. Tout le reste : sites partenaires, intranets, Slack, Teams, visio...
  else 'website'
end
{%- endmacro %}
