// IHM-1 — l'écran Travaux (spécification des écrans, §7).
//
// Un travail est une collection d'usages : l'acte de citer, avec ce qu'il établit. L'écran
// les montre en cartes, dans l'ordre du document ; on les déplace, on les écarte et on les
// reprend, on écrit ce qu'ils établissent, et on exporte le document. Tout geste est un
// appel au noyau ; l'ordre, l'écart et l'export y sont tenus.
//
// Les travaux s'emboîtent (migration 035, tranché le 16 décembre) : une thèse porte ses
// chapitres, et garde ses propres citations. La liste se lit dans l'ordre de l'arbre ;
// l'export d'une thèse peut prendre ses chapitres à la suite.

import {
  comptesDuTravail, avertissementDeLExport, ordreApresDeplacement,
  partageDesUsages, phraseDuPeutEtre, phraseDeLaRelecture, quandLisible,
  marqueDeCopie, presseCitation, adresseDeSaisie, ciblesDuDeplacement, caseDesSousTravaux,
  libelleDuProfil,
} from "/vue.js";
import { appeler, envoyerDesOctets } from "/appel.js";
import { poserLeTexte } from "/marques.js";

const $ = (id) => document.getElementById(id);
const dire = (id, texte) => { const n = $(id); n.textContent = texte ?? ""; n.hidden = !texte; };

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "texte") e.textContent = v;
    else if (k === "classe") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const x of enfants) if (x !== null && x !== undefined && x !== false) e.append(x);
  return e;
}

/** La poignée, dessinée : six points, jamais un glyphe (§16). */
function poignee() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 10 16");
  svg.setAttribute("width", "10");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  for (const [x, y] of [[3, 3], [7, 3], [3, 8], [7, 8], [3, 13], [7, 13]]) {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", String(x)); c.setAttribute("cy", String(y)); c.setAttribute("r", "1.3");
    c.setAttribute("fill", "currentColor");
    svg.append(c);
  }
  return svg;
}

const RETENU = "ibid.travail";
let liste = [];
let travail = null;
let onglet = "jeu";

// ─── la liste des travaux ─────────────────────────────────────────────────────

function dessinerLaListe() {
  const ul = $("liste-travaux");
  ul.replaceChildren(...liste.map((t) => {
    const b = element("button", {
      type: "button", "aria-current": travail?.id === t.id ? "true" : "false",
      onclick: () => void ouvrir(t.id),
    }, element("span", { classe: "libelle", texte: t.libelle }),
       element("span", { classe: "nombre", texte: String(t.enJeu), title: t.ecartes ? `${t.ecartes} écartée(s)` : null }));
    // Le retrait des dossiers, au même pas : un chapitre sous sa thèse.
    if (t.profondeur) b.style.paddingLeft = `${0.6 + t.profondeur * 0.9}rem`;
    return element("li", {}, b);
  }));
  if (!liste.length) ul.append(element("li", { classe: "rien", texte: "aucun travail encore" }));
  // Sous 1 100 px, la liste devient un menu au-dessus du titre (§3.4) : chaque travail
  // par son chemin, puisque le retrait ne s'y dessine pas.
  const s = $("choix-travail");
  s.replaceChildren(...liste.map((t) => new Option(`${(t.chemin ?? [t.libelle]).join(" › ")} · ${t.enJeu}`, t.id)));
  if (travail) s.value = travail.id;
}

async function chargerLaListe() {
  liste = (await appeler("/api/travaux")).travaux;
  dessinerLaListe();
}

// ─── un travail ───────────────────────────────────────────────────────────────

async function ouvrir(id) {
  dire("alerte", "");
  try {
    travail = await appeler("/api/travail", { id });
    sessionStorage.setItem(RETENU, id);
  } catch (x) {
    sessionStorage.removeItem(RETENU);
    travail = null;
    dire("alerte", x.message);
  }
  dessinerLaListe();
  dessinerLeTravail();
}

function dessinerLeTravail() {
  $("vide").hidden = !!travail;
  $("travail").hidden = !travail;
  $("export").hidden = !travail;
  if (!travail) return;
  dessinerLeTitre();
  dessinerLaNote();
  dessinerLaPlace();
  $("saisir-ici").href = `/saisir.html?travail=${encodeURIComponent(nomEntier())}`;
  const c = comptesDuTravail(travail.usages);
  const relue = relecture();
  const part = partageDesUsages(travail.usages, relue);
  if (!relue && onglet === "citees") onglet = "jeu";
  $("onglet-jeu").textContent = `À exploiter · ${part.jeu.length}`;
  $("onglet-citees").textContent = `Citées · ${part.citees.length}`;
  $("onglet-citees").hidden = !relue;
  $("onglet-ecartes").textContent = `Écartées · ${c.ecartes}`;
  for (const o of ["jeu", "citees", "ecartes"]) $(`onglet-${o}`).setAttribute("aria-selected", String(onglet === o));
  // L'ordre se règle sur TOUT ce qui est en jeu : sous une relecture, l'onglet n'en
  // montre qu'une partie, et monter une carte d'un cran y sauterait des cartes cachées.
  const ordonnable = onglet === "jeu" && !relue;
  $("aide-ordre").hidden = !ordonnable || c.enJeu < 2;
  const montres = part[onglet];
  const citees = new Set(part.citees.map((u) => u.id));
  $("cartes").replaceChildren(...montres.map((u, i) => carte(u, i, montres.length, ordonnable,
    marqueDeCopie(u.copieeLe, relue, citees.has(u.id)))));
  if (!montres.length)
    $("cartes").append(element("li", { classe: "rien-ici", texte: {
      jeu: relue ? "Tout ce qui est en jeu est déjà cité dans le document." :
        "Rien à exploiter : ranger des citations dans ce travail depuis la Bibliothèque, ou en saisir une ici.",
      citees: "Le document ne cite encore aucune citation de ce travail.",
      ecartes: "Aucune citation écartée." }[onglet] }));
  dessinerLaRelecture(relue, part.peutEtre);
  dessinerLExport(c);
}

function carte(u, rang, combien, ordonnable = true, copie = null) {
  const enJeu = !u.ecarteLe && ordonnable;
  const ecartee = !!u.ecarteLe;
  const lieu = [u.oeuvre, u.adresse, u.page ? `p. ${u.page}` : null].filter(Boolean).join(", ");
  const li = element("li", { classe: ecartee ? "carte-usage ecartee" : enJeu ? "carte-usage" : "carte-usage fixe", "data-usage": u.id, draggable: enJeu ? "true" : null },
    enJeu ? element("span", { classe: "poignee", title: "glisser pour déplacer" }, poignee()) : null,
    element("div", { classe: "corps-carte" },
      titreDeCarte(u),
      u.texte
        ? poserLeTexte(element("p", { classe: "citation texte-carte", lang: u.langue, dir: u.sens }), u.texte, u.marques)
        : element("p", { classe: "discret", texte: "aucun texte à rendre" }),
      element("p", { classe: "source-carte" },
        u.source ? element("span", { texte: u.source }) : element("span", { classe: "sans-source", texte: "sans source" }),
        lieu ? element("span", { classe: "lieu-carte", texte: ` · ${lieu}` }) : null,
        u.aVerifier ? element("span", { classe: "a-verifier", texte: "à vérifier" }) : null,
        copie ? element("span", { classe: copie.absente ? "copiee absente" : "copiee", texte: copie.texte }) : null),
      element("div", { classe: "gestes-carte" },
        enJeu && rang > 0 ? element("button", { type: "button", classe: "lien", texte: "monter",
          "aria-label": `monter « ${u.claim ?? u.texte?.slice(0, 30) ?? ""} »`, onclick: () => void deplacer(u.id, rang - 1) }) : null,
        enJeu && rang < combien - 1 ? element("button", { type: "button", classe: "lien", texte: "descendre",
          onclick: () => void deplacer(u.id, rang + 1) }) : null,
        u.version && !ecartee ? element("button", { type: "button", classe: "lien", texte: "copier pour citer",
          onclick: (ev) => void copier(u, ev.currentTarget) }) : null,
        element("button", { type: "button", classe: "lien", texte: ecartee ? "reprendre" : "écarter",
          onclick: () => void ecarter(u.id, !ecartee) }),
        u.version ? element("a", { href: `/modifier.html?version=${u.version}&depuis=${encodeURIComponent("/travaux.html")}`, texte: "modifier la citation" }) : null)));
  if (enJeu) {
    li.addEventListener("dragstart", (ev) => { ev.dataTransfer.setData("text/plain", u.id); li.classList.add("glisse"); });
    li.addEventListener("dragend", () => li.classList.remove("glisse"));
    li.addEventListener("dragover", (ev) => { ev.preventDefault(); li.classList.add("au-dessus"); });
    li.addEventListener("dragleave", () => li.classList.remove("au-dessus"));
    li.addEventListener("drop", (ev) => {
      ev.preventDefault();
      li.classList.remove("au-dessus");
      const id = ev.dataTransfer.getData("text/plain");
      if (id && id !== u.id) void deplacer(id, rang);
    });
  }
  return li;
}

/** Le nom du travail ; un clic l'ouvre en champ. Entrée garde, Échap rend l'ancien. */
function dessinerLeTitre() {
  const h = $("titre-travail");
  h.replaceChildren(element("button", {
    type: "button", classe: "lien titre-travail", texte: travail.libelle,
    title: "renommer ce travail", onclick: renommer,
  }));
  function renommer() {
    const avant = travail.libelle;
    const champ = element("input", { value: avant, "aria-label": "nom du travail", size: "40" });
    let annule = false;
    const garder = async () => {
      const nom = champ.value.trim();
      if (!annule && nom && nom !== avant) {
        try {
          const r = await appeler("/api/travail/renommer", {}, { travail: travail.id, libelle: nom });
          travail.libelle = r.libelle;
          dire("alerte", "");
          await chargerLaListe();
          travail.chemin = liste.find((t) => t.id === travail.id)?.chemin ?? [travail.libelle];
          $("saisir-ici").href = `/saisir.html?travail=${encodeURIComponent(nomEntier())}`;
        } catch (x) { dire("alerte", x.message); }
      }
      dessinerLeTitre();
      h.querySelector("button")?.focus();
    };
    champ.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); champ.blur(); }
      if (ev.key === "Escape") { annule = true; champ.blur(); }
    });
    champ.addEventListener("blur", () => void garder(), { once: true });
    h.replaceChildren(champ);
    champ.focus();
    champ.select();
  }
}

/** La note du travail, sous son nom : ce qu'on veut y défendre, ce qui reste à faire.
 *  Un clic l'ouvre en zone de texte ; Ctrl+Entrée ou sortir garde, Échap rend l'ancienne.
 *  Vidée, elle est retirée. */
function dessinerLaNote() {
  const boite = $("note-travail");
  boite.replaceChildren(element("button", {
    type: "button", classe: `lien note ${travail.note ? "" : "vide"}`,
    texte: travail.note ?? "ajouter une note à ce travail…",
    title: "écrire la note de ce travail", onclick: editer,
  }));
  function editer() {
    const champ = element("textarea", { "aria-label": "note du travail", rows: "3", cols: "70" });
    champ.value = travail.note ?? "";
    let annule = false;
    const garder = async () => {
      const note = champ.value.trim() || null;
      if (!annule && note !== travail.note) {
        try {
          const r = await appeler("/api/travail/note", {}, { travail: travail.id, note });
          travail.note = r.note;
        } catch (x) { dire("alerte", x.message); }
      }
      dessinerLaNote();
      boite.querySelector("button")?.focus();
    };
    champ.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); champ.blur(); }
      if (ev.key === "Escape") { annule = true; champ.blur(); }
    });
    champ.addEventListener("blur", () => void garder(), { once: true });
    boite.replaceChildren(champ);
    champ.focus();
  }
}

/** Le claim en titre ; un clic l'ouvre en champ. Vide : la carte invite à l'écrire. */
function titreDeCarte(u) {
  const h = element("h3", { classe: "claim-carte" });
  const montrer = () => h.replaceChildren(element("button", {
    type: "button", classe: `lien claim ${u.claim ? "" : "vide"}`,
    texte: u.claim ?? "ce que cette citation établit…",
    title: "écrire ce que cette citation établit dans ce travail",
    onclick: editer,
  }));
  function editer() {
    const champ = element("input", { value: u.claim ?? "", "aria-label": "ce que cette citation établit", size: "50" });
    const garder = async () => {
      try {
        const r = await appeler("/api/travail/claim", {}, { usage: u.id, claim: champ.value });
        u.claim = r.claim;
      } catch (x) { dire("dit", x.message); }
      montrer();
    };
    champ.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); champ.blur(); }
      if (ev.key === "Escape") { champ.value = u.claim ?? ""; champ.blur(); }
    });
    champ.addEventListener("blur", () => void garder(), { once: true });
    h.replaceChildren(champ);
    champ.focus();
  }
  montrer();
  return h;
}

async function deplacer(id, vers) {
  const ordre = ordreApresDeplacement(travail.usages, id, vers);
  try {
    await appeler("/api/travail/ordonner", {}, { travail: travail.id, ordre });
    const parId = new Map(travail.usages.map((u) => [u.id, u]));
    travail.usages = ordre.map((x) => parId.get(x));
    dessinerLeTravail();
    // Le focus suit la carte déplacée : au clavier, on la déplace encore sans la chercher.
    document.querySelector(`[data-usage="${id}"] .gestes-carte button`)?.focus();
  } catch (x) { dire("dit", x.message); }
}

async function ecarter(id, oui) {
  try {
    const r = await appeler("/api/travail/ecarter", {}, { usage: id, ecarter: oui });
    const u = travail.usages.find((x) => x.id === id);
    u.ecarteLe = r.ecarteLe;
    dire("dit", oui ? "Écartée : elle reste dans le travail, hors du document. « Écartées » la reprend." : "Reprise.");
    dessinerLeTravail();
    await chargerLaListe();
  } catch (x) { dire("dit", x.message); }
}

// ─── la place dans l'arbre ────────────────────────────────────────────────────

/** Le chemin entier du travail ouvert : c'est lui qu'on passe à la saisie, puisque deux
 *  thèses peuvent avoir chacune leur « Chapitre I ». */
const nomEntier = () => (travail.chemin ?? [travail.libelle]).join(" › ");

/** L'ariane vers la thèse, la liste des chapitres et le geste « ranger sous ». */
function dessinerLaPlace() {
  const chemin = travail.chemin ?? [travail.libelle];
  const ancetres = liste.filter((t) => chemin.length > 1 && (t.chemin ?? []).length < chemin.length &&
    (t.chemin ?? []).every((x, i) => chemin[i] === x));
  $("ariane-travail").hidden = !ancetres.length;
  $("ariane-travail").replaceChildren(...ancetres.flatMap((t) => [
    element("button", { type: "button", classe: "lien", texte: t.libelle, onclick: () => void ouvrir(t.id) }),
    element("span", { classe: "separateur", "aria-hidden": "true", texte: " › " })]));

  const sous = travail.sousTravaux ?? [];
  $("titre-sous-travaux").textContent = sous.length ? `Sous-travaux · ${sous.length}` : "Sous-travaux";
  $("liste-sous-travaux").replaceChildren(...sous.map((x, i) => element("li", {},
    element("button", { type: "button", classe: "lien", texte: x.libelle, onclick: () => void ouvrir(x.id) }),
    element("span", { classe: "discret", texte: ` · ${x.enJeu} citation${x.enJeu > 1 ? "s" : ""}${x.sousTravaux ? ` · ${x.sousTravaux} sous-travail(aux)` : ""}` }),
    sous.length > 1 ? element("span", { classe: "gestes-carte" },
      i > 0 ? element("button", { type: "button", classe: "lien", texte: "monter",
        "aria-label": `monter « ${x.libelle} »`, onclick: () => void ordonnerSous(i, i - 1) }) : null,
      i < sous.length - 1 ? element("button", { type: "button", classe: "lien", texte: "descendre",
        "aria-label": `descendre « ${x.libelle} »`, onclick: () => void ordonnerSous(i, i + 1) }) : null) : null)));

  const cibles = ciblesDuDeplacement(liste, travail.id);
  $("parent-travail").replaceChildren(...cibles.map((c) => new Option(c.nom, c.id)));
  $("parent-travail").value = travail.parent ?? "";
}

async function ordonnerSous(de, vers) {
  const ordre = travail.sousTravaux.map((x) => x.id);
  const [x] = ordre.splice(de, 1);
  ordre.splice(vers, 0, x);
  try {
    await appeler("/api/travail/ordonner-sous-travaux", {}, { travail: travail.id, ordre });
    await chargerLaListe();
    await ouvrir(travail.id);
    document.querySelector(`#liste-sous-travaux li:nth-child(${vers + 1}) .gestes-carte button`)?.focus();
  } catch (e) { dire("alerte", e.message); }
}

$("nouveau-sous-travail").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const nom = $("nom-sous-travail").value.trim();
  if (!nom || !travail) return;
  try {
    const r = await appeler("/api/travail/creer", {}, { libelle: nom, parent: travail.id });
    $("nom-sous-travail").value = "";
    await chargerLaListe();
    await ouvrir(r.id);
  } catch (x) { dire("alerte", x.message); }
});

$("parent-travail").addEventListener("change", async () => {
  if (!travail) return;
  try {
    await appeler("/api/travail/deplacer", {}, { travail: travail.id, parent: $("parent-travail").value || null });
    await chargerLaListe();
    await ouvrir(travail.id);
  } catch (x) {
    dire("alerte", x.message);
    $("parent-travail").value = travail.parent ?? "";
  }
});

// ─── exporter ─────────────────────────────────────────────────────────────────

const format = () => document.querySelector("input[name=format]:checked").value;

function dessinerLExport(c) {
  dire("export-avertir", avertissementDeLExport(c));
  const nom = `${travail.libelle.replace(/[\\/:*?"<>|]+/g, "-")}.${format() === "docx" ? "docx" : "tex"}`;
  $("exporter").textContent = `Exporter ${nom}`;
  const libelle = caseDesSousTravaux(travail.sousTravaux);
  $("case-sous-travaux").hidden = !libelle;
  $("libelle-sous-travaux").textContent = libelle ?? "";
  const avecSous = !!libelle && $("avec-sous-travaux").checked &&
    travail.sousTravaux.some((x) => x.enJeu || x.sousTravaux);
  $("exporter").disabled = !c.enJeu && !avecSous;
}

// ─── copier pour citer ────────────────────────────────────────────────────────
//
// La même copie que la Bibliothèque — HTML et texte, avec la référence du style choisi
// dans le panneau d'export —, et la date en plus : c'est elle qui permet de dire, à la
// relecture suivante, qu'une citation copiée n'est pas encore dans le document.

async function copier(u, bouton) {
  dire("alerte", "");
  try {
    const q = new URLSearchParams({ version: u.version, profil: $("profil").value });
    if ($("style").value) q.set("style", $("style").value);
    const { rendus, avis } = await appeler(`/api/rendu?${q}`);
    const formes = rendus.map(presseCitation);
    await navigator.clipboard.write([new ClipboardItem({
      "text/html": new Blob([formes.map((x) => x["text/html"]).join("\n")], { type: "text/html" }),
      "text/plain": new Blob([formes.map((x) => x["text/plain"]).join("\n\n")], { type: "text/plain" }),
    })]);
    const r = await appeler("/api/travail/copiee", {}, { usage: u.id });
    u.copieeLe = r.copieeLe;
    dessinerLeTravail();
    if (avis.length) dire("alerte", avis.map((a) => a.message).join("\n\n"));
  } catch (x) {
    dire("alerte", x.message);
    if (bouton) bouton.focus();
  }
}

// ─── la relecture du document ─────────────────────────────────────────────────
//
// Le document n'est pas gardé : ce que sa relecture a trouvé l'est, en base (migration
// 034), avec ce qu'on a tranché de l'approchant. Relire de nouveau repart de zéro.

const relecture = () => travail?.relecture ?? null;

function dessinerLaRelecture(r, peutEtre) {
  $("relu").replaceChildren(...(r
    ? ["document : ", element("strong", { texte: r.nom }), ` · relu ${quandLisible(r.quand)} · ${phraseDeLaRelecture(r)} · `,
       // Sous une relecture, l'ordre ne se règle pas (l'onglet ne montre qu'une partie de
       // ce qui est en jeu) : la laisser de côté rend les poignées.
       element("button", { type: "button", classe: "lien", texte: "oublier cette relecture",
         onclick: () => void oublier() })]
    : ["Relire le document de ce travail range ce qui y est déjà cité dans « Citées »."]));
  const usage = (id) => travail.usages.find((u) => u.id === id);
  $("peut-etre").hidden = !peutEtre.length;
  $("liste-peut-etre").replaceChildren(...peutEtre.map((p) => {
    const u = usage(p.usage);
    return element("li", {},
      u?.claim ? element("p", { classe: "citation", lang: u.langue, texte: u.claim })
        : poserLeTexte(element("p", { classe: "citation", lang: u?.langue }), u?.texte ?? "", u?.marques),
      element("p", { classe: "discret", texte: `${u?.source ?? ""} — ${phraseDuPeutEtre(p)}` }),
      element("p", { classe: "gestes-carte" },
        element("button", { type: "button", texte: "C'est elle", onclick: () => void trancher(p.usage, "confirmees") }),
        element("button", { type: "button", texte: "Ce n'est pas elle", onclick: () => void trancher(p.usage, "refusees") })));
  }));
  const absentes = r?.absentes ?? [];
  $("absentes").hidden = !absentes.length;
  $("titre-absentes").textContent = `Citées dans le document, absentes d'Ibid · ${absentes.length}`;
  $("liste-absentes").replaceChildren(...absentes.map((a) => element("li", {},
    element("span", { texte: `${a.titre} — cité ${a.citations} fois · ` }),
    element("a", { href: adresseDeSaisie(nomEntier(), a), texte: "en saisir une citation" }))));
}

async function trancher(usage, ou) {
  dire("alerte", "");
  try {
    travail.relecture = await appeler("/api/travail/trancher", {},
      { travail: travail.id, usage, citee: ou === "confirmees" });
  } catch (x) { dire("alerte", x.message); }
  dessinerLeTravail();
}

async function oublier() {
  dire("alerte", "");
  try {
    await appeler("/api/travail/oublier-relecture", {}, { travail: travail.id });
    travail.relecture = null;
    onglet = "jeu";
  } catch (x) { dire("alerte", x.message); }
  dessinerLeTravail();
}

$("docx").addEventListener("change", async () => {
  const f = $("docx").files?.[0];
  if (!f || !travail) return;
  dire("alerte", "");
  $("relu").textContent = `on relit ${f.name}…`;
  try {
    const r = await envoyerDesOctets("/api/travail/relire", new Uint8Array(await f.arrayBuffer()),
      { travail: travail.id, nom: f.name });
    travail.relecture = r;
    onglet = r.citees.length ? "citees" : "jeu";
  } catch (x) { dire("alerte", x.message); }
  $("docx").value = "";
  dessinerLeTravail();
});

$("exporter").addEventListener("click", async () => {
  dire("export-dit", "…");
  try {
    const r = await appeler("/api/travail/exporter", {}, {
      travail: travail.id, format: format(), style: $("style").value, profil: $("profil").value,
      suite: $("suite").checked, index: $("index").checked, bibliographie: $("bibliographie").checked,
      sousTravaux: !$("case-sous-travaux").hidden && $("avec-sous-travaux").checked,
    });
    const octets = Uint8Array.from(atob(r.base64), (ch) => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([octets], { type: r.type }));
    const a = element("a", { href: url, download: r.nom });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    const dits = [`${r.nom} : ${r.phrase}.`];
    if (r.sansStyle) dits.push("« Ibid. » et la bibliographie demandent un style : sans style, les références sortent dans la forme minimale.");
    if (r.sansTexte) dits.push(`${r.sansTexte} usage(s) sans texte ne sont pas dans le document.`);
    dits.push(...r.avis);
    dire("export-dit", dits.join("\n"));
  } catch (x) { dire("export-dit", x.message); }
});
$("avec-sous-travaux").addEventListener("change", () => travail && dessinerLExport(comptesDuTravail(travail.usages)));
for (const r of document.querySelectorAll("input[name=format]"))
  r.addEventListener("change", () => travail && dessinerLExport(comptesDuTravail(travail.usages)));

// ─── l'ouverture ──────────────────────────────────────────────────────────────

$("onglet-jeu").addEventListener("click", () => { onglet = "jeu"; dessinerLeTravail(); });
$("onglet-ecartes").addEventListener("click", () => { onglet = "ecartes"; dessinerLeTravail(); });
$("onglet-citees").addEventListener("click", () => { onglet = "citees"; dessinerLeTravail(); });
$("choix-travail").addEventListener("change", () => void ouvrir($("choix-travail").value));

// Deux formulaires pour un geste : celui de la barre latérale, et celui de l'écran étroit,
// où la barre latérale n'est pas là.
for (const [form, champ] of [["nouveau-travail", "nouveau-nom"], ["nouveau-travail-etroit", "nouveau-nom-etroit"]])
  $(form).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const nom = $(champ).value.trim();
    if (!nom) return;
    try {
      const r = await appeler("/api/travail/creer", {}, { libelle: nom });
      $(champ).value = "";
      await chargerLaListe();
      await ouvrir(r.id);
    } catch (x) { dire("alerte", x.message); }
  });

async function demarrer() {
  try {
    const [, etat, styles] = await Promise.all([chargerLaListe(), appeler("/api/etat"), appeler("/api/styles")]);
    $("profil").replaceChildren(...etat.profils.map((p) => new Option(libelleDuProfil(p), p)));
    $("profil").value = etat.profils.includes("francais") ? "francais" : etat.profils[0];
    $("style").replaceChildren(new Option(styles.styles.length ? "aucun — forme minimale" : "aucun style Zotero trouvé — forme minimale", ""),
      ...styles.styles.map((s) => new Option(s.titre, s.titre)));
  } catch (x) { dire("alerte", x.message); }
  const voulu = new URLSearchParams(location.search).get("travail") ?? sessionStorage.getItem(RETENU);
  const premier = liste.find((t) => t.id === voulu) ?? liste[0];
  if (premier) await ouvrir(premier.id);
  else dessinerLeTravail();
}

void demarrer();
