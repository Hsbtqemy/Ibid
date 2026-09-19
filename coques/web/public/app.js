// IHM-1 — l'écran.
//
// Il affiche, il ne décide pas. Ce qui est exhaustif, comment un locator s'annonce, où
// vont les insécables, dans quel sens s'écrit une langue : tout cela arrive déjà décidé.
// Ce fichier ne fait que du DOM et des appels ; ce qu'il formule vit dans `vue.js`, qui
// s'éprouve sans navigateur.

import {
  phraseDuCompte, suivante, margeDe, presseCitation, phraseDeLEtat, alerteDIndex,
  phraseDesMuettes,
} from "/vue.js";

// Le jeton arrive par l'adresse, une seule fois, et n'y reste pas : il passe ensuite par
// un en-tête, ce qui rend chaque appel non simple — donc hors de portée d'une page tierce,
// qui ne saurait pas le poser. L'effacer de la barre d'adresse évite aussi qu'il parte
// dans un signet ou une copie d'écran.
const jeton = new URL(location.href).searchParams.get("jeton") ?? "";
history.replaceState(null, "", location.pathname);

const $ = (id) => document.getElementById(id);

async function appeler(chemin, parametres = {}) {
  const url = new URL(chemin, location.origin);
  for (const [cle, valeur] of Object.entries(parametres))
    for (const v of [valeur].flat()) if (v) url.searchParams.append(cle, v);
  const r = await fetch(url, { headers: { "Sitacion-Jeton": jeton } });
  const corps = await r.json();
  if (!r.ok) throw new Error(corps.erreur ?? `erreur ${r.status}`);
  return corps;
}

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

// ─── ce qu'on sait de la base ─────────────────────────────────────────────────

async function poserLesFacettes() {
  const [etat, concepts, cols, styles] = await Promise.all([
    appeler("/api/etat"), appeler("/api/concepts"), appeler("/api/collections"),
    appeler("/api/styles"),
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
    langue: $("langues").value,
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
  p.textContent = t.texte;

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

  li.append(p, marge, ...(note ? [note] : []), actions);
  return li;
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
$("suite").addEventListener("click", () => void chercher(true));

poserLesFacettes().catch((e) => dire("alerte", e.message));
