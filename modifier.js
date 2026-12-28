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
  libelleDuRole, provenanceLisible, formeChangee, livreChange, ecritureDuRepere, phraseDeZoteroCorrige, phraseDesMarquesPerdues,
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
let systemes = [];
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
        // Un original n'a pas de traducteur : le reclasser retire celui qu'il avait.
        traducteur: champ("traducteur").disabled ? (v.role === "original" ? v.traducteur : "") : champ("traducteur").value,
        formeOubliee: formesOubliees.has(v.version),
        livre: document.querySelector(`[data-livre-de="${v.version}"]`)?.value ?? v.source ?? "",
        page: page.value.trim() || null,
        emplacement: document.querySelector(`[data-emplacement="${v.version}"]`)?.value.trim() || null,
        aVerifier: champ("a-verifier").checked, fige: champ("fige").checked,
      };
    }),
    livres: [...document.querySelectorAll("[data-livre]")].map((b) => ({
      edition: b.dataset.livre,
      titre: b.querySelector('[data-livre-champ="titre"]').value,
      auteurs: b.querySelector('[data-livre-champ="auteurs"]').value,
      publication: Object.fromEntries([...b.querySelectorAll("[data-info]")].map((i) => [i.dataset.info, i.value])),
    })),
    adresses: lesReperes(),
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

/** Une page ou une langue corrigée ici : ce que Zotero donne, et le moyen d'y revenir. */
function deZoteroCorrige(v) {
  return element("p", { classe: "discret" }, phraseDeZoteroCorrige(v.zotero), " ",
    element("button", { type: "button", classe: "lien", texte: "reprendre celle de Zotero", onclick: () => {
      if (v.zotero.langue !== undefined) document.querySelector(`[data-version="${v.version}"] [data-champ="langue"]`).value = v.zotero.langue;
      if (v.zotero.page !== undefined) document.querySelector(`[data-page="${v.version}"]`).value = v.zotero.page ?? "";
      majDecompte();
    } }));
}

/** Le lieu cité, et celui de la liseuse quand une page est citée à sa place. */
function annoncesDuLieu(v) {
  const lecture = v.lecture?.annonce ?? null;
  return v.page ? { annonce: `p. ${v.page}`, lecture } : { annonce: lecture, lecture: null };
}

function sectionDeVersion(v, ouverte) {
  const { gauche, droite } = enteteDeVersion({ ...v, ...annoncesDuLieu(v) });
  const origine = element("textarea", { classe: "texte-saisi", "data-champ": "texte", lang: v.langue, dir: v.sens,
    spellcheck: "false", "aria-label": `texte, ${gauche}` });
  const cadreDuTexte = element("div", {}, origine);
  const zone = poserLEditeur(origine);
  zone.poser(v.texte, v.marques);
  const langue = element("input", { "data-champ": "langue", size: "6", value: v.langue, "aria-label": "langue" });
  const role = element("select", { "data-champ": "role", "aria-label": "rôle" },
    ...roles.map((r) => new Option(libelleDuRole(r), r, false, r === v.role)));
  const traducteur = element("input", { "data-champ": "traducteur", size: "18", value: v.traducteur, placeholder: "Nom, Prénom" });
  const accorder = () => { traducteur.disabled = role.value === "original";
    traducteur.title = traducteur.disabled ? "un original n'a pas de traducteur" : ""; };
  role.addEventListener("change", accorder);
  accorder();
  const aVerifier = element("input", { type: "checkbox", "data-champ": "a-verifier", checked: v.aVerifier ? true : null });
  const fige = element("input", { type: "checkbox", "data-champ": "fige", checked: v.fige ? true : null });
  const cartes = phraseDesCartes(v.cartes);
  return element("details", { classe: "cadre version-a-modifier", "data-version": v.version, open: ouverte ? true : null },
    element("summary", {}, element("span", { texte: gauche }), element("span", { classe: "discret", texte: ` · ${droite}` })),
    cadreDuTexte,
    v.marquesPerdues.length ? formePerdue(v) : null,
    encadreImporte(v, zone),
    v.zotero ? deZoteroCorrige(v) : null,
    cartes ? element("div", { classe: "defauts", role: "status", texte: cartes }) : null,
    element("div", { classe: "outils" },
      element("label", {}, "langue ", langue),
      element("label", {}, "rôle ", role),
      element("label", {}, "traducteur ", traducteur),
      element("label", {}, aVerifier, " à vérifier"),
      v.lectureNonRelue ? element("span", { classe: "discret", texte: "une lecture de machine non relue la garde à vérifier" }) : null,
      element("label", { title: "le profil ne la retouchera pas à la copie" }, fige, " garder la typographie telle quelle")));
}

// ─── la référence ──────────────────────────────────────────────────────────

/** Un repère : son système, ses rangs, et comment il s'écrit. */
function ligneDeRepere(a = { systeme: "", de: "", a: "", libelle: "", preferee: false }) {
  const systeme = element("select", { "data-repere-champ": "systeme" }, new Option("—", ""),
    ...systemes.map((s) => new Option(s.libelle, s.id, false, s.id === a.systeme)));
  const champ = (nom, valeur, aide) => element("input", { "data-repere-champ": nom, value: valeur, placeholder: aide });
  const de = champ("de", a.de, "514 a"), fin = champ("a", a.a, "517 a"), libelle = champ("libelle", a.libelle, "Rép. 514a");
  // L'écriture suit les rangs tant qu'elle les contient ; le noyau ne la devine pas.
  for (const rangs of [de, fin]) {
    let avant = rangs.value;
    rangs.addEventListener("change", () => { libelle.value = ecritureDuRepere(libelle.value, avant, rangs.value); avant = rangs.value; });
  }
  const cote = () => { const opaque = systemes.find((s) => s.id === systeme.value)?.forme === "opaque";
    for (const x of [de, fin]) { x.disabled = opaque; if (opaque) x.value = ""; } };
  systeme.addEventListener("change", cote);
  cote();
  const montre = element("input", { type: "radio", name: "repere-montre", checked: a.preferee ? true : null });
  const boite = element("div", { classe: "grille-champs repere", "data-repere": a.id ?? "" },
    element("label", { classe: "large" }, "système ", systeme),
    element("label", {}, "de ", de), element("label", {}, "à ", fin), element("label", {}, "s'écrit ", libelle),
    element("div", { classe: "large outils" },
      element("label", { classe: "repere-montre" }, montre, " celui qu'on affiche"),
      element("button", { type: "button", classe: "lien", texte: "retirer ce repère",
        onclick: () => { boite.remove(); accorderLesReperes(); majDecompte(); } })));
  return boite;
}

/** Un seul repère s'affiche forcément : le choix ne se montre qu'à partir de deux. */
function accorderLesReperes() {
  const boites = [...$("reperes").querySelectorAll("[data-repere]")];
  if (boites.length && !boites.some((b) => b.querySelector("[name=repere-montre]").checked))
    boites[0].querySelector("[name=repere-montre]").checked = true;
  for (const b of boites) b.querySelector(".repere-montre").hidden = boites.length < 2;
}

/** Les repères à l'écran. Une ligne ajoutée et laissée vide n'en est pas un. */
const lesReperes = () => [...$("reperes").querySelectorAll("[data-repere]")].map((b) => {
  const v = (n) => b.querySelector(`[data-repere-champ="${n}"]`).value;
  return { ...(b.dataset.repere ? { id: b.dataset.repere } : {}), systeme: v("systeme"), de: v("de"), a: v("a"),
           libelle: v("libelle"), preferee: b.querySelector("[name=repere-montre]").checked };
}).filter((a) => a.id || a.systeme || a.de.trim() || a.a.trim() || a.libelle.trim());

$("ajouter-repere").addEventListener("click", () => {
  const b = ligneDeRepere();
  $("reperes").append(b);
  accorderLesReperes();
  b.querySelector("select").focus();
});

const INFOS = [["editeur", "éditeur"], ["lieu", "lieu"], ["date", "date"], ["collection", "collection"],
  ["volume", "volume"], ["mention", "édition"], ["isbn", "ISBN"]];

function dessinerLeLieu(c) {
  const ligne = (dt, dd) => [element("dt", { texte: dt }), element("dd", { texte: dd })];
  $("ou").replaceChildren(
    ...ligne("œuvre", c.oeuvre ?? "non identifiée"),
    ...ligne(c.auteurs.length > 1 ? "auteurs" : "auteur", c.auteurs.join(", ") || "—"));
  $("reperes").replaceChildren(...c.adresses.map(ligneDeRepere));
  accorderLesReperes();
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
    element("span", { classe: "page-du-livre discret" }, "p. ", element("input", { size: "7", "data-page": v.version, value: v.page ?? "",
      "aria-label": `page, ${nomDeLangue(v.langue)}` })),
    v.emplacement !== null ? element("span", { classe: "page-du-livre discret" }, "empl. ",
      element("input", { size: "11", "data-emplacement": v.version, value: v.emplacement,
        "aria-label": `emplacement Kindle, ${nomDeLangue(v.langue)}` })) : null,
    v.lecture && v.emplacement === null ? element("span", { classe: "discret", texte: v.lecture.annonce }) : null)),
    // Où va chacun des deux, là où on les remplit.
    ...(c.versions.some((v) => v.lecture) ? [element("p", { classe: "discret",
      texte: "Avec une page, c'est elle que la référence cite ; l'emplacement de la liseuse reste dans la fiche." })] : []));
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
  // Une base peut porter des repères sans qu'aucun soit celui qu'on affiche : l'écran prend le
  // premier, et ce n'est pas un changement.
  const montre = Math.max(c.adresses.findIndex((a) => a.preferee), 0);
  c.adresses = c.adresses.map((a, i) => ({ ...a, preferee: i === montre }));
  c.versions = c.versions.map((v) => ({ ...v, emplacement: v.lecture?.type === "kindle_location" ? v.lecture.valeur : null }));
  charge = { ...c, dossiers: c.dossiers.map((d) => d.id), dossiersDetail: c.dossiers };
  const base = c.versions.find((v) => v.base) ?? c.versions[0];
  const { titre: livre, place } = provenanceLisible({ ...c, source: base?.source,
    adresse: c.adresses.find((a) => a.preferee)?.libelle ?? c.adresses[0]?.libelle ?? null,
    annonce: base ? annoncesDuLieu(base).annonce : null });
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
          ...(v.traducteur.trim() !== v0.traducteur ? { traducteur: v.traducteur } : {}),
          ...(v.livre.trim() && v.livre.trim() !== (v0.source ?? "") ? { livre: v.livre.trim() } : {}),
          page: v.page ?? "",
          ...(v.emplacement !== v0.emplacement ? { emplacement: v.emplacement ?? "" } : {}),
        };
      }),
      // Seulement ceux qu'on a touchés : un livre renvoyé tel quel n'a rien à redire.
      livres: etat.livres.filter((l) => livreChange(charge.livres.find((x) => x.edition === l.edition), l)),
      ...(dits.includes("le repère dans l'œuvre") ? { adresses: etat.adresses.map(({ de, a, ...r }) => ({ ...r, composantes: de, "jusqu-a": a })) } : {}),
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
    systemes = quoi.systemes;
    $("livres-connus").replaceChildren(...quoi.editions.map((e) => new Option(e.libelle)));
    $("tags-connus").replaceChildren(...concepts.map((c) => new Option(c.label)));
    dossiersConnus = arbre.dossiers;
    await charger();
  } catch (e) { dire("alerte", e.message); }
})();
