// IHM-1 / MEM-1 — l'écran de révision.
//
// Le second verbe du produit, et le PREMIER ÉCRAN QUI ÉCRIT. Tout ce qui décide vit dans
// le noyau : l'ordre des cartes, ce qui s'affiche au recto, la typographie du texte, la
// prochaine échéance. L'écran demande, montre, et rapporte la note.
//
// Le recto ET le verso arrivent ensemble, en une seule réponse. Ce n'est pas une
// optimisation : demander le verso séparément relancerait `prochaine`, qui pourrait
// rendre une AUTRE carte — une minute a passé, une échéance est tombée — et l'on
// retournerait alors une carte qui n'est pas celle qu'on regarde. Le verso vit donc dans
// la page, caché, ce qui est sans conséquence : c'est sa propre base qu'on révise.

import { phraseDesDues, libelleDeLaNote } from "/vue.js";

const jeton = new URL(location.href).searchParams.get("jeton") ?? "";
history.replaceState(null, "", location.pathname);

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

async function appeler(chemin, parametres = {}, corps) {
  const url = new URL(chemin, location.origin);
  for (const [c, v] of Object.entries(parametres)) if (v) url.searchParams.set(c, v);
  const r = await fetch(url, {
    method: corps === undefined ? "GET" : "POST",
    headers: {
      // Pas d'en-tête vide : une page ouverte par un lien n'a plus le jeton dans son
      // adresse, et le cookie le porte très bien. Un en-tête vide DIT quelque chose —
      // « voici mon jeton, il est vide » — là où son absence laisse chercher ailleurs.
      ...(jeton ? { "Ibid-Jeton": jeton } : {}),
      ...(corps === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
  });
  const rendu = await r.json();
  if (!r.ok) throw new Error(rendu.erreur ?? `erreur ${r.status}`);
  return rendu;
}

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
    n.textContent = b.bloc ? b.texte : `« ${b.texte} »`;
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

function cacherLaCarte() {
  courante = null;
  $("carte").hidden = true;
  $("verso").hidden = true;
  $("notes").hidden = true;
  $("retourner").hidden = false;
}

async function suivante() {
  dire("alerte", "");
  cacherLaCarte();
  const { carte, ecartees } = await appeler("/api/memo/carte", {
    mode: $("mode").value, profil: $("profils").value,
  });

  // Ce qui ne se présente pas est NOMMÉ, jamais tu : une carte cassée n'éteint pas la
  // séance, et qui la voit peut aller la réparer.
  $("ecartees").hidden = !ecartees.length;
  $("ecartees").replaceChildren(...ecartees.map((e) => {
    const p = document.createElement("p");
    p.textContent = `${e.libelle} — ${e.pourquoi}`;
    return p;
  }));

  if (!carte) {
    $("fini").hidden = false;
    $("fini").textContent = $("mode").value
      ? "Rien n'est dû dans ce mode."
      : "Rien n'est dû. À demain.";
    return;
  }
  $("fini").hidden = true;
  courante = carte;
  $("mode-de-la-carte").textContent = carte.libelle;
  peindre($("recto"), carte.recto);
  peindre($("verso"), carte.verso);
  $("carte").hidden = false;
}

async function etat() {
  const e = await appeler("/api/memo/etat");
  $("etat").textContent = phraseDesDues(e);
}

$("retourner").addEventListener("click", () => {
  $("verso").hidden = false;
  $("notes").hidden = false;
  $("retourner").hidden = true;
});

for (const b of document.querySelectorAll("button.note"))
  b.addEventListener("click", async () => {
    if (!courante) return;
    const note = Number(b.dataset.note);
    try {
      const r = await appeler("/api/memo/repondre", {}, { carte: courante.id, note });
      // Ce que le noyau a décidé, pas ce que l'écran suppose : l'échéance vient de FSRS.
      dire("alerte", "");
      $("etat").textContent = phraseDesDues({ total: r.total, parMode: [] })
        + ` · ${libelleDeLaNote(note)}, revue le ${new Date(r.due).toLocaleDateString("fr")}`;
      await suivante();
    } catch (e) {
      dire("alerte", e.message);
    }
  });

$("mode").addEventListener("change", () => void suivante().catch((e) => dire("alerte", e.message)));
$("profils").addEventListener("change", () => void suivante().catch((e) => dire("alerte", e.message)));

(async () => {
  try {
    const { profils } = await appeler("/api/etat");
    $("profils").replaceChildren(...profils.map((n) => new Option(n, n, n === "francais",
                                                                  n === "francais")));
    const e = await appeler("/api/memo/etat");
    $("etat").textContent = phraseDesDues(e);
    $("mode").append(...e.parMode.map((m) => new Option(`${m.libelle} (${m.dues})`, m.mode)));
    await suivante();
  } catch (e) {
    dire("alerte", e.message);
  }
  void etat;
})();
