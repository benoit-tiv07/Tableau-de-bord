"""Accès à la base SQLite principale et création des tables."""
import sqlite3

import config


def connexion():
    return sqlite3.connect(config.DB_PATH)


def init_db():
    with connexion() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS evenements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT, machine TEXT, reseau TEXT, en_ligne INTEGER)""")
        c.execute("""CREATE TABLE IF NOT EXISTS devoirs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titre TEXT NOT NULL, matiere TEXT, echeance TEXT,
            fait INTEGER DEFAULT 0)""")
        c.execute("CREATE TABLE IF NOT EXISTS taches_faites (id TEXT PRIMARY KEY)")
        c.execute("""CREATE TABLE IF NOT EXISTS flux (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT NOT NULL, url TEXT NOT NULL UNIQUE, categorie TEXT)""")
        c.execute("""CREATE TABLE IF NOT EXISTS articles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            flux_id INTEGER NOT NULL, titre TEXT, lien TEXT NOT NULL UNIQUE,
            resume TEXT, date_pub REAL, lu INTEGER DEFAULT 0)""")
