#!/usr/bin/env python3
"""Lecture seule des erreurs Sentry (sentry.incubateur.net) du projet API Engagement.

Le token est lu dans $SENTRY_AUTH_TOKEN, sinon dans ~/.sentryclirc (section [auth]).
Aucune donnee utilisateur (email, ip, body) n'est affichee.
"""

import configparser
import json
import os
import sys
import urllib.parse
import urllib.request

HOST = 'https://sentry.incubateur.net'
ORG = 'betagouv'
PROJECTS = ['api', 'app', 'jobs', 'plateform', 'widget']


def getToken():
    token = os.environ.get('SENTRY_AUTH_TOKEN')
    if token:
        return token
    config = configparser.ConfigParser()
    config.read(os.path.expanduser('~/.sentryclirc'))
    token = config.get('auth', 'token', fallback=None)
    if not token:
        sys.exit('Aucun token Sentry : definir SENTRY_AUTH_TOKEN ou ajouter [auth] token=... dans ~/.sentryclirc')
    return token


def request(path):
    headers = {'Authorization': f'Bearer {getToken()}'}
    with urllib.request.urlopen(urllib.request.Request(f'{HOST}/api/0/{path}', headers=headers)) as response:
        return json.loads(response.read())


def printOverview(days, projects):
    query = urllib.parse.urlencode({'query': f'is:unresolved lastSeen:-{days}d', 'sort': 'freq', 'limit': 15})
    for project in projects:
        issues = request(f'projects/{ORG}/api-engagement-{project}/issues/?{query}')
        print(f'\n=== {project} — {len(issues)} issues non resolues vues sur {days} jours (top 15, events = total depuis le debut)')
        if not issues:
            continue
        print(f'{"EVENTS":>7} {"USERS":>6}  {"DERNIERE":16}  ID        TITRE / CULPRIT')
        for issue in issues:
            print(f'{issue["count"]:>7} {issue["userCount"]:>6}  {issue["lastSeen"][:16]:16}  {issue["id"]:9} {issue["title"][:100]}')
            print(f'{"":42}{issue["culprit"]}')


def printIssue(issueId):
    issue = request(f'organizations/{ORG}/issues/{issueId}/')
    event = request(f'organizations/{ORG}/issues/{issueId}/events/latest/')
    tags = {tag['key']: tag['value'] for tag in event['tags']}

    print(f'{issue["shortId"]}  {issue["title"]}')
    print(f'culprit={issue["culprit"]}  level={issue["level"]}  status={issue["status"]}')
    print(f'events={issue["count"]}  users={issue["userCount"]}  first={issue["firstSeen"][:16]}  last={issue["lastSeen"][:16]}')
    print(f'environment={tags.get("environment", "?")}  release={event.get("release") and event["release"].get("version")}')
    print(issue['permalink'])

    for entry in event['entries']:
        if entry['type'] == 'request':
            print(f'\nREQUETE  {entry["data"].get("method")} {entry["data"].get("url")}')
        if entry['type'] != 'exception':
            continue
        for exception in entry['data']['values']:
            print(f'\nEXCEPTION  {exception["type"]}: {exception["value"]}')
            frames = (exception.get('stacktrace') or {}).get('frames') or []
            for frame in reversed(frames[-15:]):
                marker = '' if frame.get('inApp') else '  [lib]'
                print(f'  {frame.get("filename")}:{frame.get("lineNo")}  {frame.get("function")}{marker}')


arguments = sys.argv[1:]
if len(arguments) == 2 and arguments[0] == 'issue':
    printIssue(arguments[1])
    sys.exit()

days = 14
projects = PROJECTS
for argument in arguments:
    if argument.isdigit():
        days = int(argument)
    elif argument in PROJECTS:
        projects = [argument]
    else:
        sys.exit(f'Usage : sentry.py [jours] [{"|".join(PROJECTS)}]  ou  sentry.py issue <id>')
printOverview(days, projects)
