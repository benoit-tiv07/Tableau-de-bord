"""Lecteur RSS : flux, articles, lu / non lu."""
import calendar
import html
import re
import sqlite3
import threading
import time
import urllib.request

import feedparser
from flask import Blueprint, jsonify, render_template, request

import db

bp = Blueprint("rss", __name__)

JOURS_CONSERVES = 60
verrou = threading.Lock()


def nettoyer(texte, limite=300):
    texte = re.sub(r"<[^>]+>", " ", texte or "")
    texte = re.sub(r"\s+", " ", html.unescape(texte)).strip()
    return texte[:limite]


def lien_valide(url):
    return isinstance(url, str) and url.startswith(("http://", "https://")) and len(url) < 1000


def actualiser_flux(flux_id, url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (lecteur RSS maison)"})
    with urllib.request.urlopen(req, timeout=15) as r:
        contenu = r.read(5_000_000)
    d = feedparser.parse(contenu)
    limite_age = time.time() - JOURS_CONSERVES * 86400
    with db.connexion() as c:
        for e in d.entries[:50]:
            lien = e.get("link", "")
            if not lien_valide(lien):
                continue
            t = e.get("published_parsed") or e.get("updated_parsed")
            date_pub = calendar.timegm(t) if t else time.time()
            if date_pub < limite_age:
                continue
            c.execute(
                "INSERT OR IGNORE INTO articles (flux_id, titre, lien, resume, date_pub) "
                "VALUES (?,?,?,?,?)",
                (flux_id, nettoyer(e.get("title", ""), 200) or "(sans titre)",
                 lien, nettoyer(e.get("summary", "")), date_pub),
            )


def actualiser_tout():
    if not verrou.acquire(blocking=False):  # déjà en cours
        return
    try:
        with db.connexion() as c:
            flux = c.execute("SELECT id, url FROM flux").fetchall()
        for flux_id, url in flux:
            try:
                actualiser_flux(flux_id, url)
            except Exception as e:
                print(f"RSS {url} : {e}")
        with db.connexion() as c:
            c.execute("DELETE FROM articles WHERE date_pub < ?",
                      (time.time() - JOURS_CONSERVES * 86400,))
    finally:
        verrou.release()


def boucle():
    time.sleep(10)
    while True:
        actualiser_tout()
        time.sleep(1800)


def demarrer():
    threading.Thread(target=boucle, daemon=True).start()


@bp.route("/rss")
def page():
    return render_template("rss.html", page="rss")


@bp.route("/api/flux", methods=["GET"])
def api_flux():
    with db.connexion() as c:
        lignes = c.execute(
            "SELECT f.id, f.nom, f.url, f.categorie, "
            "(SELECT COUNT(*) FROM articles a WHERE a.flux_id = f.id AND a.lu = 0) "
            "FROM flux f ORDER BY f.nom"
        ).fetchall()
    return jsonify([{"id": i, "nom": n, "url": u, "categorie": cat, "non_lus": nl}
                    for i, n, u, cat, nl in lignes])


@bp.route("/api/flux", methods=["POST"])
def api_flux_ajouter():
    d = request.get_json(silent=True) or {}
    url = (d.get("url") or "").strip()
    nom = (d.get("nom") or "").strip()[:80] or url[:80]
    categorie = (d.get("categorie") or "").strip()[:40] or None
    if not lien_valide(url):
        return jsonify({"erreur": "Adresse invalide (http ou https)."}), 400
    try:
        with db.connexion() as c:
            flux_id = c.execute("INSERT INTO flux (nom, url, categorie) VALUES (?,?,?)",
                                (nom, url, categorie)).lastrowid
    except sqlite3.IntegrityError:
        return jsonify({"erreur": "Ce flux est déjà ajouté."}), 409
    try:
        actualiser_flux(flux_id, url)
    except Exception as e:
        return jsonify({"ok": True, "avertissement": f"Flux ajouté, mais illisible pour l'instant : {e}"}), 201
    return jsonify({"ok": True}), 201


@bp.route("/api/flux/<int:id_>", methods=["DELETE"])
def api_flux_supprimer(id_):
    with db.connexion() as c:
        c.execute("DELETE FROM articles WHERE flux_id = ?", (id_,))
        c.execute("DELETE FROM flux WHERE id = ?", (id_,))
    return jsonify({"ok": True})


@bp.route("/api/articles")
def api_articles():
    flux_id = request.args.get("flux", type=int)
    limite = min(request.args.get("limite", 50, type=int), 200)
    sql = ("SELECT a.id, a.titre, a.lien, a.resume, a.date_pub, a.lu, f.nom, f.categorie "
           "FROM articles a JOIN flux f ON f.id = a.flux_id WHERE 1=1")
    params = []
    if request.args.get("non_lus") == "1":
        sql += " AND a.lu = 0"
    if flux_id:
        sql += " AND a.flux_id = ?"
        params.append(flux_id)
    sql += " ORDER BY a.date_pub DESC LIMIT ?"
    params.append(limite)
    with db.connexion() as c:
        lignes = c.execute(sql, params).fetchall()
    return jsonify([{"id": i, "titre": t, "lien": l, "resume": r, "date_pub": d,
                     "lu": bool(lu), "flux": n, "categorie": cat}
                    for i, t, l, r, d, lu, n, cat in lignes])


@bp.route("/api/articles/<int:id_>/lu", methods=["POST"])
def api_article_lu(id_):
    with db.connexion() as c:
        c.execute("UPDATE articles SET lu = 1 WHERE id = ?", (id_,))
    return jsonify({"ok": True})


@bp.route("/api/articles/tout-lu", methods=["POST"])
def api_articles_tout_lu():
    flux_id = (request.get_json(silent=True) or {}).get("flux")
    with db.connexion() as c:
        if isinstance(flux_id, int):
            c.execute("UPDATE articles SET lu = 1 WHERE flux_id = ?", (flux_id,))
        else:
            c.execute("UPDATE articles SET lu = 1")
    return jsonify({"ok": True})


@bp.route("/api/rss/actualiser", methods=["POST"])
def api_rss_actualiser():
    threading.Thread(target=actualiser_tout, daemon=True).start()
    return jsonify({"ok": True})
