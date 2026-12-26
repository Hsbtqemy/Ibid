// IHM-1 / OCR-1 — « Scanner », dans l'écran Ajouter (spécification des écrans, §6).
//
// La page d'un côté, ce que la machine a lu de l'autre : couper et corriger ce texte EST la
// relecture. Le reste du formulaire est celui de la saisie, et tout part dans la même
// demande.
//
// L'écran ne dit jamais quel moteur a lu : il garde un JETON, et le noyau enregistre le
// moteur de la lecture qu'il a retenue. Sans l'image, ce nom est le seul recours pour
// retrouver ce qu'un moteur fautif a produit.
//
// L'image reste ICI : le navigateur l'affiche depuis le fichier choisi. Côté service, elle
// ne survit pas à la lecture.

import { appeler, envoyerDesOctets } from "/appel.js";

const $ = (id) => document.getElementById(id);

/** Une question, au moment où elle se pose. Échap et « Annuler » valent non. */
function demander({ titre, phrase, oui }) {
  const f = $("fenetre-scan");
  $("fenetre-scan-titre").textContent = titre;
  $("fenetre-scan-phrase").textContent = phrase;
  $("fenetre-scan-oui").textContent = oui;
  f.returnValue = "";
  f.showModal();
  return new Promise((rendre) => f.addEventListener("close", () => rendre(f.returnValue === "oui"), { once: true }));
}

export function poserLeScan({ quandLue, dire }) {
  /** @type {null | { jeton: string, formes: string[] }} */
  let lue = null;
  let objet = null;
  let visible = false;
  /** Ce que le service sait lire, demandé une fois, à la première ouverture du mode. */
  let moteur = null;

  function dessiner() {
    $("scan-vide").hidden = !visible || !!lue;
    $("scan-figure").hidden = !visible || !lue;
    $("saisie").classList.toggle("sans-page", visible && !lue);
    $("page-et-texte").classList.toggle("en-regard", visible && !!lue);
  }

  async function chercherLeMoteur() {
    if (moteur) return;
    try {
      moteur = await appeler("/api/ocr");
      $("scan-absent").hidden = !!moteur.executant;
      $("scan-choix").hidden = !moteur.executant;
    } catch (e) { dire(e.message); }
  }

  const choisir = () => {
    dire("");
    if (!lue && !$("scan-langue").value.trim()) {
      dire("Indiquer d'abord la langue de la page : le moteur ne la devine pas.");
      $("scan-langue").focus();
      return;
    }
    $("scan-image").click();
  };
  $("scan-choisir").addEventListener("click", choisir);
  $("scan-autre").addEventListener("click", choisir);
  $("scan-langue").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); choisir(); } });

  $("scan-image").addEventListener("change", async () => {
    const fichier = $("scan-image").files[0];
    // Le même fichier doit pouvoir être choisi de nouveau.
    $("scan-image").value = "";
    if (!fichier) return;
    dire("");
    const langue = (lue ? $("langue") : $("scan-langue")).value.trim();
    // « Une page part de la machine » se dit quand on peut encore ne pas le faire.
    if (moteur?.executant?.distant && !(await demander({
      titre: "La page va quitter cet ordinateur",
      phrase: `Elle sera lue par ${moteur.executant.nom}, un service distant.`, oui: "Envoyer la page",
    }))) return;
    if ($("texte").value.trim() && !(await demander({
      titre: "Remplacer le texte ?", phrase: "Le texte déjà saisi laissera la place à celui de la page.", oui: "Remplacer",
    }))) return;
    $("scan-attente").hidden = false;
    $("scan-choisir").disabled = $("scan-autre").disabled = true;
    try {
      const r = await envoyerDesOctets("/api/ocr/lire", fichier, {
        langue, nom: fichier.name, ...(moteur?.executant?.distant ? { jAccepteQueCaSorte: "oui" } : {}),
      });
      lue = { jeton: r.lecture, formes: [r.texte.trim(), r.prose.trim()] };
      // Une page manquante au milieu d'un passage en change le sens : elle se dit.
      $("scan-echecs").textContent = r.echecs.map((x) => `page ${x.page} non lue : ${x.pourquoi}`).join("\n");
      $("scan-echecs").hidden = !r.echecs.length;
      if (objet) URL.revokeObjectURL(objet);
      objet = URL.createObjectURL(fichier);
      $("scan-illisible").hidden = true;
      $("scan-vue").hidden = false;
      $("scan-page").src = objet;
      $("scan-page").title = `lu par ${r.moteur} ${r.versionMoteur}` + (r.confiance === null ? "" : `, confiance ${r.confiance}`);
      dessiner();
      $("scan-vue").scrollTop = 0;
      quandLue({ texte: r.texte, langue });
    } catch (e) {
      dire(e.message);
    } finally {
      $("scan-attente").hidden = true;
      $("scan-choisir").disabled = $("scan-autre").disabled = false;
    }
  });

  // Une photo HEIC se lit, mais seul Safari sait l'afficher.
  $("scan-page").addEventListener("error", () => { $("scan-vue").hidden = true; $("scan-illisible").hidden = false; });

  $("scan-loupe").addEventListener("click", () => {
    const grand = $("scan-figure").classList.toggle("agrandie");
    $("scan-loupe").setAttribute("aria-pressed", String(grand));
  });

  return {
    lecture: () => lue?.jeton ?? null,
    montrer(oui) {
      visible = oui;
      dessiner();
      if (oui) void chercherLeMoteur();
    },
    /** La lecture est enregistrée, ou abandonnée : l'image s'en va avec elle. */
    oublier() {
      lue = null;
      if (objet) { URL.revokeObjectURL(objet); objet = null; }
      $("scan-page").removeAttribute("src");
      $("scan-echecs").hidden = true;
      $("scan-figure").classList.remove("agrandie");
      $("scan-loupe").setAttribute("aria-pressed", "false");
      dessiner();
    },
    /** Rien n'a été coupé. Le noyau le refuserait ; la question se pose avant. */
    pageEntiere: () => !!lue && lue.formes.includes($("texte").value.trim()),
    confirmerLaPageEntiere: () => demander({
      titre: "Garder toute la page ?",
      phrase: "Rien n'a été coupé : l'en-tête et le numéro de page entreraient avec le texte.", oui: "Garder toute la page",
    }),
  };
}
