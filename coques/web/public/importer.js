// IHM-1 / IMP-1 — « Importer », dans l'écran Ajouter (spécification des écrans, §5).
//
// Le geste de `recueillir` et d'`importer`, et le même défaut : d'abord annoncer, écrire
// ensuite et seulement sur demande. L'annonce n'est pas une politesse — c'est le seul
// moment où l'on voit qu'un fichier Kindle sans langue entrera en « und », ou qu'un
// ouvrage ressemble à une notice de Zotero.
//
// Le service ne garde rien entre les deux appels : c'est LE MÊME FICHIER qui repart, avec
// les choix faits dans la table (langue, « Rattacher »). Un choix qui change la table la
// redemande, pour que ce qu'on écrit soit toujours ce qu'on a vu annoncé. Choisir un
// autre fichier, ou une autre source, retire l'annonce.
//
// Ce qu'on DÉCOCHE se compte ici, sans redemander : l'annonce dit l'issue de chaque
// surlignage, et laisser une ligne ne change rien aux autres. Rien n'est écarté pour autant :
// ce qu'on laisse est proposé de nouveau la fois suivante.

import {
  lignesDuRecueil, avisDuRecueil, phraseDeZotero, compteDeLAnnonce, entreraientDeLOuvrage,
  piedDeLAnnonce, sourceDeLOuvrage, libelleDeLEcriture, libelleDeLaRelecture, issueDuSurlignage, lignesDeZotero,
  apresLesChoix, basculerUn, seChoisit, auteurDeLOuvrage, nomDeLOuvrage,
  avisDeZotero, etatDeZoteroFerme, etatDuFichierRefuse, etatDAppleBooksProtege, nomDeLangue,
} from "/vue.js";
import { appeler, envoyerDesOctets, demande } from "/appel.js";

const $ = (id) => document.getElementById(id);

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (k === "texte") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...enfants);
  return e;
}

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

/** Ce qui est annoncé, et d'où : « zotero », « fichier » ou « apple-books ».
 *  Écrire reprend la MÊME source — jamais une autre. */
let source = null;
let fichier = null;
let langues = {};
let rattacher = {};
/** Ce qu'on n'importe pas, par ouvrage (par notice pour Zotero) : `true`, ou des clés. */
const laisser = new Map();
/** Le titre et l'auteur d'un livre neuf, corrigés avant qu'il entre. */
let corriger = {};
/** Les surlignages déjà demandés, par ouvrage. */
const extraits = new Map();
/** Les ouvrages dont on corrige le titre et l'auteur. */
const ouverts = new Set();
/** Les ouvrages dont on a déplié les surlignages. */
const deplies = new Set();
let dernier = null;

function retirer() {
  source = null; fichier = null; dernier = null;
  langues = {}; rattacher = {}; deplies.clear();
  laisser.clear(); corriger = {}; extraits.clear(); ouverts.clear();
  for (const id of ["annonce", "annonce-zotero", "barre", "etat"]) $(id).hidden = true;
  dire("ecrit", "");
  montrerLaSource();
}

const FICHIER_DIT = $("fichier-dit").textContent;
/** La ligne choisie s'allume, et le fichier se nomme. */
function montrerLaSource() {
  for (const li of document.querySelectorAll(".sources > li")) li.classList.toggle("choisie", li.dataset.source === source);
  $("fichier-dit").textContent = fichier?.name ?? FICHIER_DIT;
  $("champ-nom").hidden = source !== "fichier";
}

function montrerEtat(e, action) {
  for (const id of ["annonce", "annonce-zotero", "barre"]) $(id).hidden = true;
  $("etat-titre").textContent = e.titre;
  $("etat-phrase").textContent = e.phrase;
  dire("etat-detail", e.detail);
  $("etat-action").textContent = e.action;
  $("etat-action").onclick = action;
  $("etat").hidden = false;
}

function barre(nouveaux, majes, ecrit, completes = 0, pages = 0) {
  $("ecrire").textContent = libelleDeLEcriture(nouveaux, majes, completes, pages);
  // Écrire n'a de sens que s'il y a quelque chose à écrire, et une seule fois.
  $("ecrire").hidden = ecrit || !(nouveaux || majes || completes || pages);
  $("import-annuler").textContent = ecrit ? "Fermer" : "Annuler";
  $("barre").hidden = false;
}

// ─── une liseuse, un carnet, Apple Books ─────────────────────────────────────

const parametres = (o = {}) => ({
  nom: source === "fichier" ? $("nom").value.trim() : "",
  ...(source === "apple-books" ? { source: "apple-books" } : {}),
  ...(Object.keys(langues).length ? { langues: JSON.stringify(langues) } : {}),
  ...(Object.keys(rattacher).length ? { rattacher: JSON.stringify(rattacher) } : {}),
  ...(o.extraits ? { extraits: o.extraits } : {}),
  ...(o.ecrire ? { ecrire: "oui" } : {}),
});

/** Ce qu'on laisse, tel que la couture le lit. */
const aLaisser = () => Object.fromEntries([...laisser].map(([k, v]) => [k, v === true ? true : [...v]]));

async function recueillir(o = {}) {
  const octets = source === "apple-books" ? new Uint8Array(0) : await fichier.arrayBuffer();
  // Les choix partent en tête du corps : ils n'ont pas de borne, et une adresse en a une.
  // `laisser` ne part que pour écrire : l'annonce compte tout, et l'écran en retire.
  const choix = { ...(o.ecrire && laisser.size ? { laisser: aLaisser() } : {}),
                  ...(Object.keys(corriger).length ? { corriger } : {}) };
  const tete = Object.keys(choix).length ? new TextEncoder().encode(JSON.stringify(choix)) : null;
  const r = await envoyerDesOctets("/api/recueillir", tete ? new Blob([tete, octets]) : octets,
    { ...parametres(o), ...(tete ? { choix: String(tete.length) } : {}) });
  // Un refus de macOS, et non une panne : l'écran en fait un état, avec son bouton.
  if (r.protege) throw Object.assign(new Error(etatDAppleBooksProtege(r.protege).phrase), { protege: r.protege });
  return r;
}

/** Une case à trois états. Rien à prendre : pas de case, plutôt qu'une case qui ne fait rien. */
function caseDuChoix(cle, laisse, libelle, quand) {
  const c = element("input", { type: "checkbox", "data-foyer": cle, "aria-label": libelle });
  c.checked = laisse !== true;
  c.indeterminate = laisse instanceof Set;
  c.addEventListener("change", () => quand(c.checked));
  return c;
}

/** Redessiner sans perdre le clavier : la case qu'on vient de cocher garde le foyer. */
function sansPerdreLeFoyer(dessiner) {
  const cle = document.activeElement?.dataset?.foyer;
  dessiner();
  if (cle) document.querySelector(`[data-foyer="${CSS.escape(cle)}"]`)?.focus();
}

/** Un autre livre change l'issue de chaque surlignage : on les redemande, et les choix faits
 *  un à un ne valent plus. */
function oublier(ouvrage) { extraits.delete(ouvrage); if (laisser.get(ouvrage) !== true) laisser.delete(ouvrage); }

function poserLaisse(cle, v) { if (v) laisser.set(cle, v); else laisser.delete(cle); }

/** La case de tête : tout prendre, ou tout laisser. */
function caseDeTete(id, cles, ecrit, redessiner) {
  const c = $(id);
  c.hidden = ecrit || cles.length < 2;
  c.checked = cles.every((k) => laisser.get(k) !== true);
  c.indeterminate = cles.some((k) => laisser.has(k)) && !cles.every((k) => laisser.get(k) === true);
  c.onchange = () => { for (const k of cles) poserLaisse(k, c.checked ? undefined : true); redessiner(); };
}

/** Les surlignages d'un ouvrage, chacun avec sa case s'il a quelque chose à faire entrer. */
const estLaisse = (cle, x, ecrit) => !ecrit && seChoisit(x) && (laisser.get(cle) === true || Boolean(laisser.get(cle)?.has(x.cle)));
const listeDExtraits = (cle, liste, langue, ecrit, redessiner) => element("ol", {}, ...liste.map((x) => element("li", {},
  element("label", { class: "un-extrait" },
    ...(seChoisit(x) && !ecrit ? [caseDuChoix(`${cle}\n${x.cle}`, estLaisse(cle, x, ecrit) || undefined, "prendre ce surlignage",
      (pris) => { poserLaisse(cle, basculerUn(laisser.get(cle), liste, x.cle, pris)); redessiner(); })] : []),
    element("span", { class: "citation", ...(langue ? { lang: langue } : {}), texte: x.texte })),
  element("p", { class: "discret", texte: [x.lieu, estLaisse(cle, x, ecrit) ? "laissé de côté" : issueDuSurlignage(x.issue)].filter(Boolean).join(" · ") }),
  ...(x.note ? [element("p", { class: "note", texte: `ma note : ${x.note}` })] : []))));

/** Le titre et l'auteur d'un livre neuf, avant qu'il entre. */
function champsDuLivre(o) {
  const champ = (nom, libelle, valeur, aide) => element("label", {}, `${libelle} `, element("input", {
    value: valeur, placeholder: aide, "data-foyer": `${o.ouvrage}\n${nom}`,
    onchange: (e) => { corriger[o.ouvrage] = { ...corriger[o.ouvrage], [nom]: e.target.value }; annoncer(); },
  }));
  return element("div", { class: "corriger-ouvrage" },
    champ("titre", "titre", o.source.libelle, ""),
    champ("auteurs", "auteur", o.source.auteurs, "Nom, Prénom ; Nom, Prénom"));
}

const versSesCitations = (edition) => element("a", { href: `/?edition=${encodeURIComponent(edition)}`, texte: "voir et corriger ses citations" });

function ligneDOuvrage(o, ecrit) {
  const voir = element("button", {
    type: "button", class: "lien", "aria-expanded": String(deplies.has(o.ouvrage)), "data-foyer": `${o.ouvrage}\nvoir`,
    texte: deplies.has(o.ouvrage) ? "masquer" : o.surlignages > 1 ? `voir les ${o.surlignages}` : "voir le surlignage",
    onclick: () => basculerExtraits(o.ouvrage),
  });
  const auteur = auteurDeLOuvrage(o);
  const neuf = !ecrit && (o.source.nouvelle || corriger[o.ouvrage]);
  const sous = element("div", { class: "sous-ouvrage" },
    ...(auteur ? [element("span", { class: auteur.manque ? "manque" : "", texte: auteur.texte })] : []),
    ...(neuf ? [element("button", { type: "button", class: "lien", "aria-expanded": String(ouverts.has(o.ouvrage)),
      "data-foyer": `${o.ouvrage}\ncorriger`, texte: ouverts.has(o.ouvrage) ? "fermer" : "corriger",
      onclick: () => { if (!ouverts.delete(o.ouvrage)) ouverts.add(o.ouvrage); redessiner(); } })] : []),
    ...(ecrit && o.source.edition ? [versSesCitations(o.source.edition)] : []), voir);
  const choix = laisser.get(o.ouvrage);
  const reste = ecrit ? o : { ...o, ...apresLesChoix(o, choix, extraits.get(o.ouvrage)) };
  const langue = element("input", {
    list: "langues-connues", size: "5", value: o.langue, "aria-label": `langue de ${o.ouvrage}`,
    title: nomDeLangue(o.langue),
    onchange: (e) => {
      const v = e.target.value.trim();
      if (v) langues[o.ouvrage] = v; else delete langues[o.ouvrage];
      annoncer();
    },
  });
  if (ecrit) langue.disabled = true;
  const cellSource = element("td", { class: "col-source" }, element("span", { texte: sourceDeLOuvrage(o) }));
  if (rattacher[o.ouvrage] && !ecrit)
    cellSource.append(" ", element("button", {
      type: "button", class: "lien", texte: "annuler",
      onclick: () => { delete rattacher[o.ouvrage]; oublier(o.ouvrage); annoncer(); },
    }));
  if (o.suggestion && !ecrit)
    // APPROCHANT (invariant 7) : sous un filet pointillé, jamais appliqué seul.
    cellSource.append(element("div", { class: "approchant suggestion" },
      element("span", { texte: `suggestion : ${o.suggestion.libelle} (Zotero)` }), " ",
      element("button", {
        type: "button", texte: "Rattacher",
        onclick: () => { rattacher[o.ouvrage] = o.suggestion.edition; delete corriger[o.ouvrage]; ouverts.delete(o.ouvrage); oublier(o.ouvrage); annoncer(); },
      })));
  return element("tr", { class: !ecrit && choix === true ? "laisse" : "" },
    element("td", { class: "col-choix" }, ...(!ecrit && sePrend(o) ? [caseDuChoix(o.ouvrage, choix, `prendre ${o.ouvrage}`,
      (pris) => { poserLaisse(o.ouvrage, pris ? undefined : true); redessiner(); })] : [])),
    element("th", { scope: "row", class: "col-ouvrage" }, element("span", { texte: nomDeLOuvrage(o) }),
      sous, ...(neuf && ouverts.has(o.ouvrage) ? [champsDuLivre(o)] : [])),
    element("td", { class: "nombre", texte: String(o.surlignages) }),
    element("td", { class: "nombre", texte: entreraientDeLOuvrage(reste) }),
    element("td", {}, langue),
    cellSource);
}

/** Un ouvrage se prend ou se laisse s'il a quelque chose à écrire. */
const sePrend = (o) => o.nouveaux + o.majes > 0 || Boolean(o.aCompleter) || o.pages > 0;
const redessiner = () => sansPerdreLeFoyer(() => montrerRecueil(dernier));

function basculerExtraits(ouvrage) {
  if (!deplies.delete(ouvrage)) deplies.add(ouvrage);
  redessiner();
}

function rangeeDExtraits(o, ecrit) {
  const cellule = element("td", { colspan: "6" });
  const connus = extraits.get(o.ouvrage);
  if (connus) cellule.append(listeDExtraits(o.ouvrage, connus, o.langue, ecrit, redessiner));
  else {
    cellule.append(element("p", { class: "discret", texte: "…" }));
    const annonce = dernier;
    recueillir({ extraits: o.ouvrage }).then((r) => {
      // Une autre annonce a pu prendre la place pendant la lecture.
      if (dernier !== annonce) return;
      extraits.set(o.ouvrage, r.rapport.extraits);
      redessiner();
    }).catch((e) => cellule.replaceChildren(element("p", { class: "alerte", texte: e.message })));
  }
  return element("tr", { class: "extraits" }, cellule);
}

function montrerRecueil(r) {
  const rap = r.rapport;
  dernier = r;
  $("annonce-titre").textContent = rap.ecrit ? "Écrit." : "Rien n'est encore écrit.";
  // Ce qui entrerait, une fois retiré ce qu'on a décoché.
  const restes = rap.parOuvrage.map((o) => apresLesChoix(o, rap.ecrit ? undefined : laisser.get(o.ouvrage), extraits.get(o.ouvrage)));
  const somme = (c) => restes.reduce((n, x) => n + x[c], 0);
  const vu = rap.ecrit ? rap : { ...rap, nouveaux: somme("nouveaux"), majes: somme("majes"), laisses: somme("laisses"),
    completes: rap.parOuvrage.filter((o) => o.aCompleter && laisser.get(o.ouvrage) !== true).length,
    pages: rap.parOuvrage.reduce((n, o) => n + (laisser.get(o.ouvrage) === true ? 0 : o.pages), 0) };
  $("annonce-compte").textContent = compteDeLAnnonce(vu);
  caseDeTete("tout-prendre", rap.parOuvrage.filter(sePrend).map((o) => o.ouvrage), rap.ecrit, redessiner);
  $("col-entreraient").textContent = rap.ecrit ? "Entrées" : "Entreraient";
  const lignes = [];
  for (const o of rap.parOuvrage) {
    lignes.push(ligneDOuvrage(o, rap.ecrit));
    if (deplies.has(o.ouvrage)) lignes.push(rangeeDExtraits(o, rap.ecrit));
  }
  $("ouvrages").replaceChildren(...lignes);
  const [ouvrages, surlignages, entreraient, notes] = piedDeLAnnonce(vu);
  $("pied").replaceChildren(
    element("td"),
    element("th", { scope: "row", texte: ouvrages }),
    element("td", { class: "nombre", texte: surlignages }),
    element("td", { class: "nombre", texte: entreraient }),
    element("td", { colspan: "2", class: "discret", texte: notes ?? "" }));
  $("avis").replaceChildren(...avisDuRecueil({ ...r, rapport: vu }).map((a) => element("p", { class: "alerte", texte: a })));
  $("lignes").replaceChildren(...lignesDuRecueil(r).flatMap(([k, v]) =>
    [element("dt", { texte: k }), element("dd", { texte: v })]));
  $("etat").hidden = true;
  $("annonce-zotero").hidden = true;
  $("annonce").hidden = false;
  barre(vu.nouveaux, vu.majes, rap.ecrit, vu.completes, vu.pages);
}

async function annoncer() {
  dire("import-alerte", "");
  try {
    const r = await recueillir();
    sansPerdreLeFoyer(() => montrerRecueil(r));
  } catch (e) {
    if (e.protege) return montrerEtat(etatDAppleBooksProtege(e.protege), async () => {
      try { await appeler("/api/apple-books/reglage", {}, {}); }
      catch (x) { dire("import-alerte", x.message); }
    });
    if (source === "apple-books") return dire("import-alerte", e.message);
    const nom = fichier?.name;
    retirer();
    montrerEtat(etatDuFichierRefuse(nom, e.message), () => $("fichier-surlignages").click());
  }
}

function prendreFichier(input) {
  const f = input.files[0];
  retirer();
  if (!f) return;
  source = "fichier";
  fichier = f;
  $("nom").value = "";
  montrerLaSource();
  // Le même fichier peut être choisi de nouveau après correction : sans cette remise à
  // zéro, le navigateur ne signale aucun changement.
  input.value = "";
  annoncer();
}

$("fichier-surlignages").addEventListener("change", (e) => prendreFichier(e.target));
$("nom").addEventListener("change", () => { if (source === "fichier") { extraits.clear(); laisser.clear(); annoncer(); } });
$("apple-books").addEventListener("click", () => { retirer(); source = "apple-books"; montrerLaSource(); annoncer(); });

// ─── Zotero ──────────────────────────────────────────────────────────────────

/** Un document de Zotero, dans la forme que les choix comptent. */
const enOuvrage = (d) => ({ ...d, nouveaux: d.nouvelles, majes: 0,
  extraits: d.extraits.map((x) => ({ ...x, issue: "nouveau", lieu: x.page ? `p. ${x.page}` : null })) });

function lignesDuDocument(d, ecrit) {
  const encore = () => sansPerdreLeFoyer(() => montrerZotero(dernier));
  const choix = laisser.get(d.cle);
  const nom = d.cle ? d.libelle : "Sans notice";
  const voir = !ecrit && element("button", { type: "button", class: "lien", "aria-expanded": String(deplies.has(d.cle)),
    "data-foyer": `${d.cle}\nvoir`, texte: deplies.has(d.cle) ? "masquer" : d.nouveaux > 1 ? `voir les ${d.nouveaux}` : "voir l'annotation",
    onclick: () => { if (!deplies.delete(d.cle)) deplies.add(d.cle); encore(); } });
  const ligne = element("tr", { class: !ecrit && choix === true ? "laisse" : "" },
    element("td", { class: "col-choix" }, ...(ecrit ? [] : [caseDuChoix(d.cle, choix, `prendre ${nom}`,
      (pris) => { poserLaisse(d.cle, pris ? undefined : true); encore(); })])),
    element("th", { scope: "row", class: "col-ouvrage" }, element("span", { texte: nom }),
      element("div", { class: "sous-ouvrage" }, ...(d.auteurs ? [element("span", { texte: d.auteurs })] : []),
        ...(ecrit && d.edition ? [versSesCitations(d.edition)] : []), ...(voir ? [voir] : []))),
    element("td", { class: "nombre", texte: String(d.annotations) }),
    element("td", { class: "nombre", texte: entreraientDeLOuvrage({
      nouveaux: ecrit ? d.nouveaux : apresLesChoix(d, choix, d.extraits).nouveaux, inchanges: d.dejaLa }) }));
  return deplies.has(d.cle) && !ecrit
    ? [ligne, element("tr", { class: "extraits" }, element("td", { colspan: "4" }, listeDExtraits(d.cle, d.extraits, null, ecrit, encore)))]
    : [ligne];
}

function montrerZotero(r) {
  const rap = r.rapport;
  dernier = r;
  // Seulement ce qui apporterait quelque chose : une bibliothèque entière déjà là noierait
  // les trois documents à choisir. Le compte d'en dessous dit le reste.
  const documents = rap.parOuvrage.map(enOuvrage).filter((d) => d.nouveaux);
  $("table-zotero").hidden = !documents.length;
  $("col-entreraient-zotero").textContent = rap.ecrit ? "Entrées" : "Entreraient";
  $("documents").replaceChildren(...documents.flatMap((d) => lignesDuDocument(d, rap.ecrit)));
  caseDeTete("tout-prendre-zotero", documents.map((d) => d.cle), rap.ecrit, () => sansPerdreLeFoyer(() => montrerZotero(dernier)));
  const laissees = documents.reduce((n, d) => n + apresLesChoix(d, laisser.get(d.cle), d.extraits).laisses, 0);
  $("zotero-titre").textContent = rap.ecrit ? "Écrit." : "Rien n'est encore écrit.";
  $("zotero-source").textContent = `bibliothèque ${r.bibliotheque} · ${r.source === "local" ? "lue dans Zotero ouvert" : "lue sur zotero.org"}`;
  $("lignes-zotero").replaceChildren(...lignesDeZotero(r).flatMap(([k, v]) =>
    [element("dt", { texte: k }), element("dd", { texte: v })]));
  $("avis-zotero").replaceChildren(...avisDeZotero(r).map((a) => element("p", { class: "alerte", texte: a })));
  $("etat").hidden = true;
  $("annonce").hidden = true;
  $("annonce-zotero").hidden = false;
  const c = rap.citations;
  const neuves = c.total - c.dejaLa - laissees;
  barre(rap.ecrit ? c.creees : neuves, rap.ecrit ? c.majes : 0, rap.ecrit);
  if (!rap.ecrit && c.dejaLa) { $("ecrire").textContent = libelleDeLaRelecture(neuves); $("ecrire").hidden = false; }
}

async function relireZotero(ecrire) {
  dire("import-alerte", "");
  const bouton = ecrire ? $("ecrire") : $("zotero-voir");
  bouton.disabled = true;
  try {
    const r = await appeler("/api/zotero/importer", {}, ecrire ? { ecrire: true, ...(laisser.size ? { laisser: aLaisser() } : {}) } : {});
    if (r.injoignable) return montrerEtat(etatDeZoteroFerme(r.injoignable), () => relireZotero(false));
    source = "zotero";
    montrerLaSource();
    montrerZotero(r);
    if (ecrire) { dire("ecrit", r.rapport.citations.creees ? "Les annotations sont entrées." : "À jour avec Zotero."); chargerZotero(); }
  } catch (e) {
    dire("import-alerte", e.message);
  } finally {
    bouton.disabled = false;
  }
}

$("zotero-voir").addEventListener("click", () => { retirer(); relireZotero(false); });

// ─── la barre collée ─────────────────────────────────────────────────────────

$("ecrire").addEventListener("click", async () => {
  if (source === "zotero") return relireZotero(true);
  if (!source) return;
  $("ecrire").disabled = true;
  try {
    const r = await recueillir({ ecrire: true });
    deplies.clear(); extraits.clear();
    montrerRecueil(r);
    dire("ecrit", "Les surlignages sont entrés.");
  } catch (e) {
    dire("import-alerte", e.message);
  } finally {
    $("ecrire").disabled = false;
  }
});
$("import-annuler").addEventListener("click", retirer);

function chargerZotero() {
  appeler("/api/importer").then((r) => {
    $("zotero-etat").textContent = phraseDeZotero(r.zotero);
    $("zotero-voir").disabled = !r.zotero.bibliotheque;
  }).catch((e) => dire("import-alerte", e.message));
}
// L'état de Zotero ne se demande qu'en ouvrant ce mode : on vient d'abord ici pour taper.
document.addEventListener("ibid:mode", (e) => { if (e.detail === "importer") chargerZotero(); });
if (demande("mode") === "importer") chargerZotero();
