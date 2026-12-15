// IHM-1 — la Bibliothèque.
//
// Il affiche, il ne décide pas. Ce qui est exhaustif, comment un locator s'annonce, où
// vont les insécables, dans quel sens s'écrit une langue, dans quel ordre la liste sort :
// tout cela arrive déjà décidé. Ce fichier ne fait que du DOM et des appels ; ce qu'il
// formule vit dans `vue.js`, qui s'éprouve sans navigateur.

import {
  presseCitation, phraseDeLEtat, alerteDIndex, phraseDesMuettes, phraseDuRetrait, ligneDUsage,
  SEPARATEUR, compteDuDossier, phraseDeLaSuppression, phraseDesDossiers,
  phraseDuCompteDuLieu, libelleDeLaSuite, lesLangues, tagsDeLaLigne, enteteDeVersion,
  arianeDuLieu, phraseDuLieuVide, suivante, nomDOrigine, precisionDuDossier,
  phraseDeLaSelection, titreDuLot, partDuLot, phraseDeLaSuppressionEnLot, phraseDuGesteEnLot,
} from "/vue.js";
// Le jeton, l'en-tête et la lecture d'un refus vivent dans `appel.js` : ils étaient
// écrits trois fois, et les trois copies avaient déjà divergé.
import { appeler, demande } from "/appel.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "texte") e.textContent = v;
    else if (k === "classe") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...enfants.filter((x) => x !== null && x !== undefined));
  return e;
}

/** Une icône dessinée, jamais un glyphe (§16 de la spécification). */
function icone(nom) {
  const traces = {
    croix: "M4 4l8 8M12 4l-8 8",
    chevron: "M4 6l4 4 4-4",
  };
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", traces[nom]);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.5");
  p.setAttribute("stroke-linecap", "round");
  svg.append(p);
  return svg;
}

// ─── ce que la session retient ────────────────────────────────────────────────
//
// Les bascules se retiennent POUR LA SESSION (§4) : un rechargement les garde, une
// nouvelle séance repart des défauts.

const retenu = (cle, defaut) => {
  try { const v = sessionStorage.getItem(`ibid.${cle}`); return v === null ? defaut : JSON.parse(v); }
  catch { return defaut; }
};
const retenir = (cle, v) => { try { sessionStorage.setItem(`ibid.${cle}`, JSON.stringify(v)); } catch { /* rien */ } };

const reglages = {
  texteEntier: retenu("texteEntier", false),
  enRegard: retenu("enRegard", false),
  traductions: retenu("traductions", "sous"),
  ordre: retenu("ordre", "texte"),
  colonnes: retenu("colonnes", ["lieu", "langues", "tags"]),
  copie: retenu("copie", "original"),
};

// ─── ce qu'on sait de la base ─────────────────────────────────────────────────

/** Ce que la couture a rendu de l'arbre : `{ total, nonClasses, dossiers }`. */
let arbre = { total: 0, nonClasses: 0, dossiers: [] };
/** Le lieu choisi — voir `Lieu` dans `vue.d.ts`. */
// Le lieu se retient pour la session : on revient de « Modifier » là où l'on était.
let lieu = retenu("lieu", { type: "tout" });
/** Les listes de la barre latérale, gardées pour retrouver un libellé. */
const listes = { auteurs: [], oeuvres: [], tags: [], travaux: [], vues: [] };

const avecSous = () => $("sous-dossiers").checked;
const noeud = (id) => arbre.dossiers.find((n) => n.id === id) ?? null;

async function poserLesFacettes() {
  const [etat, concepts, cols, oeuvres, auteurs, traducteurs, saisie, vues] = await Promise.all([
    appeler("/api/etat"), appeler("/api/concepts"), appeler("/api/collections"),
    appeler("/api/oeuvres"), appeler("/api/auteurs"), appeler("/api/traducteurs"),
    appeler("/api/saisie"), appeler("/api/recherches"),
  ]);

  $("etat").textContent = phraseDeLEtat(etat);
  // Visible à l'écran, et pas seulement en console : une liste incomplète donnée pour
  // entière est ce que l'invariant 7 interdit.
  dire("index", alerteDIndex(etat));
  dire("muettes", phraseDesMuettes(etat));

  for (const c of concepts) $("tags").append(new Option(`${c.label} (${c.citations})`, c.id));
  // Deux listes, pas une : « Platon » et « La République » ne sont pas la même question.
  for (const a of auteurs) $("auteurs").append(new Option(`${a.nom} (${a.citations})`, a.id));
  for (const o of oeuvres) $("oeuvres").append(new Option(`${o.titre} (${o.citations})`, o.id));
  for (const t of traducteurs) $("traducteurs").append(new Option(`${t.nom} (${t.citations})`, t.id));
  for (const s of saisie.systemes) $("systeme").append(new Option(s.libelle, s.id));
  for (const r of saisie.roles) $("role").append(new Option(r, r));
  for (const a of saisie.autorites) $("autorite").append(new Option(a, a));

  listes.auteurs = auteurs.map((a) => ({ id: a.id, libelle: a.nom, compte: a.citations }));
  listes.oeuvres = oeuvres.map((o) => ({ id: o.id, libelle: o.titre, compte: o.citations }));
  listes.tags = concepts.map((c) => ({ id: c.id, libelle: c.label, compte: c.citations }));
  listes.travaux = cols.map((c) => ({ id: c.id, libelle: c.label, compte: c.citations }));
  listes.vues = vues.map((v) => ({ id: v.id, libelle: v.label }));
  dessinerLesListes();
  return etat;
}

/** Les profils et les styles, pour le menu de copie : chargés une fois. */
const pourCiter = { profils: [], profil: "", styles: [], style: "", dossier: true };
async function poserLesStyles(etat) {
  const styles = await appeler("/api/styles");
  pourCiter.profils = etat.profils;
  pourCiter.profil = retenu("profil", etat.profils.includes("francais") ? "francais" : etat.profils[0] ?? "");
  pourCiter.styles = styles.styles.map((s) => s.titre);
  pourCiter.style = retenu("style", "");
  pourCiter.dossier = Boolean(styles.dossier);
}

// ─── la barre latérale ────────────────────────────────────────────────────────

/** Une entrée de la barre latérale : un bouton, son compte, et l'état choisi. */
function entree(ul, libelle, compte, choisi, quand, profondeur = 0) {
  const b = element("button", { type: "button", "aria-current": choisi ? "true" : "false", onclick: quand },
    element("span", { classe: "libelle", texte: libelle }),
    compte === undefined ? null : element("span", { classe: "nombre", texte: String(compte) }));
  if (profondeur) b.style.paddingLeft = `${0.6 + profondeur * 0.9}rem`;
  ul.append(element("li", {}, b));
}

function dessinerLesListes() {
  const est = (type, id) => lieu.type === type && lieu.id === id;
  const remplir = (ul, items, type) => {
    ul.replaceChildren();
    for (const x of items)
      entree(ul, x.libelle, x.compte, est(type, x.id), () => choisir({ type, id: x.id, libelle: x.libelle }));
    if (!items.length) ul.append(element("li", { classe: "rien", texte: "aucun" }));
  };
  remplir($("liste-auteurs"), listes.auteurs, "auteur");
  remplir($("liste-oeuvres"), listes.oeuvres, "oeuvre");
  remplir($("liste-tags"), listes.tags, "tag");
  remplir($("liste-travaux"), listes.travaux, "travail");
  const vues = $("liste-vues");
  vues.replaceChildren();
  entree(vues, "À vérifier", undefined, lieu.type === "aVerifier",
    () => choisir({ type: "aVerifier", libelle: "À vérifier" }));
  for (const v of listes.vues)
    entree(vues, v.libelle, undefined, est("recherche", v.id),
      () => choisir({ type: "recherche", id: v.id, libelle: v.libelle }));
}

/** Une liste déroulante de dossiers, chacun par son chemin entier : deux « Livre VII »
 *  ne se distinguent que par là. `sauf` écarte un dossier et sa branche. */
function remplirLesDossiers(select, premier, sauf = null) {
  select.replaceChildren(new Option(premier, ""));
  const prefixe = sauf ? noeud(sauf).chemin.join(SEPARATEUR) : null;
  for (const n of arbre.dossiers) {
    const c = n.chemin.join(SEPARATEUR);
    if (prefixe && (c === prefixe || c.startsWith(prefixe + SEPARATEUR))) continue;
    select.append(new Option(c, n.id));
  }
}

let annonceDeSuppression = false;

function dessinerLArbre() {
  const fixes = $("fixes");
  fixes.replaceChildren();
  entree(fixes, "Toute la base", arbre.total, lieu.type === "tout", () => choisir({ type: "tout" }));
  entree(fixes, "Non classées", arbre.nonClasses, lieu.type === "nonClassees", () => choisir({ type: "nonClassees" }));

  const ul = $("arbre");
  ul.replaceChildren();
  for (const n of arbre.dossiers)
    entree(ul, n.label, compteDuDossier(n, avecSous()), lieu.type === "dossier" && lieu.id === n.id,
      () => choisir({ type: "dossier", id: n.id, chemin: n.chemin }), n.profondeur);
  if (!arbre.dossiers.length) ul.append(element("li", { classe: "rien", texte: "aucun dossier" }));

  remplirLesDossiers($("nouveau-parent"), "à la racine");
  const choisi = lieu.type === "dossier" ? noeud(lieu.id) : null;
  if (choisi) $("nouveau-parent").value = choisi.id;
  $("geste-dossier").hidden = !choisi;
  $("dossier-supprimer").textContent = annonceDeSuppression ? "Confirmer la suppression" : "Supprimer…";
  if (choisi) {
    $("dossier-nom").value = choisi.label;
    remplirLesDossiers($("dossier-parent-nouveau"), "à la racine", choisi.id);
    $("dossier-parent-nouveau").value = choisi.parent ?? "";
  }
}

async function poserLesDossiers() {
  arbre = await appeler("/api/dossiers");
  // Un dossier choisi qui n'existe plus — supprimé à l'instant — rend la main à la base.
  if (lieu.type === "dossier") {
    const n = noeud(lieu.id);
    lieu = n ? { ...lieu, chemin: n.chemin } : { type: "tout" };
  }
  dessinerLArbre();
}

function choisir(nouveau) {
  lieu = nouveau;
  retenir("lieu", nouveau);
  annonceDeSuppression = false;
  dire("dossier-dit", null);
  dessinerLArbre();
  dessinerLesListes();
  fermerLaLaterale();
  // Un autre lieu, une autre liste : la fiche d'avant n'y est plus. Un geste fait DEPUIS
  // la fiche, lui, la laisse ouverte même si la citation sort de la liste — on vient
  // de la ranger ailleurs, on veut voir que c'est fait.
  fermerLaFiche();
  // Et la sélection d'avant non plus : on n'agit pas sur des lignes qu'on ne voit plus.
  cochees.clear();
  void chercher();
}

async function gesteSurLeDossier(geste, corps) {
  try {
    const r = await appeler(`/api/dossiers/${geste}`, {}, corps);
    await poserLesDossiers();
    return r;
  } catch (e) {
    dire("alerte", e.message);
    return null;
  }
}

$("sous-dossiers").addEventListener("change", () => { dessinerLArbre(); if (lieu.type === "dossier") void chercher(); });

$("nouveau-dossier").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const label = $("nouveau-nom").value.trim();
  if (!label) return;
  const r = await gesteSurLeDossier("creer", { label, parent: $("nouveau-parent").value || null });
  // Le champ ne se vide qu'après une réussite : un refus n'efface pas ce qu'on a tapé.
  if (r) { $("nouveau-nom").value = ""; choisir({ type: "dossier", id: r.dossier.id, chemin: noeud(r.dossier.id).chemin }); }
});

$("dossier-renommer").addEventListener("click", async () => {
  if (await gesteSurLeDossier("renommer", { dossier: lieu.id, label: $("dossier-nom").value })) void chercher();
});

$("dossier-deplacer").addEventListener("click", async () => {
  if (await gesteSurLeDossier("deplacer", { dossier: lieu.id, parent: $("dossier-parent-nouveau").value || null }))
    dessinerLAriane();
});

/** La suppression se fait en deux clics : le premier annonce, le second confirme avec
 *  l'annonce sous les yeux. */
$("dossier-supprimer").addEventListener("click", async () => {
  const r = await gesteSurLeDossier("supprimer",
    { dossier: lieu.id, ...(annonceDeSuppression ? { ecrire: true } : {}) });
  if (!r) return;
  if (r.ecrit) { annonceDeSuppression = false; choisir({ type: "tout" }); dire("dossier-dit", phraseDeLaSuppression(r)); return; }
  dire("dossier-dit", phraseDeLaSuppression(r));
  annonceDeSuppression = !r.sousDossiers;
  dessinerLArbre();
});

// La barre latérale en panneau, sur un écran étroit (§3.4).
function fermerLaLaterale() {
  $("laterale").classList.remove("ouverte");
  $("ouvrir-laterale").setAttribute("aria-expanded", "false");
}
$("ouvrir-laterale").addEventListener("click", () => {
  const ouverte = $("laterale").classList.toggle("ouverte");
  $("ouvrir-laterale").setAttribute("aria-expanded", String(ouverte));
});

// ─── la colonne centrale ──────────────────────────────────────────────────────

const PAGE = 30;
let depuis = 0;
let montrees = 0;
let total = 0;
/** La ligne choisie, dont la fiche est ouverte : son identifiant de version. */
let choisie = null;

function criteres() {
  return {
    texte: $("mots").value,
    tag: $("tags").value,
    auteur: $("auteurs").value,
    oeuvre: $("oeuvres").value,
    traducteur: $("traducteurs").value,
    langue: $("langues").value,
    systeme: $("systeme").value,
    composantes: $("composantes").value,
    "jusqu-a": $("jusqu-a").value,
    libelle: $("libelle").value,
    claim: $("claim").value,
    role: $("role").value,
    autorite: $("autorite").value,
    // « 1 » et non `true` : les critères partent dans l'URL, où un booléen n'existe pas.
    "a-verifier": $("a-verifier").checked ? "1" : "",
    accents: $("accents").checked ? "1" : "",
  };
}

/** Le lieu, en paramètres. Un critère du lieu et un filtre du même axe s'ajoutent : le
 *  noyau prend les deux, et la liste est leur intersection. */
function parametresDuLieu() {
  switch (lieu.type) {
    case "nonClassees": return { "non-classees": "1" };
    case "dossier": return { dossier: lieu.id, "sous-dossiers": avecSous() ? "" : "0" };
    case "travail": return { collection: lieu.id };
    case "tag": return { tag: lieu.id };
    case "auteur": return { auteur: lieu.id };
    case "oeuvre": return { oeuvre: lieu.id };
    case "aVerifier": return { "a-verifier": "1" };
    case "recherche": return { recherche: lieu.id };
    default: return { tout: "1" };
  }
}

/** Fusionne les paramètres du lieu et ceux des filtres : deux valeurs pour une même clé
 *  partent toutes deux, `URLSearchParams` les répète. */
function parametres() {
  const q = new URLSearchParams();
  // Une recherche sauvegardée se rejoue telle qu'enregistrée : les filtres de l'écran
  // n'y entrent pas, sans quoi ce serait une autre recherche sous son nom.
  const avecFiltres = lieu.type !== "recherche";
  for (const [k, v] of Object.entries(parametresDuLieu())) if (v) q.append(k, v);
  if (avecFiltres)
    for (const [k, v] of Object.entries(criteres())) if (v && !(q.get(k) === v)) q.append(k, v);
  // Un critère posé sur « Toute la base » en fait une recherche : `tout` n'ajoute rien.
  if (q.has("tout") && [...q.keys()].length > 1) q.delete("tout");
  q.set("ordre", reglages.ordre);
  q.set("page", String(PAGE));
  q.set("depuis", String(depuis));
  return q;
}

function dessinerLAriane() {
  if (lieu.type === "dossier" && noeud(lieu.id)) lieu = { ...lieu, chemin: noeud(lieu.id).chemin };
  const segments = arianeDuLieu(lieu);
  const p = $("ariane");
  p.replaceChildren();
  segments.forEach((s, i) => {
    if (i) p.append(element("span", { classe: "sep", "aria-hidden": "true", texte: " › " }));
    p.append(element(i === segments.length - 1 ? "strong" : "span", { texte: s }));
  });
  const precision = lieu.type === "dossier"
    ? precisionDuDossier(avecSous(), arbre.dossiers.some((n) => n.parent === lieu.id)) : null;
  if (precision) p.append(element("span", { classe: "precision", texte: ` — ${precision}` }));
  $("case-sous-dossiers").hidden = lieu.type !== "dossier";
  // « + Nouvelle citation » emporte le dossier où l'on est : la saisie le préremplit.
  const nouvelle = document.querySelector(".bandeau .bouton.plein");
  if (nouvelle) nouvelle.href = lieu.type === "dossier" ? `/saisir.html?dossier=${encodeURIComponent(lieu.id)}` : "/saisir.html";
}

let numero = 0;
async function chercher(suite = false) {
  // Un clic rapide sur deux lieux : seule la dernière réponse s'affiche.
  const moi = ++numero;
  depuis = suite ? depuis : 0;
  dire("alerte", null);
  if (!suite) { $("lignes").replaceChildren(); montrees = 0; }
  $("suite").hidden = true;
  dessinerLAriane();
  $("compte").textContent = "…";

  try {
    const q = parametres();
    const r = await appeler(`/api/chercher?${q}`);
    if (moi !== numero) return;
    total = r.total;
    for (const t of r.trouvailles) $("lignes").append(ligne(t));
    montrees += r.trouvailles.length;
    $("compte").textContent = total === 0 && Object.values(criteres()).every((v) => !v)
      ? phraseDuLieuVide(lieu)
      : phraseDuCompteDuLieu(total, montrees, reglages.ordre);
    dire("alerte", r.avertissement);
    const apres = suivante(r, depuis);
    $("suite").hidden = apres === null;
    if (apres !== null) { depuis = apres; $("suite").textContent = libelleDeLaSuite(total, montrees, PAGE); }
    poserLesLangues(r.trouvailles);
    marquerLaChoisie();
    majSelection();
  } catch (e) {
    if (moi !== numero) return;
    $("compte").textContent = "";
    dire("alerte", e.message);
  }
}

/** Les langues effectivement présentes, tirées de ce qui répond. */
function poserLesLangues(trouvailles) {
  const connues = new Set([...$("langues").options].map((o) => o.value));
  for (const t of trouvailles)
    for (const l of t.langues ?? [t.langue])
      if (!connues.has(l)) { $("langues").append(new Option(l, l)); connues.add(l); }
}

/** Un texte de citation : sa langue et son sens viennent du noyau, portés par l'élément.
 *  Le navigateur, lui, devinerait d'après les caractères, et une citation hébraïque peut
 *  commencer par un chiffre. */
function texteCite(classe, v) {
  const p = element("p", { classe: `citation ${classe}`, lang: v.langue, dir: v.sens });
  p.textContent = v.texte;
  return p;
}

function ligne(t) {
  // L'original et la traduction : quand c'est une traduction qui a répondu, l'original
  // est `base`. Le texte transmis est toujours complet ; la coupe est seulement visuelle.
  const original = t.base ?? t;
  const traduction = t.base ? t : t.traduction;
  const tr = element("tr", { tabindex: "0", "data-version": t.version, "aria-selected": "false" });
  tr.dataset.version = t.version;

  const texte = element("td", { classe: "col-texte" },
    texteCite("original", original),
    traduction ? texteCite("traduction", traduction) : null,
    t.aVerifier ? element("p", { classe: "a-verifier", texte: "à vérifier" }) : null);

  const { montres, reste } = tagsDeLaLigne(t.tags);
  const tags = element("td", { classe: "col-tags" },
    ...montres.map((x) => {
      const concept = listes.tags.find((c) => c.libelle === x);
      return element("button", {
        type: "button", classe: "pastille", texte: x,
        onclick: (ev) => { ev.stopPropagation(); if (concept) choisir({ type: "tag", id: concept.id, libelle: x }); },
      });
    }),
    reste ? element("span", { classe: "pastille plus", texte: `+${reste}`, title: t.tags.slice(2).join(", ") }) : null);

  const caseDeLigne = element("input", { type: "checkbox", "aria-label": "cocher cette citation",
    checked: cochees.has(t.version) ? true : null });
  caseDeLigne.addEventListener("click", (ev) => { ev.stopPropagation(); cocher(t.version, caseDeLigne.checked, ev.shiftKey); });
  tr.append(
    element("td", { classe: "col-case", onclick: (ev) => ev.stopPropagation() }, caseDeLigne),
    element("td", { classe: "col-lieu loc", texte: t.adresse ?? "" }),
    texte,
    element("td", { classe: "col-langues", texte: lesLangues(t.langues) }),
    tags,
    element("td", { classe: "col-oeuvre", texte: [t.auteurs?.join(", "), t.oeuvre].filter(Boolean).join(", ") }),
    element("td", { classe: "col-livre", texte: [t.source, t.annonce].filter(Boolean).join(" · ") }),
  );
  // Tant que des lignes sont cochées, un clic sur une ligne la coche ou la décoche : le
  // panneau du lot tient la place de la fiche, et l'ouvrir le ferait disparaître.
  const ouvrir = () => {
    if (cochees.size) { caseDeLigne.checked = !caseDeLigne.checked; cocher(t.version, caseDeLigne.checked, false); }
    else void ouvrirLaFiche(t.version);
  };
  tr.addEventListener("click", ouvrir);
  tr.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ouvrir(); } });
  return tr;
}

function marquerLaChoisie() {
  for (const tr of $("lignes").children) tr.setAttribute("aria-selected", String(tr.dataset.version === choisie));
}

// ─── les outils ───────────────────────────────────────────────────────────────

function appliquerLesReglages() {
  const b = $("bibliotheque");
  b.classList.toggle("texte-entier", reglages.texteEntier);
  $("texte-entier").setAttribute("aria-pressed", String(reglages.texteEntier));
  b.dataset.traductions = reglages.traductions;
  for (const c of ["lieu", "langues", "tags", "oeuvre", "livre"])
    b.classList.toggle(`sans-${c}`, !reglages.colonnes.includes(c));
  for (const i of $("colonnes").querySelectorAll("input")) i.checked = reglages.colonnes.includes(i.value);
  for (const i of document.querySelectorAll("input[name=traductions]")) i.checked = i.value === reglages.traductions;
  for (const i of document.querySelectorAll("input[name=ordre]")) i.checked = i.value === reglages.ordre;
}

$("texte-entier").addEventListener("click", () => {
  reglages.texteEntier = !reglages.texteEntier;
  retenir("texteEntier", reglages.texteEntier);
  appliquerLesReglages();
});
for (const i of document.querySelectorAll("input[name=traductions]"))
  i.addEventListener("change", () => { reglages.traductions = i.value; retenir("traductions", i.value); appliquerLesReglages(); });
for (const i of document.querySelectorAll("input[name=ordre]"))
  i.addEventListener("change", () => { reglages.ordre = i.value; retenir("ordre", i.value); void chercher(); });
for (const i of $("colonnes").querySelectorAll("input"))
  i.addEventListener("change", () => {
    reglages.colonnes = [...$("colonnes").querySelectorAll("input:checked")].map((x) => x.value);
    retenir("colonnes", reglages.colonnes);
    appliquerLesReglages();
  });

$("ouvrir-filtres").addEventListener("click", () => {
  const ouverts = $("filtres").hidden;
  $("filtres").hidden = !ouverts;
  $("ouvrir-filtres").setAttribute("aria-expanded", String(ouverts));
});

// ─── la fiche ─────────────────────────────────────────────────────────────────

function fermerLaFiche() {
  choisie = null;
  $("fiche").hidden = true;
  $("fiche").replaceChildren();
  cote();
  marquerLaChoisie();
}

/** La colonne de droite existe si la fiche ou le panneau du lot est ouvert. */
const cote = () => $("bibliotheque").classList.toggle("avec-fiche", !$("fiche").hidden || !$("lot").hidden);

async function ouvrirLaFiche(version) {
  choisie = version;
  marquerLaChoisie();
  let f;
  try { f = await appeler("/api/fiche", { version }); }
  catch (e) { dire("alerte", e.message); return; }
  if (choisie !== version) return;
  dessinerLaFiche(f);
}

function dessinerLaFiche(f) {
  const aside = $("fiche");
  aside.hidden = false;
  $("bibliotheque").classList.add("avec-fiche");
  aside.classList.toggle("en-regard", reglages.enRegard);

  const fermer = element("button", { type: "button", classe: "icone", "aria-label": "fermer la fiche", onclick: fermerLaFiche }, icone("croix"));
  const tete = element("header", { classe: "tete" },
    element("h2", { classe: f.adresse ? "loc" : "loc absent", texte: f.adresse ?? "sans lieu dans l'œuvre" }),
    element("p", { classe: "oeuvre" }, [f.auteurs.join(", "), f.oeuvre].filter(Boolean).join(", ") || "œuvre non identifiée"),
    fermer);

  const original = f.versions.find((v) => v.base) ?? f.versions[0];
  const autres = f.versions.filter((v) => v !== original);
  const bloc = (v) => {
    const { gauche, droite } = enteteDeVersion(v);
    return element("section", { classe: `version${v.base ? " base" : ""}` },
      element("p", { classe: "entete" }, element("span", { texte: gauche }), element("span", { texte: droite })),
      texteCite(v.base ? "original" : "traduction", v),
      v.aVerifier ? element("p", { classe: "a-verifier", texte: "à vérifier" }) : null);
  };
  const versions = element("div", { classe: "versions" }, bloc(original), ...autres.map(bloc));

  const regard = element("button", {
    type: "button", classe: "bascule", "aria-pressed": String(reglages.enRegard),
    disabled: autres.length ? null : true, texte: "en regard",
    onclick: () => {
      reglages.enRegard = !reglages.enRegard;
      retenir("enRegard", reglages.enRegard);
      aside.classList.toggle("en-regard", reglages.enRegard);
      regard.setAttribute("aria-pressed", String(reglages.enRegard));
    },
  });
  const autreVersion = element("button", { type: "button", classe: "lien", texte: "+ autre version",
    onclick: () => { formVersion.hidden = !formVersion.hidden; } });
  const formVersion = gesteVersion(f);
  formVersion.hidden = true;

  const dl = element("dl", { classe: "proprietes" },
    element("dt", { texte: "entrée par" }), element("dd", { texte: nomDOrigine(f.origine) }),
    element("dt", { texte: "dossiers" }), element("dd", {}, dossiersDeLaFiche(f)),
    element("dt", { texte: "tags" }), element("dd", {}, tagsDeLaFiche(f)),
    element("dt", { texte: "citée dans" }), element("dd", {}, usagesDeLaFiche(f)),
    element("dt", { texte: "à vérifier" }), element("dd", {}, caseAVerifier(f, original)));

  aside.replaceChildren(...[
    tete,
    versions,
    element("p", { classe: "sous-versions" }, autreVersion, regard),
    formVersion,
    dl,
    f.maNote ? element("div", { classe: "ma-note" }, element("p", { classe: "intitule", texte: "Ma note" }), element("p", { texte: f.maNote })) : null,
    f.note ? element("div", { classe: "ma-note" }, element("p", { classe: "intitule", texte: "Note de lecture" }), element("p", { texte: f.note })) : null,
    copie(f),
    gesteTravail(f),
    f.lien ? element("p", {}, element("a", { href: f.lien, texte: "Ouvrir dans Zotero, à la page" })) : null,
    element("p", {}, element("a", { classe: "bouton",
      href: `/modifier.html?version=${encodeURIComponent(f.version)}&depuis=${encodeURIComponent(arianeDuLieu(lieu).at(-1))}`,
      texte: "Modifier…" })),
    element("p", { classe: "fait", id: "fiche-dit", role: "status" }),
  ].filter(Boolean));
}

const direFiche = (texte) => { const n = $("fiche-dit"); if (n) n.textContent = texte ?? ""; };
const relire = async () => { if (choisie) dessinerLaFiche(await appeler("/api/fiche", { version: choisie })); };

/** « À vérifier » posé ou levé à la main sur le texte de base. Une lecture de machine non
 *  relue reste à vérifier quoi qu'on fasse ici : elle se lève en relisant la page. */
function caseAVerifier(f, v) {
  const c = element("input", { type: "checkbox", checked: v.aVerifier ? true : null, "aria-label": "à vérifier" });
  c.addEventListener("change", async () => {
    try {
      const r = await appeler("/api/a-verifier", {}, { version: v.version, oui: c.checked });
      await relire();
      if (c.checked !== r.aVerifier) direFiche("Une lecture de machine non relue la garde à vérifier : relire la page pour lever la marque.");
      void chercher();
    } catch (e) { dire("alerte", e.message); }
  });
  return element("label", {}, c, " à reprendre au livre");
}

/** Les dossiers de la citation : une pastille par dossier, et le moyen d'en ajouter. Un
 *  dossier range le passage : l'original et sa traduction y entrent ensemble. */
function dossiersDeLaFiche(f) {
  const ranger = async (dossier, retirer) => {
    try {
      await appeler("/api/dossiers/ranger", {}, { version: f.version, dossier, ...(retirer ? { retirer: true } : {}) });
      // Les comptes de l'arbre ont changé : on les relit du noyau plutôt que de les
      // corriger ici, ce qui en ferait une seconde arithmétique.
      await poserLesDossiers();
      await relire();
    } catch (e) { dire("alerte", e.message); }
  };
  const choix = element("select", { "aria-label": "ranger dans un dossier" });
  remplirLesDossiers(choix, "Ranger dans un dossier…");
  choix.addEventListener("change", () => { if (choix.value) void ranger(choix.value, false); });
  return element("div", {},
    element("p", { classe: "discret", texte: phraseDesDossiers(f.dossiers) }),
    ...f.dossiers.map((d) => element("span", { classe: "pastille" }, d.chemin.join(SEPARATEUR),
      element("button", { type: "button", classe: "icone", "aria-label": `sortir de ${d.chemin.join(SEPARATEUR)}`,
        title: "l'en sortir — de ce dossier-là seulement", onclick: () => void ranger(d.id, true) }, icone("croix")))),
    arbre.dossiers.length ? choix : null);
}

function tagsDeLaFiche(f) {
  const champ = element("input", { size: "14", placeholder: "+ tag", "aria-label": "ajouter un tag" });
  const form = element("form", { classe: "en-ligne", onsubmit: async (ev) => {
    ev.preventDefault();
    const tag = champ.value.trim();
    if (!tag) return;
    try { await appeler("/api/classer", {}, { version: f.version, tag }); await relire(); }
    catch (e) { dire("alerte", e.message); }
  } }, champ);
  return element("div", {},
    ...f.tags.map((t) => element("span", { classe: "pastille", texte: t })),
    form);
}

/** Où elle est citée, et le moyen de défaire un rangement — en deux clics : le premier
 *  ANNONCE ce qui partirait, le second confirme avec l'annonce sous les yeux. */
function usagesDeLaFiche(f) {
  if (!f.usages.length) return element("span", { classe: "discret", texte: "aucun travail" });
  return element("ul", { classe: "usages" }, ...f.usages.map((u) => {
    let annonce = false;
    const dit = element("span", { classe: "fait" });
    const bouton = element("button", { type: "button", classe: "lien", texte: "retirer…" });
    bouton.addEventListener("click", async () => {
      try {
        const r = await appeler("/api/retirer", {}, { usage: u.id, ...(annonce ? { ecrire: true } : {}) });
        dit.textContent = phraseDuRetrait(r);
        if (r.ecrit) { await relire(); await poserLesFacettes(); return; }
        annonce = true;
        bouton.textContent = "confirmer le retrait";
      } catch (e) { dire("alerte", e.message); }
    });
    return element("li", {}, ligneDUsage(u), " ", bouton, " ", dit);
  }));
}

/** « Copier pour citer », scindé : le bouton copie, la flèche ouvre ce qu'on copie et
 *  comment — l'original, la traduction ou les deux ; le profil et le style. */
function copie(f) {
  const original = f.versions.find((v) => v.base) ?? f.versions[0];
  const traduction = f.versions.find((v) => v !== original) ?? null;
  const quoi = traduction ? reglages.copie : "original";
  const versions = () => {
    const q = traduction ? reglages.copie : "original";
    if (q === "traduction") return [traduction.version];
    if (q === "les-deux") return [original.version, traduction.version];
    return [original.version];
  };
  const dit = element("span", { classe: "fait", role: "status" });
  const bouton = element("button", { type: "button", classe: "plein", texte: "Copier pour citer",
    onclick: () => void copierCitation(versions(), dit) });

  const option = (valeur, libelle) => element("label", {},
    element("input", { type: "radio", name: "copie", value: valeur, checked: quoi === valeur ? true : null,
      onchange: () => { reglages.copie = valeur; retenir("copie", valeur); } }), ` ${libelle}`);
  const profils = element("select", { "aria-label": "profil", onchange: (ev) => { pourCiter.profil = ev.target.value; retenir("profil", pourCiter.profil); } },
    ...pourCiter.profils.map((p) => new Option(p, p, false, p === pourCiter.profil)));
  const styles = element("select", { "aria-label": "style", onchange: (ev) => { pourCiter.style = ev.target.value; retenir("style", pourCiter.style); } },
    new Option("forme minimale", "", false, pourCiter.style === ""),
    ...pourCiter.styles.map((s) => new Option(s, s, false, s === pourCiter.style)));
  const menu = element("details", { classe: "menu-copie" },
    element("summary", { "aria-label": "que copier, et comment" }, icone("chevron")),
    element("div", { classe: "menu" },
      element("fieldset", { role: "radiogroup" }, element("legend", { texte: "copier" }),
        option("original", "l'original"),
        traduction ? option("traduction", "la traduction") : null,
        traduction ? option("les-deux", "les deux") : null),
      element("label", {}, "profil ", profils),
      element("label", {}, "style ", styles),
      pourCiter.dossier ? null : element("p", { classe: "discret",
        texte: "Aucune installation de Zotero trouvée : la référence sortira dans la forme minimale." })));
  return element("div", { classe: "copie" }, element("div", { classe: "scinde" }, bouton, menu), dit);
}

async function copierCitation(ids, ou) {
  ou.textContent = "…";
  try {
    const q = new URLSearchParams();
    for (const id of ids) q.append("version", id);
    q.set("profil", pourCiter.profil);
    if (pourCiter.style) q.set("style", pourCiter.style);
    const { rendus, avis } = await appeler(`/api/rendu?${q}`);
    // Les deux, une citation par paragraphe — l'ordre est celui qu'on a demandé.
    const formes = rendus.map(presseCitation);
    const html = formes.map((x) => x["text/html"]).join("\n");
    const plat = formes.map((x) => x["text/plain"]).join("\n\n");
    // Les deux représentations à la fois : c'est la promesse de REN-1.
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plat], { type: "text/plain" }),
      }),
    ]);
    ou.textContent = rendus.every((r) => r.parStyle) ? "copiée, avec sa référence" : "copiée";
    // Une référence appauvrie ne se distingue pas d'une complète à la lecture.
    if (avis.length) dire("alerte", avis.map((a) => a.message).join("\n\n"));
  } catch (e) {
    ou.textContent = "";
    dire("alerte", e.message);
  }
}

/** Ranger dans un travail, pour établir quoi. Le travail naît côté noyau s'il n'existe pas. */
function gesteTravail(f) {
  const collection = element("input", { list: "travaux-connus", size: "16", placeholder: "Chapitre I", "aria-label": "travail" });
  const claim = element("input", { size: "22", placeholder: "ce qu'elle établit", "aria-label": "claim" });
  const connus = element("datalist", { id: "travaux-connus" }, ...listes.travaux.map((t) => new Option(t.libelle)));
  return element("details", { classe: "geste-fiche" },
    element("summary", { texte: "Ranger dans un travail" }),
    element("form", { classe: "en-ligne", onsubmit: async (ev) => {
      ev.preventDefault();
      if (!collection.value.trim()) return;
      try {
        const r = await appeler("/api/ranger", {}, {
          version: f.version, collection: collection.value.trim(),
          ...(claim.value.trim() ? { claim: claim.value.trim() } : {}),
        });
        direFiche(`rangée dans « ${r.collection} » — ${r.usages} usage(s)`);
        await poserLesFacettes();
        await relire();
      } catch (e) { dire("alerte", e.message); }
    } }, collection, connus, claim, element("button", { texte: "Ranger" })));
}

/** Une autre version du MÊME passage : la traduction, la translittération. */
function gesteVersion(f) {
  const langue = element("input", { size: "4", placeholder: "fr", "aria-label": "langue" });
  const page = element("input", { size: "5", placeholder: "p.", "aria-label": "page" });
  const traducteur = element("input", { size: "14", placeholder: "qui l'a faite", "aria-label": "traducteur" });
  const texte = element("textarea", { rows: "3", placeholder: "le texte de cette version", "aria-label": "texte de la version" });
  return element("form", { classe: "geste-version", onsubmit: async (ev) => {
    ev.preventDefault();
    try {
      // Les champs se vident APRÈS une réussite seulement : un refus qui effacerait ce
      // qu'on vient de taper ferait retaper une traduction entière.
      const champs = { langue: langue.value, page: page.value, traducteur: traducteur.value, texte: texte.value };
      await appeler("/api/versionner", {}, {
        version: f.version,
        ...Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
      });
      await relire();
      void chercher();
    } catch (e) { dire("alerte", e.message); }
  } }, texte, element("div", { classe: "en-ligne" }, langue, page, traducteur, element("button", { texte: "Ajouter" })));
}

// ─── agir sur plusieurs citations (§12) ───────────────────────────────────────
//
// On coche des lignes ; chaque geste du panneau part en UNE requête, qui est une
// transaction côté noyau : tout ou rien. Une ligne se désigne par sa version, comme la
// fiche ; le noyau en tire le passage.

/** Les versions des lignes cochées. Une ligne cochée qui sort de la liste — on vient de
 *  la sortir du dossier — est décochée après le geste, par `elaguer`. */
const cochees = new Set();
/** La dernière case touchée, d'où part une plage au Maj-clic. */
let derniereCase = null;
/** Ce que le dernier geste a fait : le panneau se redessine, la phrase reste. */
let dernierMot = "";

const lignesAffichees = () => [...$("lignes").children];

function cocher(version, oui, plage) {
  const lignes = lignesAffichees().map((tr) => tr.dataset.version);
  const ici = lignes.indexOf(version);
  const la = plage && derniereCase !== null ? lignes.indexOf(derniereCase) : -1;
  const touchees = la < 0 ? [version] : lignes.slice(Math.min(ici, la), Math.max(ici, la) + 1);
  for (const v of touchees) oui ? cochees.add(v) : cochees.delete(v);
  derniereCase = version;
  dernierMot = "";
  majSelection();
}

/** Toutes les versions de la liste, dans l'ordre demandé — pour « cocher les 160 » et
 *  pour copier dans l'ordre du texte. La page s'étend au total : le noyau le permet. */
async function idsDeLaListe(ordre = reglages.ordre) {
  const q = parametres();
  q.set("ordre", ordre);
  q.set("depuis", "0");
  q.set("page", String(Math.max(total, 1)));
  return (await appeler(`/api/chercher?${q}`)).trouvailles.map((t) => t.version);
}

/** Après un geste : ce qui n'est plus dans la liste n'est plus coché. */
async function elaguer() {
  if (!cochees.size) return;
  const presentes = new Set(await idsDeLaListe());
  for (const v of [...cochees]) if (!presentes.has(v)) cochees.delete(v);
}

/** Les cases, la barre bleue et le panneau, d'après `cochees`. */
function majSelection() {
  const lignes = lignesAffichees();
  let n = 0;
  for (const tr of lignes) {
    const oui = cochees.has(tr.dataset.version);
    if (oui) n++;
    tr.classList.toggle("cochee", oui);
    const c = tr.querySelector(".col-case input");
    if (c) c.checked = oui;
  }
  // La case d'en-tête a trois états : rien, partiel, tout. Partiel est `indeterminate`,
  // que le navigateur annonce « mixed ».
  const tete = $("cocher-page");
  tete.checked = lignes.length > 0 && n === lignes.length;
  tete.indeterminate = n > 0 && n < lignes.length;
  tete.setAttribute("aria-label", tete.checked ? "décocher les lignes affichées" : "cocher les lignes affichées");

  $("selection").hidden = cochees.size === 0;
  $("selection-compte").textContent = phraseDeLaSelection(cochees.size, total);
  $("cocher-tout").textContent = `cocher les ${total}`;
  $("cocher-tout").hidden = cochees.size >= total;
  $("cocher-tout").previousElementSibling.hidden = cochees.size >= total;

  if (cochees.size) { if (!$("fiche").hidden) fermerLaFiche(); void dessinerLeLot(); }
  else fermerLeLot();
}

function fermerLeLot() {
  $("lot").hidden = true;
  $("lot").replaceChildren();
  dernierMot = "";
  cote();
}

$("cocher-page").addEventListener("change", () => {
  const oui = $("cocher-page").checked;
  for (const tr of lignesAffichees()) oui ? cochees.add(tr.dataset.version) : cochees.delete(tr.dataset.version);
  derniereCase = null;
  majSelection();
});
$("cocher-tout").addEventListener("click", async () => {
  try { for (const v of await idsDeLaListe()) cochees.add(v); majSelection(); }
  catch (e) { dire("alerte", e.message); }
});
$("decocher-tout").addEventListener("click", () => { cochees.clear(); majSelection(); });

/** Un geste en lot, puis tout ce qu'il a pu changer : l'arbre, les listes, la liste. */
async function enLot(geste, corps = {}) {
  return appeler(`/api/lot/${geste}`, {}, { versions: [...cochees], ...corps });
}
async function apresLeGeste(mot) {
  dernierMot = mot;
  await Promise.all([poserLesDossiers(), poserLesFacettes()]);
  await chercher();
  await elaguer();
  majSelection();
}

let numeroDuLot = 0;
async function dessinerLeLot() {
  const moi = ++numeroDuLot;
  let etat;
  try { etat = await enLot("etat"); }
  catch (e) { dire("alerte", e.message); return; }
  if (moi !== numeroDuLot || !cochees.size) return;
  const N = etat.citations;
  const aside = $("lot");

  const tete = element("header", { classe: "tete" },
    element("h2", { texte: titreDuLot(N) }),
    element("button", { type: "button", classe: "lien", texte: "décocher",
      onclick: () => { cochees.clear(); majSelection(); } }));

  const faire = async (geste, corps, mot) => {
    try { const r = await enLot(geste, corps); await apresLeGeste(mot(r)); }
    catch (e) { dire("alerte", e.message); }
  };

  // Les tags présents sur la sélection, avec leur part, et le moyen d'en poser un.
  const tags = element("ul", { classe: "parts" }, ...etat.tags.map((t) => element("li", {},
    element("span", { classe: "pastille", texte: t.label }),
    element("span", { classe: "part", texte: partDuLot(t.n, N) }),
    element("button", { type: "button", classe: "lien", texte: t.n > 1 ? `retirer des ${t.n}` : "retirer",
      onclick: () => void faire("declasser", { tag: t.id }, (r) => phraseDuGesteEnLot("declasser", r.changees)) }))));
  const champTag = element("input", { list: "tags-connus-lot", size: "14", placeholder: N > 1 ? `ajouter un tag aux ${N}…` : "ajouter un tag…",
    "aria-label": "ajouter un tag aux citations cochées" });
  const formTag = element("form", { classe: "en-ligne", onsubmit: (ev) => {
    ev.preventDefault();
    const tag = champTag.value.trim();
    if (tag) void faire("classer", { tag }, (r) => phraseDuGesteEnLot("classer", r.changees));
  } }, champTag,
    element("datalist", { id: "tags-connus-lot" }, ...listes.tags.map((t) => new Option(t.libelle))),
    element("button", { texte: "Ajouter" }));

  const dossiers = element("ul", { classe: "parts" }, ...etat.dossiers.map((d) => element("li", {},
    element("span", { texte: d.chemin.join(SEPARATEUR) }),
    element("span", { classe: "part", texte: partDuLot(d.n, N) }),
    element("button", { type: "button", classe: "lien", texte: d.n > 1 ? `sortir les ${d.n}` : "l'en sortir",
      onclick: () => void faire("sortir", { dossier: d.id }, (r) => phraseDuGesteEnLot("sortir", r.changees)) }))));
  const choixDossier = element("select", { "aria-label": "ranger les citations cochées dans un dossier" });
  remplirLesDossiers(choixDossier, "+ un dossier…");
  choixDossier.addEventListener("change", () => {
    if (choixDossier.value) void faire("ranger", { dossier: choixDossier.value }, (r) => phraseDuGesteEnLot("ranger", r.changees));
  });

  // Ranger dans un travail : un usage par citation, le travail naît s'il n'existe pas.
  const travail = element("input", { list: "travaux-connus-lot", size: "16", placeholder: "Chapitre II", "aria-label": "travail" });
  const claim = element("input", { size: "20", placeholder: "ce qu'elles établissent", "aria-label": "claim" });
  const gesteTravailLot = element("details", { classe: "geste-fiche" },
    element("summary", { texte: "Ranger dans un travail" }),
    element("form", { classe: "en-ligne", onsubmit: (ev) => {
      ev.preventDefault();
      if (!travail.value.trim()) return;
      void faire("travail", { travail: travail.value.trim(), ...(claim.value.trim() ? { claim: claim.value.trim() } : {}) },
        (r) => `Rangées dans « ${r.collection} » : ${r.usages} usage${r.usages > 1 ? "s" : ""}.`);
    } }, travail, element("datalist", { id: "travaux-connus-lot" }, ...listes.travaux.map((t) => new Option(t.libelle))),
      claim, element("button", { texte: "Ranger" })));

  // « À vérifier » : posé sur toutes, ou levé si toutes le portent déjà. Ne lève que la
  // marque posée à la main ; une lecture de machine non relue reste à vérifier.
  const toutesAVerifier = etat.aVerifier === N;
  const marque = element("button", { type: "button",
    texte: toutesAVerifier ? "Lever « à vérifier »" : "Marquer « à vérifier »",
    onclick: () => void faire("a-verifier", { oui: !toutesAVerifier },
      (r) => phraseDuGesteEnLot(toutesAVerifier ? "lever" : "marquer", r.changees)) });

  // Copier : dans l'ordre du texte, une citation par paragraphe, quel que soit l'ordre
  // de la liste à l'écran.
  const ditCopie = element("span", { classe: "fait", role: "status" });
  const copier = element("button", { type: "button", classe: "plein", texte: N > 1 ? `Copier les ${N} pour citer` : "Copier pour citer",
    onclick: async () => {
      try {
        const ordre = (await idsDeLaListe("texte")).filter((v) => cochees.has(v));
        for (const v of cochees) if (!ordre.includes(v)) ordre.push(v);
        await copierCitation(ordre, ditCopie);
      } catch (e) { dire("alerte", e.message); }
    } });

  // Supprimer : le premier clic ANNONCE, le second confirme, l'annonce sous les yeux.
  // Une seule citation employée dans un travail bloque tout le lot.
  const annonce = element("p", { classe: "annonce", role: "status" });
  let annoncee = false;
  const supprimer = element("button", { type: "button", classe: "lien danger", texte: N > 1 ? `Supprimer les ${N}…` : "Supprimer…" });
  supprimer.addEventListener("click", async () => {
    try {
      const r = await enLot("supprimer", annoncee ? { ecrire: true } : {});
      annonce.textContent = phraseDeLaSuppressionEnLot(r);
      if (r.ecrit) {
        // Le panneau se ferme avec la sélection : la phrase va sous le compte.
        cochees.clear();
        await apresLeGeste("");
        $("compte").textContent += ` — ${phraseDeLaSuppressionEnLot(r)}`;
        return;
      }
      if (r.bloquees) { supprimer.disabled = true; return; }
      annoncee = true;
      supprimer.textContent = "confirmer la suppression";
    } catch (e) { dire("alerte", e.message); }
  });

  aside.replaceChildren(...[
    tete,
    element("h3", { texte: "Tags" }),
    etat.tags.length ? tags : element("p", { classe: "discret", texte: "aucun tag sur ces citations" }),
    formTag,
    element("h3", { texte: "Dossiers" }),
    etat.dossiers.length ? dossiers : element("p", { classe: "discret", texte: "dans aucun dossier" }),
    arbre.dossiers.length ? choixDossier : null,
    element("h3", { texte: "Actions" }),
    element("div", { classe: "actions" }, gesteTravailLot, marque,
      element("div", { classe: "copie" }, copier, " ", ditCopie)),
    element("p", { classe: "fait", role: "status", texte: dernierMot }),
    element("div", { classe: "actions" }, supprimer, annonce),
  ].filter(Boolean));
  aside.hidden = false;
  cote();
}

// ─── mise en marche ───────────────────────────────────────────────────────────

$("recherche").addEventListener("submit", (ev) => { ev.preventDefault(); void chercher(); });
$("suite").addEventListener("click", () => void chercher(true));
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  if (cochees.size) { cochees.clear(); majSelection(); }
  else if (choisie) fermerLaFiche();
});

appliquerLesReglages();

// Arriver avec une recherche déjà écrite : c'est par là que l'écran de saisie renvoie
// pour vérifier qu'une citation qu'on vient d'entrer se retrouve VRAIMENT.
if (demande("mots")) $("mots").value = demande("mots");

poserLesFacettes().then(poserLesStyles).catch((e) => dire("alerte", e.message));
poserLesDossiers().then(() => {
  // Un dossier retenu qui n'existe plus : on repart de toute la base plutôt que d'un refus.
  if (lieu.type === "dossier" && !noeud(lieu.id)) lieu = { type: "tout" };
  dessinerLArbre();
  dessinerLesListes();
  return chercher();
}).catch((e) => dire("alerte", e.message));
