// IHM-1 — l'écran.
//
// Il affiche, il ne décide pas. Ce qui est exhaustif, comment un locator s'annonce, où
// vont les insécables, dans quel sens s'écrit une langue : tout cela arrive déjà décidé.
// Ce fichier ne fait que du DOM et des appels ; ce qu'il formule vit dans `vue.js`, qui
// s'éprouve sans navigateur.

import {
  phraseDuCompte, suivante, margeDe, presseCitation, phraseDeLEtat, alerteDIndex,
  phraseDesMuettes, phraseDuRetrait, ligneDUsage,
} from "/vue.js";
// Le jeton, l'en-tête et la lecture d'un refus vivent dans `appel.js` : ils étaient
// écrits trois fois, et les trois copies avaient déjà divergé.
import { appeler, demande } from "/appel.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

// ─── ce qu'on sait de la base ─────────────────────────────────────────────────

async function poserLesFacettes() {
  const [etat, concepts, cols, styles, oeuvres, auteurs, traducteurs, saisie] = await Promise.all([
    appeler("/api/etat"), appeler("/api/concepts"), appeler("/api/collections"),
    appeler("/api/styles"), appeler("/api/oeuvres"), appeler("/api/auteurs"),
    appeler("/api/traducteurs"), appeler("/api/saisie"),
  ]);

  $("etat").textContent = phraseDeLEtat(etat);
  // Visible à l'écran, et pas seulement en console : une liste incomplète donnée pour
  // entière est ce que l'invariant 7 interdit.
  dire("index", alerteDIndex(etat));
  dire("muettes", phraseDesMuettes(etat));

  for (const c of concepts) {
    const o = new Option(`${c.label} (${c.citations})`, c.id);
    $("tags").append(o);
  }
  for (const c of cols) $("collections").append(new Option(`${c.label} (${c.usages})`, c.id));
  // Deux listes, pas une : « Platon » et « La République » ne sont pas la même question.
  // Les comptes sont ceux qu'un clic rend, en citations — la même unité que la liste.
  for (const a of auteurs) $("auteurs").append(new Option(`${a.nom} (${a.citations})`, a.id));
  for (const o of oeuvres) $("oeuvres").append(new Option(`${o.titre} (${o.citations})`, o.id));
  // Un traducteur est un axe de VERSION : ce qui répond est sa traduction, pas le texte
  // de base — la liste montre alors les mots de Chambry, et c'est ce qu'on a demandé.
  for (const t of traducteurs) $("traducteurs").append(new Option(`${t.nom} (${t.citations})`, t.id));
  // Les systèmes de référence sont ceux que la base connaît, comme au formulaire de
  // saisie : la liste EST le refus, en positif.
  for (const s of saisie.systemes) $("systeme").append(new Option(s.libelle, s.id));
  // Le vocabulaire fermé du schéma, par le noyau : l'écran ne le réécrit pas.
  for (const r of saisie.roles) $("role").append(new Option(r, r));
  for (const a of saisie.autorites) $("autorite").append(new Option(a, a));

  for (const p of etat.profils) $("profils").append(new Option(p, p));
  $("profils").value = etat.profils.includes("francais") ? "francais" : etat.profils[0] ?? "";

  for (const s of styles.styles) $("styles").append(new Option(s.titre, s.titre));
  if (!styles.dossier)
    dire("styles-absents",
         "Aucune installation de Zotero trouvée : les références sortiront dans la forme " +
         "minimale, qui n'est celle d'aucune discipline.");
}

/** Les langues effectivement présentes, tirées de ce qui répond. Les énumérer d'avance
 *  proposerait des filtres qui ne rendent rien. */
function poserLesLangues(trouvailles) {
  const connues = new Set([...$("langues").options].map((o) => o.value));
  for (const t of trouvailles)
    if (!connues.has(t.langue)) { $("langues").append(new Option(t.langue, t.langue)); connues.add(t.langue); }
}

// ─── chercher ─────────────────────────────────────────────────────────────────

let depuis = 0;

function critères() {
  return {
    texte: $("mots").value,
    tag: $("tags").value,
    collection: $("collections").value,
    auteur: $("auteurs").value,
    oeuvre: $("oeuvres").value,
    traducteur: $("traducteurs").value,
    langue: $("langues").value,
    // Un lieu dans l'œuvre, par les mêmes champs qu'à la saisie : avec lui, la liste
    // sort dans l'ordre du texte, et c'est le noyau qui la range.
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

async function chercher(suite = false) {
  depuis = suite ? depuis : 0;
  dire("alerte", null);
  if (!suite) $("resultats").replaceChildren();
  $("compte").textContent = "…";
  $("suite").hidden = true;

  try {
    const r = await appeler("/api/chercher", { ...critères(), depuis: String(depuis) });
    poserLesLangues(r.trouvailles);
    $("compte").textContent = phraseDuCompte(r.total, $("resultats").children.length + r.trouvailles.length);
    dire("alerte", r.avertissement);
    for (const t of r.trouvailles) $("resultats").append(ligne(t));
    const apres = suivante(r, depuis);
    $("suite").hidden = apres === null;
    if (apres !== null) depuis = apres;
  } catch (e) {
    $("compte").textContent = "";
    dire("alerte", e.message);
  }
}

function ligne(t) {
  const li = document.createElement("li");

  const p = document.createElement("p");
  p.className = "texte";
  // `lang` ET `dir`, portés par l'élément. Le premier décide de la coupure des mots et
  // du choix de fonte ; le second du sens, et il vient du noyau — le navigateur, lui,
  // devinerait d'après les caractères, et une citation hébraïque peut commencer par un
  // chiffre.
  p.lang = t.langue;
  p.dir = t.sens;
  p.className = "citation";
  p.textContent = t.texte;

  // LES DEUX VERSIONS quand une traduction a répondu : la citation est le passage, et
  // le texte de base vient sous les mots qui l'ont fait trouver, avec sa langue et son
  // sens d'écriture, qui viennent du noyau comme pour le texte du dessus.
  const base = t.base ? document.createElement("p") : null;
  if (base) {
    base.className = "citation base";
    base.lang = t.base.langue;
    base.dir = t.base.sens;
    base.textContent = t.base.texte;
  }

  const marge = document.createElement("p");
  marge.className = "marge";
  marge.textContent = margeDe(t);

  // La note de lecture, quand il y en a une : les mots du lecteur, à côté de ceux de
  // l'auteur et jamais dedans. C'est souvent le début d'un claim.
  const note = t.note ? document.createElement("p") : null;
  if (note) { note.className = "note"; note.textContent = t.note; }

  const actions = document.createElement("p");
  actions.className = "actions";
  const copier = document.createElement("button");
  copier.type = "button";
  copier.textContent = "Copier pour citer";
  const fait = document.createElement("span");
  fait.className = "fait";
  copier.addEventListener("click", () => void copierCitation(t, fait));
  actions.append(copier, fait);

  li.append(p, ...(base ? [base] : []), marge, ...(note ? [note] : []), actions, gestes(t));
  return li;
}

// ─── les trois gestes, sous la citation ───────────────────────────────────────
//
// Replié par défaut, et c'est délibéré : la liste sert d'abord à LIRE, et trois
// formulaires dépliés sous chaque résultat noieraient le texte, qui est la seule chose
// qu'on vient voir. Un `<details>` ne coûte rien de fermé.
//
// Aucune décision ici. Le travail naît côté noyau s'il n'existe pas, la forme à trier
// part telle quelle, le rôle par défaut est « translation » : l'écran ne fait que
// demander, comme le dit la case « l'écran ne porte aucune décision ».

/** Un petit formulaire d'une ligne : des champs, un bouton, une place pour la réponse. */
function geste(titre, champs, libelle, envoyer) {
  const bloc = document.createElement("div");
  bloc.className = "geste";
  const dit = document.createElement("span");
  dit.className = "fait";

  const entrees = {};
  for (const c of champs) {
    const e = document.createElement(c.long ? "textarea" : "input");
    if (!c.long) e.type = "text";
    e.placeholder = c.invite;
    if (c.taille) e.size = c.taille;
    if (c.long) e.rows = 2;
    entrees[c.nom] = e;
    bloc.append(e);
  }

  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.textContent = libelle;
  bouton.addEventListener("click", async () => {
    dit.textContent = "…";
    const valeurs = {};
    for (const [nom, e] of Object.entries(entrees)) valeurs[nom] = e.value.trim();
    try {
      dit.textContent = await envoyer(valeurs);
      // Les champs se vident APRÈS une réussite seulement : un refus qui effacerait ce
      // qu'on vient de taper ferait retaper une traduction entière.
      for (const e of Object.values(entrees)) e.value = "";
    } catch (e) {
      dit.textContent = "";
      dire("alerte", e.message);
    }
  });

  bloc.append(bouton, dit);
  const legende = document.createElement("p");
  legende.className = "marge";
  legende.textContent = titre;
  const enveloppe = document.createElement("div");
  enveloppe.append(legende, bloc);
  return enveloppe;
}

function gestes(t) {
  const pli = document.createElement("details");
  pli.className = "gestes";
  const titre = document.createElement("summary");
  titre.textContent = "Ranger, classer, ajouter une version";
  pli.append(titre);

  // OÙ ELLE EST DÉJÀ CITÉE, et le moyen de défaire un rangement. Chargé à l'ouverture
  // seulement : la liste sert à lire, et une requête par résultat pour un pli fermé
  // coûterait pour rien. Le retrait se fait en deux clics — le premier ANNONCE ce qui
  // partirait, le second confirme avec l'annonce sous les yeux — exactement le geste
  // de `ranger --retirer`, qui n'écrit pas sans `--ecrire`.
  const usages = document.createElement("div");
  usages.className = "usages";
  const montrerLesUsages = async () => {
    usages.replaceChildren();
    const legende = document.createElement("p");
    legende.className = "marge";
    let liste;
    try { liste = (await appeler("/api/usages", { version: t.version })).usages; }
    catch (e) { dire("alerte", e.message); return; }
    legende.textContent = liste.length
      ? `Déjà citée ${liste.length} fois :`
      : "Citée dans aucun travail encore.";
    usages.append(legende);
    for (const u of liste) {
      const ligne = document.createElement("p");
      ligne.className = "usage";
      const mots = document.createElement("span");
      mots.textContent = ligneDUsage(u);
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.textContent = "Retirer…";
      const dit = document.createElement("span");
      dit.className = "fait";
      let annonce = false;
      bouton.addEventListener("click", async () => {
        try {
          const r = await appeler("/api/retirer", {}, { usage: u.id, ...(annonce ? { ecrire: true } : {}) });
          dit.textContent = phraseDuRetrait(r);
          if (r.ecrit) { bouton.remove(); return; }
          annonce = true;
          bouton.textContent = "Confirmer le retrait";
        } catch (e) {
          dire("alerte", e.message);
        }
      });
      ligne.append(mots, " ", bouton, " ", dit);
      usages.append(ligne);
    }
  };
  pli.addEventListener("toggle", () => { if (pli.open) void montrerLesUsages(); });
  pli.append(usages);

  pli.append(geste("Dans quel travail, et pour établir quoi",
    [{ nom: "collection", invite: "Chapitre I", taille: 18 },
     { nom: "tri", invite: "forme à trier, si elle diffère", taille: 22 },
     { nom: "claim", invite: "ce que cette citation établit", taille: 30 }],
    "Ranger",
    async (v) => {
      const r = await appeler("/api/ranger", { version: t.version, ...v });
      // La liste du dessus se remet à jour : l'usage qu'on vient de poser y est.
      void montrerLesUsages();
      return `rangée dans « ${r.collection} » — ${r.usages} usage(s)`;
    }));

  pli.append(geste("Sous quel thème, et sous quelle forme on le range",
    [{ nom: "tag", invite: "mimèsis", taille: 18 },
     { nom: "tri", invite: "forme à trier, si elle diffère", taille: 26 }],
    "Classer",
    async (v) => {
      const r = await appeler("/api/classer", { version: t.version, ...v });
      return `ce passage porte : ${r.themes.join(", ") || "plus aucun thème"}`;
    }));

  pli.append(geste("Une autre version du MÊME passage — la traduction, la translittération",
    [{ nom: "langue", invite: "fr", taille: 4 },
     { nom: "page", invite: "p.", taille: 5 },
     { nom: "traducteur", invite: "qui l'a faite", taille: 14 },
     { nom: "texte", invite: "le texte de cette version", long: true }],
    "Ajouter",
    async (v) => {
      const r = await appeler("/api/versionner", { version: t.version, ...v });
      // Le traducteur se dit avec sa langue : c'est ce qui distingue deux traductions
      // françaises du même passage, et la seule chose que l'écran ait à montrer d'elles.
      return `ce passage porte ${r.versions.length} version(s) : ` +
             r.versions.map((x) => x.langue + (x.traducteurs?.length ? ` (trad. ${x.traducteurs.join(", ")})` : ""))
               .join(", ");
    }));

  return pli;
}

// ─── citer ────────────────────────────────────────────────────────────────────

async function copierCitation(t, ou) {
  ou.textContent = "…";
  try {
    const { rendus, avis } = await appeler("/api/rendu", {
      version: t.version, profil: $("profils").value, style: $("styles").value,
    });
    const rendu = rendus[0];
    const formes = presseCitation(rendu);
    // Les deux représentations à la fois : c'est la promesse de REN-1. Word et
    // LibreOffice prennent le HTML et gardent les italiques et les insécables ; un
    // éditeur de texte prend le brut et ne reçoit pas de balisage.
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([formes["text/html"]], { type: "text/html" }),
        "text/plain": new Blob([formes["text/plain"]], { type: "text/plain" }),
      }),
    ]);
    ou.textContent = rendu.parStyle ? "copiée, avec sa référence" : "copiée";
    // Une référence appauvrie ne se distingue pas d'une complète à la lecture : si le
    // noyau a quelque chose à en dire, il faut le montrer ici.
    if (avis.length) dire("alerte", avis.map((a) => a.message).join("\n\n"));
  } catch (e) {
    ou.textContent = "";
    dire("alerte", e.message);
  }
}

// ─── mise en marche ───────────────────────────────────────────────────────────

$("recherche").addEventListener("submit", (ev) => { ev.preventDefault(); void chercher(); });

// Arriver avec une recherche déjà écrite : c'est par là que l'écran de saisie renvoie
// pour vérifier qu'une citation qu'on vient d'entrer se retrouve VRAIMENT. Un lien qui
// remplirait la case sans chercher demanderait un clic de plus pour répondre à la seule
// question qu'il pose.
if (demande("mots")) { $("mots").value = demande("mots"); void chercher(); }
$("suite").addEventListener("click", () => void chercher(true));

poserLesFacettes().catch((e) => dire("alerte", e.message));
