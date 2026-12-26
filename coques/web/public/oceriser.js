// IHM-1 / OCR-1 — océriser depuis l'écran, sans éditeur de texte.
//
// Le dernier geste qui demandait encore autre chose que cette fenêtre. En ligne de
// commande, il passe par `$VISUAL` : on y coupe le passage, on y corrige ce que la machine
// a mal lu, on enregistre en quittant. Ici, le texte proposé est dans la page, à côté de
// l'image, et la correction qu'on y fait EST la relecture — exactement la même phrase,
// sans l'éditeur.
//
// ─── Le geste en deux temps, et où la provenance est gardée ───────────────────
//
// Une requête HTTP n'attend pas qu'un humain ait lu. Le geste se coupe donc : le premier
// appel envoie l'image et rend ce que la machine a lu ; le second envoie le passage qu'on
// retient. La coupure est l'endroit où l'on pourrait perdre le nom du moteur — et sans
// l'image, ce nom est le seul recours pour retrouver un jour ce qu'un moteur fautif a
// produit. L'écran ne le renvoie donc PAS : il renvoie un jeton, et le noyau réenregistre
// le moteur qui a vraiment lu.
//
// ─── L'image ──────────────────────────────────────────────────────────────────
//
// Elle reste sous les yeux pendant qu'on coupe, et elle reste ICI : c'est le navigateur
// qui l'affiche, depuis le fichier choisi, sans la redemander. Côté service, elle ne
// survit pas à la lecture — l'atelier s'ouvre et se referme dans l'appel. C'est plus tenu
// que la ligne de commande, où la page vit jusqu'à la fermeture de l'éditeur.

import { lignesDuRecu, phraseDeLaTrouvabilite, phraseDeLEtat, libelleSansSource, libelleDuRole }
  from "/vue.js";
import { appeler, envoyerDesOctets } from "/appel.js";
import { poserLEditeur } from "/editeur.js";
import { poserLeTexte } from "/marques.js";

const $ = (id) => document.getElementById(id);

const dire = (id, texte) => {
  const n = $(id);
  n.textContent = texte ?? "";
  n.hidden = !texte;
};

function options(select, liste, vide) {
  select.replaceChildren(new Option(vide, ""));
  for (const x of liste) select.append(new Option(x.libelle, x.id));
}

poserLEditeur($("retenu"));

let lecture = null;
let objet = null;


async function garnir() {
  const [etat, quoi, ocr] = await Promise.all([
    appeler("/api/etat"), appeler("/api/saisie"), appeler("/api/ocr"),
  ]);
  dire("etat", phraseDeLEtat(etat));
  options($("systeme"), quoi.systemes, "aucune");
  options($("edition"), quoi.editions, libelleSansSource(quoi.editions.length));
  // Les rôles viennent du noyau, comme les systèmes et comme à l'écran de saisie.
  $("role").replaceChildren(...quoi.roles.map((r) => new Option(libelleDuRole(r), r)));
  $("role").value = "original";

  if (!ocr.executant) {
    // Un service lancé sans exécutant n'est pas en panne : il n'en a pas reçu. Le dire
    // et nommer la manœuvre, plutôt que de laisser un bouton qui répondra par un refus.
    dire("moteur", "");
    dire("alerte", ocr.pourquoi);
    $("lire").disabled = true;
    $("image").disabled = true;
    return;
  }
  dire("moteur", `${ocr.executant.nom} · ${ocr.executant.langues.join(", ")}`);
  // Le consentement AVANT la page et non après le refus : « une page part de la machine »
  // se dit au moment où l'on peut encore ne pas le faire.
  $("sortie").hidden = !ocr.executant.distant;
}

$("lecture").addEventListener("submit", async (e) => {
  e.preventDefault();
  dire("alerte", "");
  const fichier = $("image").files[0];
  if (!fichier) return dire("alerte", "aucune page choisie.");
  // La langue n'a pas de défaut, ici non plus : une page de grec lue en croyant lire du
  // français ne rend pas d'erreur, elle rend du texte plausible et faux.
  if (!$("langue").value.trim())
    return dire("alerte", "la langue attendue n'est pas dite. Aucun moteur ne la devine, " +
                          "et une page de grec lue en croyant lire du français rend du " +
                          "texte plausible et faux.");
  $("lire").disabled = true;
  try {
    const r = await envoyerDesOctets("/api/ocr/lire", fichier, {
      langue: $("langue").value.trim(),
      nom: fichier.name,
      ...($("consentement").checked ? { jAccepteQueCaSorte: "oui" } : {}),
    });
    lecture = r.lecture;
    // LES LIGNES DE LA PAGE, et c'est ce que l'écran présente : pour COUPER, on veut les
    // lignes. L'en-tête courant, l'appel de note et la pagination se reconnaissent à ce
    // qu'ils occupent une ligne à eux ; joints en prose, ils se fondent dans le texte.
    //
    // La prose reste à un bouton de distance, et ce bouton est un GESTE — pas une
    // transformation qui s'appliquerait à l'enregistrement. Ce qui est dans la zone de
    // texte est ce qui entre en base : reformer en silence ce que quelqu'un vient de taper
    // est précisément ce que ce dépôt refuse partout ailleurs.
    $("retenu").value = r.texte;
    $("joindre").disabled = false;
    $("tout").checked = false;
    dire("lu", `Lu par ${r.moteur} ${r.versionMoteur}` +
               (r.confiance !== null ? ` · confiance ${r.confiance}` : "") +
               ` · ${r.lignes.length} ligne(s)`);
    // Une page illisible parmi d'autres est DITE plutôt que tue : une page manquante au
    // milieu d'un passage en change le sens.
    dire("echecs", r.echecs.length
      ? r.echecs.map((x) => `page ${x.page} non lue : ${x.pourquoi}`).join("\n") : "");
    // L'image, affichée depuis le fichier choisi — elle n'est pas redemandée au service,
    // qui ne l'a plus.
    if (objet) URL.revokeObjectURL(objet);
    objet = URL.createObjectURL(fichier);
    dire("apercu", "");
    $("vue").hidden = $("legende").hidden = false;
    $("page").src = objet;
    $("vue").scrollTop = 0;
    $("atelier").hidden = false;
    $("recu").hidden = true;
    // Au début du texte, comme la page à côté : remplie, la zone s'ouvrirait sur la fin.
    $("retenu").focus();
    document.getSelection().collapse($("retenu"), 0);
    $("retenu").scrollTop = 0;
  } catch (x) {
    dire("alerte", x.message);
  } finally {
    $("lire").disabled = false;
  }
});

// Une photo HEIC d'iPhone se lit, mais seul Safari sait l'afficher. Sans la page sous les
// yeux on ne relit pas : le dire, au lieu d'une image brisée.
$("page").addEventListener("error", () => {
  $("vue").hidden = $("legende").hidden = true;
  dire("apercu", "la page est lue, mais ce navigateur ne sait pas l'afficher. Garder la photo " +
                 "ouverte à côté pour relire, ou ouvrir Ibid dans Safari si elle est en HEIC.");
});

// Joindre les lignes de CE QUI EST LÀ, y compris après une coupe : c'est l'ordre naturel
// du geste — on retire l'en-tête et la note, puis on recolle ce qui reste.
//
// LA JOINTURE SE DEMANDE AU NOYAU, et ce n'est pas du zèle. Mon premier jet la réécrivait
// ici en JavaScript : quinze lignes sur le tiret de fin de ligne et le blanc de
// paragraphe, c'est-à-dire une seconde copie de la seule règle de tout ce geste qui ne
// soit pas évidente. Ce dépôt a réparé six fois cette faute aujourd'hui. Un aller-retour
// sur la boucle locale coûte une milliseconde et ferme la question.
//
// C'est d'ailleurs la règle de la fiche, prise au mot : « l'écran ne porte aucune
// décision ». Ce qu'un saut de ligne SIGNIFIE est une décision.
$("joindre").addEventListener("click", async () => {
  dire("alerte", "");
  $("joindre").disabled = true;
  try {
    const r = await appeler("/api/ocr/joindre", {}, { texte: $("retenu").value, marques: $("retenu").marques });
    $("retenu").poser(r.prose, r.marques);
  } catch (x) {
    dire("alerte", x.message);
  } finally {
    $("joindre").disabled = false;
  }
});

function montrerLeRecu(recu) {
  poserLeTexte($("recu-texte"), recu.texte, recu.marques);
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
  const lien = $("recu-lien");
  lien.hidden = t.grave;
  lien.href = `/?mots=${encodeURIComponent(recu.repli.split(/\s+/).filter(Boolean).slice(0, 6).join(" "))}`;
  $("recu").hidden = false;
}

$("ecriture").addEventListener("submit", async (e) => {
  e.preventDefault();
  dire("alerte", "");
  $("recu").hidden = true;
  const bouton = e.submitter ?? $("ecriture").querySelector("button");
  bouton.disabled = true;
  try {
    const recu = await appeler("/api/ocr/citer", {}, {
      // Le jeton, et NON le nom du moteur : la provenance est celle que le noyau a
      // gardée, pas celle que cette page raconte.
      lecture,
      texte: $("retenu").value,
      marques: $("retenu").marques,
      tout: $("tout").checked,
      langue: $("langue").value.trim(),
      edition: $("edition").value,
      page: $("page-libelle").value,
      systeme: $("systeme").value,
      composantes: $("composantes").value,
      "jusqu-a": $("jusqu-a").value,
      libelle: $("libelle").value,
      role: $("role").value,
      oeuvre: $("oeuvre").value,
      "oeuvre-tri": $("oeuvre-tri").value,
      auteur: $("auteur").value,
      "auteur-tri": $("auteur-tri").value,
      traducteur: $("traducteur").value,
      "traducteur-tri": $("traducteur-tri").value,
    });
    montrerLeRecu(recu);
    // L'atelier s'en va avec l'image : la lecture est consommée, et la garder à l'écran
    // laisserait croire qu'on peut en tirer une seconde citation. Ce qui rattache à une
    // source — langue, système, édition — reste, comme sur l'écran de saisie.
    $("atelier").hidden = true;
    if (objet) { URL.revokeObjectURL(objet); objet = null; }
    $("page").removeAttribute("src");
    $("image").value = "";
    lecture = null;
    for (const id of ["composantes", "jusqu-a", "libelle", "page-libelle"]) $(id).value = "";
  } catch (x) {
    dire("alerte", x.message);
  } finally {
    bouton.disabled = false;
  }
});

garnir().catch((x) => dire("alerte", x.message));
