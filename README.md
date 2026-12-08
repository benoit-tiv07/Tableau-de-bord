# Supervision – Tableau de bord du serveur HP

Petit tableau de bord web (Flask) hébergé sur le serveur HP de la maison. Il surveille les machines du réseau, affiche l'état du serveur, la météo, l'agenda, les devoirs, une veille RSS et le débit de la Bbox. Les alertes partent sur Telegram.

## Fonctionnalités

- **Accueil** : horloge, météo (Open-Meteo), état du serveur (CPU, RAM, disque, température), machines, agenda, devoirs, actus RSS, calendriers Google intégrés, raccourcis. Une intro en fleur ASCII 3D se joue à la première visite de la session.
- **Machines** : ping local et Tailscale toutes les 10 s, historique des changements d'état, alerte Telegram quand une machine tombe ou revient.
- **RSS** : ajout de flux, articles lus / non lus, filtre par flux, actualisation automatique toutes les 30 min.
- **Bbox** : débit montant et descendant en direct, graphique historique (jusqu'à 7 jours), liste des appareils connectés.
- **Devoirs** : liste manuelle et devoirs importés depuis un calendrier Google marqué `"todo": true`.
- **Sauvegarde** : copie quotidienne de la base SQLite, 7 copies conservées.
- **PWA** : installable sur téléphone (manifest et icônes).

## Structure

```
supervision/
├── app.py              # point d'entrée Flask + tâches de fond
├── config.py           # réglages (lit data/config.json et les variables d'environnement)
├── db.py               # base SQLite principale et création des tables
├── alertes.py          # envoi des alertes Telegram
├── modules/            # une fonctionnalité = un fichier (pages + API + tâche de fond)
│   ├── accueil.py  machines.py  systeme.py  meteo.py
│   ├── devoirs.py  agenda.py    rss.py      bbox.py
│   └── sauvegarde.py
├── templates/          # pages HTML (Jinja2)
├── static/             # CSS, JS, manifest, icônes
├── outils/             # scripts de test (ex. test_bbox.py)
├── data/               # base, config perso, sauvegardes (non versionné)
├── Dockerfile
└── docker-compose.yml
```

## Installation (Docker)

1. Copier les fichiers d'exemple :

   ```bash
   cd supervision
   cp .env.exemple .env
   cp config.exemple.json data/config.json
   ```

2. Remplir `.env` :

   | Variable | Rôle |
   |---|---|
   | `TELEGRAM_TOKEN` | Token du bot Telegram (facultatif) |
   | `TELEGRAM_CHAT_ID` | Identifiant du chat qui reçoit les alertes (facultatif) |
   | `BBOX_PASSWORD` | Mot de passe de la Bbox |
   | `BBOX_URL` | Adresse de la Bbox (défaut : `https://mabbox.bytel.fr`) |

3. Adapter `data/config.json` :

   | Clé | Rôle |
   |---|---|
   | `machines` | `{"Nom": ["IP locale", "IP Tailscale ou null"]}` |
   | `calendars` | Calendriers Google : `icsUrl` (lecture), `embedUrl` (affichage), `todo: true` pour les devoirs |
   | `shortcuts` | Raccourcis de l'accueil (`label` + `target`) |
   | `latitude`, `longitude` | Position pour la météo (défaut : Paris) |

4. Lancer :

   ```bash
   docker compose up -d --build
   ```

   Le tableau de bord est ensuite sur `http://IP_DU_SERVEUR:5000`.

Le conteneur utilise `network_mode: host` pour que les pings atteignent le réseau local et Tailscale. Les données (`supervision.db`, `bbox.db`, `config.json`, `sauvegardes/`) sont dans `./data`, monté sur `/data`.

## Lancer sans Docker (développement)

```bash
cd supervision
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
export DB_PATH=data/supervision.db CONFIG_PATH=data/config.json
export BBOX_PASSWORD=...   # et TELEGRAM_* si besoin
python app.py
```

La commande `ping` doit être installée sur la machine.

## Astuces

- Intro : `/?intro=1` la force, `/?intro=0` la désactive, `/?fleur=tulipe` choisit la fleur (`lis`, `marguerite`, `tulipe`). Les réglages sont dans `static/js/intro.js` (objet `CFG`).
- Ajouter une fonctionnalité : créer un fichier dans `modules/` avec un `bp` (Blueprint), puis l'ajouter à `MODULES` dans `app.py` et au menu de `templates/base.html`.
- Tester l'accès à la Bbox : `python outils/test_bbox.py`.

## Sécurité

- `.env` et `data/` ne doivent **jamais** être commités (déjà exclus par `.gitignore` et `.dockerignore`).
- Le serveur écoute sur `0.0.0.0:5000` sans authentification : à n'exposer que sur le réseau local ou via Tailscale.
