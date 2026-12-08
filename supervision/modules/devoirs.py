"""Liste de devoirs saisis à la main."""
from flask import Blueprint, jsonify, request

import db

bp = Blueprint("devoirs", __name__)


@bp.route("/api/devoirs", methods=["GET"])
def lister():
    with db.connexion() as c:
        lignes = c.execute(
            "SELECT id, titre, matiere, echeance, fait FROM devoirs "
            "ORDER BY fait, echeance IS NULL, echeance, id"
        ).fetchall()
    return jsonify([
        {"id": i, "titre": t, "matiere": m, "echeance": e, "fait": bool(f)}
        for i, t, m, e, f in lignes
    ])


@bp.route("/api/devoirs", methods=["POST"])
def ajouter():
    d = request.get_json(silent=True) or {}
    titre = (d.get("titre") or "").strip()[:200]
    if not titre:
        return jsonify({"erreur": "titre manquant"}), 400
    matiere = (d.get("matiere") or "").strip()[:50] or None
    echeance = (d.get("echeance") or "").strip()[:10] or None
    with db.connexion() as c:
        c.execute("INSERT INTO devoirs (titre, matiere, echeance) VALUES (?,?,?)",
                  (titre, matiere, echeance))
    return jsonify({"ok": True}), 201


@bp.route("/api/devoirs/<int:id_>/basculer", methods=["POST"])
def basculer(id_):
    with db.connexion() as c:
        c.execute("UPDATE devoirs SET fait = 1 - fait WHERE id = ?", (id_,))
    return jsonify({"ok": True})


@bp.route("/api/devoirs/<int:id_>", methods=["DELETE"])
def supprimer(id_):
    with db.connexion() as c:
        c.execute("DELETE FROM devoirs WHERE id = ?", (id_,))
    return jsonify({"ok": True})
