"""Surveillance des machines (ping local + Tailscale), historique et alertes."""
import platform
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

from flask import Blueprint, jsonify, render_template

import config
import db
from alertes import alerte

bp = Blueprint("machines", __name__)

# Dernier état connu, partagé entre le thread de ping et le serveur web
etat = {"maj": None, "machines": []}
verrou = threading.Lock()


def enregistrer(machine, reseau, en_ligne):
    with db.connexion() as c:
        c.execute(
            "INSERT INTO evenements (date, machine, reseau, en_ligne) VALUES (?,?,?,?)",
            (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), machine, reseau, int(en_ligne)),
        )


def ping_une_fois(host: str) -> bool:
    if platform.system() == "Windows":
        cmd = ["ping", "-n", "1", "-w", "1000", host]
    else:
        cmd = ["ping", "-c", "1", "-W", "1", host]
    r = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return r.returncode == 0


def ping(host: str) -> bool:
    return ping_une_fois(host) or ping_une_fois(host)


def boucle_surveillance():
    precedent = {}  # (machine, réseau) -> dernier état connu
    while True:
        with ThreadPoolExecutor(max_workers=len(config.MACHINES) * 2) as pool:
            futures = {
                nom: (pool.submit(ping, lan), pool.submit(ping, ts) if ts else None)
                for nom, (lan, ts) in config.MACHINES.items()
            }
            resultats = [
                {
                    "nom": nom,
                    "ip_lan": config.MACHINES[nom][0],
                    "ip_ts": config.MACHINES[nom][1],
                    "lan": f_lan.result(),
                    "ts": f_ts.result() if f_ts else None,
                }
                for nom, (f_lan, f_ts) in futures.items()
            ]

        # Détection des changements d'état
        for m in resultats:
            for reseau, libelle in (("lan", "local"), ("ts", "Tailscale")):
                cle = (m["nom"], reseau)
                actuel = m[reseau]
                if actuel is None:
                    continue
                if cle not in precedent:
                    enregistrer(m["nom"], reseau, actuel)  # état initial, sans alerte
                elif precedent[cle] != actuel:
                    enregistrer(m["nom"], reseau, actuel)
                    if actuel:
                        alerte(f"🟢 {m['nom']} est revenu en ligne ({libelle})")
                    else:
                        alerte(f"🔴 {m['nom']} est hors ligne ({libelle})")
                precedent[cle] = actuel

        with verrou:
            etat["machines"] = resultats
            etat["maj"] = datetime.now().strftime("%H:%M:%S")
        time.sleep(config.INTERVALLE_PING)


def demarrer():
    threading.Thread(target=boucle_surveillance, daemon=True).start()


@bp.route("/machines")
def page():
    return render_template("machines.html", page="machines")


@bp.route("/api/status")
def api_status():
    with verrou:
        return jsonify(etat)


@bp.route("/api/historique")
def api_historique():
    with db.connexion() as c:
        lignes = c.execute(
            "SELECT date, machine, reseau, en_ligne FROM evenements "
            "ORDER BY id DESC LIMIT 30"
        ).fetchall()
    return jsonify([
        {"date": d, "machine": m, "reseau": "local" if r == "lan" else "Tailscale", "en_ligne": bool(e)}
        for d, m, r, e in lignes
    ])
