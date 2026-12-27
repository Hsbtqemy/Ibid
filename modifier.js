// IHM-1 — modifier une citation (spécification des écrans, §13).
//
// L'écran ne décide de rien. Ce qu'une correction toucherait — ce que Zotero avait donné,
// les cartes dont le masque deviendrait faux — arrive du noyau AVANT qu'on corrige ; le
// décompte de la barre du bas compare l'état chargé à l'état courant, et c'est `vue.js`
// qui le formule ; l'enregistrement est UNE requête, donc une transaction.
//
// Corriger ne change que la version qu'on corrige : chaque version a sa section, son
// texte, sa langue, ses marques — et sa page, dans « Référence » (invariant 3).

import {
  SEPARATEUR, enteteDeVersion, nomDeLangue, nomDOrigine, difference, phraseDesCartes,
  changementsDeLaModif, phraseDesChangements, phraseDeLaSuppressionEnLot, ligneDUsage,
  libelleDuRole, provenanceLisible, formeChangee, livreChange, phraseDesMarquesPerdues,
} from "./vue.js";
import { appeler, demande } from "./appel.js";
import { poserLEditeur } from "./editeur.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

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

/** Une icône dessinée, jamais un glyphe (§16). */
function croix() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", "M4 4l8 8M12 4l-8 8");
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.5");
  p.setAttribute("stroke-linecap", "round");
  svg.append(p);
  return svg;
}

const version = demande("version");
// D'où l'on vient : la Bibliothèque retient son lieu pour la session, le lien n'a qu'à
// le nommer.
const depuis = demande("depuis");
if (depuis) $("retour").textContent = `‹ ${depuis}`;

let roles = [];
let dossiersConnus = [];
/** L'état tel que le noyau l'a rendu : la référence du décompte. */
let charge = null;
/** Les tags et les dossiers tels qu'ils sont à l'écran. */
let tags = [];
let dossiers = new Set();
/** Les versions dont on accepte d'oublier la mise en forme perdue. */
let formesOubliees = new Set();

// ─── ce qui est à l'écran ─────────────────────────────────────────────────────

/** L'état courant, lu dans les champs. Même forme que `charge`. */
function courant() {
  return {
    versions: charge.versions.map((v) => {
      const s = document.querySelector(`[data-version="${v.version}"]`);
      const champ = (n) => s.querySelector(`[data-champ="${n}"]`);
      const page = document.querySelector(`[data-page="${v.version}"]`);
      return {
        version: v.version,
        texte: champ("texte").value, marques: champ("texte").marques, langue: champ("langue").value.trim(), role: champ("role").value,
        formeOubliee: formesOubliees.has(v.version),
        livre: document.querySelector(`[data-livre-de="${v.version}"]`)?.value ?? v.source ?? "",
        page: page && !page.disabled ? page.value.trim() || null : v.page,
        aVerifier: champ("a-verifier").checked, fige: champ("fige").checked,
      };
    }),
    livres: [...document.querySelectorAll("[data-livre]")].map((b) => ({
      edition: b.dataset.livre,
      titre: b.querySelector('[data-livre-champ="titre"]').value,
      auteurs: b.querySelector('[data-livre-champ="auteurs"]').value,
      publication: Object.fromEntries([...b.querySelectorAll("[data-info]")].map((i) => [i.dataset.info, i.value])),
    })),
    tags, dossiers: [...dossiers], note: $("note").value.trim() || null,
  };
}

function majDecompte() {
  const dits = changementsDeLaModif(charge, courant());
  $("decompte").textContent = phraseDesChangements(dits);
  $("enregistrer").disabled = dits.length === 0;
  $("av-ajouter").disabled = dits.length > 0;
  $("av-ajouter").title = dits.length ? "enregistrer d'abord les changements en cours" : "";
}

// ─── une section par version ──────────────────────────────────────────────────

/** Ce que Zotero ou la liseuse avait donné, face au texte d'aujourd'hui. */
function encadreImporte(v, zone) {
  if (!v.importe) return null;
  const diff = element("p", { classe: "citation difference", lang: v.langue, dir: v.sens });
  const dessiner = () => diff.replaceChildren(...difference(v.importe.texte, zone.value).map((s) =>
    s.genre === "meme" ? document.createTextNode(s.texte)
      : element(s.genre === "retire" ? "del" : "ins", { texte: s.texte })));
  dessiner();
  zone.addEventListener("input", dessiner);
  const qui = v.importe.de === "zotero" ? "Zotero" : "liseuse";
  return element("div", { classe: "importe" },
    element("p", { classe: "sous-titre", texte: `texte d'origine · ${qui}` }),
    diff,
    element("p", { classe: "discret" },
      element("button", { type: "button", classe: "lien", texte: "revenir à ce texte",
        onclick: () => { zone.poser(v.importe.texte, v.importe.marques); zone.dispatchEvent(new Event("input", { bubbles: true })); } }),
      ` · votre correction est gardée si ${v.importe.de === "zotero" ? "Zotero est réimporté" : "la liseuse est réimportée"}`));
}

/** La mise en forme que le texte a laissée derrière lui, en changeant hors de cet écran. */
function formePerdue(v) {
  const boite = element("div", { classe: "defauts", role: "status" },
    element("span", { texte: phraseDesMarquesPerdues(v.marquesPerdues) }),
    element("button", { type: "button", classe: "lien", texte: "ne plus le dire",
      onclick: () => { formesOubliees.add(v.version); boite.remove(); majDecompte(); } }));
  return boite;
}

function sectionDeVersion(v, ouverte) {
  const { gauche, droite } = enteteDeVersion({ ...v, annonce: v.page ? `p. ${v.page}` : null });
  const origine = element("textarea", { classe: "texte-saisi", "data-champ": "texte", lang: v.langue, dir: v.sens,
    spellcheck: "false", "aria-label": `texte, ${gauche}` });
  const cadreDuTexte = element("div", {}, origine);
  const zone = poserLEditeur(origine);
  zone.poser(v.texte, v.marques);
  const langue = element("input", { "data-champ": "langue", size: "6", value: v.langue, "aria-label": "langue" });
  const role = element("select", { "data-champ": "role", "aria-label": "rôle" },
    ...roles.map((r) => new Option(libelleDuRole(r), r, false, r === v.role)));
  const aVerifier = element("input", { type: "checkbox", "data-champ": "a-verifier", checked: v.aVerifier ? true : null });
  const fige = element("input", { type: "checkbox", "data-champ": "fige", checked: v.fige ? true : null });
  const cartes = phraseDesCartes(v.cartes);
  return element("details", { classe: "cadre version-a-modifier", "data-version": v.version, open: ouverte ? true : null },
    element("summary", {}, element("span", { texte: gauche }), element("span", { classe: "discret", texte: ` · ${droite}` })),
    cadreDuTexte,
    v.marquesPerdues.length ? formePerdue(v) : null,
    encadreImporte(v, zone),
    cartes ? element("div", { classe: "defauts", role: "status", texte: cartes }) : null,
    element("div", { classe: "outils" },
      element("label", {}, "langue ", langue),
      element("label", {}, "rôle ", role),
      element("label", {}, aVerifier, " à vérifier"),
      v.lectureNonRelue ? element("span", { classe: "discret", texte: "une lecture de machine non relue la garde à vérifier" }) : null,
      element("label", { title: "le profil ne la retouchera pas à la copie" }, fige, " garder la typographie telle quelle")));
}

// ─── la référence ──────────────────────────────────────────────────────────

const INFOS = [["editeur", "éditeur"], ["lieu", "lieu"], ["date", "date"], ["collection", "collection"],
  ["volume", "volume"], ["mention", "édition"], ["isbn", "ISBN"]];

function dessinerLeLieu(c) {
  const ligne = (dt, dd) => [element("dt", { texte: dt }), element("dd", { texte: dd })];
  $("ou").replaceChildren(
    ...ligne("œuvre", c.oeuvre ?? "non identifiée"),
    ...ligne(c.auteurs.length > 1 ? "auteurs" : "auteur", c.auteurs.join(", ") || "—"),
    ...ligne("endroit", c.adresses.map((a) => a.libelle).join(" ; ") || "aucun"));
  // Ce qu'on sait du livre vaut pour toutes ses citations. Celui de Zotero s'y corrige.
  $("livres").replaceChildren(...c.livres.map((l) => l.deZotero
    ? element("p", { classe: "discret", texte: `${l.libelle} · notice Zotero : son titre et son auteur se corrigent dans Zotero` })
    : element("div", { "data-livre": l.edition },
      element("p", { classe: "sous-titre", texte: "le livre" }),
      l.citations > 1 ? element("p", { classe: "discret", texte: `ce qu'on corrige ici vaut pour ses ${l.citations} citations` }) : null,
      element("div", { classe: "grille-champs" },
        element("label", { classe: "large" }, "titre ", element("input", { "data-livre-champ": "titre", value: l.libelle })),
        element("label", { classe: "large" }, "auteur ", element("input", { "data-livre-champ": "auteurs", value: l.auteurs,
          placeholder: "Nom, Prénom ; Nom, Prénom" })),
        ...INFOS.map(([champ, libelle]) =>
        element("label", {}, `${libelle} `, element("input", { "data-info": champ, value: l.publication[champ] ?? "" })))))));
  // La page est celle de CHAQUE livre : une ligne par version (invariant 3).
  $("pages").replaceChildren(...c.versions.map((v) => element("label", { classe: "page-de-version" },
    element("span", { texte: nomDeLangue(v.langue) }),
    element("input", { classe: "livre-de-version", "data-livre-de": v.version, list: "livres-connus", value: v.source ?? "",
      placeholder: "sans livre", disabled: v.livreModifiable ? null : true,
      title: v.livreModifiable ? "un livre d'ibid, ou un nouveau titre" : "le livre d'une annotation est celui de Zotero",
      "aria-label": `livre, ${nomDeLangue(v.langue)}` }),
    element("span", { classe: "discret", texte: "p." }),
    element("input", { size: "7", "data-page": v.version, value: v.page ?? "",
      disabled: v.pageModifiable ? null : true,
      title: v.pageModifiable ? null : "ce lieu n'est pas une page (position EPUB, emplacement Kindle)",
      "aria-label": `page, ${nomDeLangue(v.langue)}` }))));
}

// ─── classer ──────────────────────────────────────────────────────────────────

function pastille(libelle, retirer) {
  return element("span", { classe: "pastille" }, libelle,
    element("button", { type: "button", classe: "icone", "aria-label": `retirer ${libelle}`, onclick: retirer }, croix()));
}

function dessinerLesTags() {
  $("tags-poses").replaceChildren(...tags.map((t, i) => pastille(t.label, () => { tags.splice(i, 1); dessinerLesTags(); majDecompte(); })));
}
function poserLeTag() {
  const l = $("tag").value.trim();
  $("tag").value = "";
  if (l && !tags.some((t) => t.label === l)) tags.push({ label: l });
  dessinerLesTags();
  majDecompte();
}
$("tag").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" || ev.key === ",") { ev.preventDefault(); poserLeTag(); }
});
$("tag").addEventListener("change", poserLeTag);

function dessinerLesDossiers() {
  const chemin = (id) => dossiersConnus.find((d) => d.id === id)?.chemin.join(SEPARATEUR)
    ?? charge.dossiersDetail.find((d) => d.id === id)?.chemin.join(SEPARATEUR) ?? id;
  $("dossiers-poses").replaceChildren(...[...dossiers].map((id) =>
    pastille(chemin(id), () => { dossiers.delete(id); dessinerLesDossiers(); majDecompte(); })));
  const s = $("dossier");
  s.replaceChildren(new Option(dossiersConnus.length ? "+ un dossier" : "aucun dossier encore", ""));
  for (const d of dossiersConnus) if (!dossiers.has(d.id)) s.append(new Option(d.chemin.join(SEPARATEUR), d.id));
}
$("dossier").addEventListener("change", () => {
  if ($("dossier").value) dossiers.add($("dossier").value);
  dessinerLesDossiers();
  majDecompte();
});

// ─── charger ──────────────────────────────────────────────────────────────────

async function charger(ouverte = version) {
  const c = await appeler("/api/modifier", { version });
  // La référence du décompte, dans la forme que `changementsDeLaModif` compare.
  formesOubliees = new Set();
  charge = { ...c, dossiers: c.dossiers.map((d) => d.id), dossiersDetail: c.dossiers };
  const base = c.versions.find((v) => v.base) ?? c.versions[0];
  const { titre: livre, place } = provenanceLisible({ ...c, source: base?.source,
    adresse: c.adresses.find((a) => a.preferee)?.libelle ?? c.adresses[0]?.libelle ?? null,
    annonce: base?.page ? `p. ${base.page}` : null });
  const titre = [livre, place].filter(Boolean).join(", ") || null;
  $("titre").textContent = titre ?? "une citation sans livre ni page";
  $("titre").className = titre ? "loc" : "loc absent";
  document.title = `ibid — Modifier ${titre ?? "une citation"}`;
  $("provenance").textContent = nomDOrigine(c.origine);
  $("versions").replaceChildren(...c.versions.map((v) => sectionDeVersion(v, v.version === ouverte)));
  dessinerLeLieu(c);
  tags = c.tags.map((t) => ({ id: t.id, label: t.label }));
  dossiers = new Set(charge.dossiers);
  dessinerLesTags();
  dessinerLesDossiers();
  $("usages").replaceChildren(...(c.usages.length ? c.usages.map((u) => element("li", { texte: ligneDUsage(u) }))
    : [element("li", { classe: "discret", texte: "citée dans aucun chantier" })]));
  $("note").value = c.note ?? "";
  majDecompte();
}

$("modifier").addEventListener("input", majDecompte);
$("modifier").addEventListener("change", majDecompte);

// ─── enregistrer ──────────────────────────────────────────────────────────────

$("modifier").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const etat = courant();
  const dits = changementsDeLaModif(charge, etat);
  if (!dits.length) return;
  const avant = new Set(charge.tags.map((t) => t.id));
  const apres = new Set(etat.tags.filter((t) => t.id).map((t) => t.id));
  const dAvant = new Set(charge.dossiers);
  dire("alerte", null);
  $("enregistrer").disabled = true;
  try {
    await appeler("/api/modifier", {}, {
      version,
      versions: etat.versions.map((v) => {
        const v0 = charge.versions.find((x) => x.version === v.version);
        return {
          version: v.version, texte: v.texte, langue: v.langue,
          // Seulement si elle a bougé : l'envoyer toujours effacerait en silence ce qui
          // reste à refaire, à la première page corrigée.
          ...(v.texte.trim() !== v0.texte || formeChangee(v0, v) ? { marques: v.marques } : {}),
          role: v.role,
          "a-verifier": v.aVerifier, fige: v.fige,
          ...(v.livre.trim() && v.livre.trim() !== (v0.source ?? "") ? { livre: v.livre.trim() } : {}),
          ...(v0.pageModifiable ? { page: v.page ?? "" } : {}),
        };
      }),
      // Seulement ceux qu'on a touchés : un livre renvoyé tel quel n'a rien à redire.
      livres: etat.livres.filter((l) => livreChange(charge.livres.find((x) => x.edition === l.edition), l)),
      "tags-ajoutes": etat.tags.filter((t) => !t.id || !avant.has(t.id)).map((t) => t.label),
      "tags-retires": [...avant].filter((id) => !apres.has(id)),
      "dossiers-ajoutes": etat.dossiers.filter((d) => !dAvant.has(d)),
      "dossiers-retires": [...dAvant].filter((d) => !dossiers.has(d)),
      note: etat.note,
    });
    const ouverte = document.querySelector("details.version-a-modifier[open]")?.dataset.version ?? version;
    await charger(ouverte);
    $("fait").textContent = `Enregistré — ${phraseDesChangements(dits)}.`;
  } catch (e) {
    dire("alerte", e.message);
    majDecompte();
  }
});

poserLEditeur($("av-texte"));

// ─── + autre version ──────────────────────────────────────────────────────────

$("av-ajouter").addEventListener("click", async () => {
  const marques = $("av-texte").marques;
  const champs = { texte: $("av-texte").value, langue: $("av-langue").value, page: $("av-page").value, traducteur: $("av-traducteur").value };
  try {
    await appeler("/api/versionner", {}, {
      version, ...Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, k === "texte" ? v : v.trim()]).filter(([, v]) => v)),
      marques,
    });
    for (const id of ["av-texte", "av-langue", "av-page", "av-traducteur"]) $(id).value = "";
    $("autre-version").open = false;
    await charger();
    $("fait").textContent = "Version ajoutée.";
  } catch (e) { dire("alerte", e.message); }
});

// ─── supprimer ────────────────────────────────────────────────────────────────

// Deux clics : le premier ANNONCE ce qui partirait — et si la citation est employée dans
// un travail, rien ne partira —, le second confirme, l'annonce sous les yeux.
let annoncee = false;
$("supprimer").addEventListener("click", async () => {
  try {
    const r = await appeler("/api/lot/supprimer", {}, { versions: [version], ...(annoncee ? { ecrire: true } : {}) });
    $("suppression-dit").textContent = phraseDeLaSuppressionEnLot(r);
    if (r.ecrit) { setTimeout(() => { location.href = $("retour").getAttribute("href"); }, 900); return; }
    if (r.bloquees) { $("supprimer").disabled = true; return; }
    annoncee = true;
    $("supprimer").textContent = "confirmer la suppression";
  } catch (e) { dire("alerte", e.message); }
});

// ─── mise en marche ───────────────────────────────────────────────────────────

(async () => {
  try {
    const [quoi, concepts, arbre] = await Promise.all([appeler("/api/saisie"), appeler("/api/concepts"), appeler("/api/dossiers")]);
    roles = quoi.roles;
    $("livres-connus").replaceChildren(...quoi.editions.map((e) => new Option(e.libelle)));
    $("tags-connus").replaceChildren(...concepts.map((c) => new Option(c.label)));
    dossiersConnus = arbre.dossiers;
    await charger();
  } catch (e) { dire("alerte", e.message); }
})();
