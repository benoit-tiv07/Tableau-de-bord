"""Page d'accueil (tableau de bord)."""
from flask import Blueprint, render_template

import config

bp = Blueprint("accueil", __name__)


def raccourcis():
    liens = [(s["label"], s["target"]) for s in config.charger_config().get("shortcuts", [])
             if isinstance(s, dict) and s.get("label")
             and str(s.get("target", "")).startswith(("http://", "https://"))]
    return liens or config.RACCOURCIS


def calendriers_embed():
    return [(c.get("name", ""), c["embedUrl"]) for c in config.charger_config().get("calendars", [])
            if str(c.get("embedUrl", "")).startswith("https://calendar.google.com/")]


@bp.route("/")
def page():
    return render_template("accueil.html", page="accueil",
                           raccourcis=raccourcis(), calendriers=calendriers_embed())
