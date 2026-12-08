"""État du serveur : processeur, mémoire, disque, température."""
import time

import psutil
from flask import Blueprint, jsonify

bp = Blueprint("systeme", __name__)


@bp.route("/api/systeme")
def api_systeme():
    mem = psutil.virtual_memory()
    disque = psutil.disk_usage("/")
    temperature = None
    try:
        for capteurs in psutil.sensors_temperatures().values():
            if capteurs:
                temperature = capteurs[0].current
                break
    except Exception:
        pass
    return jsonify({
        "cpu": psutil.cpu_percent(interval=0.2),
        "ram": mem.percent,
        "ram_utilisee": round(mem.used / 1e9, 1),
        "ram_totale": round(mem.total / 1e9, 1),
        "disque": disque.percent,
        "disque_utilise": round(disque.used / 1e9),
        "disque_total": round(disque.total / 1e9),
        "uptime": int(time.time() - psutil.boot_time()),
        "temperature": temperature,
    })
