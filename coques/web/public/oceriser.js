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

import { lignesDuRecu, phraseDeLaTrouvabilite, phraseDeLEtat } from "/vue.js";
import { appeler, envoyerDesOctets } from "/appel.js";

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

let lecture = null;
let objet = null;
/** Les deux formes du texte proposé, telles que le noyau les rend. */
let formes = { prose: "", vers: "" };

async function garnir() {
  const [etat, quoi, ocr] = await Promise.all([
    appeler("/api/etat"), appeler("/api/saisie"), appeler("/api/ocr"),
  ]);
  dire("etat", phraseDeLEtat(etat));
  options($("systeme"), quoi.systemes, "aucune");
  options($("edition"), quoi.editions,
          quoi.editions.length ? "sans source" : "sans source — aucune n'est rapatriée");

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
    // LA PROSE PAR DÉFAUT : une page porte les coupures de la colonne, pas celles du
    // texte, et le rendu respecte désormais les sauts qu'on lui donne. Les vers restent à
    // une case de distance, pour la page qui en est.
    formes = { prose: r.prose, vers: r.texte };
    $("vers").checked = false;
    $("vers").disabled = false;
    $("fige").hidden = true;
    $("retenu").value = formes.prose;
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
    $("page").src = objet;
    $("atelier").hidden = false;
    $("recu").hidden = true;
    $("retenu").focus();
  } catch (x) {
    dire("alerte", x.message);
  } finally {
    $("lire").disabled = false;
  }
});

// La case ne vaut que TANT QUE LE TEXTE N'A PAS ÉTÉ TOUCHÉ : basculer après une
// correction la jetterait, et une correction perdue sans un mot est ce que tout ce dépôt
// refuse. Elle se fige donc à la première frappe, et le dit.
$("vers").addEventListener("change", () => {
  $("retenu").value = $("vers").checked ? formes.vers : formes.prose;
});
$("retenu").addEventListener("input", () => {
  if ($("retenu").value === formes.prose || $("retenu").value === formes.vers) return;
  $("vers").disabled = true;
  $("fige").hidden = false;
});

function montrerLeRecu(recu) {
  $("recu-texte").textContent = recu.texte;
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
      tout: $("tout").checked,
      langue: $("langue").value.trim(),
      edition: $("edition").value,
      page: $("page-libelle").value,
      systeme: $("systeme").value,
      composantes: $("composantes").value,
      "jusqu-a": $("jusqu-a").value,
      libelle: $("libelle").value,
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
