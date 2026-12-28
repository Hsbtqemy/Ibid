// IHM-1 — la Bibliothèque.
//
// Il affiche, il ne décide pas. Ce qui est exhaustif, comment un locator s'annonce, où
// vont les insécables, dans quel sens s'écrit une langue, dans quel ordre la liste sort :
// tout cela arrive déjà décidé. Ce fichier ne fait que du DOM et des appels ; ce qu'il
// formule vit dans `vue.js`, qui s'éprouve sans navigateur.

import {
  presseCitation, phraseDesMuettes, phraseDuRetrait, ligneDUsage,
  SEPARATEUR, compteDuDossier, phraseDeLaSuppression, phraseDesDossiers,
  phraseDuCompteDuLieu, libelleDeLaSuite, lesLangues, tagsDeLaLigne, sourceEnLigne, enteteDeVersion,
  SANS, lignesVisibles, tagCorrespond, arianeDuLieu, phraseDuLieuVide, etatDeLaListeVide, etatDeLIndex, avertissementSansIndex, suivante, nomDOrigine, precisionDuDossier,
  phraseDeLaSelection, titreDuLot, partDuLot, phraseDeLaSuppressionEnLot, phraseDuGesteEnLot,
  phraseDuLotDeCartes, champsDuLot, porteeDuLot, phraseDeLaCorrection, provenanceLisible, phraseDeLOeuvre, phraseDeLaFrise, etendueDuGroupe, libelleDuProfil, libelleDuRole, libelleDeLAutorite,
} from "/vue.js";
// Le jeton, l'en-tête et la lecture d'un refus vivent dans `appel.js` : ils étaient
// écrits trois fois, et les trois copies avaient déjà divergé.
import { appeler, demande } from "/appel.js";
import { panneauApprendre } from "/apprendre.js";
import { poserLeTexte } from "/marques.js";
import { poserLEditeur } from "/editeur.js";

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
    crayon: "M3 13l.6-2.8L10.8 3l2.2 2.2-7.2 7.2z",
    deplier: "M6 4l4 4-4 4",
    base: "M2 6l6-3.5L14 6zM3.8 6v6M6.6 6v6M9.4 6v6M12.2 6v6M2 13h12",
    dossier: "M2 12.8V3.2h4.2l1.4 1.9H14v7.7z",
    ajouter: "M8 13H2V3h4.2l1.4 1.9H14V8M12 9.5v5M9.5 12h5",
    nonClassees: "M2 9l2-5.5h8L14 9v4H2zM2 9h3.5l1 1.6h3l1-1.6H14",
    aVerifier: "M8 2.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11zM5.6 8.2l1.7 1.7 3.1-3.5",
    travail: "M4 2h5l3 3v9H4zM9 2v3h3M6 8.5h4M6 11h4",
    auteur: "M8 2.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 0 1 0-5zM3 13.5c.4-2.8 2.4-4 5-4s4.6 1.2 5 4",
    oeuvre: "M8 4c-1.6-1-3.6-1.2-6-1v9.5c2.4-.2 4.4 0 6 1 1.6-1 3.6-1.2 6-1V3c-2.4-.2-4.4 0-6 1zM8 4v9.5",
    recherche: "M7 2.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 0 1 0-9zM10.3 10.3l3.2 3.2",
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
  p.setAttribute("stroke-linejoin", "round");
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

// Les colonnes et le tri se retiennent d'une séance à l'autre : on règle sa table une fois,
// et chaque appareil garde la sienne.
const garde = (cle, defaut) => {
  try { const v = localStorage.getItem(`ibid.${cle}`); return v === null ? defaut : JSON.parse(v); }
  catch { return defaut; }
};
const garder = (cle, v) => { try { localStorage.setItem(`ibid.${cle}`, JSON.stringify(v)); } catch { /* rien */ } };

/** Les colonnes de la table, dans leur ordre. `ordre` est le nom que le noyau donne au tri :
 *  la page se range livre par livre, c'est l'ordre du texte. */
const COLONNES = [
  { id: "auteur", nom: "auteur" }, { id: "titre", nom: "titre" }, { id: "texte", nom: "citation", ordre: "citation" },
  { id: "page", nom: "page", ordre: "texte" }, { id: "editeur", nom: "éditeur" }, { id: "lieu", nom: "lieu" },
  { id: "date", nom: "date" }, { id: "tags", nom: "tags" }, { id: "traducteur", nom: "traducteur" },
  { id: "collection", nom: "collection" }, { id: "paru-dans", nom: "paru dans" }, { id: "livre", nom: "livre" },
  { id: "langues", nom: "langues" }, { id: "ajout", nom: "ajoutée le" },
];
const triDe = (c) => c.ordre ?? c.id;
/** Au téléphone, la table devient une liste à lire (Hugo, 26 décembre) : la citation, puis
 *  sa source en une ligne. Les « colonnes » y sont ce que cette ligne dit. */
const telephone = matchMedia("(max-width: 640px)");
const COLONNES_DU_DEBUT = telephone.matches
  ? ["auteur", "titre", "texte", "page", "tags"]
  : ["auteur", "titre", "texte", "page", "editeur", "lieu", "date", "tags"];
const TRI_DU_DEBUT = { ordre: "texte", sens: "asc" };

const reglages = {
  texteEntier: retenu("texteEntier", false),
  enRegard: retenu("enRegard", false),
  traductions: retenu("traductions", "sous"),
  colonnes: garde("table.colonnes", COLONNES_DU_DEBUT).filter((id) => COLONNES.some((c) => c.id === id)),
  tri: garde("table.tri", TRI_DU_DEBUT),
  copie: retenu("copie", "original"),
  vue: garde("vue", "tableau"),
};
/** La liste à lire : toujours au téléphone, ailleurs si on l'a choisie (Hugo, 26 décembre). */
const enListe = () => telephone.matches || reglages.vue === "liste";
if (!reglages.colonnes.length) reglages.colonnes = COLONNES_DU_DEBUT;
if (!COLONNES.some((c) => triDe(c) === reglages.tri?.ordre)) reglages.tri = TRI_DU_DEBUT;

// ─── ce qu'on sait de la base ─────────────────────────────────────────────────

/** Ce que la couture a rendu de l'arbre : `{ total, nonClasses, dossiers }`. */
let arbre = { total: 0, nonClasses: 0, dossiers: [] };
/** Le lieu choisi — voir `Lieu` dans `vue.d.ts`. */
// Le lieu se retient pour la session : on revient de « Modifier » là où l'on était.
let lieu = retenu("lieu", { type: "tout" });
/** Les tags cliqués, qui resserrent la liste du lieu : `[{ id, libelle }]`. */
let tagsChoisis = retenu("tags", []);
/** « sans tag », parmi les tags du lieu : choisi, il l'est seul. */
const SANS_TAG = { id: "sans", libelle: SANS.tag };
// La page des tags renvoie ici par « voir les citations » : le tag, dans toute la base.
if (lieu.type === "tag") {
  tagsChoisis = [{ id: lieu.id, libelle: lieu.libelle }];
  lieu = { type: "tout" };
  retenir("lieu", lieu);
  retenir("tags", tagsChoisis);
}
/** Les listes de la barre latérale, gardées pour retrouver un libellé. */
const listes = { manques: { auteur: 0, titre: 0 }, auteurs: [], oeuvres: [], livres: [], tags: [], travaux: [], vues: [] };

const avecSous = () => $("sous-dossiers").checked;
const noeud = (id) => arbre.dossiers.find((n) => n.id === id) ?? null;

/** Repose les options d'un filtre sous sa première ligne (« tous »), et garde le choix. */
function reposer(id, options) {
  const liste = $(id);
  const choix = liste.value;
  liste.replaceChildren(liste.options[0], ...options);
  liste.value = choix;
  // Ce qui était choisi n'existe plus : le filtre revient à « tous » plutôt qu'à rien.
  if (liste.selectedIndex < 0) liste.selectedIndex = 0;
}

async function poserLesFacettes() {
  const [etat, concepts, cols, oeuvres, auteurs, traducteurs, saisie, vues, manques] = await Promise.all([
    appeler("/api/etat"), appeler("/api/concepts"), appeler("/api/collections"),
    appeler("/api/oeuvres"), appeler("/api/auteurs"), appeler("/api/traducteurs"),
    appeler("/api/saisie"), appeler("/api/recherches"), appeler("/api/manques"),
  ]);

  // Visible à l'écran, et pas seulement en console : une liste incomplète donnée pour
  // entière est ce que l'invariant 7 interdit.
  montrerLIndex(etat);
  dire("muettes", phraseDesMuettes(etat));

  // Deux listes, pas une : « Platon » et « La République » ne sont pas la même question.
  reposer("auteurs", auteurs.map((a) => new Option(`${a.nom} (${a.citations})`, a.id)));
  reposer("oeuvres", oeuvres.map((o) => new Option(`${o.titre} (${o.citations})`, o.id)));
  reposer("traducteurs", traducteurs.map((t) => new Option(`${t.nom} (${t.citations})`, t.id)));
  reposer("editions", saisie.editions.map((e) => new Option(`${e.libelle} (${e.citations})`, e.id)));
  reposer("systeme", saisie.systemes.map((s) => new Option(s.libelle, s.id)));
  reposer("role", saisie.roles.map((r) => new Option(libelleDuRole(r), r)));
  reposer("autorite", saisie.autorites.map((a) => new Option(libelleDeLAutorite(a), a)));

  listes.manques = manques;
  listes.auteurs = auteurs.map((a) => ({ id: a.id, libelle: a.enListe, nom: a.nom, compte: a.citations }));
  listes.oeuvres = oeuvres.map((o) => ({ id: o.id, libelle: o.titre, compte: o.citations }));
  listes.livres = saisie.editions.map((e) => e.libelle);
  listes.tags = concepts.map((c) => ({ id: c.id, libelle: c.label }));
  // Dans l'ordre de l'arbre : une thèse, puis ses chapitres en retrait. Le chemin entier
  // sert aux listes à taper — deux « Chapitre I » ne se distinguent que par là.
  listes.travaux = cols.map((c) => ({ id: c.id, libelle: c.label, compte: c.citations,
    profondeur: c.profondeur ?? 0, nom: (c.chemin ?? [c.label]).join(SEPARATEUR) }));
  listes.vues = vues.map((v) => ({ id: v.id, libelle: v.label }));
  dessinerLArbre();
  // Un tag choisi puis fusionné ou supprimé ailleurs ne filtre plus rien.
  const restants = tagsChoisis.filter((t) => t.id === SANS_TAG.id || listes.tags.some((c) => c.id === t.id));
  if (restants.length < tagsChoisis.length) choisirLesTags(restants);
  else void poserLesTagsDuLieu();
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

// Ce qu'on a replié ou déplié se retient d'une séance à l'autre, par branche. Les listes
// longues commencent repliées.
const plis = garde("plis", {});
const estOuvert = (cle) => plis[cle] ?? !["auteurs", "oeuvres"].includes(cle);
function plier(cle, ouvert) {
  plis[cle] = ouvert;
  garder("plis", plis);
  dessinerLArbre();
}

/** Une ligne de l'arbre : son retrait, son chevron si elle a une branche, son icône, son
 *  nom et son compte. Une ligne sans lieu (« Auteurs ») n'a qu'un geste : se déplier. */
function entree({ cle, dessin, libelle, compte, choisi = false, quand, niveau, branche = null, geste = null }) {
  const bascule = branche === null ? null : () => plier(cle, !branche);
  const chevron = () => element("span", { classe: branche ? "pli ouvert" : "pli" }, icone("deplier"));
  const b = element("button", { type: "button", classe: "nom", title: libelle, "data-cle": cle,
    "aria-current": choisi ? "true" : null, "aria-expanded": quand ? null : String(branche), onclick: quand ?? bascule },
    quand ? null : chevron(), icone(dessin),
    element("span", { classe: "libelle", texte: libelle }),
    compte === undefined ? null : element("span", { classe: "nombre", texte: String(compte) }));
  const li = element("li", { classe: geste ? "avec-geste" : null },
    !quand ? null : bascule
      ? element("button", { type: "button", classe: "plier", "data-cle": `pli:${cle}`, "aria-expanded": String(branche),
        "aria-label": `${branche ? "Replier" : "Déplier"} ${libelle}`, onclick: bascule }, chevron())
      : element("span", { classe: "pli" }),
    b, geste);
  li.style.paddingLeft = `${0.2 + niveau}rem`;
  return li;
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

function dessinerLArbre() {
  const est = (type, id) => lieu.type === type && lieu.id === id;
  const lignes = [];
  const base = estOuvert("base");
  lignes.push(entree({ cle: "base", dessin: "base", libelle: "Toute la base", compte: arbre.total, niveau: 0,
    choisi: lieu.type === "tout", quand: () => choisir({ type: "tout" }), branche: base,
    geste: element("button", { type: "button", classe: "icone", id: "nouveau-dossier", "data-cle": "nouveau",
      "aria-label": "Nouveau dossier", title: "Nouveau dossier", onclick: () => ouvrirLeDossier(null) }, icone("ajouter")) }));
  if (base) {
    for (const { item: n, enfants, ouvert } of lignesVisibles(arbre.dossiers, (x) => estOuvert(`dossier:${x.id}`))) {
      const ici = est("dossier", n.id);
      lignes.push(entree({ cle: `dossier:${n.id}`, dessin: "dossier", libelle: n.label, compte: compteDuDossier(n, avecSous()),
        niveau: 1 + n.profondeur, choisi: ici, branche: enfants ? ouvert : null,
        quand: () => choisir({ type: "dossier", id: n.id, chemin: n.chemin }),
        geste: ici ? element("button", { type: "button", classe: "icone", "data-cle": "modifier",
          "aria-label": `Modifier le dossier ${n.label}`, title: "Modifier le dossier",
          onclick: () => ouvrirLeDossier(n) }, icone("crayon")) : null }));
    }
    lignes.push(
      entree({ cle: "nonClassees", dessin: "nonClassees", libelle: "Non classées", compte: arbre.nonClasses, niveau: 1,
        choisi: lieu.type === "nonClassees", quand: () => choisir({ type: "nonClassees" }) }),
      entree({ cle: "aVerifier", dessin: "aVerifier", libelle: "À vérifier", niveau: 1,
        choisi: lieu.type === "aVerifier", quand: () => choisir({ type: "aVerifier", libelle: "À vérifier" }) }));
  }
  // `sans` : ce qui n'est sous aucune entrée de la rubrique, en tête pour ne pas le chercher
  // après deux cents noms. Il paraît quand il y en a, et reste tant qu'on y est.
  const rubrique = (cle, libelle, type, items, sans = null) => {
    const manque = sans && (sans.compte || lieu.type === sans.type) ? sans : null;
    // Une rubrique sans rien dedans n'apprend rien : elle paraît avec sa première entrée.
    if (!items.length && !manque) return;
    const ouverte = estOuvert(cle);
    lignes.push(entree({ cle, dessin: type, libelle, niveau: 0, branche: ouverte }));
    if (!ouverte) return;
    if (manque) lignes.push(entree({ cle: manque.type, dessin: "nonClassees", libelle: manque.libelle, compte: manque.compte,
      niveau: 1, choisi: lieu.type === manque.type, quand: () => choisir({ type: manque.type }) }));
    for (const { item: x, enfants, ouvert } of lignesVisibles(items.map((y) => ({ profondeur: 0, ...y })), (y) => estOuvert(`${type}:${y.id}`)))
      lignes.push(entree({ cle: `${type}:${x.id}`, dessin: type, libelle: x.libelle, compte: x.compte, niveau: 1 + x.profondeur,
        choisi: est(type, x.id), branche: enfants ? ouvert : null,
        quand: () => choisir({ type, id: x.id, libelle: x.nom ?? x.libelle }) }));
  };
  rubrique("travaux", "Chantiers", "travail", listes.travaux);
  rubrique("auteurs", "Auteurs", "auteur", listes.auteurs,
    { type: "sansAuteur", libelle: SANS.auteur, compte: listes.manques.auteur });
  rubrique("oeuvres", "Œuvres", "oeuvre", listes.oeuvres,
    { type: "sansTitre", libelle: SANS.titre, compte: listes.manques.titre });
  rubrique("recherches", "Recherches enregistrées", "recherche", listes.vues);

  // L'arbre se redessine à chaque geste : le clavier reste où il était.
  const cle = $("arbre").contains(document.activeElement) ? document.activeElement.dataset.cle : null;
  $("arbre").replaceChildren(...lignes);
  if (cle) $("arbre").querySelector(`[data-cle="${CSS.escape(cle)}"]`)?.focus();
}

/** Déplie ce qui cache le dossier où l'on va : on voit toujours où l'on est. */
function montrerLeDossier(id) {
  let change = false;
  for (let n = noeud(id)?.parent; n; n = noeud(n)?.parent) { plis[`dossier:${n}`] = true; change = true; }
  if (plis.base === false) { plis.base = true; change = true; }
  if (change) garder("plis", plis);
}

// ─── les tags du lieu ─────────────────────────────────────────────────────────

/** Les tags que portent les citations de la liste, avec leur compte. */
let tagsDIci = [];
let sansTagIci = 0;

function dessinerLesTags() {
  // Une recherche enregistrée se rejoue telle quelle : aucun filtre n'y entre.
  $("tags-du-lieu").hidden = !listes.tags.length || lieu.type === "recherche";
  const choisi = (id) => tagsChoisis.some((t) => t.id === id);
  const requete = $("filtrer-tags").value;
  const ici = listes.tags.filter((t) => choisi(t.id) || tagsDIci.some((x) => x.id === t.id));
  const vus = ici.filter((t) => tagCorrespond(t.libelle, requete));
  if ((sansTagIci || choisi(SANS_TAG.id)) && tagCorrespond(SANS_TAG.libelle, requete)) vus.unshift(SANS_TAG);
  $("nuage").replaceChildren(...vus.map((t) => {
    const n = t === SANS_TAG ? sansTagIci : tagsDIci.find((x) => x.id === t.id)?.passages ?? 0;
    return element("button", { type: "button", classe: t === SANS_TAG ? "sans-tag" : null,
      "aria-pressed": String(choisi(t.id)), texte: t.libelle,
      title: `${n} ${n > 1 ? "citations" : "citation"}`, onclick: () => basculerLeTag(t) });
  }));
  dire("nuage-vide", vus.length ? null : ici.length ? "aucun tag de ce nom ici" : "aucun tag ici");
  $("tags-choisis").hidden = !tagsChoisis.length || lieu.type === "recherche";
  $("tags-choisis").replaceChildren(...tagsChoisis.map((t) =>
    element("button", { type: "button", classe: "pastille", "aria-label": `Retirer le tag ${t.libelle}`,
      title: "Retirer", onclick: () => basculerLeTag(t) }, t.libelle, icone("croix"))));
}

let numeroDesTags = 0;
async function poserLesTagsDuLieu() {
  const moi = ++numeroDesTags;
  if (lieu.type === "recherche") return dessinerLesTags();
  try {
    const r = await appeler(`/api/tags-du-lieu?${parametres()}`);
    if (moi !== numeroDesTags) return;
    tagsDIci = r.tags;
    sansTagIci = r.sansTag;
  } catch {
    // La liste a la même question et dit déjà le refus.
    if (moi !== numeroDesTags) return;
    tagsDIci = [];
    sansTagIci = 0;
  }
  dessinerLesTags();
}

function choisirLesTags(tags) {
  tagsChoisis = tags;
  retenir("tags", tags);
  dessinerLesTags();
  fermerLaFiche();
  cochees.clear();
  void chercher();
}
function basculerLeTag(t) {
  // Depuis une recherche enregistrée, le tag se cherche dans toute la base.
  if (lieu.type === "recherche") return choisir({ type: "tout" }, [{ id: t.id, libelle: t.libelle }]);
  choisirLesTags(tagsChoisis.some((x) => x.id === t.id) ? tagsChoisis.filter((x) => x.id !== t.id)
    : t.id === SANS_TAG.id ? [SANS_TAG]
    : [...tagsChoisis.filter((x) => x.id !== SANS_TAG.id), { id: t.id, libelle: t.libelle }]);
}
$("filtrer-tags").addEventListener("input", dessinerLesTags);

async function poserLesDossiers() {
  arbre = await appeler("/api/dossiers");
  // Un dossier choisi qui n'existe plus — supprimé à l'instant — rend la main à la base.
  if (lieu.type === "dossier") {
    const n = noeud(lieu.id);
    lieu = n ? { ...lieu, chemin: n.chemin } : { type: "tout" };
  }
  dessinerLArbre();
}

function choisir(nouveau, tags = []) {
  lieu = nouveau;
  retenir("lieu", nouveau);
  // Un autre lieu, d'autres tags : ceux d'avant ne le vident pas en silence.
  tagsChoisis = tags;
  retenir("tags", tags);
  $("filtrer-tags").value = "";
  dire("dossier-dit", null);
  if (nouveau.type === "dossier") montrerLeDossier(nouveau.id);
  dessinerLArbre();
  dessinerLesTags();
  fermerLaLaterale();
  // Un autre lieu, une autre liste : la fiche d'avant n'y est plus. Un geste fait DEPUIS
  // la fiche, lui, la laisse ouverte même si la citation sort de la liste — on vient
  // de la ranger ailleurs, on veut voir que c'est fait.
  fermerLaFiche();
  // Et la sélection d'avant non plus : on n'agit pas sur des lignes qu'on ne voit plus.
  cochees.clear();
  void chercher();
}

async function gesteSurLeDossier(geste, corps, ou = "alerte") {
  try {
    const r = await appeler(`/api/dossiers/${geste}`, {}, corps);
    await poserLesDossiers();
    return r;
  } catch (e) {
    dire(ou, e.message);
    return null;
  }
}

$("sous-dossiers").addEventListener("change", () => { dessinerLArbre(); if (lieu.type === "dossier") void chercher(); });

// Créer et modifier un dossier : une seule fenêtre. Un refus s'y affiche et n'efface rien
// de ce qu'on a tapé.
let dossierOuvert = null;
let suppressionAnnoncee = false;

function ouvrirLeDossier(n) {
  dossierOuvert = n;
  suppressionAnnoncee = false;
  $("fenetre-titre").textContent = n ? "Modifier le dossier" : "Nouveau dossier";
  $("dossier-valider").textContent = n ? "Enregistrer" : "Créer";
  $("dossier-valider").hidden = false;
  $("dossier-supprimer").hidden = !n;
  $("dossier-supprimer").textContent = "Supprimer…";
  $("dossier-nom").value = n?.label ?? "";
  remplirLesDossiers($("dossier-parent"), "aucun dossier", n?.id);
  // Un nouveau dossier se range d'abord là où l'on est.
  $("dossier-parent").value = (n ? n.parent : lieu.type === "dossier" ? lieu.id : null) ?? "";
  dire("fenetre-dit", null);
  dire("fenetre-alerte", null);
  $("fenetre-dossier").showModal();
  $("dossier-nom").select();
}
const fermerLeDossier = () => $("fenetre-dossier").close();

$("dossier-annuler").addEventListener("click", fermerLeDossier);
// Un clic à côté ferme, comme pour les menus. Le fond appartient à la fenêtre elle-même.
$("fenetre-dossier").addEventListener("mousedown", (ev) => { if (ev.target === $("fenetre-dossier")) fermerLeDossier(); });

$("dossier").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const label = $("dossier-nom").value.trim();
  const parent = $("dossier-parent").value || null;
  if (!label) return;
  dire("fenetre-alerte", null);
  const faire = (geste, corps) => gesteSurLeDossier(geste, corps, "fenetre-alerte");
  if (dossierOuvert) {
    const { id: dossier, label: avant, parent: ou } = dossierOuvert;
    if (label !== avant && !(await faire("renommer", { dossier, label }))) return;
    if (parent !== (ou ?? null) && !(await faire("deplacer", { dossier, parent }))) return;
    fermerLeDossier();
    dire("dossier-dit", null);
    void chercher();
    return;
  }
  const connus = new Set(arbre.dossiers.map((n) => n.id));
  const r = await faire("creer", { label, parent });
  if (!r) return;
  fermerLeDossier();
  choisir({ type: "dossier", id: r.dossier.id, chemin: noeud(r.dossier.id).chemin });
  // Le noyau rend le dossier qui porte déjà ce nom : l'ouvrir sans le dire laisserait
  // croire qu'on vient d'en créer un second.
  if (connus.has(r.dossier.id)) dire("dossier-dit", `« ${label} » existait déjà à cet endroit : le voici.`);
});

/** La suppression se fait en deux clics : le premier annonce, le second confirme avec
 *  l'annonce sous les yeux. */
$("dossier-supprimer").addEventListener("click", async () => {
  dire("fenetre-alerte", null);
  const r = await gesteSurLeDossier("supprimer",
    { dossier: dossierOuvert.id, ...(suppressionAnnoncee ? { ecrire: true } : {}) }, "fenetre-alerte");
  if (!r) return;
  if (r.ecrit) { fermerLeDossier(); choisir({ type: "tout" }); dire("dossier-dit", phraseDeLaSuppression(r)); return; }
  dire("fenetre-dit", phraseDeLaSuppression(r));
  suppressionAnnoncee = !r.sousDossiers;
  if (!suppressionAnnoncee) return;
  $("dossier-supprimer").textContent = "Confirmer la suppression";
  $("dossier-valider").hidden = true;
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
// Le panneau couvre le bouton qui l'a ouvert : il se ferme en touchant à côté, ou à Échap.
// Sur `click` en capture, comme les menus : la ligne touchée derrière ne s'ouvre pas.
document.addEventListener("click", (ev) => {
  const cible = /** @type {Element} */ (ev.target);
  if (!$("laterale").classList.contains("ouverte") || !cible.closest(".bibliotheque")) return;
  if (cible.closest("#ouvrir-laterale")) return;
  ev.preventDefault();
  ev.stopPropagation();
  fermerLaLaterale();
}, true);
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape" || !$("laterale").classList.contains("ouverte")) return;
  ev.stopPropagation();
  fermerLaLaterale();
  $("ouvrir-laterale").focus();
}, true);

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
    auteur: $("auteurs").value,
    oeuvre: $("oeuvres").value,
    edition: $("editions").value,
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
    case "auteur": return { auteur: lieu.id };
    case "oeuvre": return { oeuvre: lieu.id };
    case "aVerifier": return { "a-verifier": "1" };
    case "sansAuteur": return { sans: "auteur" };
    case "sansTitre": return { sans: "titre" };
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
  if (avecFiltres && tagsChoisis.length) {
    for (const t of tagsChoisis) t.id === SANS_TAG.id ? q.append("sans", "tag") : q.append("tag", t.id);
    q.set("tous-les-tags", "1");
  }
  // Un critère posé sur « Toute la base » en fait une recherche : `tout` n'ajoute rien.
  if (q.has("tout") && [...q.keys()].length > 1) q.delete("tout");
  q.set("ordre", reglages.tri.ordre);
  q.set("sens", reglages.tri.sens);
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
  // « + Ajouter » emporte le dossier où l'on est : la saisie le préremplit.
  const nouvelle = document.querySelector(".bandeau .bouton.plein");
  if (nouvelle) nouvelle.href = lieu.type === "dossier" ? `/saisir.html?dossier=${encodeURIComponent(lieu.id)}` : "/saisir.html";
}

const filtresPoses = () => Object.entries(criteres()).some(([k, v]) => k !== "texte" && k !== "accents" && v);
/** Le panneau peut être replié sur un filtre posé : l'icône le dit. */
function montrerLesFiltresPoses() {
  const nom = filtresPoses() ? "Filtres, un filtre est posé" : "Filtres";
  $("ouvrir-filtres").classList.toggle("pose", filtresPoses());
  $("ouvrir-filtres").setAttribute("aria-label", nom);
  $("ouvrir-filtres").title = nom;
}

let numero = 0;
async function chercher(suite = false) {
  // Une œuvre se lit en groupes par livre, sous sa frise : un autre dessin, les mêmes lignes.
  const oeuvre = lieu.type === "oeuvre";
  if (!suite) { $("vide").hidden = true; outilsSurListeVide(false); void poserLesTagsDuLieu(); }
  $("oeuvre").hidden = !oeuvre;
  $("bibliotheque").classList.toggle("en-oeuvre", oeuvre);
  $("defile").hidden = oeuvre;
  if (!oeuvre) { ficheOeuvre = null; $("groupes").replaceChildren(); $("oeuvre-auteur").textContent = ""; montrerCetteOeuvre(); }
  if (oeuvre && !suite) {
    ++numero;
    // La liste d'avant a pu avancer d'une page : sans cette remise à zéro, l'œuvre
    // s'ouvrait à la 31e citation en annonçant les avoir toutes.
    depuis = 0;
    $("lignes").replaceChildren();
    $("suite").hidden = true;
    dessinerLAriane();
    $("oeuvre-auteur").textContent = "";
    montrerLesFiltresPoses();
    return chercherDansLOeuvre();
  }
  // Un clic rapide sur deux lieux : seule la dernière réponse s'affiche.
  const moi = ++numero;
  depuis = suite ? depuis : 0;
  dire("alerte", null);
  if (!suite) { $("lignes").replaceChildren(); montrees = 0; }
  $("suite").hidden = true;
  dessinerLAriane();
  montrerLesFiltresPoses();
  $("compte").textContent = "…";

  try {
    const q = parametres();
    const r = await appeler(`/api/chercher?${q}`);
    if (moi !== numero) return;
    total = r.total;
    suggestionVue = r.suggestion ?? null;
    for (const t of r.trouvailles) $("lignes").append(ligne(t));
    montrees += r.trouvailles.length;
    const vide = suite ? null : etatDeLaListeVide({
      lieu, total, texte: criteres().texte, suggestion: r.suggestion, sousEcartes: sousDossiersEcartes(),
      filtres: filtresPoses() || tagsChoisis.length > 0,
    });
    $("compte").textContent = !vide ? phraseDuCompteDuLieu(total, montrees)
      : vide.titre ? "" : vide.phrase;
    montrerLeVide(vide?.titre ? vide : null);
    dire("alerte", avertissementSansIndex(r.avertissement, !$("index").hidden));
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

// ─── les états vides (§11) ───────────────────────────────────────────────────

/** L'index en retard : au-dessus de la liste, avec sa manœuvre en bouton. */
function montrerLIndex(etat) {
  const e = etatDeLIndex(etat);
  $("index").hidden = !e;
  if (!e) return;
  $("index-titre").textContent = e.titre;
  $("index-phrase").textContent = e.phrase;
  $("indexer").textContent = e.action;
}

$("indexer").addEventListener("click", async () => {
  $("indexer").disabled = true;
  try {
    await appeler("/api/base/indexer", {}, {});
    montrerLIndex(await appeler("/api/etat"));
    void chercher();
  } catch (e) {
    dire("alerte", e.message);
  } finally {
    $("indexer").disabled = false;
  }
});

/** Les citations que la case « avec les sous-dossiers » laisse de côté, ou 0. */
function sousDossiersEcartes() {
  const n = lieu.type === "dossier" && !avecSous() ? noeud(lieu.id) : null;
  return n ? compteDuDossier(n, true) - compteDuDossier(n, false) : 0;
}

/** Les réglages d'affichage ne règlent rien sur une liste vide. La case des sous-dossiers,
 *  si : c'est elle qui a pu vider la liste, et la cacher ôterait le moyen d'en revenir. */
function outilsSurListeVide(vide) {
  document.querySelector(".outils").classList.toggle("liste-vide", vide);
  document.querySelector(".outils").hidden = vide && !sousDossiersEcartes();
}

const GESTES_DU_VIDE = {
  "avec-sous-dossiers": () => { $("sous-dossiers").checked = true; dessinerLArbre(); void chercher(); },
  graphie: (s) => { $("mots").value = s.texte; void chercher(); },
  partout: () => choisir({ type: "tout" }),
  "sans-filtres": () => {
    for (const el of $("filtres").querySelectorAll("select, input")) {
      if (el.type === "checkbox") el.checked = false; else el.value = "";
    }
    choisirLesTags([]);
  },
  "supprimer-dossier": async (_s, bouton) => {
    // Deux clics, comme dans la barre latérale : le premier annonce, le second écrit.
    const r = await gesteSurLeDossier("supprimer", { dossier: lieu.id, ...(bouton.dataset.annonce ? { ecrire: true } : {}) });
    if (!r) return;
    if (r.ecrit) { choisir({ type: "tout" }); dire("dossier-dit", phraseDeLaSuppression(r)); return; }
    dire("vide-dit", phraseDeLaSuppression(r));
    if (r.sousDossiers) { bouton.disabled = true; return; }
    bouton.dataset.annonce = "1";
    bouton.textContent = "Confirmer la suppression";
  },
};

let suggestionVue = null;
function montrerLeVide(e) {
  $("vide").hidden = !e;
  $("defile").hidden = !!e || lieu.type === "oeuvre";
  outilsSurListeVide(!!e);
  dire("vide-dit", null);
  if (!e) return;
  $("vide-titre").textContent = e.titre;
  $("vide-phrase").textContent = e.phrase;
  $("vide-gestes").replaceChildren(...e.actions.map((a) => {
    if (a.href) return element("a", { classe: a.plein ? "bouton plein" : "bouton", href: a.href, texte: a.libelle });
    const b = element("button", { type: "button", classe: a.plein ? "plein" : "", texte: a.libelle });
    b.addEventListener("click", () => GESTES_DU_VIDE[a.geste](suggestionVue, b));
    return b;
  }));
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
  return poserLeTexte(p, v.texte, v.marques);
}

/** La case des tags d'une ligne. À part, pour la refaire seule quand on classe depuis la
 *  fiche : recharger la liste perdrait la page et le défilement. */
function caseDesTags(lesTags) {
  const { montres, reste } = tagsDeLaLigne(lesTags);
  return element("td", { classe: "col-tags" },
    ...montres.map((x) => {
      const concept = listes.tags.find((c) => c.libelle === x);
      return element("button", {
        type: "button", classe: "pastille", texte: x,
        onclick: (ev) => { ev.stopPropagation(); if (concept && !tagsChoisis.some((t) => t.id === concept.id)) basculerLeTag(concept); },
      });
    }),
    reste ? element("span", { classe: "pastille plus", texte: `+${reste}`, title: lesTags.slice(2).join(", ") }) : null);
}

/** Les cases qui ne sont pas un simple champ du noyau. */
const CASES = {
  texte: (_t, texte) => texte,
  page: (t) => element("td", { classe: "col-page" },
    element("span", { classe: "loc", texte: t.adresse ?? t.annonce ?? "" }),
    t.precision ? element("span", { classe: "discret", texte: t.precision }) : null),
  tags: (t) => caseDesTags(t.tags),
  langues: (t) => element("td", { classe: "col-langues", texte: lesLangues(t.langues) }),
  ajout: (t) => element("td", { classe: "col-ajout", texte: new Date(t.champs.ajout).toLocaleDateString("fr") }),
};

/** La source sous la citation, pour la liste. La trouvaille reste attachée à sa ligne :
 *  changer ce qu'on affiche redessine la source sans relire la liste. */
const trouvailleDe = new WeakMap();
function poserLaSource(tr) {
  const morceaux = sourceEnLigne(trouvailleDe.get(tr), reglages.colonnes, { dansLOeuvre: lieu.type === "oeuvre" });
  const p = tr.querySelector(".source");
  p.replaceChildren(...morceaux.flatMap((m) => [element("span", { classe: `source-${m.id}`, texte: m.texte }), m.suite]));
  p.hidden = !morceaux.length;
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
    // En regard, une version qui manque se dit en clair dans sa colonne.
    traduction ? texteCite("traduction", traduction) : element("p", { classe: "manque", texte: "pas de traduction" }),
    element("p", { classe: "source" }),
    t.aVerifier ? element("p", { classe: "a-verifier", texte: "à vérifier" }) : null);

  const caseDeLigne = element("input", { type: "checkbox", "aria-label": "cocher cette citation",
    checked: cochees.has(t.version) ? true : null });
  caseDeLigne.addEventListener("click", (ev) => { ev.stopPropagation(); cocher(t.version, caseDeLigne.checked, ev.shiftKey); });
  tr.append(
    element("td", { classe: "col-case", onclick: (ev) => ev.stopPropagation() }, caseDeLigne),
    ...COLONNES.map((c) => CASES[c.id]?.(t, texte) ?? element("td", { classe: `col-${c.id}`, texte: t.champs[c.id] ?? "" })),
  );
  trouvailleDe.set(tr, t);
  poserLaSource(tr);
  // Tant que des lignes sont cochées, un clic sur une ligne la coche ou la décoche : le
  // panneau du lot tient la place de la fiche, et l'ouvrir le ferait disparaître.
  const ouvrir = () => {
    if (cochees.size || enChoix) { caseDeLigne.checked = !caseDeLigne.checked; cocher(t.version, caseDeLigne.checked, false); }
    else void ouvrirLaFiche(t.version);
  };
  tr.addEventListener("click", ouvrir);
  tr.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ouvrir(); } });
  return tr;
}

function marquerLaChoisie() {
  for (const tr of lignesAffichees()) tr.setAttribute("aria-selected", String(tr.dataset.version === choisie));
}

// ─── les outils ───────────────────────────────────────────────────────────────

function appliquerLesReglages() {
  const b = $("bibliotheque");
  b.classList.toggle("en-liste", enListe());
  for (const v of document.querySelectorAll("[data-vue]")) v.setAttribute("aria-pressed", String((v.dataset.vue === "liste") === enListe()));
  b.classList.toggle("texte-entier", reglages.texteEntier);
  b.classList.toggle("lignes-en-regard", reglages.enRegard);
  $("en-regard-lignes").checked = reglages.enRegard;
  $("texte-entier").checked = reglages.texteEntier;
  b.dataset.traductions = reglages.traductions;
  for (const c of COLONNES) b.classList.toggle(`sans-${c.id}`, !reglages.colonnes.includes(c.id));
  for (const i of $("colonnes").querySelectorAll("input")) {
    i.checked = reglages.colonnes.includes(i.value);
    // Une table garde au moins une colonne.
    i.disabled = i.checked && reglages.colonnes.length === 1;
  }
  for (const th of $("en-tetes").querySelectorAll("[data-ordre]")) {
    const ici = th.dataset.ordre === reglages.tri.ordre;
    if (ici) th.setAttribute("aria-sort", reglages.tri.sens === "desc" ? "descending" : "ascending");
    else th.removeAttribute("aria-sort");
  }
  for (const i of document.querySelectorAll("input[name=traductions]")) i.checked = i.value === reglages.traductions;
  $("colonnes-titre").textContent = enListe() ? "sous la citation" : "colonnes";
  $("trier-par").value = reglages.tri.ordre;
  $("sens-du-tri").textContent = reglages.tri.sens === "desc" ? "décroissant" : "croissant";
  for (const tr of lignesAffichees()) poserLaSource(tr);
}

// « En regard » : chaque ligne passe en deux colonnes, original à gauche, traduction à
// droite, même corps. Le même réglage que celui de la fiche — c'est la même lecture.
$("en-regard-lignes").addEventListener("change", () => {
  reglages.enRegard = $("en-regard-lignes").checked;
  retenir("enRegard", reglages.enRegard);
  appliquerLesReglages();
});
$("texte-entier").addEventListener("change", () => {
  reglages.texteEntier = $("texte-entier").checked;
  retenir("texteEntier", reglages.texteEntier);
  appliquerLesReglages();
});
for (const i of document.querySelectorAll("input[name=traductions]"))
  i.addEventListener("change", () => { reglages.traductions = i.value; retenir("traductions", i.value); appliquerLesReglages(); });

/** Un clic range par cette colonne, un second renverse. L'ajout commence par le plus récent. */
function trierPar(ordre) {
  const { tri } = reglages;
  const sens = tri.ordre === ordre ? (tri.sens === "asc" ? "desc" : "asc") : ordre === "ajout" ? "desc" : "asc";
  reglages.tri = { ordre, sens };
  garder("table.tri", reglages.tri);
  appliquerLesReglages();
  void chercher();
}

$("en-tetes").append(...COLONNES.map((c) =>
  element("th", { classe: `col-${c.id}`, scope: "col", "data-ordre": triDe(c) },
    element("button", { type: "button", classe: "tri", onclick: () => trierPar(triDe(c)) }, c.nom, icone("chevron")))));
for (const v of document.querySelectorAll("[data-vue]"))
  v.addEventListener("click", () => {
    reglages.vue = v.dataset.vue;
    garder("vue", reglages.vue);
    appliquerLesReglages();
  });
$("trier-par").append(...COLONNES.map((c) => new Option(c.nom, triDe(c))));
$("trier-par").addEventListener("change", () => trierPar($("trier-par").value));
$("sens-du-tri").addEventListener("click", () => trierPar(reglages.tri.ordre));
$("colonnes").append(...COLONNES.map((c) => element("label", { classe: `choix-${c.id}` },
  element("input", { type: "checkbox", value: c.id, onchange: () => {
    reglages.colonnes = [...$("colonnes").querySelectorAll("input:checked")].map((x) => x.value);
    garder("table.colonnes", reglages.colonnes);
    // Rangée par une colonne qu'on ne voit plus, la liste paraîtrait en désordre. Dans
    // la liste, le tri se choisit à part, dans le même menu : il se lit là.
    const cachee = !enListe() && COLONNES.find((x) => triDe(x) === reglages.tri.ordre && !reglages.colonnes.includes(x.id));
    if (cachee && reglages.tri.ordre !== TRI_DU_DEBUT.ordre) {
      reglages.tri = TRI_DU_DEBUT;
      garder("table.tri", reglages.tri);
      void chercher();
    }
    appliquerLesReglages();
  } }), ` ${c.nom}`)));

$("ouvrir-filtres").addEventListener("click", () => {
  const ouverts = $("filtres").hidden;
  $("filtres").hidden = !ouverts;
  $("ouvrir-filtres").setAttribute("aria-expanded", String(ouverts));
});

// ─── la fiche ─────────────────────────────────────────────────────────────────

/** Sous 900 px, la fiche et le panneau du lot passent SOUS la liste : trente lignes plus
 *  bas, hors de l'écran. */
const sousLaListe = () => matchMedia("(max-width: 900px)").matches;

function fermerLaFiche() {
  const ouverte = choisie !== null;
  const ligne = !telephone.matches && sousLaListe() && choisie ? lignesAffichees().find((tr) => tr.dataset.version === choisie) : null;
  choisie = null;
  $("fiche").hidden = true;
  $("fiche").replaceChildren();
  cote();
  marquerLaChoisie();
  montrerCetteOeuvre();
  // On revient à la ligne d'où l'on était descendu.
  ligne?.scrollIntoView({ block: "center" });
  if (ouverte && telephone.matches) document.querySelector(".centre").scrollTop = hauteurQuittee;
  // Fermée par un bouton, la fiche rend aussi l'entrée d'historique qu'elle avait prise.
  if (history.state?.fiche) history.back();
}

/** Au téléphone, la fiche prend la place de la liste. « Précédent » en revient, comme d'un
 *  écran à l'autre : sans cette entrée, il quitterait la Bibliothèque. */
let hauteurQuittee = 0;
window.addEventListener("popstate", (ev) => { if (choisie && !ev.state?.fiche) fermerLaFiche(); });

/** La colonne de droite existe si la fiche ou le panneau du lot est ouvert. */
const cote = () => $("bibliotheque").classList.toggle("avec-fiche",
  !$("fiche").hidden || !$("lot").hidden || !$("cette-oeuvre").hidden);

async function ouvrirLaFiche(version) {
  choisie = version;
  marquerLaChoisie();
  let f;
  try { f = await appeler("/api/fiche", { version }); }
  catch (e) { dire("alerte", e.message); return; }
  if (choisie !== version) return;
  if (telephone.matches && $("fiche").hidden) {
    hauteurQuittee = document.querySelector(".centre").scrollTop;
    if (!history.state?.fiche) history.pushState({ fiche: true }, "");
  }
  dessinerLaFiche(f);
  if (telephone.matches) $("bibliotheque").scrollTop = 0;
  else if (sousLaListe()) $("fiche").scrollIntoView({ block: "start" });
}

function dessinerLaFiche(f) {
  const aside = $("fiche");
  aside.hidden = false;
  $("cette-oeuvre").hidden = true;
  $("bibliotheque").classList.add("avec-fiche");
  aside.classList.toggle("en-regard", reglages.enRegard);

  // Le livre et la page du texte de base : chaque version a les siens, dits plus bas.
  const premiere = f.versions.find((v) => v.base) ?? f.versions[0];
  const d = provenanceLisible({ ...f, source: premiere?.source, annonce: premiere?.annonce });
  const retour = element("button", { type: "button", classe: "lien retour-liste", onclick: fermerLaFiche }, icone("chevron"), "Retour à la liste");
  const fermer = element("button", { type: "button", classe: "icone", "aria-label": "fermer la fiche", onclick: fermerLaFiche }, icone("croix"));
  const tete = element("header", { classe: "tete" },
    ...(d.place
      ? [element("h2", { classe: "loc", texte: d.place }), element("p", { classe: "oeuvre" }, d.titre ?? "livre non identifié")]
      : [element("h2", { classe: d.titre ? "" : "absent", texte: d.titre ?? "sans livre ni page" })]),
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
    retour,
    tete,
    versions,
    element("p", { classe: "sous-versions" }, autreVersion, regard),
    formVersion,
    dl,
    f.maNote ? element("div", { classe: "ma-note" }, element("p", { classe: "intitule", texte: "Ma note" }), element("p", { texte: f.maNote })) : null,
    f.note ? element("div", { classe: "ma-note" }, element("p", { classe: "intitule", texte: "Note de lecture" }), element("p", { texte: f.note })) : null,
    copie(f),
    gesteTravail(f),
    panneauApprendre(f.versions, original.version),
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
      if (c.checked !== r.aVerifier) direFiche("Relire d'abord la page scannée.");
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
    f.dossiers.length ? null : element("p", { classe: "discret", texte: phraseDesDossiers(f.dossiers) }),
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
    try {
      await appeler("/api/classer", {}, { version: f.version, tag });
      await Promise.all([relire(), poserLesFacettes()]);
      // Le tag tient au passage : l'original et sa traduction, s'ils ont chacun leur
      // ligne, le montrent tous les deux.
      const { tags, versions } = await appeler("/api/fiche", { version: f.version });
      for (const tr of lignesAffichees())
        if (versions.some((v) => v.version === tr.dataset.version))
          tr.querySelector(".col-tags").replaceWith(caseDesTags(tags));
    }
    catch (e) { dire("alerte", e.message); }
  } }, champ);
  return element("div", {},
    ...f.tags.map((t) => element("span", { classe: "pastille", texte: t })),
    form);
}

/** Où elle est citée, et le moyen de défaire un rangement — en deux clics : le premier
 *  ANNONCE ce qui partirait, le second confirme avec l'annonce sous les yeux. */
function usagesDeLaFiche(f) {
  if (!f.usages.length) return element("span", { classe: "discret", texte: "aucun chantier" });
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
    ...pourCiter.profils.map((p) => new Option(libelleDuProfil(p), p, false, p === pourCiter.profil)));
  const styles = element("select", { "aria-label": "style", onchange: (ev) => { pourCiter.style = ev.target.value; retenir("style", pourCiter.style); } },
    new Option("forme minimale", "", false, pourCiter.style === ""),
    ...pourCiter.styles.map((s) => new Option(s, s, false, s === pourCiter.style)));
  const menu = element("details", { classe: "menu-copie" },
    element("summary", { "aria-label": "options de copie" }, icone("chevron")),
    element("div", { classe: "menu" },
      element("fieldset", { role: "radiogroup" }, element("legend", { texte: "copier" }),
        option("original", "l'original"),
        traduction ? option("traduction", "la traduction") : null,
        traduction ? option("les-deux", "les deux") : null),
      element("label", {}, "profil ", profils),
      element("label", {}, "style ", styles),
      pourCiter.dossier ? null : element("p", { classe: "discret",
        texte: "Aucun style Zotero : référence en forme minimale." })));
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
  const collection = element("input", { list: "travaux-connus", size: "16", placeholder: "Chapitre I", "aria-label": "chantier" });
  const claim = element("input", { size: "22", placeholder: "ce qu'elle établit", "aria-label": "claim" });
  const connus = element("datalist", { id: "travaux-connus" }, ...listes.travaux.map((t) => new Option(t.nom)));
  return element("details", { classe: "geste-fiche" },
    element("summary", { texte: "Ranger dans un chantier" }),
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
  const cadre = element("div", {}, element("textarea", { classe: "texte-saisi petit", "aria-label": "texte de la version" }));
  const texte = poserLEditeur(cadre.firstChild);
  return element("form", { classe: "geste-version", onsubmit: async (ev) => {
    ev.preventDefault();
    try {
      // Les champs se vident APRÈS une réussite seulement : un refus qui effacerait ce
      // qu'on vient de taper ferait retaper une traduction entière.
      const champs = { langue: langue.value, page: page.value, traducteur: traducteur.value };
      await appeler("/api/versionner", {}, {
        version: f.version, texte: texte.value, marques: texte.marques,
        ...Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
      });
      await relire();
      void chercher();
    } catch (e) { dire("alerte", e.message); }
  } }, cadre, element("div", { classe: "en-ligne" }, langue, page, traducteur, element("button", { texte: "Ajouter" })));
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

/** Les lignes à l'écran : la table, ou les groupes de la page d'une œuvre. */
const lignesAffichees = () => [...document.querySelectorAll(".centre tbody tr[data-version]")];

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
async function idsDeLaListe(tri = reglages.tri) {
  const q = parametres();
  q.set("ordre", tri.ordre);
  q.set("sens", tri.sens);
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
  montrerCetteOeuvre();
}

/** Au téléphone, les cases n'apparaissent que si l'on veut choisir : le reste du temps, la
 *  largeur est au texte. En sortir décoche tout. */
let enChoix = false;
function poserLeChoix(oui) {
  enChoix = oui;
  $("bibliotheque").classList.toggle("en-choix", oui);
  $("choisir-lignes").setAttribute("aria-pressed", String(oui));
  $("choisir-lignes").textContent = oui ? "Terminer" : "Sélectionner";
}
$("choisir-lignes").addEventListener("click", () => {
  poserLeChoix(!enChoix);
  if (!enChoix && cochees.size) { cochees.clear(); majSelection(); }
});
telephone.addEventListener("change", () => { poserLeChoix(telephone.matches && cochees.size > 0); appliquerLesReglages(); });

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
$("voir-lot").addEventListener("click", () => $("lot").scrollIntoView({ block: "start" }));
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

/** Corriger les informations des citations cochées. Titre, auteur, adresse sont au LIVRE :
 *  les corriger touche toutes ses citations, et le panneau le dit avant. Seul ce qu'on a
 *  changé part : un champ laissé vide parce que les livres diffèrent ne les efface pas. */
function corrigerLeLot(etat, faire) {
  const depart = champsDuLot(etat);
  const zotero = etat.livres.filter((l) => l.deZotero);
  const saisies = {};
  const champ = (nom, libelle, aide = "") => {
    const d = depart[nom];
    if (!d) return null;
    saisies[nom] = element("input", { value: d.valeur, placeholder: d.differe ? "plusieurs valeurs" : aide });
    return element("label", {}, `${libelle} `, saisies[nom]);
  };
  const livre = element("input", { list: "livres-connus-lot", placeholder: "garder le leur" });
  const change = (nom) => saisies[nom] && saisies[nom].value.trim() !== depart[nom].valeur;
  return element("details", { classe: "geste-fiche" },
    element("summary", { texte: "Corriger les informations" }),
    element("form", { classe: "corriger-lot", onsubmit: (ev) => {
      ev.preventDefault();
      const publication = Object.fromEntries(["editeur", "lieu", "date"].filter(change).map((n) => [n, saisies[n].value.trim()]));
      const corps = {
        ...(livre.value.trim() ? { livre: livre.value.trim() } : {}),
        ...Object.fromEntries(["titre", "auteurs", "langue"].filter(change).map((n) => [n, saisies[n].value.trim()])),
        ...(Object.keys(publication).length ? { publication } : {}),
      };
      if (Object.keys(corps).length) void faire("corriger", corps, phraseDeLaCorrection);
    } },
      element("ul", { classe: "parts" }, ...etat.livres.map((l) => element("li", {},
        element("span", { texte: l.deZotero ? `${l.libelle} (Zotero)` : l.libelle }),
        element("span", { classe: "part", texte: partDuLot(l.cochees, etat.citations) })))),
      zotero.length
        ? element("p", { classe: "discret", texte: "Le titre et l'auteur d'un livre de Zotero se corrigent dans Zotero, puis se relisent ici." +
            (zotero.length < etat.livres.length ? " Pour corriger les autres livres, décocher ses citations." : "") })
        : element("p", { classe: "discret", texte: porteeDuLot(etat) }),
      ...(zotero.length ? [] : [champ("titre", "titre"), champ("auteurs", "auteur", "Nom, Prénom ; Nom, Prénom"),
        champ("editeur", "éditeur"), champ("lieu", "lieu"), champ("date", "date")]),
      champ("langue", "langue du texte"),
      element("label", {}, "changer de livre ", livre),
      element("datalist", { id: "livres-connus-lot" }, ...listes.livres.map((t) => new Option(t))),
      element("button", { texte: "Corriger" })));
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
  const travail = element("input", { list: "travaux-connus-lot", size: "16", placeholder: "Chapitre II", "aria-label": "chantier" });
  const claim = element("input", { size: "20", placeholder: "ce qu'elles établissent", "aria-label": "claim" });
  const gesteTravailLot = element("details", { classe: "geste-fiche" },
    element("summary", { texte: "Ranger dans un chantier" }),
    element("form", { classe: "en-ligne", onsubmit: (ev) => {
      ev.preventDefault();
      if (!travail.value.trim()) return;
      void faire("travail", { travail: travail.value.trim(), ...(claim.value.trim() ? { claim: claim.value.trim() } : {}) },
        (r) => `Rangées dans « ${r.collection} » : ${r.usages} usage${r.usages > 1 ? "s" : ""}.`);
    } }, travail, element("datalist", { id: "travaux-connus-lot" }, ...listes.travaux.map((t) => new Option(t.nom))),
      claim, element("button", { texte: "Ranger" })));

  const gesteCorrigerLot = corrigerLeLot(etat, faire);

  // Apprendre : les exercices qui se déduisent. Le premier clic ANNONCE, le second pose.
  // Le texte à trous n'y est pas : ses mots se choisissent citation par citation.
  const modes = [["quote_to_source", "citation → source"], ["source_to_quote", "source → citation"], ["claim_to_quote", "thème → citation"]]
    .map(([mode, libelle]) => {
      const c = element("input", { type: "checkbox", value: mode, checked: mode === "quote_to_source" ? true : null,
        onchange: () => desannoncer() });
      return { c, vue: element("label", {}, c, ` ${libelle}`) };
    });
  const ditCartes = element("p", { classe: "annonce", role: "status" });
  const creer = element("button", { type: "submit", texte: "Compter les cartes" });
  let compte = false;
  const desannoncer = () => { compte = false; creer.textContent = "Compter les cartes"; creer.disabled = false; ditCartes.textContent = ""; };
  const gesteApprendreLot = element("details", { classe: "geste-fiche" },
    element("summary", { texte: "Apprendre" }),
    element("form", { classe: "apprendre", onsubmit: async (ev) => {
      ev.preventDefault();
      try {
        const r = await enLot("apprendre", { modes: modes.filter((m) => m.c.checked).map((m) => m.c.value), ...(compte ? { ecrire: true } : {}) });
        ditCartes.textContent = phraseDuLotDeCartes(r);
        if (r.ecrit) {
          creer.disabled = true;
          document.dispatchEvent(new CustomEvent("ibid:dues", { detail: (await appeler("/api/memo/etat")).total }));
          return;
        }
        if (!r.aPoser) return;
        compte = true;
        creer.textContent = r.aPoser > 1 ? `Créer les ${r.aPoser} cartes` : "Créer la carte";
      } catch (e) { dire("alerte", e.message); }
    } }, ...modes.map((m) => m.vue), creer, ditCartes));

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
        const ordre = (await idsDeLaListe(TRI_DU_DEBUT)).filter((v) => cochees.has(v));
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

  $("cette-oeuvre").hidden = true;
  aside.replaceChildren(...[
    tete,
    element("h3", { texte: "Tags" }),
    etat.tags.length ? tags : element("p", { classe: "discret", texte: "aucun tag sur ces citations" }),
    formTag,
    element("h3", { texte: "Dossiers" }),
    etat.dossiers.length ? dossiers : element("p", { classe: "discret", texte: "dans aucun dossier" }),
    arbre.dossiers.length ? choixDossier : null,
    element("h3", { texte: "Actions" }),
    element("div", { classe: "actions" }, gesteCorrigerLot, gesteTravailLot, gesteApprendreLot, marque,
      element("div", { classe: "copie" }, copier, " ", ditCopie)),
    element("p", { classe: "fait", role: "status", texte: dernierMot }),
    element("div", { classe: "actions" }, supprimer, annonce),
  ].filter(Boolean));
  aside.hidden = false;
  cote();
}

// ─── la page d'une œuvre (§15) ────────────────────────────────────────────────
//
// Quand le lieu est une œuvre, la colonne centrale montre ses citations dans l'ordre du
// texte, groupées par livre, sous la frise de l'œuvre. Les lignes sont celles de la
// Bibliothèque — même `ligne()`, mêmes cases, même fiche — : seule la mise en groupes
// change. Les groupes viennent du noyau (`/api/oeuvre`), les lignes de `/api/chercher`.

/** Ce que le noyau sait de l'œuvre ouverte. */
let ficheOeuvre = null;
/** Ce que le dernier geste sur l'œuvre a fait : le panneau se redessine, la phrase reste. */
let motOeuvre = "";

const enTete = () => element("thead", {}, element("tr", {},
  element("th", { classe: "col-case", scope: "col" }),
  ...COLONNES.map((c) => element("th", { classe: `col-${c.id}`, scope: "col", texte: c.nom }))));

/** La frise : un trait par citation placée, les livres en bandes, le livre ouvert
 *  surligné. Une image pour l'œil, une phrase pour le lecteur d'écran. */
function dessinerLaFrise(f) {
  const div = $("frise");
  if (!f.frise) { div.replaceChildren(); div.hidden = true; return; }
  div.hidden = false;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 1000 46");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", phraseDeLaFrise(f));
  const rect = (x, y, w, h, classe) => {
    const r = document.createElementNS(ns, "rect");
    for (const [k, v] of Object.entries({ x, y, width: Math.max(w, 1.5), height: h })) r.setAttribute(k, String(v));
    r.setAttribute("class", classe);
    return r;
  };
  svg.append(rect(0, 18, 1000, 10, "fond"));
  f.frise.divisions.forEach((d, i) => svg.append(rect(d.de * 1000, 16, (d.a - d.de) * 1000, 14, `livre ${i % 2 ? "pair" : "impair"}`)));
  for (const m of f.frise.marques) svg.append(rect(m.position * 1000 - 0.75, 8, 1.5, 30, "marque"));
  // Les libellés des livres sont des boutons : un livre de la frise mène à son groupe.
  const libelles = element("div", { classe: "libelles" }, ...f.frise.divisions.map((d, i) =>
    element("button", { type: "button", classe: "lien", style: `left:${((d.de + d.a) / 2) * 100}%`,
      texte: d.libelle.replace(/^(livre|chant|book)\s+/i, ""), title: d.libelle,
      onclick: () => ouvrirLeGroupe(f.divisions[i].id) })));
  div.replaceChildren(element("p", { classe: "sous-titre", texte: "Répartition des citations" }), svg, libelles);
}

function ouvrirLeGroupe(division) {
  const d = document.querySelector(`details.groupe[data-division="${division}"]`);
  if (!d) return;
  d.open = true;
  d.scrollIntoView({ block: "start", behavior: "smooth" });
}

function dessinerLesGroupes(f, trouvailles) {
  const parPassage = new Map(trouvailles.map((t) => [t.passage, t]));
  const groupe = (libelle, passages, o = {}) => {
    const lignes = passages.map((p) => parPassage.get(p)).filter(Boolean);
    if (!lignes.length) return null;
    const corps = element("tbody", {}, ...lignes.map((t) => ligne(t)));
    return element("details", { classe: `groupe${o.ambre ? " sans-adresse" : ""}`, "data-division": o.division ?? null,
      open: o.ouvert ? true : null },
      element("summary", {}, element("strong", { texte: libelle }), element("span", { classe: "discret", texte: ` · ${o.precision ?? ""}${o.precision ? " · " : ""}${lignes.length}` })),
      element("div", { classe: "defile" }, element("table", { classe: "table" }, enTete(), corps)));
  };
  const blocs = f.groupes.map((g, i) => groupe(g.libelle ?? "Dans l'ordre du texte",
    g.passages, { division: g.division, ouvert: i === 0, precision: etendueDuGroupe(g) }));
  blocs.push(groupe("Livre ou page manquants", f.sansAdresse, { ambre: true, ouvert: !f.groupes.length,
    precision: "ces citations ne s'ordonnent pas" }));
  $("groupes").replaceChildren(...blocs.filter(Boolean));
  if (!blocs.some(Boolean)) $("groupes").append(element("p", { classe: "discret", texte: "aucune citation ne répond" }));
}

/** Le panneau « Cette œuvre », quand ni fiche ni lot ne tiennent la colonne de droite. */
function montrerCetteOeuvre() {
  const aside = $("cette-oeuvre");
  const f = ficheOeuvre;
  if (!f || lieu.type !== "oeuvre" || !$("fiche").hidden || !$("lot").hidden) { aside.hidden = true; cote(); return; }
  const dit = element("p", { classe: "fait", role: "status", texte: motOeuvre });
  motOeuvre = "";
  const decrire = async (corps) => {
    try {
      ficheOeuvre = await appeler("/api/oeuvre/decrire", {}, { oeuvre: f.id, ...corps });
      motOeuvre = "Enregistré.";
      montrerCetteOeuvre();
    } catch (e) { dire("alerte", e.message); }
  };
  const abreviation = element("input", { size: "8", value: f.abreviation ?? "", placeholder: "Rép.", "aria-label": "abréviation" });
  abreviation.addEventListener("change", () => void decrire({ abreviation: abreviation.value }));
  const noms = element("input", { value: f.autresNoms.join(", "), placeholder: "Politeia, Πολιτεία", "aria-label": "autres noms" });
  noms.addEventListener("change", () => void decrire({ "autres-noms": noms.value.split(",").map((x) => x.trim()).filter(Boolean) }));

  // Le découpage : un livre par ligne, avec ses bornes ; « + un livre » en pose un.
  const libelle = element("input", { size: "9", placeholder: "Livre VII", "aria-label": "nom du livre" });
  const de = element("input", { size: "6", placeholder: "514 a", "aria-label": "de" });
  const a = element("input", { size: "6", placeholder: "541 b", "aria-label": "à" });
  const diviser = element("form", { classe: "en-ligne", onsubmit: async (ev) => {
    ev.preventDefault();
    if (!f.systeme) { dire("alerte", "Aucune citation de cette œuvre n'a d'adresse : le système du découpage n'est pas connu."); return; }
    try {
      ficheOeuvre = await appeler("/api/oeuvre/diviser", {}, { oeuvre: f.id, systeme: f.systeme.id, libelle: libelle.value, de: de.value, a: a.value });
      await chercher();
    } catch (e) { dire("alerte", e.message); }
  } }, libelle, de, a, element("button", { texte: "+ un livre" }));
  const divisions = element("ul", { classe: "usages" }, ...f.divisions.map((d) => element("li", {},
    d.libelle, " ",
    element("button", { type: "button", classe: "icone", "aria-label": `retirer ${d.libelle} du découpage`,
      onclick: async () => {
        try { ficheOeuvre = await appeler("/api/oeuvre/retirer-division", {}, { oeuvre: f.id, division: d.id }); await chercher(); }
        catch (e) { dire("alerte", e.message); }
      } }, icone("croix")))));

  aside.replaceChildren(...[
    element("header", { classe: "tete" }, element("h2", { texte: "Œuvre" })),
    element("dl", { classe: "proprietes" },
      element("dt", { texte: "auteur" }), element("dd", { texte: f.auteurs.join(", ") || "—" }),
      element("dt", { texte: "abrégée" }), element("dd", {}, abreviation),
      element("dt", { texte: "autres noms" }), element("dd", {}, noms),
      // Un découpage se donne en repères : sans aucun repère, la question ne se pose pas.
      ...(f.systeme ? [element("dt", { texte: "découpée en" }), element("dd", {},
        element("p", { classe: "discret", texte: `livres · ${f.systeme.libelle}` }),
        divisions, diviser)] : [])),
    element("p", { classe: "sous-titre", texte: "Livres" }),
    f.livres.length ? element("ul", { classe: "usages" }, ...f.livres.map((l) =>
      element("li", { texte: `${l.libelle} · ${l.citations} · ${l.zotero ? "Zotero" : "pas dans Zotero"}` })))
      : element("p", { classe: "discret", texte: "aucun livre nommé" }),
    element("p", { classe: "sous-titre", texte: "Chantiers" }),
    f.travaux.length ? element("ul", { classe: "usages" }, ...f.travaux.map((t) =>
      element("li", { texte: `${t.libelle} · ${t.citations} ${t.citations > 1 ? "citées" : "citée"}` })))
      : element("p", { classe: "discret", texte: "citée dans aucun chantier" }),
    dit,
  ]);
  aside.hidden = false;
  cote();
}

let numeroOeuvre = 0;
async function chercherDansLOeuvre() {
  const moi = ++numeroOeuvre;
  dire("alerte", null);
  $("compte").textContent = "…";
  try {
    const [f, premier] = await Promise.all([appeler("/api/oeuvre", { id: lieu.id }), appeler(`/api/chercher?${parametres()}`)]);
    // Toute l'œuvre d'un coup : elle se lit en groupes, pas en pages.
    let r = premier;
    if (premier.total > premier.trouvailles.length) {
      const q = parametres();
      q.set("page", String(premier.total));
      r = await appeler(`/api/chercher?${q}`);
    }
    if (moi !== numeroOeuvre || lieu.type !== "oeuvre") return;
    ficheOeuvre = f;
    total = r.total;
    $("oeuvre-auteur").textContent = f.auteurs.join(", ");
    $("compte").textContent = phraseDeLOeuvre(f);
    dessinerLaFrise(f);
    dessinerLesGroupes(f, r.trouvailles);
    poserLesLangues(r.trouvailles);
    marquerLaChoisie();
    majSelection();
    montrerCetteOeuvre();
    dire("alerte", avertissementSansIndex(r.avertissement, !$("index").hidden));
  } catch (e) {
    if (moi !== numeroOeuvre) return;
    $("compte").textContent = "";
    dire("alerte", e.message);
  }
}

// ─── mise en marche ───────────────────────────────────────────────────────────

$("recherche").addEventListener("submit", (ev) => { ev.preventDefault(); void chercher(); });
// Vider le champ, à la croix ou au clavier, rend la liste entière.
$("mots").addEventListener("input", () => { if (!$("mots").value) void chercher(); });
// Un filtre agit dès qu'on le choisit. Un repère, lui, attend d'être entier : un système
// sans ses rangs serait refusé au milieu de la saisie.
$("filtres").addEventListener("change", (ev) => {
  const c = criteres();
  if (ev.target.closest(".par-lieu") && !!c.systeme !== !!(c.composantes || c["jusqu-a"] || c.libelle)) return;
  void chercher();
});
$("suite").addEventListener("click", () => void chercher(true));
document.addEventListener("keydown", (ev) => {
  // La fenêtre ouverte prend l'Échap pour elle.
  if (ev.key !== "Escape" || $("fenetre-dossier").open) return;
  if (cochees.size) { cochees.clear(); majSelection(); }
  else if (choisie) fermerLaFiche();
});

appliquerLesReglages();

// Arriver avec une recherche déjà écrite : c'est par là que l'écran de saisie renvoie
// pour vérifier qu'une citation qu'on vient d'entrer se retrouve VRAIMENT.
if (demande("mots")) $("mots").value = demande("mots");

// Arriver sur un livre : c'est par là que l'écran d'import renvoie vers ce qu'il a écrit.
const livreDemande = demande("edition");
if (livreDemande) lieu = { type: "tout" };

const facettes = poserLesFacettes().then((etat) => {
  if (livreDemande) {
    $("editions").value = livreDemande;
    $("filtres").hidden = false;
    $("ouvrir-filtres").setAttribute("aria-expanded", "true");
  }
  // `poserLesStyles` attend l'état du service : ne pas le rendre vidait le menu de copie.
  return etat;
});
facettes.then(poserLesStyles).catch((e) => dire("alerte", e.message));
poserLesDossiers().then(async () => {
  // Sans la liste des livres, le filtre demandé ne prendrait pas, et la liste serait entière.
  if (livreDemande) await facettes;
  // Un dossier retenu qui n'existe plus : on repart de toute la base plutôt que d'un refus.
  if (lieu.type === "dossier" && !noeud(lieu.id)) lieu = { type: "tout" };
  if (lieu.type === "dossier") montrerLeDossier(lieu.id);
  dessinerLArbre();
  return chercher();
}).catch((e) => dire("alerte", e.message));

// Une citation entrée par la fenêtre de saisie rapide paraît ici sans recharger.
new BroadcastChannel("ibid").addEventListener("message", (ev) => {
  if (ev.data !== "saisie") return;
  void poserLesDossiers().then(() => chercher()).catch((e) => dire("alerte", e.message));
});
