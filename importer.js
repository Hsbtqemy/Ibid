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

import {
  lignesDuRecueil, avisDuRecueil, phraseDeZotero, compteDeLAnnonce, entreraientDeLOuvrage,
  piedDeLAnnonce, sourceDeLOuvrage, libelleDeLEcriture, issueDuSurlignage, lignesDeZotero,
  avisDeZotero, etatDeZoteroFerme, etatDuFichierRefuse, etatDAppleBooksProtege, nomDeLangue,
} from "./vue.js";
import { appeler, envoyerDesOctets, demande } from "./appel.js";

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
/** Les ouvrages dont on a déplié les surlignages. */
const deplies = new Set();
let dernier = null;

function retirer() {
  source = null; fichier = null; dernier = null;
  langues = {}; rattacher = {}; deplies.clear();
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

function barre(nouveaux, majes, ecrit) {
  $("ecrire").textContent = libelleDeLEcriture(nouveaux, majes);
  // Écrire n'a de sens que s'il y a quelque chose à écrire, et une seule fois.
  $("ecrire").hidden = ecrit || !(nouveaux || majes);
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

async function recueillir(o = {}) {
  const octets = source === "apple-books" ? new Uint8Array(0) : await fichier.arrayBuffer();
  const r = await envoyerDesOctets("/api/recueillir", octets, parametres(o));
  // Un refus de macOS, et non une panne : l'écran en fait un état, avec son bouton.
  if (r.protege) throw Object.assign(new Error(etatDAppleBooksProtege(r.protege).phrase), { protege: r.protege });
  return r;
}

function ligneDOuvrage(o, ecrit) {
  const voir = element("button", {
    type: "button", class: "lien", "aria-expanded": String(deplies.has(o.ouvrage)),
    texte: deplies.has(o.ouvrage) ? "masquer" : o.surlignages > 1 ? `voir les ${o.surlignages}` : "voir le surlignage",
    onclick: () => basculerExtraits(o.ouvrage),
  });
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
      onclick: () => { delete rattacher[o.ouvrage]; annoncer(); },
    }));
  if (o.suggestion && !ecrit)
    // APPROCHANT (invariant 7) : sous un filet pointillé, jamais appliqué seul.
    cellSource.append(element("div", { class: "approchant suggestion" },
      element("span", { texte: `suggestion : ${o.suggestion.libelle} (Zotero)` }), " ",
      element("button", {
        type: "button", texte: "Rattacher",
        onclick: () => { rattacher[o.ouvrage] = o.suggestion.edition; annoncer(); },
      })));
  return element("tr", {},
    element("th", { scope: "row", class: "col-ouvrage" }, element("span", { texte: o.ouvrage }), " ", voir),
    element("td", { class: "nombre", texte: String(o.surlignages) }),
    element("td", { class: "nombre", texte: entreraientDeLOuvrage(o) }),
    element("td", {}, langue),
    cellSource);
}

async function basculerExtraits(ouvrage) {
  if (deplies.has(ouvrage)) deplies.delete(ouvrage); else deplies.add(ouvrage);
  montrerRecueil(dernier);
}

async function rangeeDExtraits(ouvrage, langue) {
  const rangee = element("tr", { class: "extraits" });
  const cellule = element("td", { colspan: "5" }, element("p", { class: "discret", texte: "…" }));
  rangee.append(cellule);
  try {
    const r = await recueillir({ extraits: ouvrage });
    cellule.replaceChildren(element("ol", {}, ...r.rapport.extraits.map((x) => element("li", {},
      element("p", { class: "citation", lang: langue, texte: x.texte }),
      element("p", { class: "discret", texte: [x.lieu, issueDuSurlignage(x.issue)].filter(Boolean).join(" · ") }),
      ...(x.note ? [element("p", { class: "note", texte: `ma note : ${x.note}` })] : [])))));
  } catch (e) {
    cellule.replaceChildren(element("p", { class: "alerte", texte: e.message }));
  }
  return rangee;
}

function montrerRecueil(r) {
  const rap = r.rapport;
  dernier = r;
  $("annonce-titre").textContent = rap.ecrit ? "Écrit." : "Rien n'est encore écrit.";
  $("annonce-compte").textContent = compteDeLAnnonce(rap);
  $("col-entreraient").textContent = rap.ecrit ? "Entrées" : "Entreraient";
  const lignes = [];
  for (const o of rap.parOuvrage) {
    lignes.push(ligneDOuvrage(o, rap.ecrit));
    if (deplies.has(o.ouvrage)) {
      const place = element("tr", { class: "extraits" }, element("td", { colspan: "5" }));
      lignes.push(place);
      rangeeDExtraits(o.ouvrage, o.langue).then((vraie) => place.replaceWith(vraie));
    }
  }
  $("ouvrages").replaceChildren(...lignes);
  const [ouvrages, surlignages, entreraient, notes] = piedDeLAnnonce(rap);
  $("pied").replaceChildren(
    element("th", { scope: "row", texte: ouvrages }),
    element("td", { class: "nombre", texte: surlignages }),
    element("td", { class: "nombre", texte: entreraient }),
    element("td", { colspan: "2", class: "discret", texte: notes ?? "" }));
  $("avis").replaceChildren(...avisDuRecueil(r).map((a) => element("p", { class: "alerte", texte: a })));
  $("lignes").replaceChildren(...lignesDuRecueil(r).flatMap(([k, v]) =>
    [element("dt", { texte: k }), element("dd", { texte: v })]));
  $("etat").hidden = true;
  $("annonce-zotero").hidden = true;
  $("annonce").hidden = false;
  barre(rap.nouveaux, rap.majes, rap.ecrit);
}

async function annoncer() {
  dire("import-alerte", "");
  try {
    montrerRecueil(await recueillir());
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
$("nom").addEventListener("change", () => { if (source === "fichier") annoncer(); });
$("apple-books").addEventListener("click", () => { retirer(); source = "apple-books"; montrerLaSource(); annoncer(); });

// ─── Zotero ──────────────────────────────────────────────────────────────────

function montrerZotero(r) {
  const rap = r.rapport;
  $("zotero-titre").textContent = rap.ecrit ? "Écrit." : "Rien n'est encore écrit.";
  $("zotero-source").textContent = `bibliothèque ${r.bibliotheque} · ${r.source === "local" ? "lue dans Zotero ouvert" : "lue sur zotero.org"}`;
  $("lignes-zotero").replaceChildren(...lignesDeZotero(r).flatMap(([k, v]) =>
    [element("dt", { texte: k }), element("dd", { texte: v })]));
  $("avis-zotero").replaceChildren(...avisDeZotero(r).map((a) => element("p", { class: "alerte", texte: a })));
  $("etat").hidden = true;
  $("annonce").hidden = true;
  $("annonce-zotero").hidden = false;
  const c = rap.citations;
  barre(rap.ecrit ? c.creees : c.total - c.dejaLa, rap.ecrit ? c.majes : 0, rap.ecrit);
}

async function relireZotero(ecrire) {
  dire("import-alerte", "");
  const bouton = ecrire ? $("ecrire") : $("zotero-voir");
  bouton.disabled = true;
  try {
    const r = await appeler("/api/zotero/importer", {}, ecrire ? { ecrire: true } : {});
    if (r.injoignable) return montrerEtat(etatDeZoteroFerme(r.injoignable), () => relireZotero(false));
    source = "zotero";
    montrerLaSource();
    montrerZotero(r);
    if (ecrire) { dire("ecrit", "Les annotations sont entrées."); chargerZotero(); }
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
    deplies.clear();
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
