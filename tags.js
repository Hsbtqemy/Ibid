// IHM-1 — la page des tags (spécification des écrans, §14).
//
// Tenir ses tags propres sans perdre de citations. Chaque geste est un appel au noyau,
// qui ne perd rien : fusionner repointe les citations avant de retirer l'autre tag,
// ranger et rendre libre ne bougent aucune affectation. Les paires qui se ressemblent
// sont APPROCHANTES (invariant 7) : elles s'affichent à part, et « ce sont deux tags »
// se garde.

import {
  phraseDesPaires, ligneDeLaPaire, phraseDesLibres, tagCorrespond, phraseDuTag,
  sousLeTag, toucheDansLArbre, phraseDuTagPris,
} from "./vue.js";
import { appeler } from "./appel.js";

const $ = (id) => document.getElementById(id);
const dire = (id, texte) => { const n = $(id); n.textContent = texte ?? ""; n.hidden = !texte; };

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (v === null || v === undefined) continue;
    if (k === "texte") e.textContent = v;
    else if (k === "classe") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else e.setAttribute(k, v);
  }
  for (const x of enfants) if (x !== null && x !== undefined && x !== false) e.append(x);
  return e;
}

/** Combien de tags libres se montrent avant « les N autres ». */
const LIBRES_MONTRES = 40;

let tags = [];
let paires = [];
let choisi = null;
let tousLesLibres = false;
/** Ce que le dernier geste a fait, dit dans le panneau. */
let dernierMot = "";
/** Les nœuds fermés de l'arbre. Tout est ouvert par défaut : on vient ranger, pas lire. */
const fermes = new Set();
/** Le nœud qui a le focus dans l'arbre (un seul à la fois, motif « tree » de l'ARIA). */
let auClavier = null;
/** Le tag pris au clavier (Ctrl+X), en attente d'un nœud où le poser (Ctrl+V). */
let pris = null;

const tag = (id) => tags.find((t) => t.id === id) ?? null;

async function geste(nom, corps, mot) {
  dire("alerte", null);
  try {
    const r = await appeler(`/api/tags/${nom}`, {}, corps);
    dernierMot = mot(r);
    const dansLArbre = $("arbre").contains(document.activeElement);
    await charger();
    if (dansLArbre) focaliser(auClavier);
  } catch (e) { dire("alerte", e.message); }
}

// ─── les paires qui se ressemblent ────────────────────────────────────────────

function dessinerLesPaires() {
  const s = $("paires");
  s.hidden = paires.length === 0;
  s.replaceChildren(
    element("p", { classe: "sous-titre", texte: `${phraseDesPaires(paires.length)} — approchant, à vérifier` }),
    ...paires.map((p) => element("div", { classe: "doublon" },
      element("p", { texte: ligneDeLaPaire(p) }),
      element("p", { classe: "actions-doublon" },
        element("button", { type: "button", classe: "lien", texte: `fusionner dans « ${p.a.label} »`,
          onclick: () => void geste("fusionner", { garde: p.a.id, absorbe: p.b.id },
            (r) => `« ${p.b.label} » fusionné dans « ${r.label} » : ${r.citations} citation(s) l'ont reçu.`) }),
        " · ",
        element("button", { type: "button", classe: "lien", texte: "ce sont deux tags",
          onclick: () => void geste("distincts", { a: p.a.id, b: p.b.id }, () => "La paire ne sera plus proposée.") })))));
}

// ─── le thésaurus et les tags libres ──────────────────────────────────────────

/** Un tag qu'on glisse, et l'endroit où il tombe : ranger sans toucher aux citations. */
function glissable(e, t) {
  e.draggable = true;
  e.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/plain", t.id); });
  return e;
}
function cible(e, parent) {
  e.addEventListener("dragover", (ev) => { ev.preventDefault(); e.classList.add("survol"); });
  e.addEventListener("dragleave", () => e.classList.remove("survol"));
  e.addEventListener("drop", (ev) => {
    ev.preventDefault();
    // Le nœud reçoit le tag ; l'arbre, qui l'entoure, ne doit pas le reprendre à la racine.
    ev.stopPropagation();
    e.classList.remove("survol");
    const id = ev.dataTransfer.getData("text/plain");
    if (!id || id === parent) return;
    void geste("ranger", { tag: id, ...(parent ? { parent } : {}) },
      (r) => `« ${r.label} » rangé ${parent ? `sous « ${tag(parent)?.label} »` : "à la racine du thésaurus"}.`);
  });
  return e;
}

function boutonDeTag(t, classe) {
  return glissable(element("button", { type: "button", classe, "aria-pressed": String(choisi === t.id),
    "data-tag": classe === "noeud" ? null : t.id,
    ...(classe === "noeud" ? { tabindex: "-1" } : {}),
    onclick: () => { choisi = t.id; dernierMot = ""; if (classe === "noeud") auClavier = t.id; dessiner(); if (classe === "noeud") focaliser(t.id); },
    onkeydown: (ev) => { if (classe !== "noeud") prendreOuPoser(ev, t.id); } },
    element("span", { classe: "libelle", texte: t.label }), " ",
    element("span", { classe: "nombre", texte: String(t.citations) })), t);
}

function dessinerLArbre(requete) {
  const noeuds = tags.filter((t) => t.nature === "thesaurus");
  // Un nœud se montre s'il correspond, ou si l'un de ses descendants correspond : sans
  // quoi chercher « métaphore » cacherait le chemin qui y mène.
  const montre = new Set();
  for (const t of noeuds) if (!requete || tagCorrespond(t.label, requete)) {
    for (let x = t; x; x = x.parent ? tag(x.parent) : null) montre.add(x.id);
  }
  // Chercher ouvre tout : un nœud fermé cacherait ce qu'on cherche.
  const ouvert = (id) => Boolean(requete) || !fermes.has(id);
  const visibles = [];
  const branche = (parent, niveau, cache) => noeuds.filter((t) => t.parent === parent && montre.has(t.id)).map((t) => {
    if (!cache) visibles.push(t.id);
    const enfants = branche(t.id, niveau + 1, cache || !ouvert(t.id));
    return element("li", {
      role: "treeitem", "data-tag": t.id, "aria-level": String(niveau),
      "aria-expanded": enfants.length ? String(ouvert(t.id)) : null,
      "aria-selected": String(choisi === t.id), tabindex: "-1",
      classe: pris === t.id ? "pris" : null,
    },
      enfants.length ? element("button", { type: "button", classe: "icone deplier", tabindex: "-1",
        "aria-hidden": "true", title: ouvert(t.id) ? "replier" : "déplier",
        onclick: () => { basculer(t.id); } }, chevron()) : element("span", { classe: "deplier" }),
      cible(boutonDeTag(t, "noeud"), t.id),
      enfants.length ? element("ul", { role: "group", ...(ouvert(t.id) ? {} : { hidden: true }) }, ...enfants) : null);
  });
  const racines = branche(null, 1, false);
  // Un seul nœud dans l'ordre de tabulation : celui qu'on a quitté, sinon le premier.
  if (!visibles.includes(auClavier)) auClavier = visibles.includes(choisi) ? choisi : visibles[0] ?? null;
  // Un arbre sans nœud n'est plus un arbre : une liste d'une ligne, qui dit pourquoi.
  $("arbre").setAttribute("role", racines.length ? "tree" : "list");
  $("arbre").replaceChildren(...(racines.length ? racines
    : [element("li", { classe: "discret", texte: noeuds.length ? "aucun nœud ne correspond" : "le thésaurus est vide" })]));
  $("arbre").querySelector(`li[data-tag="${auClavier}"]`)?.setAttribute("tabindex", "0");
  cible($("arbre"), null);
  const t = pris ? tag(pris) : null;
  $("pris").hidden = !t;
  if (t) $("pris-dit").textContent = phraseDuTagPris(t.label);
  // Où poser un nouveau nœud.
  const s = $("noeud-parent");
  const garde = s.value;
  s.replaceChildren(new Option("à la racine", ""), ...noeuds.map((t) => new Option(`sous ${t.label}`, t.id)));
  s.value = noeuds.some((t) => t.id === garde) ? garde : "";
}

function dessinerLesLibres(requete) {
  const libres = tags.filter((t) => t.nature === "free");
  const filtres = libres.filter((t) => !requete || tagCorrespond(t.label, requete))
    .sort((a, b) => b.citations - a.citations);
  const montres = tousLesLibres || requete ? filtres : filtres.slice(0, LIBRES_MONTRES);
  $("libres-compte").textContent = `· ${phraseDesLibres(libres.length)}`;
  $("libres").replaceChildren(...montres.map((t) => boutonDeTag(t, "pastille")));
  const reste = filtres.length - montres.length;
  $("libres-autres").hidden = reste <= 0;
  $("libres-autres").textContent = `les ${reste} autres`;
}

$("libres-autres").addEventListener("click", () => { tousLesLibres = true; dessiner(); });

// ─── l'arbre au clavier ───────────────────────────────────────────────────────
//
// Le glisser ne s'atteint pas sans souris ; le menu « rangé sous » du panneau le
// remplaçait. L'arbre suit maintenant le motif « tree » de l'ARIA — flèches, début,
// fin, Entrée — et un tag se déplace comme un fichier : Ctrl+X dessus, Ctrl+V sur le
// nœud où le ranger. Le noyau reçoit le même geste que le glisser.

/** Le chevron qui ouvre et ferme un nœud, dessiné (§16 : jamais un glyphe). */
function chevron() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 10 10"); svg.setAttribute("width", "10"); svg.setAttribute("height", "10");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", "M3 2l4 3-4 3"); p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.5");
  svg.append(p);
  return svg;
}

function focaliser(id) {
  const li = id ? $("arbre").querySelector(`li[data-tag="${id}"]`) : null;
  if (!li) return;
  for (const x of $("arbre").querySelectorAll('li[tabindex="0"]')) x.setAttribute("tabindex", "-1");
  li.setAttribute("tabindex", "0");
  li.focus();
  auClavier = id;
}

function basculer(id) {
  if (fermes.has(id)) fermes.delete(id); else fermes.add(id);
  auClavier = id;
  dessiner();
  focaliser(id);
}

/** L'arbre tel qu'il se voit, de haut en bas, pour `toucheDansLArbre`. */
function lignesVisibles() {
  return [...$("arbre").querySelectorAll('li[role="treeitem"]')]
    .filter((li) => !li.parentElement.closest("ul[hidden]"))
    .map((li) => ({
      id: li.dataset.tag,
      parent: li.parentElement.closest('li[role="treeitem"]')?.dataset.tag ?? null,
      enfants: li.hasAttribute("aria-expanded"),
      ouvert: li.getAttribute("aria-expanded") === "true",
    }));
}

/** Redessine sans perdre le focus : l'arbre et les pastilles sont refaits à neuf, et un
 *  focus qui tombe sur la page renvoie le lecteur d'écran au début. */
function redessinerSurPlace() {
  const actif = document.activeElement;
  const dansLArbre = $("arbre").contains(actif);
  const libre = actif?.closest?.("#libres button[data-tag]")?.dataset.tag;
  dessiner();
  if (dansLArbre) focaliser(auClavier);
  else if (libre) $("libres").querySelector(`button[data-tag="${libre}"]`)?.focus();
}

const commande = (ev) => (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey;

/** Ctrl+X prend un tag ; Ctrl+V pose le tag pris sous `ici` ; Échap le repose. Rend
 *  vrai quand la touche a été prise. */
function prendreOuPoser(ev, ici) {
  const k = ev.key.toLowerCase();
  if (commande(ev) && k === "x" && ici) {
    ev.preventDefault();
    pris = ici;
    dernierMot = "";
    redessinerSurPlace();
    return true;
  }
  if (commande(ev) && k === "v" && pris) {
    ev.preventDefault();
    poser(ici);
    return true;
  }
  if (ev.key === "Escape" && pris) {
    ev.preventDefault();
    pris = null;
    redessinerSurPlace();
    return true;
  }
  return false;
}

/** Range le tag pris sous `parent` (ou à la racine), par le même geste que le glisser. */
function poser(parent) {
  const t = tag(pris);
  if (!t) { pris = null; dessiner(); return; }
  if (parent && sousLeTag(tags, t.id).has(parent)) {
    dire("alerte", parent === t.id
      ? `« ${t.label} » ne se range pas sous lui-même : aller à un autre nœud.`
      : `« ${t.label} » ne se range pas sous « ${tag(parent)?.label} », qui est rangé sous lui.`);
    return;
  }
  pris = null;
  // Le focus suit le tag rangé : on voit où il est tombé, et on peut le reprendre.
  auClavier = t.id;
  if (parent) fermes.delete(parent);
  void geste("ranger", { tag: t.id, ...(parent ? { parent } : {}) },
    (r) => `« ${r.label} » rangé ${parent ? `sous « ${tag(parent)?.label} »` : "à la racine du thésaurus"}.`)
    .then(() => { if (!tag(pris ?? "") && document.activeElement === document.body) focaliser(t.id); });
}

$("arbre").addEventListener("keydown", (ev) => {
  const li = ev.target.closest?.('li[role="treeitem"]');
  if (!li || ev.target !== li) return;
  const id = li.dataset.tag;
  if (prendreOuPoser(ev, id)) return;
  if (ev.key === "Enter" || ev.key === " ") {
    ev.preventDefault();
    choisi = id; dernierMot = ""; auClavier = id;
    dessiner(); focaliser(id);
    return;
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const r = toucheDansLArbre(lignesVisibles(), id, ev.key);
  if (!r) return;
  ev.preventDefault();
  if ("focus" in r) focaliser(r.focus); else basculer(r.basculer);
});
$("arbre").addEventListener("focusin", (ev) => {
  const li = ev.target.closest?.('li[role="treeitem"]');
  if (li && ev.target === li) auClavier = li.dataset.tag;
});
$("poser-racine").addEventListener("click", () => poser(null));
$("reposer").addEventListener("click", () => { pris = null; dessiner(); });

// ─── le panneau du tag choisi ─────────────────────────────────────────────────

function dessinerLePanneau() {
  const t = choisi ? tag(choisi) : null;
  const p = $("panneau");
  if (!t) {
    p.replaceChildren(...[element("p", { classe: "discret", texte: "Choisir un tag pour le renommer, le ranger, le fusionner." }),
      dernierMot ? element("p", { classe: "fait", role: "status", texte: dernierMot }) : null].filter(Boolean));
    return;
  }
  // « voir les citations » : la Bibliothèque retient son lieu pour la session.
  const voir = element("a", { href: "./", texte: t.citations > 1 ? `voir ${phraseDuTag(t).replace(/^(\d+) /, "les $1 ")}` : `voir ${phraseDuTag(t).replace(/^1 /, "la ")}`,
    onclick: () => { try { sessionStorage.setItem("ibid.lieu", JSON.stringify({ type: "tag", id: t.id, libelle: t.label })); } catch { /* rien */ } } });

  const nom = element("input", { value: t.label, "aria-label": "nom du tag" });
  const renommer = element("form", { classe: "en-ligne", onsubmit: (ev) => {
    ev.preventDefault();
    if (nom.value.trim() && nom.value.trim() !== t.label)
      void geste("renommer", { tag: t.id, nom: nom.value.trim() }, (r) => `Renommé « ${r.label} ».`);
  } }, nom, element("button", { texte: "Renommer" }));

  // Rangé sous : le thésaurus, sauf le tag lui-même et ce qui en descend — le noyau
  // refuserait la boucle, autant ne pas la proposer.
  const enDessous = sousLeTag(tags, t.id);
  const sous = element("select", { "aria-label": "rangé sous" },
    new Option(t.nature === "free" ? "— tag libre, hors de l'arbre —" : "à la racine du thésaurus", "", false, !t.parent),
    ...(t.nature === "free" ? [new Option("à la racine du thésaurus", "@racine")] : []),
    ...tags.filter((x) => x.nature === "thesaurus" && !enDessous.has(x.id))
      .map((x) => new Option(x.label, x.id, false, x.id === t.parent)));
  sous.addEventListener("change", () => {
    if (sous.value === "" && t.nature === "free") return;
    const parent = sous.value === "@racine" ? "" : sous.value;
    void geste("ranger", { tag: t.id, ...(parent ? { parent } : {}) },
      () => `« ${t.label} » rangé ${parent ? `sous « ${tag(parent)?.label} »` : "à la racine du thésaurus"}.`);
  });

  const autre = element("input", { list: "tous-les-tags", placeholder: "un autre tag", "aria-label": "tag à fusionner ici" });
  const fusion = element("form", { classe: "en-ligne", onsubmit: (ev) => {
    ev.preventDefault();
    const x = tags.find((y) => y.label === autre.value.trim());
    if (!x) { dire("alerte", `aucun tag ne s'appelle « ${autre.value.trim()} »`); return; }
    void geste("fusionner", { garde: t.id, absorbe: x.id },
      (r) => `« ${x.label} » fusionné ici : ${r.citations} citation(s) ont reçu « ${r.label} ».`);
  } }, autre, element("datalist", { id: "tous-les-tags" }, ...tags.filter((x) => x.id !== t.id).map((x) => new Option(x.label))),
    element("button", { texte: "Fusionner ici" }));

  // Retirer le tag : annoncé, puis confirmé. Aucune citation ne bouge.
  const annonce = element("span", { classe: "annonce", role: "status" });
  let annoncee = false;
  const retirer = element("button", { type: "button", classe: "lien danger",
    texte: t.directes > 1 ? `retirer ce tag des ${t.directes} citations…` : t.directes ? "retirer ce tag de la citation…" : "supprimer ce tag…" });
  retirer.addEventListener("click", async () => {
    try {
      const r = await appeler("/api/tags/supprimer", {}, { tag: t.id, ...(annoncee ? { ecrire: true } : {}) });
      if (r.ecrit) { choisi = null; dernierMot = `« ${t.label} » supprimé ; ${r.citations} citation(s) ne le portent plus, aucune n'a bougé.`; await charger(); return; }
      annonce.textContent = ` Le tag disparaîtra de ${r.citations} citation(s) ; les citations restent.`;
      annoncee = true;
      retirer.textContent = "confirmer";
    } catch (e) { dire("alerte", e.message); }
  });

  p.replaceChildren(...[
    element("h2", { texte: t.label }),
    t.citations ? element("p", {}, voir) : element("p", { classe: "discret", texte: "aucune citation ne le porte" }),
    t.ancetres.length ? element("p", { classe: "discret", texte: `compté aussi dans ${t.ancetres.map((a) => `« ${a} »`).join(", ")}` }) : null,
    element("p", { classe: "sous-titre", texte: "nom" }), renommer,
    element("p", { classe: "sous-titre", texte: "rangé sous" }), sous,
    element("p", { classe: "sous-titre", texte: "fusionner avec un autre tag" }), fusion,
    t.nature === "thesaurus" ? element("p", {}, element("button", { type: "button", classe: "lien", texte: "le rendre libre",
      onclick: () => void geste("liberer", { tag: t.id }, () => `« ${t.label} » est redevenu un tag libre.`) })) : null,
    element("p", {}, retirer, annonce),
    dernierMot ? element("p", { classe: "fait", role: "status", texte: dernierMot }) : null,
  ].filter(Boolean));
}

// ─── ensemble ─────────────────────────────────────────────────────────────────

function dessiner() {
  const q = $("chercher").value;
  dessinerLesPaires();
  dessinerLArbre(q);
  dessinerLesLibres(q);
  dessinerLePanneau();
}

async function charger() {
  const r = await appeler("/api/tags");
  tags = r.tags;
  paires = r.approchant.paires;
  if (choisi && !tag(choisi)) choisi = null;
  if (pris && !tag(pris)) pris = null;
  dessiner();
}

$("chercher").addEventListener("input", dessiner);
$("nouveau-noeud").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const nom = $("noeud-nom").value.trim();
  if (!nom) return;
  const parent = $("noeud-parent").value;
  $("noeud-nom").value = "";
  void geste("creer", { nom, ...(parent ? { parent } : {}) }, (r) => { choisi = r.id; return `« ${r.label} » ajouté au thésaurus.`; });
});

charger().catch((e) => dire("alerte", e.message));
