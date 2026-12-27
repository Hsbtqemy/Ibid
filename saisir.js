// IHM-1 / MOD-1 — saisir une citation depuis l'écran (spécification des écrans, §6).
//
// L'écran ne décide de rien, et la phrase est à prendre au pied de la lettre : la lecture
// des rangs, le libellé qu'on déduit, le refus d'une adresse à moitié donnée, la clé de
// tri, la clé de repli, la jonction des lignes — tout vient du noyau, par les mêmes
// fonctions que les commandes.
//
// Ce qui se décide en saisissant — la traduction tout de suite, les tags, les dossiers,
// le travail, la note, « à vérifier » — part dans la MÊME demande que le texte, et le
// noyau écrit tout ou rien : une citation n'entre pas à moitié classée.
//
// L'APERÇU « copiée pour citer » passe par la même route, avec `apercu` : le noyau écrit,
// rend, puis annule. Il montre donc exactement ce que l'enregistrement donnerait.
//
// Le reçu ne dit pas « enregistré » : il relit ce que la base a écrit, clé de tri
// comprise — la seule chose qui distingue une adresse qui s'ordonnera comme on l'espère
// d'une qui s'ordonnera après tout le reste.

import {
  lignesDuRecu, phraseDeLaTrouvabilite, compteDuTexte, SEPARATEUR,
  phraseDesDefauts, ligneDuDoublon, livreDeLAdresse, libelleDuRole, libelleDuProfil,
} from "./vue.js";
import { appeler, demande } from "./appel.js";
import { poserLeChampLivre } from "./livre.js";
import { panneauApprendre } from "./apprendre.js";
import { poserLEditeur } from "./editeur.js";
import { poserLeScan } from "./scanner.js";
import { poserLeTexte, poserLExtrait } from "./marques.js";

const $ = (id) => document.getElementById(id);

// Le texte et sa traduction prennent la barre de mise en forme, avant tout le reste.
for (const id of ["texte", "trad-texte"]) poserLEditeur($(id));

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

function options(select, liste, vide) {
  select.replaceChildren(new Option(vide, ""));
  for (const x of liste) select.append(new Option(x.libelle, x.id));
}

function datalist(id, valeurs) {
  $(id).replaceChildren(...valeurs.map((v) => new Option(v)));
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

// ─── ce qu'on sait de la base ─────────────────────────────────────────────────

let dossiersConnus = [];
/** @type {ReturnType<typeof poserLeChampLivre> | null} */
let livre = null;

async function garnir() {
  const [etat, quoi, oeuvres, auteurs, traducteurs, concepts, cols, arbre] = await Promise.all([
    appeler("/api/etat"), appeler("/api/saisie"), appeler("/api/oeuvres"), appeler("/api/auteurs"),
    appeler("/api/traducteurs"), appeler("/api/concepts"), appeler("/api/collections"), appeler("/api/dossiers"),
  ]);
  options($("systeme"), quoi.systemes, "aucun");
  // Le livre : ceux que la base tient déjà, les notices de Zotero quand il répond, ou un
  // nom donné à la main (voir `livre.js`).
  livre = poserLeChampLivre({ editions: quoi.editions, quandChange: () => { suivreLeLivre(); planifierLApercu(); } });
  livre.poser(livreDeLAdresse(location.search));
  $("livre").placeholder = quoi.editions.length ? "titre, auteur ou année" : "titre du livre";
  options($("trad-edition"), quoi.editions, "le même livre, ou sans livre");
  $("role").replaceChildren(...quoi.roles.map((r) => new Option(libelleDuRole(r), r)));
  $("role").value = "original";
  suivreLeRole();
  const connus = (c) => [...new Set(quoi.editions.map((e) => e.publication[c]).filter(Boolean))].sort();
  datalist("editeurs-connus", connus("editeur"));
  datalist("lieux-connus", connus("lieu"));
  datalist("oeuvres-connues", oeuvres.map((o) => o.titre));
  // Rangés « Nom, Prénom » : choisir une proposition remplit les deux champs.
  datalist("auteurs-connus", auteurs.map((a) => a.tri));
  datalist("traducteurs-connus", traducteurs.map((t) => t.tri));
  datalist("tags-connus", concepts.map((c) => c.label));
  // Le chemin entier : deux thèses ont chacune leur « Chapitre I ».
  datalist("travaux-connus", cols.map((c) => (c.chemin ?? [c.label]).join(" › ")));
  dossiersConnus = arbre.dossiers;
  // Le dossier où l'on se trouvait est prérempli : on vient de la Bibliothèque, ouverte
  // sur lui, et la citation qu'on ajoute est pour lui.
  const venu = demande("dossier");
  if (venu && dossiersConnus.some((d) => d.id === venu)) dossiers.add(venu);
  dessinerLesDossiers();
  for (const p of etat.profils) $("profil").append(new Option(libelleDuProfil(p), p));
  $("profil").value = etat.profils.includes("francais") ? "francais" : etat.profils[0] ?? "";
}

// ─── le texte ─────────────────────────────────────────────────────────────────

const compter = () => {
  $("compteur").textContent = compteDuTexte($("texte").value);
  $("joindre").hidden = !$("texte").value.trim().includes("\n");
};
$("texte").addEventListener("input", compter);

// La règle de jonction vit dans le noyau : le tiret de fin de ligne se garde, le blanc de
// paragraphe sépare. Ici, on demande et on remplace — c'est un geste qu'on fait AVANT
// d'enregistrer, et le texte enregistré reste celui qu'on voit (invariant 1).
$("joindre").addEventListener("click", async () => {
  try {
    const { prose, marques } = await appeler("/api/ocr/joindre", {}, { texte: $("texte").value, marques: $("texte").marques });
    $("texte").poser(prose, marques);
    compter();
    planifierLApercu();
    planifierLesPropositions();
  } catch (e) { dire("alerte", e.message); }
});

// ─── la page scannée ──────────────────────────────────────────────────────────

const scan = poserLeScan({
  dire: (t) => dire("alerte", t),
  quandLue: ({ texte, langue }) => {
    // LES LIGNES DE LA PAGE, pour couper : l'en-tête, l'appel de note et la pagination se
    // reconnaissent à ce qu'ils occupent une ligne à eux.
    $("texte").value = texte;
    $("langue").value = langue;
    $("a-verifier").checked = true;
    $("recu").hidden = true;
    compter();
    planifierLApercu();
    planifierLesPropositions();
    $("texte").focus();
    document.getSelection().collapse($("texte"), 0);
    $("texte").scrollTop = 0;
  },
});

// ─── ce que la saisie propose sans l'appliquer ────────────────────────────────
//
// Trois propositions, demandées au noyau pendant qu'on tape : les défauts d'un
// copier-coller depuis un PDF, la langue, le doublon probable. Aucune ne s'applique
// seule. « Laisser tel quel » et « c'est une autre » valent pour CE texte : s'il change,
// la question peut revenir.

let propositions = { defauts: [], langue: null, approchant: { doublons: [] } };
let laisses = "";
let ecartes = new Set();
let minuterieP = null;
let tourP = 0;

function planifierLesPropositions() {
  clearTimeout(minuterieP);
  minuterieP = setTimeout(() => void proposer(), 500);
}

async function proposer() {
  const moi = ++tourP;
  const texte = $("texte").value;
  if (!texte.trim()) { propositions = { defauts: [], langue: null, approchant: { doublons: [] } }; dessinerLesPropositions(); return; }
  try {
    const r = await appeler("/api/saisie/proposer", {}, { texte, langue: $("langue").value });
    if (moi !== tourP) return;
    propositions = r;
    dessinerLesPropositions();
  } catch { /* une proposition qui échoue ne bloque pas la saisie */ }
}

function dessinerLesPropositions() {
  const texte = $("texte").value;
  const d = propositions.defauts;
  // Les lignes d'une page scannée se coupent toujours : « Joindre les lignes » suffit.
  $("defauts").hidden = !d.length || laisses === texte || !!scan.lecture();
  $("defauts-phrase").textContent = phraseDesDefauts(d);
  $("defauts-exemples").replaceChildren(...d.flatMap((x) => x.exemples.map((e) => {
    const li = document.createElement("li");
    li.textContent = e;
    return li;
  })));

  const l = propositions.langue;
  $("langue-proposee").hidden = !l;
  if (l) $("langue-proposee-nom").textContent = l.libelle;

  // Le doublon est APPROCHANT : à part, sous un filet pointillé, jamais mêlé au reste.
  const boite = $("doublons");
  const doublons = propositions.approchant.doublons.filter((x) => !ecartes.has(x.version));
  boite.hidden = !doublons.length;
  boite.replaceChildren(...doublons.map((x) => {
    const div = document.createElement("div");
    div.className = "doublon";
    const extrait = document.createElement("p");
    extrait.className = "citation";
    extrait.lang = x.langue;
    extrait.dir = x.sens;
    poserLExtrait(extrait, x.texte, x.marques, 160);
    const ligne = document.createElement("p");
    ligne.className = "discret";
    ligne.textContent = `Approchant — ${ligneDuDoublon(x)}`;
    const voir = document.createElement("a");
    voir.href = `./?mots=${encodeURIComponent(x.texte.split(/\s+/).slice(0, 6).join(" "))}`;
    voir.target = "_blank";
    voir.textContent = "voir";
    const meme = document.createElement("button");
    meme.type = "button";
    meme.className = "lien";
    meme.textContent = "c'est la même";
    // La même : on n'entre pas une seconde copie. Le texte s'efface, le reste demeure.
    meme.addEventListener("click", () => {
      vider(true);
      dire("alerte", "Pas de seconde copie : la citation était déjà là.");
    });
    const autre = document.createElement("button");
    autre.type = "button";
    autre.className = "lien";
    autre.textContent = "c'est une autre";
    autre.addEventListener("click", () => { ecartes.add(x.version); dessinerLesPropositions(); });
    const actions = document.createElement("p");
    actions.className = "actions-doublon";
    actions.append(voir, " · ", meme, " · ", autre);
    div.append(extrait, ligne, actions);
    return div;
  }));
}

$("defauts-reparer").addEventListener("click", async () => {
  try {
    const { texte, marques } = await appeler("/api/saisie/reparer", {},
      { texte: $("texte").value, marques: $("texte").marques, genres: propositions.defauts.map((d) => d.genre) });
    $("texte").poser(texte, marques);
    compter();
    planifierLApercu();
    await proposer();
  } catch (e) { dire("alerte", e.message); }
});
$("defauts-voir").addEventListener("click", () => {
  const ul = $("defauts-exemples");
  ul.hidden = !ul.hidden;
  $("defauts-voir").setAttribute("aria-expanded", String(!ul.hidden));
});
$("defauts-laisser").addEventListener("click", () => { laisses = $("texte").value; dessinerLesPropositions(); });
$("langue-appliquer").addEventListener("click", () => {
  if (!propositions.langue) return;
  $("langue").value = propositions.langue.etiquette;
  propositions.langue = null;
  dessinerLesPropositions();
  planifierLApercu();
});
$("texte").addEventListener("input", planifierLesPropositions);
$("langue").addEventListener("change", planifierLesPropositions);

// ─── classer : tags et dossiers en pastilles ──────────────────────────────────

const tags = [];
const dossiers = new Set();

function pastille(libelle, retirer) {
  const s = document.createElement("span");
  s.className = "pastille";
  s.append(libelle);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "icone";
  b.setAttribute("aria-label", `retirer ${libelle}`);
  b.append(croix());
  b.addEventListener("click", retirer);
  s.append(b);
  return s;
}

function dessinerLesTags() {
  $("tags-poses").replaceChildren(...tags.map((t, i) => pastille(t, () => { tags.splice(i, 1); dessinerLesTags(); planifierLApercu(); })));
}

function poserLeTag() {
  const t = $("tag").value.trim();
  if (t && !tags.includes(t)) tags.push(t);
  $("tag").value = "";
  dessinerLesTags();
}
$("tag").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" || ev.key === ",") { ev.preventDefault(); poserLeTag(); }
});
$("tag").addEventListener("change", poserLeTag);

function dessinerLesDossiers() {
  const chemin = (id) => dossiersConnus.find((d) => d.id === id)?.chemin.join(SEPARATEUR) ?? id;
  $("dossiers-poses").replaceChildren(...[...dossiers].map((id) =>
    pastille(chemin(id), () => { dossiers.delete(id); dessinerLesDossiers(); })));
  const s = $("dossier");
  s.replaceChildren(new Option(dossiersConnus.length ? "+ un dossier" : "aucun dossier encore", ""));
  for (const d of dossiersConnus) if (!dossiers.has(d.id)) s.append(new Option(d.chemin.join(SEPARATEUR), d.id));
}
$("dossier").addEventListener("change", () => {
  if ($("dossier").value) dossiers.add($("dossier").value);
  dessinerLesDossiers();
});

$("avec-travail").addEventListener("change", () => { $("champs-travail").hidden = !$("avec-travail").checked; });

/** Venue de l'écran Chantiers (« + Ajouter ici ») : le travail est déjà nommé. */
function travailDeLAdresse() {
  const nom = new URLSearchParams(location.search).get("travail")?.trim();
  if (!nom) return;
  $("travail").value = nom;
  $("avec-travail").checked = true;
  $("champs-travail").hidden = false;
}
travailDeLAdresse();

// ─── qui a écrit : un nom et un prénom par personne ───────────────────────────

/** « Proust, Marcel », choisi dans la liste ou tapé d'un trait, se répartit. */
function repartir(nom, prenom) {
  const [famille, petit, ...reste] = nom.value.split(",").map((x) => x.trim());
  if (prenom.value.trim() || !famille || !petit || reste.length) return;
  nom.value = famille;
  prenom.value = petit;
  planifierLApercu();
}

function ajouterUnAuteur(focus = false) {
  const n = $("auteurs").children.length;
  const ligne = document.createElement("div");
  ligne.className = "grille-champs un-auteur";
  const champ = (libelle, classe) => {
    const l = document.createElement("label");
    const i = document.createElement("input");
    i.className = classe;
    l.append(`${libelle} `, i);
    ligne.append(l);
    return i;
  };
  const nom = champ("auteur", "nom");
  nom.placeholder = "nom";
  const prenom = champ("prénom", "prenom");
  if (!n) nom.id = "auteur";
  nom.setAttribute("list", "auteurs-connus");
  nom.addEventListener("change", () => repartir(nom, prenom));
  $("auteurs").append(ligne);
  if (focus) nom.focus();
}
ajouterUnAuteur();
$("autre-auteur").addEventListener("click", () => ajouterUnAuteur(true));
$("traducteur").addEventListener("change", () => repartir($("traducteur"), $("traducteur-prenom")));

const lesAuteurs = () => [...$("auteurs").children].map((l) => ({
  nom: l.querySelector(".nom").value, prenom: l.querySelector(".prenom").value,
})).filter((a) => a.nom.trim() || a.prenom.trim());

// ─── ce qu'on sait du livre ───────────────────────────────────────────────────

const INFOS = ["editeur", "lieu", "date", "collection", "volume", "mention", "isbn"];
const INFOS_REPLIEES = INFOS.slice(3);
/** Le livre de la base dont les champs montrent les infos. */
let infosDe = null;

/** Un livre déjà là montre ce qu'on en sait ; un livre de Zotero ne se décrit pas ici. */
function suivreLeLivre() {
  const c = livre?.choisi() ?? null;
  $("infos-livre").hidden = c?.genre === "zotero" || !!c?.deZotero;
  const id = c?.genre === "base" ? c.edition : null;
  if (id !== infosDe) {
    if (id) for (const i of INFOS) $(i).value = c.publication?.[i] ?? "";
    else for (const i of INFOS) $(i).value = "";
  }
  infosDe = id;
  direLesInfosRepliees();
}
function direLesInfosRepliees() {
  const n = INFOS_REPLIEES.filter((i) => $(i).value.trim()).length;
  $("autres-infos-dit").textContent = n && !$("autres-infos").open ? `· ${n}` : "";
}
$("autres-infos").addEventListener("toggle", direLesInfosRepliees);

// ─── une traduction ? un texte cité par lieu ? ────────────────────────────────

/** La case et le rôle disent la même chose, et le rôle seul part au noyau. Le champ se
 *  montre aussi pour une translittération : elle a quelqu'un qui l'a faite. */
function suivreLeRole() {
  $("est-traduction").checked = $("role").value === "translation";
  $("champs-traducteur").hidden = $("role").value === "original";
}
$("role").addEventListener("change", suivreLeRole);
$("est-traduction").addEventListener("change", () => {
  $("role").value = $("est-traduction").checked ? "translation" : "original";
  suivreLeRole();
});

const CHAMPS_DU_LIEU = ["oeuvre", "oeuvre-tri", "systeme", "composantes", "jusqu-a", "libelle"];

/** Un champ rempli puis replié part quand même au noyau : la ligne repliée le dit. */
function direLeRepli() {
  const n = CHAMPS_DU_LIEU.filter((id) => $(id).value.trim()).length;
  $("par-lieu-dit").textContent = n && !$("par-lieu").open
    ? `· ${n} champ${n > 1 ? "s remplis" : " rempli"}` : "";
}
$("par-lieu").addEventListener("toggle", direLeRepli);

// ─── ce qui part au noyau ─────────────────────────────────────────────────────

function demandeDeSaisie() {
  const v = (id) => $(id).value;
  const traduction = $("avec-traduction").open && v("trad-texte").trim()
    ? { texte: v("trad-texte"), marques: $("trad-texte").marques, langue: v("trad-langue"), page: v("trad-page"),
        traducteur: v("trad-traducteur"),
        // « le même livre » : celui du texte, pour une édition bilingue. Dit par un
        // drapeau : une notice de Zotero ou un livre nommé n'ont pas encore d'identifiant.
        ...(v("trad-edition") ? { edition: v("trad-edition") } : { "meme-livre": true }) }
    : undefined;
  return {
    texte: v("texte"), marques: $("texte").marques, langue: v("langue"), ...(livre?.champs() ?? {}), page: v("page"),
    systeme: v("systeme"), composantes: v("composantes"), "jusqu-a": v("jusqu-a"), libelle: v("libelle"),
    role: v("role"), oeuvre: v("oeuvre"), "oeuvre-tri": v("oeuvre-tri"),
    auteurs: lesAuteurs(),
    ...($("infos-livre").hidden ? {}
      : { publication: Object.fromEntries(INFOS.map((i) => [i, v(i)])) }),
    // Qui a fait cette version. Le rôle décide si ça a un sens, et c'est le noyau qui
    // le dit : un original avec un traducteur revient en refus, pas en 500.
    // Caché, le champ ne part pas : décocher la case suffit à retirer le traducteur.
    ...(v("role") === "original" ? {}
      : { traducteur: v("traducteur"), "traducteur-prenom": v("traducteur-prenom") }),
    note: v("note"),
    // D'une page scannée, la case part dans les deux sens : décochée, elle vaut relecture.
    ...(scan.lecture() ? { lecture: scan.lecture(), "a-verifier": $("a-verifier").checked }
      : $("a-verifier").checked ? { "a-verifier": true } : {}),
    ...(traduction ? { traduction } : {}),
    ...(tags.length ? { tags: [...tags] } : {}),
    ...(dossiers.size ? { dossiers: [...dossiers] } : {}),
    ...($("avec-travail").checked && v("travail").trim() ? { travail: v("travail"), claim: v("claim") } : {}),
  };
}

// ─── l'aperçu ─────────────────────────────────────────────────────────────────

let minuterie = null;
let tour = 0;
function planifierLApercu() {
  clearTimeout(minuterie);
  minuterie = setTimeout(() => void apercevoir(), 450);
}

async function apercevoir() {
  const moi = ++tour;
  const boite = $("apercu");
  if (!$("texte").value.trim()) { boite.replaceChildren(); boite.className = "rendu vide"; return; }
  try {
    const r = await appeler("/api/citer", {}, { ...demandeDeSaisie(), apercu: true, profil: $("profil").value });
    if (moi !== tour) return;
    // Le rendu vient du noyau, en HTML : c'est ce que le presse-papier recevrait.
    const gabarit = document.createElement("template");
    gabarit.innerHTML = r.rendus.map((x) => `<p>${x.html}</p>`).join("");
    boite.replaceChildren(gabarit.content);
    boite.className = "rendu";
  } catch (e) {
    if (moi !== tour) return;
    // Un aperçu impossible n'est pas une erreur de saisie : on dit ce qui manque, sans
    // alerte — l'enregistrement, lui, refusera nommément.
    boite.textContent = e.message;
    boite.className = "rendu en-attente";
  }
}

document.getElementById("saisie").addEventListener("input", (ev) => {
  if (ev.target.id !== "tag") planifierLApercu();
});
$("profil").addEventListener("change", planifierLApercu);

// ─── le reçu ──────────────────────────────────────────────────────────────────

function montrerLeRecu(recu) {
  // `lang` ET `dir`, portés par l'élément, et le second vient du noyau.
  poserLeTexte($("recu-texte"), recu.texte, recu.marques);
  $("recu-texte").lang = recu.langue;
  $("recu-texte").dir = recu.sens;
  const dl = $("recu-lignes");
  dl.replaceChildren();
  const lignes = [
    ...lignesDuRecu(recu),
    ...(recu.tags?.length ? [["tags", recu.tags.join(", ")]] : []),
    ...(recu.dossiers?.length ? [["dossiers", recu.dossiers.map((id) =>
      dossiersConnus.find((d) => d.id === id)?.chemin.join(SEPARATEUR) ?? id).join(" · ")]] : []),
    ...(recu.traduction ? [["traduction", "ajoutée"]] : []),
    ...(recu.usage ? [["chantier", "rangée"]] : []),
  ];
  for (const [quoi, valeur] of lignes) {
    const dt = document.createElement("dt");
    dt.textContent = quoi;
    const dd = document.createElement("dd");
    dd.textContent = valeur;
    dl.append(dt, dd);
  }
  const t = phraseDeLaTrouvabilite(recu);
  const p = $("recu-trouvable");
  p.textContent = t.texte;
  p.className = "alerte";
  // Trouvable, c'est le cas ordinaire : on ne dit que le contraire.
  p.hidden = !t.grave;
  // DES MOTS ENTIERS : une coupe au milieu d'un mot donne un mot qui n'est dans aucun
  // index, et le lien qui promet de retrouver la citation ne retrouverait rien.
  const lien = $("recu-lien");
  lien.hidden = t.grave;
  lien.href = `./?mots=${encodeURIComponent(recu.repli.split(/\s+/).filter(Boolean).slice(0, 6).join(" "))}`;
  $("recu-apprendre").replaceChildren(panneauApprendre([{ version: recu.version, langue: recu.langue }], recu.version));
  $("recu").hidden = false;
}

// ─── enregistrer ──────────────────────────────────────────────────────────────

/** Ce qui s'efface après un enregistrement. Ce qui PINCE la citation à un endroit du
 *  texte s'efface toujours : garder les rangs, le libellé et la page donnerait à la
 *  suivante l'adresse de la précédente, sans un mot. « Continuer » garde le livre,
 *  l'œuvre, l'auteur, la langue, le système, les tags, les dossiers et le travail. */
function vider(continuer) {
  for (const id of ["texte", "composantes", "jusqu-a", "libelle", "page", "note", "trad-texte", "trad-page", "claim"])
    $(id).value = "";
  $("a-verifier").checked = false;
  scan.oublier();
  if (!continuer) {
    for (const id of ["oeuvre", "oeuvre-tri", "traducteur", "traducteur-prenom",
                      "trad-traducteur", "travail"]) $(id).value = "";
    for (const id of ["systeme", "trad-edition"]) $(id).value = "";
    livre?.vider();
    for (const i of INFOS) $(i).value = "";
    $("autres-infos").open = false;
    suivreLeLivre();
    $("role").value = "original";
    tags.length = 0;
    dossiers.clear();
    $("avec-travail").checked = false;
    $("champs-travail").hidden = true;
    $("avec-traduction").open = false;
    $("par-lieu").open = false;
    $("auteurs").replaceChildren();
    ajouterUnAuteur();
    dessinerLesTags();
    dessinerLesDossiers();
  }
  suivreLeRole();
  direLeRepli();
  compter();
  $("apercu").replaceChildren();
  propositions = { defauts: [], langue: null, approchant: { doublons: [] } };
  ecartes = new Set();
  laisses = "";
  dessinerLesPropositions();
  if (mode === "ecrire") $("texte").focus(); else $("scan-choisir").focus();
}

/** Le noyau a refusé, et l'adresse a des rangs sans système : le champ qui manque se
 *  marque et prend le focus. Le refus lui-même reste au noyau. */
function montrerLeChampFautif() {
  const manque = !$("systeme").value && ["composantes", "jusqu-a", "libelle"].some((id) => $(id).value.trim());
  if (!manque) return;
  $("par-lieu").open = true;
  $("systeme").setAttribute("aria-invalid", "true");
  $("systeme").focus();
}
$("systeme").addEventListener("change", () => $("systeme").removeAttribute("aria-invalid"));

let enCours = false;
async function enregistrer(continuer) {
  if (enCours) return;
  dire("alerte", "");
  $("systeme").removeAttribute("aria-invalid");
  // Le reçu de la PRÉCÉDENTE s'en va tout de suite : pendant l'appel, on lirait le reçu
  // d'une citation pour celui d'une autre.
  $("recu").hidden = true;
  // Un tag tapé et pas encore validé est un tag voulu.
  if ($("tag").value.trim()) poserLeTag();
  const tout = scan.pageEntiere();
  if (tout && !(await scan.confirmerLaPageEntiere())) return;
  // Deux clics pressés écriraient DEUX citations identiques et indiscernables.
  enCours = true;
  $("enregistrer").disabled = $("continuer").disabled = true;
  try {
    const recu = await appeler("/api/citer", {}, { ...demandeDeSaisie(), ...(tout ? { tout: true } : {}) });
    clearTimeout(minuterie);
    tour++;
    montrerLeRecu(recu);
    vider(continuer);
    // Sans cela rien à l'écran ne dit que c'est fait : le reçu est tout en bas. « Et
    // continuer » ramène au texte, qui est ce qu'on fait ensuite.
    (continuer ? $("alerte").parentElement : $("recu")).scrollIntoView({ block: continuer ? "start" : "nearest" });
    // Un livre neuf (notice de Zotero, nom donné à la main) est maintenant dans la base :
    // la liste le reprend, et « Continuer » le garde sous sa vraie forme.
    try {
      const quoi = await appeler("/api/saisie");
      livre?.recharger(quoi.editions);
      suivreLeLivre();
      options($("trad-edition"), quoi.editions, "le même livre, ou sans livre");
    } catch { /* la liste d'avant reste juste pour tout ce qui y était */ }
  } catch (x) {
    // Un refus du noyau nomme déjà ce qu'il faut faire ; rien n'est effacé.
    dire("alerte", x.message);
    montrerLeChampFautif();
  } finally {
    enCours = false;
    $("enregistrer").disabled = $("continuer").disabled = false;
  }
}

$("saisie").addEventListener("submit", (e) => { e.preventDefault(); void enregistrer(false); });
$("continuer").addEventListener("click", () => void enregistrer(true));
// Cmd ou Ctrl + Entrée enregistre et continue, où que soit le curseur.
$("saisie").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); void enregistrer(true); }
});
$("annuler").addEventListener("click", () => { dire("alerte", ""); vider(false); });

// ─── les trois modes ──────────────────────────────────────────────────────────

const MODES = ["ecrire", "scanner", "importer"];
let mode = MODES.includes(demande("mode")) ? demande("mode") : "ecrire";

/** Changer de mode ne perd rien : le formulaire reste là, caché. L'adresse suit, pour
 *  qu'un signet ou un rechargement revienne au même endroit. */
function montrerLeMode() {
  for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  $("importer").hidden = mode !== "importer";
  $("saisie").hidden = mode === "importer";
  scan.montrer(mode === "scanner");
}
for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => {
  mode = b.dataset.mode;
  const ici = new URL(location.href);
  if (mode === "ecrire") ici.searchParams.delete("mode"); else ici.searchParams.set("mode", mode);
  history.replaceState(null, "", ici);
  montrerLeMode();
  document.dispatchEvent(new CustomEvent("ibid:mode", { detail: mode }));
});

// Un texte effacé puis retapé dans « Écrire » ne vient plus de la page.
$("texte").addEventListener("input", () => {
  if (mode === "ecrire" && scan.lecture() && !$("texte").value.trim()) { scan.oublier(); $("a-verifier").checked = false; }
});

montrerLeMode();
compter();
garnir().catch((x) => dire("alerte", x.message));
