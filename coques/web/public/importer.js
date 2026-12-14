// IHM-1 / IMP-1 — recueillir une liseuse depuis l'écran.
//
// Le geste de la commande `recueillir`, et le même défaut : d'abord annoncer, écrire
// ensuite et seulement sur demande. L'annonce n'est pas une politesse — c'est le seul
// moment où l'on voit qu'un fichier Kindle sans langue entrera en « und », ou qu'un
// ouvrage ressemble à une notice de Zotero.
//
// Les deux appels envoient LE MÊME FICHIER, et c'est voulu : le service ne garde rien
// entre eux. Changer quoi que ce soit après l'annonce — le fichier, la langue,
// l'appareil — la retire, et il faut la redemander : on n'écrit jamais autre chose que
// ce qu'on a vu annoncé.

import { phraseDeLEtat, lignesDuRecueil, avisDuRecueil } from "/vue.js";
import { appeler, envoyerDesOctets } from "/appel.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

let annonce = null;
/** D'où vient l'annonce affichée : le fichier choisi, ou Apple Books sur ce Mac. Écrire
 *  reprend la MÊME source — jamais l'autre. */
let source = null;

function retirer() {
  annonce = null;
  $("annonce").hidden = true;
}

for (const id of ["fichier", "langue", "nom"]) $(id).addEventListener("input", retirer);

const parametres = (ecrire, depuis) => ({
  langue: $("langue").value.trim(),
  nom: $("nom").value.trim(),
  ...(depuis === "apple-books" ? { source: "apple-books" } : {}),
  ...(ecrire ? { ecrire: "oui" } : {}),
});

function montrer(r) {
  const ecrit = r.rapport.ecrit;
  $("titre").textContent = ecrit
    ? "Écrit."
    : r.rapport.nouveaux || r.rapport.majes
      ? "Rien n'est encore écrit. Voici ce qui entrerait :"
      : "Rien n'est encore écrit, et rien de nouveau n'entrerait :";
  $("lignes").replaceChildren(...lignesDuRecueil(r).flatMap(([k, v]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    return [dt, dd];
  }));
  $("avis").replaceChildren(...avisDuRecueil(r).map((a) => {
    const p = document.createElement("p");
    p.className = "alerte";
    p.textContent = a;
    return p;
  }));
  $("ouvrages").replaceChildren(...r.parOuvrage.map((o) => {
    const li = document.createElement("li");
    li.textContent = `${o.ouvrage} — ${o.surlignages}`;
    return li;
  }));
  $("details").hidden = !r.parOuvrage.length;
  // Écrire n'a de sens que s'il y a quelque chose à écrire, et une seule fois.
  $("ecrire").hidden = ecrit || !(r.rapport.nouveaux || r.rapport.majes);
  $("annonce").hidden = false;
}

async function envoyer(ecrire, depuis) {
  dire("alerte", "");
  const fichier = $("fichier").files[0];
  if (depuis === "fichier" && !fichier) return dire("alerte", "aucun fichier choisi.");
  const bouton = ecrire ? $("ecrire") : depuis === "apple-books" ? $("apple-books") : $("voir");
  // L'annonce affichée ne vaut plus dès qu'on redemande : elle disparaît pendant l'appel
  // plutôt que de rester sous les yeux avec des chiffres d'avant.
  retirer();
  bouton.disabled = true;
  try {
    const octets = depuis === "apple-books" ? new Uint8Array(0) : await fichier.arrayBuffer();
    const r = await envoyerDesOctets("/api/recueillir", octets, parametres(ecrire, depuis));
    annonce = r;
    source = depuis;
    montrer(r);
    if (ecrire) dire("etat", phraseDeLEtat(await appeler("/api/etat")));
  } catch (e) {
    retirer();
    dire("alerte", e.message);
  } finally {
    bouton.disabled = false;
  }
}

$("choix").addEventListener("submit", (e) => { e.preventDefault(); envoyer(false, "fichier"); });
$("apple-books").addEventListener("click", () => envoyer(false, "apple-books"));
$("ecrire").addEventListener("click", () => { if (annonce) envoyer(true, source); });

appeler("/api/etat").then((etat) => dire("etat", phraseDeLEtat(etat)))
  .catch((e) => dire("alerte", e.message));
