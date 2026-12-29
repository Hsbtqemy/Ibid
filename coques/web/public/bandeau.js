// IHM-1 — le choix de la base, dans le bandeau de chaque écran.
//
// Tranché le 15 décembre : le service change de base SUR PLACE — même adresse, même jeton.
// L'écran ne fait que demander ; le verrou, l'ouverture et la migration se font dans le
// service. Une fois la base changée, la page se recharge : tout ce qu'elle affichait
// appartenait à l'autre base, et la recharger est la seule façon sûre de n'en rien garder.
//
// Le menu parle de bases par leur NOM : on en choisit une, on en nomme une neuve. Le chemin
// est au survol et sur l'écran « Réglages ». « Ouvrir une base… » ouvre la fenêtre du système
// dans l'appli ; un navigateur ne donne pas le chemin d'un fichier qu'on y choisit, et lui
// seul demande encore de l'écrire.

import { appeler } from "/appel.js";
import { bandeauDeMiseAJour, libelleDeLaBase, precisionDeBase, ongletDeLaPage, pastilleDesDues, libelleDeReviser } from "/vue.js";

const place = document.getElementById("choix-base");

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

async function demander(route, corps, dit) {
  dit.textContent = "";
  try {
    const r = await appeler(`/api/bases/${route}`, {}, corps);
    if (!r.ouverte) return; // la fenêtre du système refermée sans rien choisir
    // La saisie rapide ouverte à côté tient le livre de l'autre base : elle se ferme.
    new BroadcastChannel("ibid").postMessage("base");
    // L'adresse sans paramètre : une recherche de l'autre base n'a rien à faire ici.
    location.assign(location.pathname);
  } catch (e) {
    dit.textContent = e.message;
  }
}

/** Dessinées sur 16, comme celles des onglets. */
const TRACES = {
  choisie: "M3 8.5l3.2 3.2L13 4.8",
  nouvelle: "M8 3v10M3 8h10",
  ouvrir: "M2 12.5v-9h4l1.5 2H14v7z",
  montrer: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.6 10.6L14 14",
};
const signe = (nom) => {
  const s = element("span", { class: "signe" });
  if (nom) s.append(icone(nom, TRACES[nom]));
  return s;
};

/** Un geste du menu qui se déplie en un champ : une étiquette, un bouton. */
function gesteAChamp(nom, libelle, etiquette, bouton, dit, valider) {
  const champ = element("input", { type: "text", "aria-label": etiquette, placeholder: etiquette, autocomplete: "off", spellcheck: "false" });
  const formulaire = element("form", {
    onsubmit: (ev) => { ev.preventDefault(); if (champ.value.trim()) { formulaire.after(dit); valider(champ.value); } },
  }, champ, element("button", { class: "plein", texte: bouton }));
  formulaire.hidden = true;
  const ligne = element("button", {
    type: "button", class: "ligne", "aria-expanded": "false",
    onclick: () => {
      formulaire.hidden = !formulaire.hidden;
      ligne.setAttribute("aria-expanded", String(!formulaire.hidden));
      if (!formulaire.hidden) champ.focus();
    },
  }, signe(nom), libelle);
  return [ligne, formulaire];
}

function ligneDeBase(b, toutes, dit) {
  const precision = precisionDeBase(b, toutes);
  const ouverte = b === toutes[0];
  const nom = element("span", { class: "nom" }, element("span", { texte: b.nom }));
  if (precision) nom.append(element("small", { texte: precision }));
  const ligne = element("button", {
    type: "button", class: "ligne", title: b.chemin,
    onclick: () => {
      if (ouverte) place.querySelector("details")?.removeAttribute("open");
      else void demander("ouvrir", { chemin: b.chemin }, dit);
    },
  }, signe(ouverte ? "choisie" : ""), nom);
  const li = element("li", {}, ligne);
  if (ouverte) { ligne.setAttribute("aria-current", "true"); return li; }
  ligne.disabled = b.existe === false;
  li.append(element("button", {
    type: "button", class: "oublier", texte: "×", title: "Retirer de la liste. Le fichier ne bouge pas.",
    "aria-label": `Retirer ${b.nom} de la liste`,
    onclick: async () => {
      try {
        await appeler("/api/bases/oublier", {}, { chemin: b.chemin });
        const voisine = li.previousElementSibling?.querySelector("button");
        li.remove();
        voisine?.focus();
      } catch (e) { dit.textContent = e.message; }
    },
  }));
  return li;
}

async function poser() {
  if (!place) return;
  let etat;
  try { etat = await appeler("/api/bases"); }
  catch { return; } // un service sans changement de base : le bandeau reste muet
  const libelle = libelleDeLaBase(etat.ouverte).map((m, i) => i === 1 ? element("strong", { texte: m }) : m);
  // Rien à choisir, rien à créer : le nom suffit, et un menu vide promettrait autre chose.
  if (etat.seule) { place.replaceChildren(element("span", { class: "base-seule" }, ...libelle)); return; }

  const dit = element("p", { class: "fait", role: "status" });
  const toutes = [etat.ouverte, ...etat.recentes];
  const bouton = (nom, texte, geste) =>
    element("button", { type: "button", class: "ligne", onclick: geste }, signe(nom), texte);
  const menu = element("div", { class: "menu" },
    element("ul", { class: "bases", "aria-label": "Mes bases" }, ...toutes.map((b) => ligneDeBase(b, toutes, dit))),
    element("div", { class: "gestes-base" },
      ...gesteAChamp("nouvelle", "Nouvelle base…", "Nom de la base", "Créer", dit,
        (nom) => void demander("creer", { nom }, dit)),
      ...(etat.bureau
        ? [bouton("ouvrir", "Ouvrir une base…", () => void demander("choisir", {}, dit)),
           bouton("montrer", "Montrer le fichier de la base", async () => {
             try { await appeler("/api/bases/montrer", {}, {}); } catch (e) { dit.textContent = e.message; }
           })]
        : gesteAChamp("ouvrir", "Ouvrir une base…", "Chemin du fichier", "Ouvrir", dit,
          (chemin) => void demander("ouvrir", { chemin }, dit)))),
    dit);
  place.replaceChildren(element("details", { class: "choix-base" }, element("summary", {}, ...libelle), menu));
}

void poser();

// ─── une mise à jour de l'appli ──────────────────────────────────────────────
//
// L'appli prévient la page quand l'état change ; la page suivante le relit au chargement,
// parce qu'un téléchargement continue pendant qu'on passe d'un écran à l'autre.

const entete = document.querySelector("body.coque > header.bandeau");
let ligne = null;

function direLaMiseAJour(etat) {
  const dit = etat && bandeauDeMiseAJour(etat);
  if (!entete || !dit) { ligne?.remove(); ligne = null; return; }
  if (!ligne) {
    ligne = element("div", { class: "mise-a-jour" }, element("p", { role: "status" }), element("div", { class: "gestes" }));
    entete.prepend(ligne);
  }
  const [phrase, gestes] = ligne.children;
  // Le pourcentage bouge sans cesse : un lecteur d'écran ne doit pas le lire à chaque fois.
  phrase.setAttribute("aria-live", etat.etape === "telechargement" ? "off" : "polite");
  phrase.textContent = dit.phrase;
  if (ligne.dataset.etape === etat.etape) return;
  ligne.dataset.etape = etat.etape;
  gestes.replaceChildren(...dit.gestes.map(([geste, texte], i) => element("button", {
    type: "button", class: i === 0 && geste !== "nouveautes" ? "plein" : "lien", "data-geste": geste, texte,
    onclick: async () => {
      try { direLaMiseAJour((await appeler("/api/mise-a-jour", {}, { geste })).etat); }
      catch (e) { phrase.textContent = e.message; }
    },
  })));
}

window.addEventListener("ibid:mise-a-jour", (ev) => direLaMiseAJour(/** @type {CustomEvent} */ (ev).detail));
if (entete) appeler("/api/mise-a-jour").then(({ etat }) => { if (etat) direLaMiseAJour(etat); }, () => {});

// Un menu déplié se ferme comme on s'y attend : Échap, ou un clic ailleurs. En CAPTURE,
// et Échap s'arrête là : sans quoi il fermerait du même coup la fiche ou la sélection.
const MENUS = "details.choix-base[open], details.colonnes[open], details.menu-copie[open]";
document.addEventListener("click", (ev) => {
  for (const m of document.querySelectorAll(MENUS))
    if (!m.contains(/** @type {Node} */ (ev.target))) m.removeAttribute("open");
}, true);
/** Ce qui peut couper un menu : la fenêtre, et chaque zone qui défile autour de lui. */
function placeAutour(menu) {
  const place = { gauche: 0, droite: document.documentElement.clientWidth, bas: window.innerHeight };
  for (let z = menu.parentElement; z && z !== document.body; z = z.parentElement) {
    if (getComputedStyle(z).overflowX === "visible") continue;
    const r = z.getBoundingClientRect();
    place.gauche = Math.max(place.gauche, r.left);
    place.droite = Math.min(place.droite, r.left + z.clientLeft + z.clientWidth);
    place.bas = Math.min(place.bas, r.bottom);
  }
  return place;
}

// Le menu est accroché à son bouton, et le bouton change de place avec la largeur : passé à
// gauche de la liste, son menu s'ouvrait sous le volet. On le décale de ce qui dépasse, et
// celui de l'affichage prend la hauteur qui reste sous le bouton.
const MARGE = 8;
function placer(m) {
  const menu = /** @type {HTMLElement | null} */ (m.querySelector(".menu"));
  if (!menu) return;
  menu.style.translate = menu.style.maxHeight = "";
  const place = placeAutour(menu);
  // Un menu plus large que son volet ne se décale pas : il rétrécit.
  menu.style.maxWidth = `${Math.floor(place.droite - place.gauche - 2 * MARGE)}px`;
  const r = menu.getBoundingClientRect();
  // La gauche l'emporte si la place manque des deux côtés : c'est là que les lignes commencent.
  const decalage = Math.max(place.gauche + MARGE - r.left, Math.min(0, place.droite - MARGE - r.right));
  if (decalage) menu.style.translate = `${Math.round(decalage)}px`;
  if (m.matches(".colonnes")) menu.style.maxHeight = `${Math.max(224, Math.floor(place.bas - MARGE - r.top))}px`;
}
// Ouvert au bas de l'écran, il s'ouvrait dessous : on l'amène. (`toggle` ne remonte pas.)
document.addEventListener("toggle", (ev) => {
  const m = /** @type {Element} */ (ev.target);
  if (!m.matches(MENUS)) return;
  placer(m);
  m.querySelector(".menu")?.scrollIntoView({ block: "nearest" });
}, true);
window.addEventListener("resize", () => { for (const m of document.querySelectorAll(MENUS)) placer(m); });
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  const m = document.querySelector(MENUS);
  if (!m) return;
  ev.stopPropagation();
  m.removeAttribute("open");
  m.querySelector("summary")?.focus();
}, true);

// ─── la barre d'onglets du téléphone (spécification des écrans, §3.5) ────────────────
//
// Posée ici parce que ce fichier est déjà chargé par chaque écran : une barre écrite dans
// chaque page se serait désaccordée à la première page oubliée. Elle est toujours dans le
// document et la feuille de style ne la montre qu'à 640 px et moins — le même écran
// tourné ou agrandi n'a rien à recharger.
//
// Pas de menu burger : Bibliothèque, la saisie et Réviser sont des allers-retours
// constants et restent sous le pouce ; ce qui est rare va dans « Plus ».

const PLUS = [
  ["/tags.html", "Tags"],
  ["/base.html", "Réglages"],
];

/** Dessinées, jamais un glyphe (§16). Le nom reste écrit dessous. */
const ICONES = {
  bibliotheque: "M8 4c-1.6-1-3.6-1.2-6-1v9.5c2.4-.2 4.4 0 6 1 1.6-1 3.6-1.2 6-1V3c-2.4-.2-4.4 0-6 1zM8 4v9.5",
  travaux: "M4 2h5l3 3v9H4zM9 2v3h3M6 8.5h4M6 11h4",
  saisie: "M8 3v10M3 8h10",
  reviser: "M2.5 5.5h8.5v8H2.5zM5 5.5v-3h8.5v8H11",
  plus: "M3.2 8h.01M8 8h.01M12.8 8h.01",
};

/** Les trois façons d'ajouter, avec les icônes de `saisir.html`, dessinées sur 18. */
const FACONS = [
  ["ecrire", "Écrire", "M3 4h12a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 15 14H3a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 3 4zM4.5 7h.01M7.5 7h.01M10.5 7h.01M13.5 7h.01M6 11h6"],
  ["scanner", "Scanner", "M2 6V3.5A1.5 1.5 0 0 1 3.5 2H6M12 2h2.5A1.5 1.5 0 0 1 16 3.5V6M16 12v2.5a1.5 1.5 0 0 1-1.5 1.5H12M6 16H3.5A1.5 1.5 0 0 1 2 14.5V12M2 9h14"],
  ["importer", "Importer", "M9 2.5v8M5.8 7.5L9 10.7l3.2-3.2M2.5 11.5V15h13v-3.5"],
];

function icone(nom, trace = ICONES[nom], cote = 16) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const p = document.createElementNS(ns, "path");
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${cote} ${cote}`, width: "22", height: "22", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const [k, v] of Object.entries({ d: trace, fill: "none", stroke: "currentColor",
    "stroke-width": nom === "plus" ? "2.4" : "1.3", "stroke-linecap": "round", "stroke-linejoin": "round" })) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}

function onglet(href, libelle, nom, courant, classe = "onglet") {
  const a = element("a", { class: classe, href, "data-onglet": nom });
  if (nom === courant) a.setAttribute("aria-current", "page");
  a.append(icone(nom));
  if (libelle) a.append(element("span", { class: "libelle", texte: libelle }));
  return a;
}

/** Un bouton de la barre et la feuille qu'il ouvre au-dessus. Échap ou un appui ailleurs la ferme. */
function lierLaFeuille(bouton, feuille, avant = () => {}) {
  feuille.hidden = true;
  const ouvrir = (oui) => {
    if (oui) avant();
    feuille.hidden = !oui;
    bouton.setAttribute("aria-expanded", String(oui));
    if (oui) feuille.querySelector("a")?.focus();
  };
  bouton.addEventListener("click", () => ouvrir(feuille.hidden));
  document.addEventListener("click", (ev) => {
    const la = /** @type {Node} */ (ev.target);
    if (!feuille.hidden && !feuille.contains(la) && !bouton.contains(la)) ouvrir(false);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !feuille.hidden) { ouvrir(false); bouton.focus(); }
  });
  return ouvrir;
}

async function poserLesOnglets() {
  const courant = ongletDeLaPage(location.pathname);
  const ici = location.pathname.replace(/^\/+$/, "/");

  const reviser = onglet("/reviser.html", "Réviser", "reviser", courant);
  const pastille = element("span", { class: "dues", "aria-hidden": "true" });
  pastille.hidden = true;
  reviser.append(pastille);

  // Le « + » demande d'abord comment (Hugo, 26 décembre).
  const nouvelle = element("button", {
    type: "button", class: "onglet nouvelle", "data-onglet": "saisie", "aria-label": "Ajouter",
    "aria-expanded": "false", "aria-controls": "feuille-ajouter", "aria-haspopup": "menu",
  }, icone("saisie"));
  if (courant === "saisie") nouvelle.setAttribute("aria-current", "page");
  const facons = element("div", { class: "feuille facons", id: "feuille-ajouter", role: "menu", "aria-label": "Ajouter" },
    ...FACONS.map(([nom, libelle, trace]) => element("a",
      { href: nom === "ecrire" ? "/saisir.html" : `/saisir.html?mode=${nom}`, role: "menuitem", "data-facon": nom },
      icone(nom, trace, 18), element("span", { texte: libelle }))));
  const boutonDuMode = (nom) => document.querySelector(`.modes [data-mode="${nom}"]`);
  const ouvrirLesFacons = lierLaFeuille(nouvelle, facons, () => {
    for (const a of facons.children) {
      if (boutonDuMode(a.dataset.facon)?.getAttribute("aria-pressed") === "true") a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
  });
  // Déjà dans Ajouter : on change de mode sur place. Recharger viderait la saisie en cours.
  facons.addEventListener("click", (ev) => {
    const mode = boutonDuMode(/** @type {Element} */ (ev.target).closest("a")?.dataset.facon);
    if (!mode) return;
    ev.preventDefault();
    ouvrirLesFacons(false);
    mode.click();
    document.querySelector("main")?.scrollTo({ top: 0 });
  });

  const feuille = element("div", { class: "feuille", id: "feuille-plus", role: "menu", "aria-label": "Plus" },
    ...PLUS.map(([href, libelle]) => {
      const a = element("a", { href, role: "menuitem", texte: libelle });
      if (href === ici) a.setAttribute("aria-current", "page");
      return a;
    }));

  const plus = element("button", {
    type: "button", class: "onglet", "data-onglet": "plus",
    "aria-expanded": "false", "aria-controls": "feuille-plus", "aria-haspopup": "menu",
  }, icone("plus"), element("span", { class: "libelle", texte: "Plus" }));
  if (courant === "plus") plus.setAttribute("aria-current", "page");

  lierLaFeuille(plus, feuille);

  const barre = element("nav", { class: "onglets", "aria-label": "écrans, sur téléphone" },
    onglet("/", "Bibliothèque", "bibliotheque", courant), onglet("/travaux.html", "Chantiers", "travaux", courant),
    nouvelle, reviser, plus, facons, feuille);
  document.body.append(barre);
  document.body.classList.add("avec-onglets");

  // La pastille vient après : la barre ne doit pas attendre le compte pour exister, et un
  // service qui ne répond pas laisse Réviser sans pastille plutôt que sans onglet.
  const poser = (total) => {
    pastille.textContent = pastilleDesDues(total);
    pastille.hidden = !pastille.textContent;
    reviser.setAttribute("aria-label", libelleDeReviser(total));
  };
  // Réviser annonce chaque note : la pastille suit la séance au lieu de garder le compte
  // de l'ouverture de la page.
  document.addEventListener("ibid:dues", (e) => poser(e.detail));
  try {
    poser((await appeler("/api/memo/etat")).total);
  } catch { /* sans compte, sans pastille */ }
}

// « + Ajouter », déjà dans Ajouter : recharger la page viderait ce qu'on vient d'y écrire.
// Le geste remonte en haut du formulaire. Un clic qui ouvre un autre onglet passe.
document.addEventListener("click", (ev) => {
  const lien = /** @type {Element} */ (ev.target).closest?.('a[href="/saisir.html"][aria-current="page"]');
  if (!lien || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault();
  document.querySelector("main")?.scrollTo({ top: 0 });
});

void poserLesOnglets();
