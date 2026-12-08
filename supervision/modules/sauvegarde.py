"""Sauvegarde quotidienne de la base (7 copies gardées)."""
import glob
import os
import sqlite3
import threading
import time
from datetime import datetime

import config
from alertes import alerte


def sauvegarder_base():
    """Une copie par jour. Renvoie True si une nouvelle sauvegarde a été créée."""
    os.makedirs(config.DOSSIER_SAUVEGARDES, exist_ok=True)
    chemin = os.path.join(config.DOSSIER_SAUVEGARDES,
                          f"supervision-{datetime.now().strftime('%Y-%m-%d')}.db")
    if os.path.exists(chemin):
        return False
    tmp = chemin + ".tmp"
    src, dst = sqlite3.connect(config.DB_PATH), sqlite3.connect(tmp)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    os.replace(tmp, chemin)
    anciennes = sorted(glob.glob(os.path.join(config.DOSSIER_SAUVEGARDES, "supervision-*.db")))
    for ancienne in anciennes[:-config.SAUVEGARDES_GARDEES]:
        os.remove(ancienne)
    print("Sauvegarde créée :", chemin)
    return True


def boucle():
    time.sleep(60)
    while True:
        try:
            sauvegarder_base()
        except Exception as e:
            alerte(f"⚠️ Échec de la sauvegarde de la base : {e}")
        time.sleep(6 * 3600)


def demarrer():
    threading.Thread(target=boucle, daemon=True).start()
