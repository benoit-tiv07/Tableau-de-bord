"""Réglages du projet. Les infos personnelles sont dans data/config.json."""
import json
import os
from zoneinfo import ZoneInfo

# ---------- Fichiers ----------
DB_PATH = os.environ.get("DB_PATH", "supervision.db")
CONFIG_PATH = os.environ.get("CONFIG_PATH", "config.json")
DOSSIER_DATA = os.path.dirname(os.path.abspath(DB_PATH))
BBOX_DB = os.path.join(DOSSIER_DATA, "bbox.db")
DOSSIER_SAUVEGARDES = os.path.join(DOSSIER_DATA, "sauvegardes")
SAUVEGARDES_GARDEES = 7


def charger_config():
    """Lit config.json (machines, calendriers, raccourcis...). Renvoie {} si absent ou illisible."""
    try:
        with open(CONFIG_PATH, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}
    except Exception as e:
        print("Config illisible :", e)
        return {}


_CFG = charger_config()

# ---------- Machines surveillées ----------
# Dans config.json : "machines": {"Nom": ["IP locale", "IP Tailscale ou null"]}
MACHINES = {
    nom: (ips[0], ips[1] if len(ips) > 1 else None)
    for nom, ips in _CFG.get("machines", {}).items()
}
INTERVALLE_PING = 10  # secondes entre deux relevés

# ---------- Page d'accueil ----------
# Raccourcis par défaut (remplacés par ceux de config.json s'il y en a)
RACCOURCIS = [
    ("GitHub", "https://github.com"),
    ("Claude", "https://claude.ai"),
    ("Tailscale", "https://login.tailscale.com/admin/machines"),
]

# ---------- Météo ----------
# Dans config.json : "latitude" et "longitude" (par défaut : Paris)
LATITUDE = _CFG.get("latitude", 48.85)
LONGITUDE = _CFG.get("longitude", 2.35)
METEO_CACHE = 1800  # secondes

# ---------- Fuseau horaire ----------
TZ = ZoneInfo("Europe/Paris")

# ---------- Secrets (variables d'environnement, fichier .env) ----------
TELEGRAM_TOKEN = os.environ.get("TELEGRAM_TOKEN", "")
TELEGRAM_CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "")
BBOX_URL = os.environ.get("BBOX_URL", "https://mabbox.bytel.fr")
BBOX_PASSWORD = os.environ.get("BBOX_PASSWORD", "")
