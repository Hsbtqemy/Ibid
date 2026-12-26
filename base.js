// IHM-1 — l'écran « Base et sauvegarde » (spécification des écrans, §9).
//
// L'écran ne décide de rien : la sauvegarde, la restauration dans une base neuve, le
// réindexage et le contrôle du numéro de bibliothèque sont dans le noyau, par les mêmes
// fonctions qu'en ligne de commande. Il montre ce qu'il faut voir pour s'y fier.

import { phraseDeLaSauvegarde, phraseDeLIndex, phraseDeLaBibliotheque, quandLisible, libelleDuProfil } from "./vue.js";
import { appeler } from "./appel.js";

const $ = (id) => document.getElementById(id);
const dire = (id, texte) => { const n = $(id); n.textContent = texte ?? ""; n.hidden = !texte; };

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (k === "texte") e.textContent = v;
    else e.setAttribute(k, v);
  }
  e.append(...enfants);
  return e;
}

let etat = null;

function dessiner() {
  const e = etat;
  $("base-nom").textContent = e.base.nom;
  $("base-chemin").textContent = e.base.chemin;

  const s = e.sauvegarde;
  $("sauvegarde-etat").textContent = phraseDeLaSauvegarde(s);
  $("sauvegarde-etat").classList.toggle("jamais", !s.derniere);
  if (document.activeElement !== $("sauvegarde-dossier")) $("sauvegarde-dossier").value = s.dossier ?? "";
  $("sauvegarde-dossier").title = s.parDefaut ? "le dossier « sauvegardes » à côté de la base" : "le dossier choisi";
  $("sauvegardes-connues").replaceChildren(...(s.derniere ? [new Option(s.derniere.fichier)] : []));

  $("index-etat").textContent = phraseDeLIndex(e.recherche);
  $("indexer").disabled = !e.recherche.perimees;
  $("indexer").title = e.recherche.perimees ? "" : "rien à recalculer : l'index est à jour";

  const z = e.zotero;
  $("zotero-etat").textContent = phraseDeLaBibliotheque(z) +
    (z.editions ? ` ${z.editions} livre${z.editions > 1 ? "s" : ""} viennent de Zotero, ${z.annotations} annotation${z.annotations > 1 ? "s" : ""} lue${z.annotations > 1 ? "s" : ""}.` : "");
  if (z.provenance === "environnement" && z.reglee && z.reglee !== z.bibliotheque)
    $("zotero-etat").textContent += ` Le numéro enregistré ici, ${z.reglee}, sert dès que la variable n'est plus posée.`;
  if (document.activeElement !== $("zotero-bibliotheque")) $("zotero-bibliotheque").value = z.reglee ?? "";
  $("zotero-bibliotheque").placeholder = z.reglee ? "" : (z.bibliotheque ?? "2979700");
  $("zotero-lectures").replaceChildren(...z.lectures.map((l) => element("li", {
    texte: `dernière lecture ${l.source === "local" ? "par l'API locale" : "par zotero.org"} : ${quandLisible(l.le)}`,
  })));

  $("lecture-etat").textContent = e.lecture
    ? `${e.lecture.nom}${e.lecture.langues.length ? ` — langues : ${e.lecture.langues.join(", ")}` : ""}.`
    : "Aucun moteur n'a été donné au service. Le relancer avec : npm run coque -- --executant outils/ocr/moteurs/ibid-ocr.json";

  $("styles-etat").textContent = e.styles.dossier
    ? `${e.styles.nombre} style${e.styles.nombre > 1 ? "s" : ""} CSL installé${e.styles.nombre > 1 ? "s" : ""} dans Zotero (${e.styles.dossier}).`
    : "Aucun dossier de styles Zotero trouvé : les références sortent dans la forme minimale.";
  $("profils-etat").textContent = `Profils typographiques : ${e.profils.map(libelleDuProfil).join(" · ")}.`;
}

async function charger() {
  try {
    etat = await appeler("/api/base");
    dessiner();
  } catch (x) {
    dire("alerte", x.message);
  }
}

$("sauvegarder").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  dire("sauvegarde-dit", "…");
  const dossier = $("sauvegarde-dossier").value.trim();
  try {
    const r = await appeler("/api/base/sauvegarder", {},
      dossier && dossier !== etat.sauvegarde.dossier ? { dossier } : {});
    dire("sauvegarde-dit", `Sauvegardée : ${r.fichier} — ${r.passages} citation${r.passages > 1 ? "s" : ""}.`);
    await charger();
  } catch (x) { dire("sauvegarde-dit", x.message); }
});

$("restaurer").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  dire("restaurer-dit", "…");
  try {
    await appeler("/api/base/restaurer", {}, { depuis: $("restaurer-depuis").value, vers: $("restaurer-vers").value });
    // Une autre base est ouverte : tout ce que la page montrait appartenait à l'autre.
    location.assign(location.pathname);
  } catch (x) { dire("restaurer-dit", x.message); }
});

$("indexer").addEventListener("click", async () => {
  dire("index-dit", "…");
  try {
    const r = await appeler("/api/base/indexer", {}, {});
    dire("index-dit", `${r.ecrites} clé${r.ecrites > 1 ? "s" : ""} recalculée${r.ecrites > 1 ? "s" : ""}.`);
    await charger();
  } catch (x) { dire("index-dit", x.message); }
});

$("zotero").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  dire("zotero-dit", "…");
  try {
    await appeler("/api/base/zotero", {}, { bibliotheque: $("zotero-bibliotheque").value });
    dire("zotero-dit", "Enregistré.");
    await charger();
  } catch (x) { dire("zotero-dit", x.message); }
});

void charger();

// ─── clair ou sombre : le réglage vit dans `apparence.js`, chargé par chaque écran ───
for (const i of document.querySelectorAll("input[name=apparence]")) {
  i.checked = i.value === globalThis.apparence.lire();
  i.addEventListener("change", () => globalThis.apparence.choisir(i.value));
}
