// REN-1 — sortir une citation, en ligne de commande.
//
// Le geste unitaire du produit : insérer une citation dans le chapitre qu'on écrit.
// Le `## Contexte` de REN-1 le dit — il ne passe pas par un fichier, il passe par le
// presse-papier, et c'est l'essentiel de l'usage réel.
//
// Ce que ce module ne fait PAS, et qui n'est pas un oubli : appliquer un profil
// typographique. Les trois options d'espace avant les signes doubles, leur défaut et
// la forme des profils sont des arbitrages ouverts de REN-1. Le texte sort donc tel
// qu'il est entré — ce que l'invariant 1 exige de toute façon —, et la typographie
// viendra quand elle sera tranchée.

import { ouvrir, migrer } from "../modele/migrer.ts";
import { retrouver } from "../modele/saisie.ts";
import type { Trouvee } from "../modele/saisie.ts";
// Importée, pas recopiée : la mention que CPAL impose doit avoir un seul original.
import { ATTRIBUTION } from "./moteur.ts";
import type { Paragraphe } from "./docx.ts";

/** Comment s'annonce un locator, selon ce qu'il EST.
 *
 *  Écrire « p. » devant n'importe quoi faisait sortir une position EPUB en fausse page —
 *  une référence qu'aucun lecteur ne pourrait suivre, et qui ne se distingue pas d'une
 *  vraie à la lecture. Un type inconnu ou absent se rend nu : mieux vaut un locator sans
 *  étiquette qu'une étiquette qui ment. */
export function annoncerLocator(locator: string, type: string | null): string {
  switch (type) {
    case "page": return `p. ${locator}`;
    // « emplacement » est le mot que Kindle emploie en français, abrégé comme il l'est
    // dans l'usage savant.
    case "kindle_location": return `empl. ${locator}`;
    // Un CFI est une adresse de machine, illisible et non abrégeable : on le donne tel
    // quel, en disant seulement de quoi il s'agit.
    case "epub_cfi": return `EPUB ${locator}`;
    default: return locator;
  }
}

/** La référence, dans l'ordre où on la lit : la source, puis le lieu dans le texte,
 *  puis la page — qui appartient à la version et non au passage. */
export function reference(t: Trouvee): string {
  return [t.source, t.adresse, t.locator && annoncerLocator(t.locator, t.typeLocator)]
    .filter(Boolean).join(", ");
}

export function enTexte(t: Trouvee, ref = reference(t)): string {
  return ref ? `« ${t.texte} » (${ref})` : `« ${t.texte} »`;
}

/** La forme d'un style à NOTES : le texte d'abord, la référence en dessous, comme elle
 *  se lirait au bas de la page. Les guillemets restent — c'est la note qui se détache,
 *  pas la citation. */
export function enNote(t: Trouvee, note: string): string {
  return `« ${t.texte} »\n\n${note}`;
}

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** La même chose en HTML : c'est la représentation que Word, LibreOffice et Google
 *  Docs consomment tous en préservant la mise en forme. */
export function enHtml(t: Trouvee, ref = reference(t), refEstDuHtml = false): string {
  return `<p lang="${echapper(t.langue)}">&#171;&#160;${echapper(t.texte)}&#160;&#187;` +
         (ref ? ` <span class="reference">(${refEstDuHtml ? ref : echapper(ref)})</span>` : "") +
         "</p>";
}

/** La citation en BLOC : au-delà du seuil du profil, l'usage français retire les
 *  guillemets et détache le passage. Ce n'est pas le même rendu avec une marge — les
 *  guillemets disparaissent, et c'est la règle, pas une variante décorative.
 *
 *  La référence suit, quelle que soit sa forme : une note d'un style CSL, ou la forme
 *  minimale. Le bloc ne décide pas de la référence, il décide de la citation. */
export function enBlocTexte(texte: string, ref: string): string {
  return ref ? `${texte}\n\n${ref}` : texte;
}

export function enBlocHtml(texte: string, langue: string, ref: string, refEstDuHtml = false): string {
  return `<blockquote lang="${echapper(langue)}"><p>${echapper(texte)}</p></blockquote>` +
         (ref ? `\n<p class="reference">${refEstDuHtml ? ref : echapper(ref)}</p>` : "");
}

/** La même chose pour un style à notes : la référence descend dans son propre bloc.
 *
 *  Le HTML de `citeproc` traverse tel quel — il porte les italiques des titres, qui
 *  sont exactement ce qu'un collage dans Word doit conserver. L'échapper le
 *  détruirait ; c'est pour ça qu'il arrive par un chemin séparé du texte de la
 *  citation, qui, lui, est toujours échappé. */
export function enNoteHtml(t: Trouvee, noteHtml: string): string {
  return `<p lang="${echapper(t.langue)}">&#171;&#160;${echapper(t.texte)}&#160;&#187;</p>\n` +
         `<p class="reference">${noteHtml}</p>`;
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  let base = "sitacion.db";
  let nomStyle: string | null = null;
  // Le dossier de données de Zotero se déplace dans ses préférences : `styles` le
  // prévoit déjà, et l'oublier ici obligerait à choisir entre les deux commandes.
  let dossierZotero: string | null = null;
  // Le défaut est le français, et il s'assume : le style de citation de la première
  // installation réelle se déclare `fr-FR`, et un outil pour les humanités françaises
  // qui sortirait « il dit: » par défaut demanderait un réglage pour être correct.
  // `--profil aucun` rend le comportement d'avant, et l'aide le dit.
  let nomProfil = "francais";
  let docxVers: string | null = null;
  const mots: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--base") { base = args[++i] ?? base; continue; }
    if (args[i] === "--style") { nomStyle = args[++i] ?? null; continue; }
    if (args[i] === "--dossier") { dossierZotero = args[++i] ?? null; continue; }
    if (args[i] === "--profil") { nomProfil = args[++i] ?? nomProfil; continue; }
    if (args[i] === "--docx") { docxVers = args[++i] ?? null; continue; }
    if (args[i].startsWith("--")) continue;
    mots.push(args[i]);
  }
  const requete = mots.join(" ");

  if (!requete) {
    console.error(
      "usage : rendre MOTS [--style NOM] [--html] [--brut] [--base FICHIER]\n\n" +
      "  Sort la citation prête à coller. Sous Windows, la mettre au presse-papier :\n" +
      "    npm run rendre -- mimesis | clip\n\n" +
      "  --style NOM     un style CSL installé dans Zotero, par son fichier ou son\n" +
      "                  titre. Sans lui, la référence sort dans une forme minimale,\n" +
      "                  qui n'est celle d'aucune discipline.\n" +
      "                  Les lister : npm run styles -- --liste\n" +
      "  --dossier CHEMIN  le dossier de données de Zotero, s'il a été déplacé\n" +
      "  --html          la forme que Word et LibreOffice consomment en gardant la\n" +
      "                  mise en forme\n" +
      "  --brut          le texte seul, sans guillemets ni référence, et sans profil\n" +
      "  --docx FICHIER  écrit un document Word au lieu d'afficher. La référence y\n" +
      "                  descend en NOTE DE BAS DE PAGE — ce que le presse-papier ne\n" +
      "                  sait pas porter, et que ton style à notes demande.\n" +
      "  --profil NOM    règles typographiques appliquées au RENDU : espaces avant les\n" +
      "                  signes doubles, seuil de bloc, isolants bidi. Défaut :\n" +
      "                  « francais ». « aucun » ne touche à rien. Un profil reçu\n" +
      "                  d'ailleurs se désigne par le chemin de son fichier.\n\n" +
      "  Aucune règle typographique n'est appliquée au TEXTE : le profil est un\n" +
      "  arbitrage ouvert de REN-1, et le texte source ne se modifie jamais.\n\n" +
      `  ${ATTRIBUTION}`);
    process.exit(2);
  }

  const db = ouvrir(base);
  migrer(db);
  // Une liste incomplète donnée pour entière est ce que l'invariant 7 interdit.
  const alerte = (await import("../modele/indexer.ts")).avertirIndex(db);
  if (alerte) console.error(`${alerte}\n`);
  const trouvees = retrouver(db, requete);

  if (trouvees.length === 0) {
    console.error(`Rien pour « ${requete} » dans ${base}.`);
    process.exit(1);
  }
  const enBrut = args.includes("--brut");
  const enXml = args.includes("--html");

  const { profil, ProfilIllisible } = await import("./profils.ts");
  const { espacer, isoler, enBloc } = await import("./typographie.ts");
  let regles;
  try {
    regles = profil(nomProfil);
  } catch (e) {
    if (!(e instanceof ProfilIllisible)) throw e;
    console.error((e as Error).message);
    db.close();
    process.exit(1);
  }

  // Le style ne se charge qu'une fois, et seulement s'il est demandé : sans lui, rien
  // de tout l'étage CSL n'est touché — ni le moteur, ni les localisations.
  let styleXml: string | null = null;
  if (nomStyle && !enBrut) {
    const { installation, lireStyle, StyleIntrouvable } = await import("./styles.ts");
    const chez = dossierZotero
      ? (await import("./styles.ts")).recenser(dossierZotero)
      : installation();
    if (!chez) {
      console.error("aucun dossier de données Zotero trouvé. Le recenser : npm run styles");
      db.close();
      process.exit(1);
    }
    try {
      styleXml = lireStyle(nomStyle, chez);
    } catch (e) {
      if (!(e instanceof StyleIntrouvable)) throw e;
      console.error((e as Error).message);
      db.close();
      process.exit(1);
    }
  }

  const { referenceCsl, StyleIllisible } = styleXml
    ? await import("./reference.ts")
    : { referenceCsl: null, StyleIllisible: null };

  const sorties: string[] = [];
  // Le type du docx, et non une forme recopiée : la copie avait déjà dérivé — elle
  // ignorait `appelAvantPonctuation`, donc le contrôle de types ne voyait plus que
  // cette sortie-ci le passait. Une forme tenue à la main à deux endroits diverge.
  const pages: Paragraphe[] = [];
  // Plusieurs résultats : on les sort tous plutôt que d'en choisir un à la place de
  // qui écrit. Affiner la requête est son geste, pas le nôtre.
  for (const t of trouvees) {
    if (enBrut) { sorties.push(t.texte); continue; }

    let ref: { note: string; noteHtml: string } | null = null;
    if (styleXml && referenceCsl && t.bibliotheque && t.cleItem) {
      const { csl } = await import("../zotero/cache.ts");
      const item = csl(db, t.bibliotheque, t.cleItem);
      if (item) {
        try {
          const r = await referenceCsl(item, styleXml,
                                       { locator: t.locator, typeLocator: t.typeLocator });
          ref = { note: r.note, noteHtml: r.noteHtml };
        } catch (e) {
          if (StyleIllisible && !(e instanceof StyleIllisible)) throw e;
          console.error((e as Error).message);
          db.close();
          process.exit(1);
        }
      } else {
        // Dire ce qui manque plutôt que de rendre une référence appauvrie sans le
        // signaler : une référence incomplète ne se distingue pas d'une complète.
        console.error(
          `${t.source ?? "cette source"} n'a pas sa forme CSL en cache — référence minimale.\n` +
          "La rapatrier : npm run importer -- --bibliotheque ID --ecrire");
      }
    }

    // Un locator que CSL ne sait pas nommer reste à notre charge : le moteur l'a
    // laissé dehors, il faut donc le dire ici ou il disparaîtrait.
    const dehors = ref && t.locator && t.typeLocator !== "page"
      ? ` (${annoncerLocator(t.locator, t.typeLocator)})` : "";

    // Le seuil se mesure sur le texte SOURCE : une règle d'espacement ne doit pas
    // pouvoir faire basculer une citation en bloc en ajoutant trois caractères
    // invisibles.
    const bloc = enBloc(t.texte, regles);
    // Une version figée ne passe pas par la règle d'espacement : son espacement EST
    // son texte. Les isolants directionnels, eux, restent — ils ne modifient pas le
    // texte, ils le protègent de ce qui l'entoure, ce qui est précisément ce qu'une
    // version figée demande.
    const espace = t.figee ? t.texte : espacer(t.texte, regles, t.langue);
    const texte = isoler(espace, t.langue, regles);
    const vu = { ...t, texte };

    if (docxVers) {
      // En bloc, pas de guillemets — c'est la même règle que partout ailleurs, et
      // c'est le retrait qui dit que c'est une citation.
      const corps = bloc ? echapper(texte)
                         : `&#171;&#160;${echapper(texte)}&#160;&#187;`;
      const note = ref ? ref.noteHtml + dehors : echapper(reference(t));
      pages.push({ html: corps, langue: t.langue, retrait: bloc, note: note || undefined,
                   appelAvantPonctuation: regles.appelDeNote === "avant-ponctuation" });
      continue;
    }

    if (bloc) {
      // La forme minimale vaut pour les DEUX sorties. Elle ne valait que pour le
      // texte : en HTML, un bloc sans style perdait sa référence en silence — dans
      // la sortie même qui part vers Word, et sans rien qui le signale.
      const r = ref ? (enXml ? ref.noteHtml : ref.note) + dehors : reference(t);
      sorties.push(enXml ? enBlocHtml(texte, t.langue, r, Boolean(ref))
                         : enBlocTexte(texte, r));
      continue;
    }
    sorties.push(
      ref
        ? (enXml ? enNoteHtml(vu, ref.noteHtml + dehors) : enNote(vu, ref.note + dehors))
        : (enXml ? enHtml(vu) : enTexte(vu)));
  }
  if (docxVers) {
    const { docx } = await import("./docx.ts");
    const { writeFileSync } = await import("node:fs");
    writeFileSync(docxVers, docx(pages));
    const avecNotes = pages.filter((p) => p.note).length;
    console.log(`${docxVers}\n  ${pages.length} citation(s), ${avecNotes} en note de bas de page`);
  } else {
    console.log(sorties.join("\n\n"));
  }
  db.close();
}
