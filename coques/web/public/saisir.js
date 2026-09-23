// IHM-1 / MOD-1 — saisir une citation depuis l'écran.
//
// Le geste qui manquait pour que le produit tienne debout sans terminal. Chercher, citer
// et réviser se faisaient déjà à l'écran ; ENTRER une citation demandait encore
// `npm run citer -- --systeme stephanus --composantes "514 a" …`, ce qui revient à dire
// que l'outil ne sait pas faire la seule chose par laquelle on commence.
//
// L'écran ne décide de rien, et cette fois la phrase est à prendre au pied de la lettre :
// la lecture des rangs, le libellé qu'on déduit, le refus d'une adresse à moitié donnée,
// la clé de tri, la clé de repli — tout vient de `adresseDemandee` et de `saisir`, les
// mêmes que les deux commandes appellent. Le formulaire est un « comment s'appelle ce
// champ ? » de plus, pas une seconde façon de lire une adresse.
//
// ─── Ce que cet écran ne fait PAS, et pourquoi ────────────────────────────────
//
// Il ne va pas chercher une source chez Zotero. Les sources qu'il propose sont celles du
// CACHE LOCAL, déjà rapatriées ; rapatrier demande le réseau et reste une commande.
// « L'écran s'ouvre et fonctionne sans aucun accès au réseau » est une case cochée de
// cette fiche, et un champ de commodité ne la décoche pas.
//
// ─── Le reçu ──────────────────────────────────────────────────────────────────
//
// Il ne dit pas « enregistré ». Il relit ce que la base a écrit et le montre, clé de tri
// comprise : c'est la seule chose qui distingue une adresse qui s'ordonnera comme on
// l'espère d'une adresse qui s'ordonnera après tout le reste, et le libellé est impeccable
// dans les deux cas.

import { lignesDuRecu, phraseDeLaTrouvabilite, phraseDeLEtat, libelleSansSource }
  from "/vue.js";
import { appeler } from "/appel.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

function options(select, liste, vide) {
  select.replaceChildren();
  const rien = new Option(vide, "");
  select.append(rien);
  for (const x of liste) select.append(new Option(x.libelle, x.id));
}

async function garnir() {
  const [etat, quoi] = await Promise.all([appeler("/api/etat"), appeler("/api/saisie")]);
  dire("etat", phraseDeLEtat(etat));
  options($("systeme"), quoi.systemes, "aucune");
  // Les sources qu'on peut choisir sont celles que la base tient déjà : ce que l'import
  // a rapatrié de Zotero, et ce qu'on a nommé soi-même. La phrase vit dans `vue.js`,
  // parce que l'écran d'océrisation dit la même chose et que les deux avaient divergé.
  options($("edition"), quoi.editions, libelleSansSource(quoi.editions.length));
  // Les rôles viennent du NOYAU, comme les systèmes : les réécrire ici en ferait une
  // seconde liste, et le schéma en a déjà une sous forme de CHECK.
  $("role").replaceChildren(...quoi.roles.map((r) => new Option(r, r)));
  $("role").value = "original";
}

function montrerLeRecu(recu) {
  $("recu-texte").textContent = recu.texte;
  // `lang` ET `dir`, portés par l'élément, et le second vient du noyau. Sans `lang`, un
  // navigateur rend le grec et le français avec la même fonte de secours et les esprits du
  // polytonique se perdent ; sans `dir`, l'hébreu s'affiche à l'envers — au seul instant
  // où l'on regarde justement si le texte est entré comme il faut.
  $("recu-texte").lang = recu.langue;
  $("recu-texte").dir = recu.sens;
  const dl = $("recu-lignes");
  dl.replaceChildren();
  for (const [quoi, valeur] of lignesDuRecu(recu)) {
    const dt = document.createElement("dt");
    dt.textContent = quoi;
    const dd = document.createElement("dd");
    dd.textContent = valeur;
    dl.append(dt, dd);
  }
  const t = phraseDeLaTrouvabilite(recu);
  const p = $("recu-trouvable");
  p.textContent = t.texte;
  p.className = t.grave ? "alerte" : "discret";
  // Le lien qui la retrouve : la clé de repli est ce par quoi elle se cherche, et une
  // citation muette n'a rien à proposer.
  //
  // DES MOTS ENTIERS, et non les quarante premiers caractères : une coupe au milieu d'un
  // mot donne un mot qui n'est dans aucun index, et le lien qui promet de retrouver la
  // citation ne retrouve rien. Un lien qui ment sur la seule chose qu'il vérifie est pire
  // que pas de lien.
  const lien = $("recu-lien");
  lien.hidden = t.grave;
  lien.href = `/?mots=${encodeURIComponent(recu.repli.split(/\s+/).filter(Boolean).slice(0, 6).join(" "))}`;
  $("recu").hidden = false;
}

$("saisie").addEventListener("submit", async (e) => {
  e.preventDefault();
  dire("alerte", "");
  // Le reçu de la PRÉCÉDENTE s'en va tout de suite, et pas seulement en cas de refus :
  // pendant l'appel, le texte est déjà effacé du formulaire et l'ancien reçu est encore
  // là. On lit alors le reçu d'une citation pour celui d'une autre, et c'est le seul
  // endroit de l'écran qui serve à vérifier ce qui a été écrit.
  $("recu").hidden = true;
  const champs = {
    texte: $("texte").value,
    langue: $("langue").value,
    edition: $("edition").value,
    page: $("page").value,
    systeme: $("systeme").value,
    composantes: $("composantes").value,
    "jusqu-a": $("jusqu-a").value,
    libelle: $("libelle").value,
    role: $("role").value,
    oeuvre: $("oeuvre").value,
    "oeuvre-tri": $("oeuvre-tri").value,
    auteur: $("auteur").value,
    "auteur-tri": $("auteur-tri").value,
    // Qui a fait cette version. Le rôle décide si ça a un sens, et c'est le noyau qui
    // le dit : un original avec un traducteur revient en refus, pas en 500.
    traducteur: $("traducteur").value,
    "traducteur-tri": $("traducteur-tri").value,
  };
  // Le bouton se ferme le temps de l'appel. Deux clics pressés écrivent DEUX citations,
  // identiques et indiscernables, et rien ne le dit : c'est le doublon silencieux, la
  // même famille de défauts que tout le reste de cette semaine.
  const bouton = e.submitter ?? $("saisie").querySelector("button");
  bouton.disabled = true;
  try {
    const recu = await appeler("/api/citer", {}, champs);
    montrerLeRecu(recu);
    // CE QUI PINCE LA CITATION À UN ENDROIT DU TEXTE S'EFFACE ; ce qui la rattache à une
    // source RESTE. La distinction n'est pas une commodité, c'est une garde.
    //
    // On saisit plusieurs citations du même livre à la suite : retaper le système, la
    // langue et la source à chaque fois est la friction qui fait retourner au terminal.
    // Mais garder les rangs, la borne haute, le libellé et la page donnerait à la citation
    // SUIVANTE l'adresse de la précédente — deux passages qui se disent tous les deux
    // « Il. I, 1–7 », sans un mot. Ces champs-là restent sous les yeux et hors du regard :
    // l'œil va au texte qu'on vient de coller, pas au formulaire qu'on croit avoir rempli.
    // L'ŒUVRE ET SON AUTEUR RESTENT, comme la source et la langue : on saisit plusieurs
  // citations de la même œuvre à la suite. Ils ne PINCENT pas la citation à un endroit du
  // texte — c'est ce qui les distingue des rangs et du libellé, qui s'effacent.
  for (const id of ["texte", "composantes", "jusqu-a", "libelle", "page"]) $(id).value = "";
    $("texte").focus();
  } catch (x) {
    // Un refus du noyau est une manœuvre à corriger, et il nomme déjà ce qu'il faut
    // faire. Le reçu précédent disparaît : laisser à l'écran le reçu d'une autre
    // citation à côté d'un refus est la plus mauvaise façon de répondre « non ».
    $("recu").hidden = true;
    dire("alerte", x.message);
  } finally {
    bouton.disabled = false;
  }
});

garnir().catch((x) => dire("alerte", x.message));
