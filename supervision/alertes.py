"""Envoi d'alertes Telegram."""
import json
import time
import urllib.request

import config


def alerte(message) -> bool:
    print(message)
    if not config.TELEGRAM_TOKEN or not config.TELEGRAM_CHAT_ID:
        return False
    try:
        req = urllib.request.Request(
            f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendMessage",
            data=json.dumps({"chat_id": config.TELEGRAM_CHAT_ID, "text": message}).encode(),
            headers={"Content-Type": "application/json"},
        )
        urllib.request.urlopen(req, timeout=5)
        return True
    except Exception as e:
        print("Alerte non envoyée :", e)
        return False


def alerte_demarrage():
    # Au démarrage du serveur, le réseau peut ne pas être prêt : on réessaie
    # toutes les 10 secondes, pendant 2 minutes au maximum.
    for _ in range(12):
        if alerte("🔄 Moniteur démarré sur le serveur HP"):
            return
        time.sleep(10)
