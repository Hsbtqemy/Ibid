// IHM-1 / MEM-1 — l'écran Réviser (spécification des écrans, §8).
//
// Le second verbe du produit, et le PREMIER ÉCRAN QUI ÉCRIT. Tout ce qui décide vit dans
// le noyau : l'ordre des cartes, ce qui s'affiche au recto, la typographie du texte, la
// prochaine échéance, ce qui est « dans un travail ». L'écran demande, montre, et rapporte
// la note.
//
// Le recto ET le verso arrivent ensemble, en une seule réponse. Ce n'est pas une
// optimisation : demander le verso séparément relancerait `prochaine`, qui pourrait
// rendre une AUTRE carte — une minute a passé, une échéance est tombée — et l'on
// retournerait alors une carte qui n'est pas celle qu'on regarde. Le verso vit donc dans
// la page, caché, ce qui est sans conséquence : c'est sa propre base qu'on révise.
//
// La progression se compte ici, et c'est le seul compte que l'écran tienne : combien de
// cartes on a notées depuis qu'on a ouvert la séance. Ce qui reste dû vient du noyau.

import {
  libelleDeLaNote, titreDeLaSeance, detailDeLaSeance, positionDeLaCarte, etatDeFinDeSeance,
  quandTombe, libelleDuProfil,
} from "./vue.js";
import { appeler } from "./appel.js";
import { poserLeTexte } from "./marques.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

/** Un bloc, tel que le noyau le rend. L'écran ne décide de rien : il sait seulement
 *  qu'une citation se met en gros et une référence en petit. */
function bloc(b) {
  const n = document.createElement("p");
  n.className = b.quoi;
  if (b.quoi === "citation") {
    // `lang` ET `dir`, portés par l'élément, et le second vient du noyau : le navigateur
    // devinerait d'après les caractères, et une citation hébraïque peut commencer par un
    // chiffre.
    n.lang = b.langue;
    n.dir = b.sens;
    poserLeTexte(n, b.texte, b.marques, ...(b.bloc ? [] : ["« ", " »"]));
    if (b.aVerifier) {
      const marque = document.createElement("span");
      marque.className = "marque";
      // Apprendre par cœur un texte qu'aucun humain n'a relu, c'est apprendre une faute
      // possible. La marque se voit ici autant qu'ailleurs.
      marque.textContent = " à vérifier";
      n.append(marque);
    }
  } else {
    n.textContent = b.quoi === "reference" ? `— ${b.texte}` : b.texte;
  }
  return n;
}

const peindre = (ou, blocs) => {
  ou.replaceChildren(...blocs.map(bloc));
};

let courante = null;
/** Les cartes notées depuis l'ouverture de la séance, ou depuis le dernier changement de
 *  filtre — changer de travail ouvre une autre séance. */
let vues = 0;
let restant = 0;

const filtre = () => ({ mode: $("mode").value, travail: $("travail").value });

function cacherLaCarte() {
  courante = null;
  $("carte").hidden = true;
  $("verso").hidden = true;
  $("notes").hidden = true;
  $("retourner").hidden = false;
}

function progression() {
  const p = $("progression");
  const total = vues + restant;
  p.hidden = !total;
  p.setAttribute("aria-valuemax", String(total));
  p.setAttribute("aria-valuenow", String(vues));
  p.setAttribute("aria-valuetext", `${vues} sur ${total}`);
  p.firstElementChild.style.width = total ? `${(100 * vues) / total}%` : "0";
}

/** Le menu garde ce qui est choisi, et se regarnit de ce que le noyau compte. */
function garnir(select, options, valeur) {
  select.replaceChildren(new Option("tous", ""), ...options.map(([v, texte]) => new Option(texte, v)));
  select.value = options.some(([v]) => v === valeur) ? valeur : "";
}

async function etat() {
  const f = filtre();
  const e = await appeler("/api/memo/etat", f);
  restant = e.total;
  $("titre-seance").textContent = titreDeLaSeance(e);
  $("detail-seance").textContent = detailDeLaSeance(e) ? `— ${detailDeLaSeance(e)}` : "";
  garnir($("mode"), e.parMode.map((m) => [m.mode, `${m.libelle} (${m.dues})`]), f.mode);
  garnir($("travail"), e.travaux.map((t) => [t.id, `${t.libelle} (${t.dues})`]), f.travail);
  progression();
  return e;
}

async function suivante() {
  dire("alerte", "");
  cacherLaCarte();
  const e = await etat();
  const { carte, ecartees } = await appeler("/api/memo/carte", { ...filtre(), profil: $("profils").value });

  // Ce qui ne se présente pas est NOMMÉ, jamais tu : une carte cassée n'éteint pas la
  // séance, et qui la voit peut aller la réparer.
  $("ecartees").hidden = !ecartees.length;
  $("ecartees").replaceChildren(...ecartees.map((x) => {
    const p = document.createElement("p");
    p.textContent = `${x.libelle} — ${x.pourquoi}`;
    return p;
  }));

  if (!carte) {
    const fin = etatDeFinDeSeance(e.prochaine, filtre());
    $("fini-titre").textContent = fin.titre;
    $("fini-phrase").textContent = fin.phrase;
    $("fini-action").textContent = fin.action;
    $("fini").hidden = false;
    return;
  }
  $("fini").hidden = true;
  courante = carte;
  $("position").textContent = positionDeLaCarte(carte.libelle, vues, restant);
  peindre($("recto"), carte.recto);
  peindre($("verso"), carte.verso);
  $("carte").hidden = false;
  $("retourner").focus({ preventScroll: true });
}

function retourner() {
  if (!courante || !$("verso").hidden) return;
  $("verso").hidden = false;
  $("notes").hidden = false;
  $("retourner").hidden = true;
  $("notes").querySelector("[data-note='3']").focus({ preventScroll: true });
}

async function noter(note) {
  if (!courante) return;
  const carte = courante;
  courante = null;
  try {
    const r = await appeler("/api/memo/repondre", {}, { carte: carte.id, note });
    // Ce que le noyau a décidé, pas ce que l'écran suppose : l'échéance vient de FSRS.
    vues++;
    // Le total de la base, pas celui du filtre : c'est lui que la pastille du bandeau dit.
    document.dispatchEvent(new CustomEvent("ibid:dues", { detail: r.total }));
    dire("note-dite", `${libelleDeLaNote(note)} · revient ${quandTombe(r.due)}`);
    await suivante();
  } catch (e) {
    courante = carte;
    dire("alerte", e.message);
  }
}

$("retourner").addEventListener("click", retourner);
for (const b of document.querySelectorAll("button.note"))
  b.addEventListener("click", () => noter(Number(b.dataset.note)));

// Le clavier : Espace retourne, 1 à 4 notent. Jamais quand on écrit dans un champ ou
// qu'un menu a le focus — Espace y a déjà un sens.
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.("input, select, textarea")) return;
  if (e.key === " " && courante && $("verso").hidden) { e.preventDefault(); retourner(); }
  else if (/^[1-4]$/.test(e.key) && courante && !$("verso").hidden) { e.preventDefault(); noter(Number(e.key)); }
});

const changer = () => { vues = 0; dire("note-dite", ""); void suivante().catch((e) => dire("alerte", e.message)); };
$("mode").addEventListener("change", changer);
$("travail").addEventListener("change", changer);
$("profils").addEventListener("change", () => void suivante().catch((e) => dire("alerte", e.message)));

(async () => {
  try {
    const { profils } = await appeler("/api/etat");
    $("profils").replaceChildren(...profils.map((n) => new Option(libelleDuProfil(n), n, n === "francais", n === "francais")));
    await suivante();
  } catch (e) {
    dire("alerte", e.message);
  }
})();
