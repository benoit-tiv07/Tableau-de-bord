"""Météo (Open-Meteo, sans clé), mise en cache."""
import json
import time
import urllib.request

from flask import Blueprint, jsonify

import config

bp = Blueprint("meteo", __name__)
_cache = {"t": 0, "data": None}


@bp.route("/api/meteo")
def api_meteo():
    if _cache["data"] is None or time.time() - _cache["t"] > config.METEO_CACHE:
        url = ("https://api.open-meteo.com/v1/forecast"
               f"?latitude={config.LATITUDE}&longitude={config.LONGITUDE}"
               "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m"
               "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
               "&timezone=Europe%2FParis&forecast_days=3")
        try:
            with urllib.request.urlopen(url, timeout=5) as r:
                _cache["data"] = json.loads(r.read())
                _cache["t"] = time.time()
        except Exception as e:
            print("Météo indisponible :", e)
            if _cache["data"] is None:
                return jsonify({"erreur": "Météo indisponible"}), 503
    return jsonify(_cache["data"])
