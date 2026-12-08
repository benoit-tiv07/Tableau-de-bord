/*
 * intro.js — Intro du tableau de bord : une fleur en caractères ASCII 3D,
 * vue sous un angle qui tourne autour d'elle, puis qui disparaît en fondu
 * vers la couleur du fond (#12151c) avant de laisser voir la page.
 *
 * Chargé dans le <head> de accueil.html (voir le bloc « tete »).
 *
 * Utilisation :
 *   - réglages dans CFG juste en dessous ;
 *   - clic / toucher / une touche = passer l'intro ;
 *   - /?intro=1 force l'intro, /?intro=0 la désactive,
 *     /?fleur=tulipe choisit une fleur pour tester ;
 *   - AJOUTER UNE FLEUR : copier un bloc « fleur(...) » plus bas.
 */
(function () {
  "use strict";

  /* =============================== Réglages =============================== */
  const CFG = {
    fleur: "lis",        // nom d'une fleur (lis, marguerite, tulipe...) ou "aleatoire"
    unefoisParSession: true,   // true : une fois par onglet ; false : à chaque arrivée sur /
    duree: 6.0,                // durée totale (s)
    fonduEntree: 0.8,          // apparition depuis le fond (s)
    debutFondu: 4.2,           // début de la disparition (s)
    tours: 1.25,               // nombre de tours autour de la fleur
    fond: [18, 21, 28],        // #12151c, comme le tableau de bord
    distanceCamera: 4.5,
    modeTexte: false,          // true : lettres de la phrase au lieu d'une rampe de luminosité
    phrase: "let it bloom ",
    rampe: ".:-=+*#%@",
  };

  /* ============================ Quand jouer ? ============================= */
  function doitJouer() {
    const q = new URLSearchParams(location.search).get("intro");
    if (q === "0") return false;
    if (q === "1") return true;
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (CFG.unefoisParSession) {
      try {
        if (sessionStorage.getItem("introVue")) return false;
        sessionStorage.setItem("introVue", "1");
      } catch (e) { /* stockage indisponible : on joue */ }
    }
    return true;
  }
  if (!doitJouer()) return;

  /* ============================== Utilitaires ============================= */
  const lisse = (x, a, b) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const rad = d => d * Math.PI / 180;
  const rnd = {
    u: (a, b) => a + Math.random() * (b - a),
    n: () => {
      let u = 0;
      while (!u) u = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
    },
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1e-9;
    return [a[0] / l, a[1] / l, a[2] / l];
  };

  // Types de points : 0 pétale/tépale, 1 filet, 2 anthère/cœur, 3 pistil, 4 tige
  const COULEURS_PAR_DEFAUT = {
    0: [205, 22, 58], 1: [215, 95, 70], 2: [240, 110, 30], 3: [225, 205, 160], 4: [70, 150, 70],
  };

  /* ===================== Briques de construction 3D ======================= */
  class Nuage {
    constructor() { this.p = []; this.n = []; this.a = []; this.k = []; }
    add(x, y, z, nx, ny, nz, a, k) {
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.a.push(a); this.k.push(k);
    }
  }

  /* Un pétale / tépale : surface courbe, creusée, au bord ondulé.
   *   phi        direction autour de l'axe (radians)
   *   L, W       longueur et demi-largeur
   *   coupe      creux du pétale ; ondul : ondulation du bord
   *   th0, th1   angle avec l'axe vertical à la base et à la pointe
   *              (0 = vertical, 1.57 = horizontal, > 1.57 = pointe recourbée)
   *   profil     fonction u -> angle, pour une courbure sur mesure (tulipe)
   *   taches     petites taches sombres ; fonceBase : base plus sombre (0 à 1)
   */
  function tepale(nuage, phi, L, W, coupe, ondul, o = {}) {
    const { th0 = 0.3, th1 = 1.75, profil = null, taches = true, fonceBase = 0.5,
            sillon = 0.22, kind = 0, nu = 80, nv = 32 } = o;
    const phase = rnd.u(0, 6);
    const table = Array.from({ length: 14 }, () => Array.from({ length: 8 }, Math.random));
    const cp = Math.cos(phi), sp = Math.sin(phi);
    const du = L / (nu - 1);

    // ligne centrale
    const s = [], c = [], r = [], z = [];
    for (let i = 0; i < nu; i++) {
      const u = i / (nu - 1);
      const th = profil ? profil(u) : th0 + (th1 - th0) * Math.pow(u, 1.6);
      s.push(Math.sin(th)); c.push(Math.cos(th));
    }
    let cs = 0, cc = 0;
    for (let i = 0; i < nu; i++) {
      cs += s[i]; cc += c[i];
      r.push(0.04 + (cs - s[0]) * du);
      z.push((cc - c[0]) * du);
    }

    // surface
    const P = new Float64Array(nu * nv * 3);
    for (let i = 0; i < nu; i++) {
      const u = i / (nu - 1);
      const g = Math.pow(u, 0.55) * Math.pow(1 - u, 0.75) / 0.4125;
      const w = W * (0.95 * g + 0.1 * (1 - u) * (1 - u));
      for (let j = 0; j < nv; j++) {
        const v = -1 + 2 * j / (nv - 1);
        const lat = v * w;
        const decal = coupe * (1 - 0.5 * u) * v * v * w
                    + ondul * Math.sin(9 * Math.PI * u + phase) * Math.pow(Math.abs(v), 3) * w;
        const rr = r[i] - decal * c[i];
        const k = (i * nv + j) * 3;
        P[k] = rr * cp - lat * sp;
        P[k + 1] = rr * sp + lat * cp;
        P[k + 2] = z[i] + decal * s[i];
      }
    }

    // normales par différences finies
    const N = new Float64Array(nu * nv * 3);
    const at = (i, j) => (i * nv + j) * 3;
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const iu0 = Math.max(i - 1, 0), iu1 = Math.min(i + 1, nu - 1);
        const jv0 = Math.max(j - 1, 0), jv1 = Math.min(j + 1, nv - 1);
        const du3 = [0, 1, 2].map(d => P[at(iu1, j) + d] - P[at(iu0, j) + d]);
        const dv3 = [0, 1, 2].map(d => P[at(i, jv1) + d] - P[at(i, jv0) + d]);
        let n = cross(du3, dv3);
        const l = Math.hypot(n[0], n[1], n[2]);
        const k = at(i, j);
        if (l < 1e-9) {                       // pointe dégénérée : on reprend la ligne d'avant
          n = i > 0 ? [N[at(i - 1, j)], N[at(i - 1, j) + 1], N[at(i - 1, j) + 2]] : [0, 0, 1];
        } else {
          n = [n[0] / l, n[1] / l, n[2] / l];
        }
        N[k] = n[0]; N[k + 1] = n[1]; N[k + 2] = n[2];
      }
    }

    // teinte + ajout au nuage
    for (let i = 0; i < nu; i++) {
      const u = i / (nu - 1);
      for (let j = 0; j < nv; j++) {
        const v = -1 + 2 * j / (nv - 1);
        let alb = ((1 - fonceBase) + fonceBase * lisse(u, 0.02, 0.45))
                * (1 - sillon * Math.exp(-Math.pow(v / 0.12, 2)));
        if (taches) {
          const iu = Math.min(Math.floor(u * 14), 13);
          const iv = Math.min(Math.floor((v + 1) / 2 * 8), 7);
          if (table[iu][iv] < 0.2 && u > 0.08 && u < 0.6) alb *= 0.5;
        }
        const k = at(i, j);
        nuage.add(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], alb, kind);
      }
    }
  }

  /* Une ligne épaissie (filet, style, tige) autour d'une suite de points [x,y,z]. */
  function tube(nuage, centre, rayon, kind, nanneau = 4) {
    const n = centre.length;
    const B = [], C = [];
    for (let i = 0; i < n; i++) {
      const a = centre[Math.max(i - 1, 0)], b = centre[Math.min(i + 1, n - 1)];
      const T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const bb = norm(cross(T, [0.57, 0.35, 0.74]));
      B.push(bb); C.push(cross(T, bb));
    }
    for (let m = 0; m < nanneau; m++) {
      const ang = 2 * Math.PI * m / nanneau;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < n; i++) {
        const d = [ca * B[i][0] + sa * C[i][0], ca * B[i][1] + sa * C[i][1], ca * B[i][2] + sa * C[i][2]];
        nuage.add(centre[i][0] + rayon * d[0], centre[i][1] + rayon * d[1], centre[i][2] + rayon * d[2],
                  d[0], d[1], d[2], 1, kind);
      }
    }
  }

  /* Un petit grain allongé (anthère, stigmate). */
  function ellipsoide(nuage, centre, axe, demiLong, demiLarg, m, kind) {
    const a = norm(axe);
    const b = norm(cross(a, [0, 0, 1]));
    const c = cross(a, b);
    for (let i = 0; i < m; i++) {
      const g = norm([rnd.n(), rnd.n(), rnd.n()]);
      const P = [0, 1, 2].map(d => centre[d] + a[d] * g[0] * demiLong + b[d] * g[1] * demiLarg + c[d] * g[2] * demiLarg);
      const N = norm([0, 1, 2].map(d => a[d] * g[0] / demiLong + b[d] * g[1] / demiLarg + c[d] * g[2] / demiLarg));
      nuage.add(P[0], P[1], P[2], N[0], N[1], N[2], 1, kind);
    }
  }

  /* Un cœur bombé (centre de marguerite). */
  function disque(nuage, rayon, hauteur, m, kind) {
    for (let i = 0; i < m; i++) {
      const g = norm([rnd.n(), rnd.n(), rnd.n()]);
      g[2] = Math.abs(g[2]);
      const N = norm([g[0] / rayon, g[1] / rayon, g[2] / hauteur]);
      nuage.add(rayon * g[0], rayon * g[1], hauteur * g[2], N[0], N[1], N[2], rnd.u(0.65, 1), kind);
    }
  }

  /* Une étamine : filet courbe + anthère. */
  function etamine(nuage, phi, longueur, thFin) {
    const n = 50, ds = longueur / (n - 1);
    const er = [Math.cos(phi), Math.sin(phi), 0], et = [-Math.sin(phi), Math.cos(phi), 0];
    const centre = [];
    let cs = 0, cc = 0, s0 = 0, c0 = 0, th = 0;
    for (let i = 0; i < n; i++) {
      th = 0.08 + thFin * i / (n - 1);
      if (i === 0) { s0 = Math.sin(th); c0 = Math.cos(th); }
      cs += Math.sin(th); cc += Math.cos(th);
      const r = 0.03 + (cs - s0) * ds, z = (cc - c0) * ds;
      centre.push([r * er[0], r * er[1], z]);
    }
    tube(nuage, centre, 0.011, 1);
    const T = [Math.sin(th) * er[0], Math.sin(th) * er[1], Math.cos(th)];
    const axe = [0, 1, 2].map(d => Math.cos(1.15) * T[d] + Math.sin(1.15) * et[d]);
    ellipsoide(nuage, centre[n - 1], axe, 0.10, 0.028, 260, 2);
  }

  /* Pistil : style + stigmate. */
  function pistil(nuage, longueur) {
    const n = 70, ds = longueur / (n - 1);
    const centre = [];
    let cs = 0, cc = 0, s0 = 0, c0 = 0;
    for (let i = 0; i < n; i++) {
      const th = 0.03 + 0.3 * i / (n - 1);
      if (i === 0) { s0 = Math.sin(th); c0 = Math.cos(th); }
      cs += Math.sin(th); cc += Math.cos(th);
      centre.push([0.02 + (cs - s0) * ds, 0, (cc - c0) * ds]);
    }
    tube(nuage, centre, 0.014, 3);
    ellipsoide(nuage, centre[n - 1], [1, 0, 0.3], 0.045, 0.035, 120, 3);
  }

  /* ========================== Registre des fleurs ========================= */
  /* fleur(nom, options, construire)
   *   options.couleurs : { type: [r,g,b] } (ce qui manque prend la couleur par défaut)
   *   options.reflet   : [r,g,b] ajouté sur les zones très éclairées
   *   options.tige     : false pour ne pas ajouter de tige
   * La taille, le centrage et la tige sont automatiques. */
  const FLEURS = {};
  function fleur(nom, options, construire) {
    FLEURS[nom] = {
      construire,
      tige: options.tige !== false,
      reflet: options.reflet || [0, 0, 0],
      couleurs: Object.assign({}, COULEURS_PAR_DEFAUT, options.couleurs || {}),
    };
  }

  // Lis asiatique rouge foncé (type 'Red County' / 'Royal Kiss')
  fleur("lis", { reflet: [0, 42, 70] }, nu => {
    for (let k = 0; k < 3; k++) {   // 3 pétales (larges) + 3 sépales (plus étroits)
      tepale(nu, rad(90 + 120 * k + rnd.u(-6, 6)), rnd.u(0.95, 1.05), 0.24, 0.45, 0.05,
             { th0: 0.30, th1: 1.75 + rnd.u(-0.15, 0.15) });
      tepale(nu, rad(30 + 120 * k + rnd.u(-6, 6)), 1.02 * rnd.u(0.95, 1.05), 0.19, 0.30, 0.02,
             { th0: 0.38, th1: 2.0 + rnd.u(-0.15, 0.15) });
    }
    for (let k = 0; k < 6; k++) {
      etamine(nu, rad(60 * k + 15 + rnd.u(-8, 8)), rnd.u(0.55, 0.68), rnd.u(0.3, 0.7));
    }
    pistil(nu, 0.8);
  });

  // Marguerite : 21 pétales blancs étroits autour d'un cœur jaune bombé
  fleur("marguerite", { couleurs: { 0: [236, 236, 242], 2: [245, 190, 30] } }, nu => {
    const n = 21;
    for (let k = 0; k < n; k++) {
      tepale(nu, 2 * Math.PI * k / n + rnd.u(-0.04, 0.04), rnd.u(0.85, 1.0), 0.07, 0.15, 0,
             { th0: 1.30 + rnd.u(-0.1, 0.1), th1: 1.75, taches: false, fonceBase: 0,
               sillon: 0.15, nu: 50, nv: 10 });
    }
    disque(nu, 0.26, 0.10, 900, 2);
  });

  // Tulipe jaune-orangé : 6 tépales qui forment une coupe fermée
  fleur("tulipe", { couleurs: { 0: [245, 150, 25] }, reflet: [40, 50, 0] }, nu => {
    for (let k = 0; k < 3; k++) {
      for (const [decalage, W, bonus] of [[90, 0.17, 0.0], [30, 0.16, 0.06]]) {
        tepale(nu, rad(decalage + 120 * k + rnd.u(-5, 5)), rnd.u(0.9, 0.98), W, 0.30, 0,
               { profil: u => 0.9 + bonus - 1.1 * Math.pow(u, 1.3),
                 taches: false, fonceBase: 0.25, sillon: 0.10 });
      }
    }
  });

  // Pour ajouter une fleur, copie un bloc ci-dessus. Exemple minimal :
  //
  // fleur("petunia", { couleurs: { 0: [170, 60, 200] } }, nu => {
  //   for (let k = 0; k < 5; k++)
  //     tepale(nu, 2 * Math.PI * k / 5, 0.8, 0.30, 0.4, 0.05, { th0: 1.0, th1: 1.6, taches: false });
  // });

  /* Assemble la fleur : centrage, mise à l'échelle et tige automatiques. */
  function construire(nom) {
    const f = FLEURS[nom];
    const nu = new Nuage();
    f.construire(nu);

    let zmin = Infinity, zmax = -Infinity, rmax = 0;
    for (let i = 0; i < nu.a.length; i++) {
      const z = nu.p[3 * i + 2];
      if (z < zmin) zmin = z;
      if (z > zmax) zmax = z;
      rmax = Math.max(rmax, Math.hypot(nu.p[3 * i], nu.p[3 * i + 1]));
    }
    const zc = (zmin + zmax) / 2, ech = 0.75 / rmax;
    for (let i = 0; i < nu.a.length; i++) {
      nu.p[3 * i] *= ech; nu.p[3 * i + 1] *= ech; nu.p[3 * i + 2] = (nu.p[3 * i + 2] - zc) * ech;
    }
    if (f.tige) {
      const baseZ = -zc * ech, centre = [];
      for (let i = 0; i < 40; i++) {
        const t = i / 39;
        centre.push([0.06 * t * t, 0, baseZ - 1.1 * t]);
      }
      tube(nu, centre, 0.035, 4, 6);
    }
    return { nom, n: nu.a.length, P: Float32Array.from(nu.p), N: Float32Array.from(nu.n),
             A: Float32Array.from(nu.a), K: Uint8Array.from(nu.k) };
  }

  function choisirFleur() {
    const noms = Object.keys(FLEURS);
    const demande = new URLSearchParams(location.search).get("fleur") || CFG.fleur;
    if (FLEURS[demande]) return demande;
    return noms[Math.floor(Math.random() * noms.length)];
  }

  /* ================================ Rendu ================================= */
  const fondCss = `rgb(${CFG.fond.join(",")})`;
  const cv = document.createElement("canvas");
  cv.id = "intro-fleur";
  Object.assign(cv.style, {
    position: "fixed", left: "0", top: "0", width: "100%", height: "100%",
    zIndex: "99999", background: fondCss, cursor: "pointer",
    transition: "opacity .7s ease", opacity: "1",
  });
  // Le script est dans le <head> : on s'accroche à <html> pour couvrir la page
  // tout de suite, sans éclair du tableau de bord avant l'intro.
  document.documentElement.appendChild(cv);
  const ancienOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  const ctx = cv.getContext("2d");

  const LUM = norm([-0.45, 0.55, -0.70]);
  let W = 0, H = 0, dpr = 1, cw = 8, ch = 15, cols = 0, rows = 0, police = "";
  let bufD, bufS, bufK;
  const sprites = new Map();
  let modele = null;
  let fini = false;

  function redim() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const fs = Math.max(8, Math.min(14, Math.round(Math.min(W, H) / 60)));
    police = `bold ${fs}px "DejaVu Sans Mono", Consolas, "Courier New", monospace`;
    ctx.font = police;
    cw = Math.ceil(ctx.measureText("M").width);
    ch = Math.round(fs * 1.25);
    cols = Math.ceil(W / cw); rows = Math.ceil(H / ch);
    bufD = new Float32Array(cols * rows);
    bufS = new Float32Array(cols * rows);
    bufK = new Uint8Array(cols * rows);
    sprites.clear();
  }

  function glyphe(car, kind, niv) {
    const cle = car + "|" + kind + "|" + niv;
    let sp = sprites.get(cle);
    if (!sp) {
      const f = FLEURS[modele.nom];
      const s = niv / 15, fac = 0.18 + 0.9 * s;
      let [r, g, b] = f.couleurs[kind].map(v => v * fac);
      if (kind === 0) {                       // reflet sur les pétales
        const h = Math.pow(s, 5);
        r += f.reflet[0] * h; g += f.reflet[1] * h; b += f.reflet[2] * h;
      }
      sp = document.createElement("canvas");
      sp.width = Math.ceil(cw * dpr); sp.height = Math.ceil(ch * dpr);
      const g2 = sp.getContext("2d");
      g2.scale(dpr, dpr);
      g2.font = police; g2.textAlign = "center"; g2.textBaseline = "middle";
      g2.fillStyle = `rgb(${Math.min(255, r | 0)},${Math.min(255, g | 0)},${Math.min(255, b | 0)})`;
      g2.fillText(car, cw / 2, ch / 2 + 1);
      sprites.set(cle, sp);
    }
    return sp;
  }

  function dessiner(t) {
    const { P, N, A, K, n } = modele;
    const p = Math.min(t / CFG.duree, 1);
    const az = CFG.tours * 2 * Math.PI * (1 - (1 - p) * (1 - p));   // rotation qui ralentit
    const el = rad(58 - 26 * p);                                     // de haut en vue plus latérale
    const ech = 0.5 * Math.min(W, H) * (0.9 + 0.2 * p);              // léger zoom avant
    const ca = Math.cos(az), sa = Math.sin(az), se = Math.sin(el), ce = Math.cos(el);
    const D = CFG.distanceCamera, cx = W / 2, cy = H / 2;

    bufD.fill(Infinity); bufS.fill(-1);
    for (let i = 0; i < n; i++) {
      const x0 = P[3 * i], y0 = P[3 * i + 1], z = P[3 * i + 2];
      const x = x0 * ca - y0 * sa, y = x0 * sa + y0 * ca;
      const dep = y * ce - z * se;
      const dist = D + dep, pers = D / dist;
      const ci = Math.floor((cx + x * pers * ech) / cw);
      const cj = Math.floor((cy - (y * se + z * ce) * pers * ech) / ch);
      if (ci < 0 || ci >= cols || cj < 0 || cj >= rows) continue;
      const c = cj * cols + ci;
      if (dist >= bufD[c]) continue;               // le plus proche gagne
      const nx0 = N[3 * i], ny0 = N[3 * i + 1], nz = N[3 * i + 2];
      const nx = nx0 * ca - ny0 * sa, ny = nx0 * sa + ny0 * ca;
      const lum = Math.abs(nx * LUM[0] + (ny * se + nz * ce) * LUM[1] + (ny * ce - nz * se) * LUM[2]);
      let o = (0.18 + 0.82 * Math.min(1, lum)) * A[i] * (1.05 - 0.25 * dep);
      o = o < 0 ? 0 : o > 1 ? 1 : o;
      bufD[c] = dist; bufS[c] = o; bufK[c] = K[i];
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = fondCss;
    ctx.fillRect(0, 0, W, H);
    const rampe = CFG.rampe, lr = rampe.length, ph = CFG.phrase;
    for (let c = 0; c < bufS.length; c++) {
      if (bufS[c] < 0) continue;
      const niv = Math.round(bufS[c] * 15);
      const car = CFG.modeTexte ? ph[c % ph.length]
                                : rampe[Math.min(lr - 1, Math.floor(niv * lr / 16))];
      ctx.drawImage(glyphe(car, bufK[c], niv), (c % cols) * cw, Math.floor(c / cols) * ch, cw, ch);
    }

    // fondu : depuis le fond au début, vers le fond à la fin
    const opacite = Math.max(1 - lisse(t, 0, CFG.fonduEntree), lisse(t, CFG.debutFondu, CFG.duree));
    if (opacite > 0) {
      ctx.globalAlpha = opacite;
      ctx.fillStyle = fondCss;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  /* ============================ Boucle et fin ============================= */
  function terminer(rapide) {
    if (fini) return;
    fini = true;
    window.removeEventListener("resize", redim);
    window.removeEventListener("keydown", passer);
    cv.removeEventListener("pointerdown", passer);
    cv.style.transition = rapide ? "opacity .3s ease" : "opacity .7s ease";
    cv.style.opacity = "0";                        // la page apparaît en fondu
    document.documentElement.style.overflow = ancienOverflow;
    setTimeout(() => cv.remove(), 800);
  }
  function passer() { terminer(true); }

  try {
    redim();
    modele = construire(choisirFleur());
    window.addEventListener("resize", redim);
    window.addEventListener("keydown", passer);
    cv.addEventListener("pointerdown", passer);

    let t = 0, dernier = performance.now();
    const image = maintenant => {
      if (fini) return;
      t += Math.min(0.1, (maintenant - dernier) / 1000);
      dernier = maintenant;
      if (t >= CFG.duree) { dessiner(CFG.duree); terminer(false); return; }
      dessiner(t);
      requestAnimationFrame(image);
    };
    requestAnimationFrame(image);
  } catch (e) {
    console.error("Intro impossible :", e);
    terminer(true);
  }
})();
