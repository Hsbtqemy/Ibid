// IHM-1 — le champ du texte d'une citation, avec sa barre de mise en forme.
//
// Il prend la place d'un `textarea` et se laisse traiter comme lui : `value`, `focus()`,
// l'événement `input`. Ce qu'il ajoute tient en deux gestes, `marques` et `poser`.
//
// Le navigateur sait éditer du texte enrichi, et il en fait trop : il colle les polices de
// Word, coupe les lignes en `div`, invente des `span`. On garde donc un MODÈLE — le texte
// et un masque par caractère. La frappe est au navigateur, pour les accents et les claviers
// composés ; tout le reste — coller, aller à la ligne, mettre en forme, annuler — passe par
// le modèle, qui redessine.

import { BITS, masquesDe, marquesDepuis, basculer, noeudsDe } from "./marques.js";

const NS = "http://www.w3.org/2000/svg";

/** Les icônes de la barre, dessinées comme les autres (§16). Le G de « gras » est une lettre. */
function icone(traces) {
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 18 18", width: "18", height: "18", "aria-hidden": "true",
    fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round" }))
    svg.setAttribute(k, v);
  for (const [d, classe] of traces) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    if (classe) p.setAttribute("class", classe);
    svg.append(p);
  }
  return svg;
}

const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
const touche = (l) => (mac ? `⌘${l}` : `Ctrl+${l}`);

const GESTES = [
  { kind: "italic", nom: `Italique de l'auteur (${touche("I")})`, dessin: () => icone([["M7.5 3h5M5.5 15h5M10.5 3l-3 12"]]) },
  { kind: "bold", nom: `Gras de l'auteur (${touche("B")})`, dessin: () => {
    const g = document.createElement("span");
    g.className = "lettre";
    g.setAttribute("aria-hidden", "true");
    g.textContent = "G";
    return g;
  } },
  { kind: "emphasis_added", nom: "Je souligne : italique ajouté par moi, dit dans la référence",
    dessin: () => icone([["M4.5 2.5h4M2 12h4M7.3 2.5L4 12"], ["M9 15.5l.6-2.6 5-5 2 2-5 5z"]]) },
  { kind: "highlight", nom: "Surligner : un repère pour moi, jamais copié",
    dessin: () => icone([["M6.5 9.5l5.6-6 3 2.8-5.6 6-3.2.4z"], ["M3 16h12", "trait-surligneur"]]) },
];

// ─── lire ce qu'on colle ──────────────────────────────────────────────────────

const BLOCS = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TR", "TABLE", "PRE", "SECTION", "ARTICLE"]);
const MUETS = new Set(["STYLE", "SCRIPT", "TITLE", "META", "LINK", "TEMPLATE"]);

/** Le texte d'un HTML collé, avec son italique et son gras — et rien d'autre : ni police,
 *  ni taille, ni couleur. `riche` est faux quand il n'y avait rien à garder ; le texte brut
 *  du presse-papier est alors le meilleur, il a les vraies fins de ligne. */
function lireLeColle(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  let texte = "", riche = false;
  const masques = [];
  const pousser = (s, m) => { texte += s; for (let i = 0; i < s.length; i++) masques.push(m); };
  const aLaLigne = () => { if (texte && !texte.endsWith("\n")) pousser("\n", 0); };
  const visiter = (n, m, tel) => {
    if (n.nodeType === Node.TEXT_NODE) {
      // Les blancs du source HTML n'en sont pas : une ligne coupée par Word est une espace.
      let s = tel ? n.data : n.data.replace(/[ \t\r\n\f]+/g, " ");
      if (!tel && (texte === "" || /[ \n]$/.test(texte))) s = s.replace(/^ /, "");
      pousser(s, m);
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE || MUETS.has(n.tagName)) return;
    if (n.tagName === "BR") { pousser("\n", 0); return; }
    const st = n.style ?? {};
    const poser = (bit, oui) => { m = oui ? m | bit : m & ~bit; };
    // Copié d'ici : l'attribut dit tout, et la balise posée pour Word n'ajoute rien.
    if (n.dataset?.ibid) {
      m = Number(n.dataset.ibid) & 15;
      for (const x of n.querySelectorAll("i, b")) x.replaceWith(...x.childNodes);
    }
    if (/^(I|EM|CITE)$/.test(n.tagName)) poser(BITS.italic, true);
    if (/^(B|STRONG)$/.test(n.tagName)) poser(BITS.bold, true);
    // Le style l'emporte sur la balise : Google Docs enveloppe tout dans un `<b>` qui dit
    // `font-weight: normal`.
    if (st.fontStyle) poser(BITS.italic, /italic|oblique/.test(st.fontStyle));
    if (st.fontWeight) poser(BITS.bold, st.fontWeight === "bold" || st.fontWeight === "bolder" || Number(st.fontWeight) >= 600);
    if (m) riche = true;
    const bloc = BLOCS.has(n.tagName);
    if (bloc) aLaLigne();
    for (const x of n.childNodes) visiter(x, m, tel || n.tagName === "PRE" || /^pre/.test(st.whiteSpace ?? ""));
    if (bloc) aLaLigne();
  };
  visiter(doc.body, 0, false);
  const debut = texte.length - texte.replace(/^\n+/, "").length;
  const fin = texte.replace(/\s+$/, "").length;
  return { texte: texte.slice(debut, Math.max(debut, fin)), masques: masques.slice(debut, Math.max(debut, fin)), riche };
}

/** Ce que l'éditeur met au presse-papier : l'italique et le gras pour Word, et pour lui-même
 *  un attribut que Word ignore. Le surlignage n'est donc jamais visible ailleurs. */
function htmlACopier(texte, masques) {
  const boite = document.createElement("div");
  let i = 0;
  while (i < texte.length) {
    let j = i;
    while (j < texte.length && masques[j] === masques[i]) j++;
    const s = document.createElement("span");
    if (masques[i]) s.dataset.ibid = String(masques[i]);
    let ou = s;
    for (const [bits, nom] of [[BITS.bold, "b"], [BITS.italic | BITS.emphasis_added, "i"]])
      if (masques[i] & bits) { const e = document.createElement(nom); ou.append(e); ou = e; }
    ou.append(...texte.slice(i, j).split("\n").flatMap((l, k) => (k ? [document.createElement("br"), l] : [l])));
    boite.append(s);
    i = j;
  }
  return boite.innerHTML;
}

// ─── le champ ─────────────────────────────────────────────────────────────────

/** Remplace un `textarea` par l'éditeur, et rend sa zone de texte. */
export function poserLEditeur(origine) {
  const zone = document.createElement("div");
  for (const a of ["id", "class", "lang", "dir", "aria-label", "data-champ"])
    if (origine.hasAttribute(a)) zone.setAttribute(a, origine.getAttribute(a));
  zone.contentEditable = "true";
  zone.spellcheck = false;
  zone.setAttribute("role", "textbox");
  zone.setAttribute("aria-multiline", "true");
  const etiquette = origine.id ? document.querySelector(`label[for="${origine.id}"]`) : null;
  if (etiquette) {
    // Un `label` ne nomme pas un `div` : on le relie, et cliquer dessus garde son effet.
    etiquette.id ||= `${origine.id}-intitule`;
    zone.setAttribute("aria-labelledby", etiquette.id);
    etiquette.addEventListener("click", () => zone.focus());
  }

  let texte = origine.value ?? "", masques = masquesDe(texte);
  /** Ce que la prochaine frappe prendra, quand on a choisi un genre sans rien sélectionner. */
  let enAttente = null;
  let compose = false;

  // ─── la sélection, en unités du modèle ───
  const longueur = (n) => {
    if (n.nodeType === Node.TEXT_NODE) return n.data.length;
    if (n.nodeName === "BR") return 1;
    let l = 0;
    for (const x of n.childNodes) l += longueur(x);
    return l;
  };
  const positionDe = (noeud, decalage) => {
    const r = document.createRange();
    r.setStart(zone, 0);
    r.setEnd(noeud, decalage);
    return Math.min(texte.length, longueur(r.cloneContents()));
  };
  let derniere = [texte.length, texte.length];
  const selection = () => {
    const s = document.getSelection();
    if (s?.rangeCount) {
      const r = s.getRangeAt(0);
      if (zone.contains(r.startContainer) && zone.contains(r.endContainer))
        derniere = [positionDe(r.startContainer, r.startOffset), positionDe(r.endContainer, r.endOffset)];
    }
    return derniere;
  };
  /** Le nœud et le décalage d'une position. Au bord de deux morceaux, `versLaDroite` choisit. */
  const lieuDe = (position, versLaDroite) => {
    const marcheur = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
    let reste = position, dernier = null;
    for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
      if (reste < n.data.length || (reste === n.data.length && !versLaDroite)) return [n, reste];
      reste -= n.data.length;
      dernier = n;
    }
    return dernier ? [dernier, dernier.data.length] : [zone, 0];
  };
  const choisir = (debut, fin) => {
    derniere = [debut, fin];
    const r = document.createRange();
    r.setStart(...lieuDe(debut, fin > debut));
    r.setEnd(...lieuDe(fin, false));
    const s = document.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  };

  // ─── lire et dessiner ───
  const dessiner = () => {
    zone.replaceChildren(...noeudsDe(texte, masques));
    // Un saut de ligne final n'ouvre pas de ligne à lui seul : le navigateur attend un `br`.
    if (texte.endsWith("\n")) zone.append(document.createElement("br"));
  };
  /** Le modèle, relu après une frappe. Faux si le navigateur a laissé autre chose que nos
   *  balises : il faut alors redessiner. */
  const relire = () => {
    let t = "", propre = true;
    const m = [];
    const visiter = (n, masque) => {
      if (n.nodeType === Node.TEXT_NODE) { t += n.data; for (let i = 0; i < n.data.length; i++) m.push(masque); return; }
      if (n.nodeName === "BR") {
        if (n === zone.lastChild) return;
        propre = false; t += "\n"; m.push(masque); return;
      }
      if (n.nodeName === "B") masque |= BITS.bold;
      else if (n.nodeName === "I") masque |= n.className === "je-souligne" ? BITS.emphasis_added : BITS.italic;
      else if (n.nodeName === "MARK") masque |= BITS.highlight;
      else propre = false;
      for (const x of n.childNodes) visiter(x, masque);
    };
    for (const n of zone.childNodes) visiter(n, 0);
    texte = t;
    masques = m;
    return propre && t !== "";
  };

  // ─── annuler, refaire ───
  let passe = [{ texte, masques, sel: derniere }], rang = 0, quand = 0;
  const retenir = (frappe) => {
    const maintenant = Date.now();
    const etat = { texte, masques, sel: selection() };
    // Une suite de lettres s'annule d'un coup, comme partout.
    if (frappe && maintenant - quand < 700 && rang > 0) passe[rang] = etat;
    else { passe = [...passe.slice(Math.max(0, rang - 200), rang + 1), etat]; rang = passe.length - 1; }
    quand = frappe ? maintenant : 0;
  };
  const revenir = (pas) => {
    const etat = passe[rang + pas];
    if (!etat) return;
    rang += pas;
    quand = 0;
    ({ texte, masques } = etat);
    dessiner();
    choisir(...etat.sel);
    annoncer();
  };

  let deNous = false;
  const annoncer = () => {
    montrerLesGestes();
    deNous = true;
    try { zone.dispatchEvent(new Event("input", { bubbles: true })); } finally { deNous = false; }
  };
  const changer = (t, m, sel) => {
    texte = t;
    masques = m;
    dessiner();
    choisir(...sel);
    retenir(false);
    annoncer();
  };
  const inserer = (t, m) => {
    const [debut, fin] = selection();
    changer(texte.slice(0, debut) + t + texte.slice(fin), [...masques.slice(0, debut), ...m, ...masques.slice(fin)],
      [debut + t.length, debut + t.length]);
    enAttente = null;
  };
  /** Le masque sous le curseur : celui de la lettre d'avant, comme partout. */
  const masqueIci = (p) => (p > 0 && texte[p - 1] !== "\n" ? masques[p - 1] : 0);

  const mettreEnForme = (kind) => {
    zone.focus();
    const [debut, fin] = selection();
    if (debut === fin) {
      enAttente = basculer("x", [enAttente ?? masqueIci(debut)], 0, 1, kind)[0];
      montrerLesGestes();
      return;
    }
    changer(texte, basculer(texte, masques, debut, fin, kind), [debut, fin]);
  };

  // ─── la barre ───
  const barre = document.createElement("div");
  barre.className = "barre-de-forme";
  barre.setAttribute("role", "toolbar");
  barre.setAttribute("aria-label", "mise en forme");
  const boutons = GESTES.map((g) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "icone";
    b.title = g.nom;
    b.setAttribute("aria-label", g.nom);
    b.setAttribute("aria-pressed", "false");
    b.append(g.dessin());
    // Garder la sélection : le bouton n'a pas à prendre le curseur au texte.
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", () => mettreEnForme(g.kind));
    return [g.kind, b];
  });
  const filet = () => { const s = document.createElement("span"); s.className = "filet"; return s; };
  barre.append(boutons[0][1], boutons[1][1], filet(), boutons[2][1], filet(), boutons[3][1]);
  function montrerLesGestes() {
    const [debut, fin] = selection();
    let m = enAttente ?? masqueIci(debut);
    if (fin > debut) {
      m = 15;
      for (let i = debut; i < fin; i++) if (texte[i]?.trim()) m &= masques[i];
    }
    for (const [kind, b] of boutons) b.setAttribute("aria-pressed", String((m & BITS[kind]) !== 0));
  }

  // ─── ce que le navigateur demande ───
  zone.addEventListener("beforeinput", (ev) => {
    if (compose || ev.isComposing) return;
    const type = ev.inputType;
    if (type === "insertParagraph" || type === "insertLineBreak") { ev.preventDefault(); inserer("\n", [0]); }
    else if (type === "formatItalic") { ev.preventDefault(); mettreEnForme("italic"); }
    else if (type === "formatBold") { ev.preventDefault(); mettreEnForme("bold"); }
    else if (type.startsWith("format")) ev.preventDefault();
    else if (type === "historyUndo") { ev.preventDefault(); revenir(-1); }
    else if (type === "historyRedo") { ev.preventDefault(); revenir(1); }
    else if (type === "insertText" && enAttente !== null && ev.data) {
      ev.preventDefault();
      const m = enAttente;
      inserer(ev.data, new Array(ev.data.length).fill(m));
    }
  });
  zone.addEventListener("keydown", (ev) => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
    const l = ev.key.toLowerCase();
    const geste = l === "z" ? () => revenir(ev.shiftKey ? 1 : -1) : l === "y" ? () => revenir(1)
      : l === "i" && !ev.shiftKey ? () => mettreEnForme("italic") : l === "b" && !ev.shiftKey ? () => mettreEnForme("bold") : null;
    if (geste) { ev.preventDefault(); geste(); }
  });
  zone.addEventListener("compositionstart", () => { compose = true; });
  zone.addEventListener("compositionend", () => { compose = false; apresLaFrappe(); });
  function apresLaFrappe() {
    enAttente = null;
    const avant = [texte, masques.join("")];
    const propre = relire();
    if (!propre && !compose) {
      const sel = selection();
      dessiner();
      if (document.activeElement === zone) choisir(...sel);
    }
    if (!compose && (avant[0] !== texte || avant[1] !== masques.join(""))) retenir(true);
    montrerLesGestes();
  }
  // Posé avant que l'écran n'ait la zone, donc avant ses écouteurs : qui écoute `input` lit
  // `value` dans la foulée.
  zone.addEventListener("input", () => { if (!deNous) apresLaFrappe(); });

  const coller = (donnees) => {
    const html = donnees.getData("text/html");
    const lu = html ? lireLeColle(html) : null;
    if (lu?.riche && lu.texte) { inserer(lu.texte, lu.masques); return; }
    const brut = donnees.getData("text/plain").replace(/\r\n?/g, "\n");
    if (brut) inserer(brut, new Array(brut.length).fill(0));
  };
  zone.addEventListener("paste", (ev) => { ev.preventDefault(); coller(ev.clipboardData); });
  zone.addEventListener("dragstart", (ev) => ev.preventDefault());
  zone.addEventListener("drop", (ev) => {
    ev.preventDefault();
    const r = document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
    if (r && zone.contains(r.startContainer)) { const p = positionDe(r.startContainer, r.startOffset); zone.focus(); choisir(p, p); }
    coller(ev.dataTransfer);
  });
  const copier = (ev) => {
    const [debut, fin] = selection();
    if (debut === fin) return false;
    ev.clipboardData.setData("text/plain", texte.slice(debut, fin));
    ev.clipboardData.setData("text/html", htmlACopier(texte.slice(debut, fin), masques.slice(debut, fin)));
    ev.preventDefault();
    return true;
  };
  zone.addEventListener("copy", copier);
  zone.addEventListener("cut", (ev) => { if (copier(ev)) inserer("", []); });
  document.addEventListener("selectionchange", () => {
    if (document.activeElement !== zone || compose) return;
    const avant = derniere.join();
    if (selection().join() !== avant) enAttente = null;
    montrerLesGestes();
  });

  // ─── ce que les écrans en lisent ───
  const poser = (t, m) => {
    texte = t;
    masques = m;
    enAttente = null;
    dessiner();
    derniere = [t.length, t.length];
    if (document.activeElement === zone) choisir(...derniere);
    retenir(false);
    montrerLesGestes();
  };
  Object.defineProperties(zone, {
    value: { get: () => texte, set: (t) => poser(String(t ?? ""), masquesDe(String(t ?? ""))) },
    marques: { get: () => marquesDepuis(texte, masques) },
  });
  zone.poser = (t, marques) => poser(t, masquesDe(t, marques));

  const boite = document.createElement("div");
  boite.className = "editeur";
  const autofocus = origine.autofocus;
  origine.replaceWith(boite);
  boite.append(barre, zone);
  dessiner();
  if (autofocus) zone.focus();
  return zone;
}
