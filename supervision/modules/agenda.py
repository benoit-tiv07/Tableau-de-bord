"""Agenda et devoirs issus des calendriers iCalendar (Google Agenda)."""
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import icalendar
import recurring_ical_events
from flask import Blueprint, jsonify, request

import config
import db

bp = Blueprint("agenda", __name__)

_cache = {"t": 0, "evenements": [], "erreurs": []}
verrou = threading.Lock()
CACHE_SECONDES = 900


def vers_datetime(v):
    """date ou datetime (naïf ou avec fuseau) -> datetime avec fuseau de Paris."""
    if isinstance(v, datetime):
        return v.replace(tzinfo=config.TZ) if v.tzinfo is None else v.astimezone(config.TZ)
    return datetime(v.year, v.month, v.day, tzinfo=config.TZ)  # date seule : journée entière


def lire_calendrier(cal, debut, fin):
    with urllib.request.urlopen(cal["icsUrl"], timeout=20) as r:
        agenda = icalendar.Calendar.from_ical(r.read())
    resultat = []
    for ev in recurring_ical_events.of(agenda).between(debut, fin):
        d = ev["DTSTART"].dt
        f = ev["DTEND"].dt if "DTEND" in ev else d
        journee = not isinstance(d, datetime)
        d, f = vers_datetime(d), vers_datetime(f)
        resultat.append({
            "id": f"{ev.get('UID', '')}|{d.isoformat()}",
            "titre": str(ev.get("SUMMARY", "(sans titre)")),
            "debut": d.isoformat(), "fin": f.isoformat(),
            "debut_ts": d.timestamp(), "fin_ts": f.timestamp(),
            "journee": journee,
            "calendrier": cal.get("name", ""), "tache": bool(cal.get("todo")),
        })
    return resultat


def rafraichir():
    cals = [c for c in config.charger_config().get("calendars", []) if c.get("icsUrl")]
    maintenant = datetime.now(config.TZ)
    debut, fin = maintenant - timedelta(days=7), maintenant + timedelta(days=30)
    evenements, erreurs = [], []
    with ThreadPoolExecutor(max_workers=max(1, len(cals))) as pool:
        futures = [(c, pool.submit(lire_calendrier, c, debut, fin)) for c in cals]
        for c, fut in futures:
            try:
                evenements += fut.result()
            except Exception as e:
                erreurs.append(f"{c.get('name', '?')} : {e}")
    # En cas d'échec total, nouvel essai dans 5 min au lieu de 15
    t = time.time() - 600 if (erreurs and not evenements) else time.time()
    _cache.update(t=t, evenements=evenements, erreurs=erreurs)


@bp.route("/api/agenda")
def api_agenda():
    with verrou:
        if time.time() - _cache["t"] > CACHE_SECONDES:
            rafraichir()
        evenements, erreurs = list(_cache["evenements"]), list(_cache["erreurs"])
    with db.connexion() as c:
        faites = {r[0] for r in c.execute("SELECT id FROM taches_faites")}
    taches = [{"id": e["id"], "titre": e["titre"], "calendrier": e["calendrier"],
               "date": e["debut"][:10], "fait": e["id"] in faites}
              for e in evenements if e["tache"]]
    prochains = sorted((e for e in evenements if not e["tache"] and e["fin_ts"] >= time.time()),
                       key=lambda e: e["debut_ts"])[:10]
    return jsonify({"agenda": prochains, "taches": taches, "erreurs": erreurs})


@bp.route("/api/taches/basculer", methods=["POST"])
def api_tache_basculer():
    id_ = ((request.get_json(silent=True) or {}).get("id") or "")[:500]
    if not id_:
        return jsonify({"erreur": "id manquant"}), 400
    with db.connexion() as c:
        if c.execute("DELETE FROM taches_faites WHERE id = ?", (id_,)).rowcount == 0:
            c.execute("INSERT INTO taches_faites (id) VALUES (?)", (id_,))
    return jsonify({"ok": True})
