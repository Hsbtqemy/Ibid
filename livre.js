// IHM-1 — le champ « livre » de la saisie (spécification des écrans, §6).
//
// Un champ de recherche qui ouvre, PAR-DESSUS le formulaire, une liste en trois groupes :
// les livres déjà dans Ibid, les notices de Zotero, puis « le nommer à la main ». Le
// premier groupe se filtre sur place ; le second demande à `/api/zotero/notices`, la
// seule route de la saisie qui attende Zotero — et qui répond toujours, même fermé.
//
// Rien ne s'écrit ici. Le choix part avec la citation : une notice de Zotero entre dans la
// base avec elle, dans la même transaction, et un nom donné à la main y devient une
// édition sans notice.

import { appeler } from "./appel.js";
import { tagCorrespond, phraseDuLivre, titreDuGroupeZotero, precisionDeLaNotice, phraseDesGroupesMuets } from "./vue.js";

const deLaBase = (e) => ({ genre: "base", edition: e.id, libelle: e.libelle, citations: e.citations,
  deZotero: e.deZotero, publication: e.publication });

const MONTRES = 6;
const ATTENTE = 280;

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (v === null || v === undefined) continue;
    if (k === "texte") e.textContent = v;
    else if (k === "classe") e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...enfants.filter(Boolean));
  return e;
}

/** Pose le comportement sur le champ `#livre` et sa liste `#livres`. Rend de quoi lire le
 *  choix, le vider, et reprendre la liste des livres de la base après un enregistrement. */
export function poserLeChampLivre({ editions: depart, quandChange = () => {} }) {
  const champ = document.getElementById("livre");
  const liste = document.getElementById("livres");
  const dit = document.getElementById("livre-dit");
  let editions = depart;
  /** @type {null | {genre: "base", edition: string, libelle: string, citations?: number, deZotero?: boolean, publication?: object}
   *              | {genre: "zotero", cle: string, bibliotheque: string, type: "users"|"groups", libelle: string}
   *              | {genre: "nomme", libelle: string}} */
  let choix = null;
  let zotero = { etat: "attente", requete: "" };
  let minuterie = null;
  let tour = 0;
  let active = -1;

  const options = () => [...liste.querySelectorAll("[role=option]")];

  function ouvrir(oui) {
    liste.hidden = !oui;
    champ.setAttribute("aria-expanded", String(oui));
    if (!oui) { active = -1; champ.removeAttribute("aria-activedescendant"); }
  }

  /** `enTapant` : la liste est ouverte, on cherche encore — l'avertissement « pas
   *  choisi » attendra que le champ soit quitté, il ne doit pas crier à chaque lettre. */
  function annoncer(enTapant = false) {
    dit.textContent = enTapant && !choix ? "" : phraseDuLivre(choix, champ.value);
    dit.classList.toggle("avertir", !enTapant && !choix && !!champ.value.trim());
  }

  function choisir(c) {
    choix = c;
    champ.value = c ? c.libelle : "";
    ouvrir(false);
    annoncer();
    quandChange();
  }

  function option(id, libelle, precision, quand) {
    const li = element("li", { role: "option", id, "aria-selected": "false", classe: "option-livre" },
      element("span", { classe: "libelle-livre", texte: libelle }),
      precision ? element("span", { classe: "precision-livre", texte: precision }) : null);
    // `mousedown` et non `click` : le clic arrive après la perte du focus, et la liste
    // se serait déjà refermée sous le doigt.
    li.addEventListener("mousedown", (ev) => { ev.preventDefault(); quand(); });
    li._choisir = quand;
    return li;
  }

  function groupe(titre, ...lignes) {
    return [element("li", { role: "presentation", classe: "groupe-livre", texte: titre }), ...lignes];
  }

  function dessiner() {
    const q = champ.value.trim();
    const dansIbid = editions.filter((e) => !q || tagCorrespond(e.libelle, q));
    const lignes = [];
    const vide = !editions.length ? "Déjà dans Ibid · aucun livre encore" : "Déjà dans Ibid · aucun livre ne correspond";
    lignes.push(...groupe(dansIbid.length ? "Déjà dans Ibid" : vide,
      ...dansIbid.slice(0, MONTRES).map((e, i) => option(`livre-b${i}`, e.libelle,
        e.citations ? `${e.citations} citation${e.citations > 1 ? "s" : ""}` : "aucune citation",
        () => choisir(deLaBase(e))))));
    if (dansIbid.length > MONTRES)
      lignes.push(element("li", { role: "presentation", classe: "reste-livre",
        texte: `et ${dansIbid.length - MONTRES} autres : préciser la recherche` }));

    if (q.length >= 2) {
      if (zotero.etat === "cherche" || zotero.requete !== q) {
        lignes.push(...groupe("Dans Zotero", element("li", { role: "presentation", classe: "reste-livre", texte: "on cherche…" })));
      } else if (zotero.etat !== "repond") {
        lignes.push(...groupe("Dans Zotero", element("li", { role: "presentation", classe: "reste-livre muet", texte: zotero.raison })));
      } else {
        // Une notice déjà rapatriée est un livre de la base : elle est plus haut.
        const autres = zotero.notices.filter((n) => !n.edition);
        lignes.push(...groupe(titreDuGroupeZotero(autres.length),
          ...autres.map((n, i) => option(`livre-z${i}`, n.libelle, precisionDeLaNotice(n),
            () => choisir({ genre: "zotero", cle: n.cle, bibliotheque: n.bibliotheque ?? zotero.bibliotheque,
              type: n.typeBibliotheque ?? "users", libelle: n.libelle })))));
        const muets = phraseDesGroupesMuets(zotero.groupesMuets);
        if (muets) lignes.push(element("li", { role: "presentation", classe: "reste-livre muet", texte: muets }));
      }
      lignes.push(...groupe("Pas dans Zotero",
        option("livre-m", `le nommer « ${q} » à la main…`, null, () => choisir({ genre: "nomme", libelle: q }))));
    }
    liste.replaceChildren(...lignes);
    active = -1;
    champ.removeAttribute("aria-activedescendant");
  }

  async function chercherDansZotero(q) {
    const moi = ++tour;
    zotero = { etat: "cherche", requete: q };
    dessiner();
    let r;
    try { r = await appeler("/api/zotero/notices", { q }); }
    catch (e) { r = { etat: "muet", raison: e.message }; }
    if (moi !== tour) return; // une frappe plus récente a pris la main
    zotero = { ...r, requete: q };
    if (!liste.hidden) dessiner();
  }

  function marquer(i) {
    const os = options();
    if (!os.length) return;
    active = (i + os.length) % os.length;
    os.forEach((o, j) => o.setAttribute("aria-selected", String(j === active)));
    champ.setAttribute("aria-activedescendant", os[active].id);
    os[active].scrollIntoView({ block: "nearest" });
  }

  champ.addEventListener("input", () => {
    if (choix && champ.value !== choix.libelle) { choix = null; quandChange(); }
    ouvrir(true);
    dessiner();
    annoncer(true);
    clearTimeout(minuterie);
    const q = champ.value.trim();
    if (q.length >= 2) minuterie = setTimeout(() => void chercherDansZotero(q), ATTENTE);
  });
  champ.addEventListener("focus", () => { ouvrir(true); dessiner(); });
  champ.addEventListener("blur", () => {
    ouvrir(false);
    // Le libellé exact d'un livre de la base vaut choix : l'avoir tapé en entier, c'est
    // l'avoir désigné.
    if (!choix && champ.value.trim()) {
      const e = editions.find((x) => x.libelle === champ.value.trim());
      if (e) { choisir(deLaBase(e)); return; }
    }
    annoncer();
  });
  champ.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (liste.hidden) { ouvrir(true); dessiner(); }
      marquer(active + (ev.key === "ArrowDown" ? 1 : -1));
    } else if (ev.key === "Enter" && !liste.hidden && active >= 0) {
      ev.preventDefault();
      options()[active]._choisir();
    } else if (ev.key === "Escape" && !liste.hidden) {
      ev.preventDefault();
      ouvrir(false);
    }
  });

  return {
    /** Ce que la demande de saisie porte pour le livre. */
    champs() {
      if (!choix) return {};
      if (choix.genre === "base") return { edition: choix.edition };
      if (choix.genre === "zotero")
        return { zotero: choix.cle, "zotero-bibliotheque": choix.bibliotheque, "zotero-type": choix.type ?? "users" };
      return { "livre-nomme": choix.libelle };
    },
    aUnLivre: () => !!choix,
    choisi: () => choix,
    /** Venue d'un lien (l'ouvrage absent d'un travail relu) : une notice Zotero est prise
     *  pour choisie ; un titre seul est posé dans le champ et cherché, à choisir soi-même. */
    poser(livre) {
      if (!livre) return;
      if (livre.genre === "zotero") { choisir(livre); return; }
      champ.value = livre.libelle;
      champ.dispatchEvent(new Event("input"));
      champ.focus();
    },
    /** Le livre de la dernière saisie, déjà dans la base. */
    reprendre(l) { choisir({ genre: "base", ...l }); },
    vider() { choisir(null); },
    /** Après un enregistrement : le livre neuf est maintenant dans la base, et « Continuer »
     *  doit le garder sous sa vraie forme — sans quoi la citation suivante rapatrierait la
     *  même notice, ou nommerait le même livre, une seconde fois. */
    recharger(nouvelles) {
      editions = nouvelles;
      if (choix && choix.genre !== "base") {
        const e = editions.find((x) => x.libelle === choix.libelle);
        if (e) choix = deLaBase(e);
      }
      annoncer();
    },
  };
}
