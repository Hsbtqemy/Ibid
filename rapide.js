// IHM-3 — la saisie rapide : copier, un raccourci, la page, Entrée.
//
// La page n'a aucun accès au presse-papier : c'est l'appli qui le lit, au moment du
// raccourci et jamais avant, et qui le donne par l'événement `ibid:texte`. Le reste est la
// saisie ordinaire — même route, mêmes refus, mêmes propositions qu'on n'applique pas seul.
//
// Un texte déjà en cours n'est JAMAIS remplacé sans qu'on le demande.

import { appeler } from "./appel.js";
import { poserLeChampLivre } from "./livre.js";
import { phraseDesDefauts, ligneDuDoublon } from "./vue.js";

const $ = (id) => document.getElementById(id);
const canal = new BroadcastChannel("ibid");
const dire = (id, texte) => { $(id).textContent = texte ?? ""; $(id).hidden = !texte; };

/** @type {ReturnType<typeof poserLeChampLivre> | null} */
let livre = null;
let recu = "";       // le dernier texte donné par l'appli
let enAttente = "";  // celui qui attend qu'on le prenne
let propositions = null;
let tour = 0, minuterie = null, enCours = false;

if (/Mac/.test(navigator.platform)) $("touche").textContent = "Cmd";

function prendre(texte) {
  recu = texte;
  enAttente = "";
  $("arrive").hidden = true;
  $("texte").value = texte;
  void proposer();
  // Le texte est là : ce qui manque est la page.
  (texte ? $("page") : $("texte")).focus();
}

window.addEventListener("ibid:texte", (ev) => {
  const texte = String(/** @type {CustomEvent} */ (ev).detail ?? "").trim();
  dire("dit", "");
  if (!texte || texte === $("texte").value.trim() || texte === recu) return;
  // Vide, ou tel qu'il avait été donné : rien de tapé ne se perd.
  if (!$("texte").value.trim() || $("texte").value === recu) prendre(texte);
  else { enAttente = texte; $("arrive").hidden = false; }
});
$("prendre").addEventListener("click", () => prendre(enAttente));

async function proposer() {
  const moi = ++tour;
  const texte = $("texte").value;
  let r = null;
  if (texte.trim()) {
    try { r = await appeler("/api/saisie/proposer", {}, { texte, langue: $("langue").value }); }
    catch { /* une proposition qui échoue ne bloque pas la saisie */ }
  }
  if (moi !== tour) return;
  propositions = r;
  $("defauts").hidden = !r?.defauts.length;
  $("defauts-phrase").textContent = r ? phraseDesDefauts(r.defauts) : "";
  $("langue-proposee").hidden = !r?.langue;
  $("langue-nom").textContent = r?.langue?.libelle ?? "";
  const d = r?.approchant.doublons[0];
  dire("doublon", d ? `Approchant — ${ligneDuDoublon(d)}` : "");
}
$("texte").addEventListener("input", () => { clearTimeout(minuterie); minuterie = setTimeout(() => void proposer(), 400); });
$("langue").addEventListener("change", () => void proposer());
/** La réparation demandée : l'enregistrement l'attend, sinon il partirait avec le texte d'avant. */
let reparation = Promise.resolve();
$("reparer").addEventListener("click", () => { reparation = reparer(); });
async function reparer() {
  try {
    const { texte } = await appeler("/api/saisie/reparer", {}, { texte: $("texte").value, genres: propositions.defauts.map((d) => d.genre) });
    $("texte").value = texte;
    void proposer();
  } catch (e) { dire("alerte", e.message); }
}
$("langue-appliquer").addEventListener("click", () => { $("langue").value = propositions.langue.etiquette; void proposer(); });

async function enregistrer() {
  if (enCours) return;
  dire("alerte", "");
  // Un livre tapé et pas choisi serait perdu en silence : la citation entrerait sans source.
  if ($("livre").value.trim() && !livre?.aUnLivre()) {
    dire("alerte", "Choisir le livre dans la liste, ou « le nommer à la main ». Vider le champ pour enregistrer sans livre.");
    $("livre").focus();
    return;
  }
  enCours = true;
  $("enregistrer").disabled = true;
  try {
    await reparation;
    const tag = $("tag").value.trim();
    const r = await appeler("/api/citer", {}, {
      texte: $("texte").value, langue: $("langue").value, ...(livre?.champs() ?? {}), page: $("page").value,
      ...(tag ? { tags: [tag] } : {}),
    });
    // Ce que la base a écrit, pas ce qu'on croit avoir envoyé.
    const debut = r.texte.length > 60 ? `${r.texte.slice(0, 60)}…` : r.texte;
    dire("dit", `Enregistrée : ${debut} — ${[r.source ?? "sans livre", r.page && `p. ${r.page}`].filter(Boolean).join(", ")}`);
    $("texte").value = "";
    $("page").value = "";
    void proposer();
    canal.postMessage("saisie");
    if (enAttente) prendre(enAttente); else $("texte").focus();
    try { livre?.recharger((await appeler("/api/saisie")).editions); } catch { /* la liste d'avant reste juste */ }
  } catch (e) {
    dire("alerte", e.message);
  } finally {
    enCours = false;
    $("enregistrer").disabled = false;
  }
}

$("rapide").addEventListener("submit", (ev) => { ev.preventDefault(); void enregistrer(); });
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); void enregistrer(); }
  // La liste des livres se ferme d'abord : elle a déjà pris cette touche.
  else if (ev.key === "Escape" && !ev.defaultPrevented) window.close();
});
canal.addEventListener("message", (ev) => { if (ev.data === "base") window.close(); });

(async () => {
  try {
    const [quoi, derniere, concepts] = await Promise.all([
      appeler("/api/saisie"), appeler("/api/saisie/derniere"), appeler("/api/concepts"),
    ]);
    livre = poserLeChampLivre({ editions: quoi.editions });
    if (derniere.livre) livre.reprendre(derniere.livre);
    $("langue").value = derniere.langue;
    $("tags-connus").replaceChildren(...concepts.map((c) => new Option(c.label)));
    void proposer();
  } catch (e) { dire("alerte", e.message); }
})();
