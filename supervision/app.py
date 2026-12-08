"""Point d'entrée : crée l'application Flask et lance les tâches de fond."""
import threading

from flask import Flask

import alertes
import db
from modules import accueil, agenda, bbox, devoirs, machines, meteo, rss, sauvegarde, systeme

# Chaque module expose un « bp » (blueprint) qui regroupe ses pages et son API.
MODULES = [accueil, machines, systeme, meteo, devoirs, agenda, rss, bbox]


def creer_app():
    app = Flask(__name__)
    for m in MODULES:
        app.register_blueprint(m.bp)
    return app


app = creer_app()

if __name__ == "__main__":
    db.init_db()
    threading.Thread(target=alertes.alerte_demarrage, daemon=True).start()
    # Tâches de fond (une par module qui en a besoin)
    machines.demarrer()
    rss.demarrer()
    sauvegarde.demarrer()
    bbox.demarrer()
    # debug=False : sinon le rechargeur lancerait deux threads de ping
    app.run(host="0.0.0.0", port=5000, debug=False)
