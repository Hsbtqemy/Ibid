// REN-1 — le montage d'une citation rendue.
//
// Ce module décide ; il n'affiche rien, n'écrit aucun fichier et n'arrête aucun
// processus. C'est ce qui manquait pour qu'une coque existe : IHM-1 pose que « l'écran
// ne porte aucune décision », et ce montage vivait tout entier dans la ligne de commande
// de `rendre`. Une interface aurait dû le refaire — donc, un jour, le refaire autrement.
//
// Ce qui se décide ici, et qui ne doit se décider nulle part ailleurs :
//
//   · quelle référence on retient — celle d'un style CSL, ou la forme minimale ;
//   · ce que CSL a laissé dehors et qu'il faut dire quand même : un locator qu'il ne
//     sait pas nommer disparaîtrait sans ça ;
//   · le seuil de bloc, mesuré sur le texte SOURCE ;
//   · l'espacement et les isolants, et la version figée qui échappe au premier mais pas
//     aux seconds.
//
// Ce qui n'est PAS décidé ici : quoi faire du résultat. Les avis sont rendus, pas
// imprimés — une coque les montrera à l'écran, la ligne de commande sur l'erreur
// standard, et une référence appauvrie doit se signaler dans les deux cas.

import type { DatabaseSync } from "node:sqlite";
import type { Trouvee } from "../modele/saisie.ts";
import type { Profil } from "./profils.ts";
import { echapper, type Paragraphe } from "./docx.ts";
import { espacer, espacerHtml, espacerRtf, isoler, enBloc } from "./typographie.ts";
import { baliser, surLeRendu, mentionDeSoulignement } from "./mise-en-forme.ts";
import { codeDeChamp } from "./champ.ts";
import type { Cite, Niveau } from "./passages-cites.ts";
import {
  annoncerLocator, reference, enTexte, enNote, enHtml, enBlocTexte, enBlocHtml, enNoteHtml,
} from "./formes.ts";

/** Ce qu'il faut dire de CE rendu, et qui n'est pas une erreur.
 *
 *  Une référence appauvrie ne se distingue pas d'une complète à la lecture : c'est
 *  exactement pourquoi il faut l'annoncer, et pourquoi l'avis voyage avec le rendu
 *  plutôt que d'être imprimé au passage. */
export type Avis = { version: string; message: string };

export type Rendu = {
  version: string;
  langue: string;
  /** Le texte SOURCE, intouché — invariant 1. Rendu à part pour qu'une coque puisse
   *  montrer ce qui est enregistré à côté de ce qui sera collé. */
  source: string;
  /** Le texte après profil : espacement et isolants directionnels. */
  texte: string;
  /** Au-delà du seuil : en retrait, et sans guillemets. */
  bloc: boolean;
  reference: string;
  /** La même, en HTML — elle porte les italiques des titres quand elle vient d'un style. */
  referenceHtml: string;
  /** La référence vient d'un style CSL, et non de la forme minimale. */
  parStyle: boolean;
  /** Prêt à coller : texte plat, et HTML que Word et LibreOffice consomment. */
  plat: string;
  html: string;
  /** Ce que le docx consomme, où la référence descend en note de bas de page. */
  paragraphe: Paragraphe;
  /** Ce texte vient d'une machine et personne ne l'a relu. Porté jusqu'ici pour qu'une
   *  coque puisse le montrer à côté de ce qu'elle propose de coller. */
  aVerifier: boolean;
};

export type Sortie = {
  rendus: Rendu[];
  avis: Avis[];
  /** De quoi construire l'index des passages cités par CE document — présent seulement
   *  s'il a été demandé. Rendu plutôt que mis en forme ici : ce module décide, il
   *  n'écrit pas de paragraphes. */
  cites?: Cite[];
  /** Les ouvrages cités, dans l'ordre que le style impose. Absente si elle n'a pas été
   *  demandée ; VIDE si le style n'a pas de `<bibliography>`, ce qui est un résultat et
   *  non une panne. */
  bibliographie?: {
    entrees: string[];
    entreesHtml: string[];
    /** Le style prévoit-il une bibliographie ? Sans ouvrage à y mettre, la liste est
     *  vide dans les deux cas, et les deux ne se disent pas pareil. */
    prevue: boolean;
    /** Celle du STYLE : une bibliographie est écrite dans la langue de l'appareil
     *  critique, pas dans celle des citations. C'est elle qui décide du correcteur
     *  orthographique et de la coupure des mots dans le document. */
    langue: string;
  };
};

type Ref = {
  note: string;
  noteHtml: string;
  /** La même en RTF, et la notice qui l'a produite : de quoi écrire un champ de
   *  citation. Présentes seulement quand des champs ont été demandés. */
  rtf?: string;
  item?: Record<string, unknown>;
};

/** Les références des citations trouvées, dans leur ordre.
 *
 *  Deux régimes, et la différence tient dans un mot. Par défaut chaque citation est
 *  rendue SEULE : c'est ce qu'un presse-papier veut, et un « Ibid. » y serait faux, car
 *  rien ne garantit que la citation d'avant sera collée juste avant. En SUITE, les
 *  citations sont les notes d'un même document : le moteur est tenu, `position` devient
 *  calculable, et « Ibid. » est alors la forme juste.
 *
 *  La suite se coupe à chaque notice absente. Une citation sans forme CSL en cache sort
 *  avec sa référence minimale ; si la chaîne l'enjambait, l'« Ibid. » de la note
 *  suivante désignerait l'ouvrage d'AVANT le trou, pendant que le lecteur le
 *  rapporterait à la référence minimale qu'il vient de lire. Un « Ibid. » faux ne se
 *  voit pas : il se lit. */
async function references(
  db: DatabaseSync,
  trouvees: readonly Trouvee[],
  o: { profil: Profil; styleXml?: string | null; suite?: boolean; champs?: boolean },
  avis: Avis[],
): Promise<(Ref | null)[]> {
  const refs: (Ref | null)[] = new Array(trouvees.length).fill(null);
  // Chargé seulement si un style est demandé : une sortie sans style ne doit pas payer
  // le méga-octet de `citeproc`.
  if (!o.styleXml) return refs;

  // Lue une fois : `entete` est une expression régulière sur l'en-tête, pas une analyse.
  // Sans `default-locale`, `citeproc` rend en `en-US` — et c'est la même absence de
  // règle française des deux côtés.
  const langue = await langueDuStyle(o.styleXml);

  const { csl } = await import("../zotero/cache.ts");
  const { noticeDuLivre } = await import("../modele/publication.ts");
  const notices = trouvees.map((t) => {
    // Un livre nommé à la main a la notice que nous en tenons.
    if (!t.bibliotheque || !t.cleItem) return t.edition ? noticeDuLivre(db, t.edition) : null;
    const item = csl(db, t.bibliotheque, t.cleItem, t.typeBibliotheque ?? "users");
    if (item) return item;
    avis.push({
      version: t.version,
      message: `${t.source ?? "cette source"} n'a pas sa forme CSL en cache — ` +
        "référence minimale.\nLa rapatrier : npm run importer -- --bibliotheque ID --ecrire",
    });
    return null;
  });

  if (!o.suite) {
    // `StyleIllisible` remonte à l'appelant : un style cassé est une manœuvre à faire,
    // pas un rendu à dégrader en silence.
    const { referenceCsl } = await import("./reference.ts");
    for (const [rang, item] of notices.entries()) {
      if (!item) continue;
      const t = trouvees[rang]!;
      const r = await referenceCsl(item, o.styleXml,
        { locator: t.locator, typeLocator: t.typeLocator, rtf: o.champs, suffixe: suffixeDe(t, langue) });
      refs[rang] = selonLeProfil(
        { note: r.note, noteHtml: r.noteHtml, ...(r.noteRtf === undefined ? {} : { rtf: r.noteRtf }), item },
        o.profil, langue);
    }
    return refs;
  }

  const { suiteDeNotes } = await import("./document.ts");
  let debut = 0;
  // `de` est capturé, et non relu après l'`await` : les appels sont séquentiels
  // aujourd'hui, mais un segment qui lirait `debut` après avoir rendu écrirait ses
  // références à la place de celles du segment suivant le jour où ils ne le seraient
  // plus. Le coût de la garde est un nom.
  const rendreLeSegment = async (de: number, fin: number) => {
    if (fin === de) return;
    const rendues = await suiteDeNotes(
      notices.slice(de, fin).map((item, k) => {
        const t = trouvees[de + k]!;
        return { item: item!, locator: t.locator, typeLocator: t.typeLocator, suffixe: suffixeDe(t, langue) };
      }), o.styleXml!, { rtf: o.champs });
    rendues.forEach((r, k) => {
      // Nommer les deux champs plutôt que répandre : `NoteRendue` dit `noteRtf` et `Ref`
      // dit `rtf`, les deux sont optionnels, et un `...r` faisait donc passer le
      // typecheck en ne transportant rien. Le document sortait sans un seul champ.
      refs[de + k] = selonLeProfil({
        note: r.note, noteHtml: r.noteHtml, item: notices[de + k]!,
        ...(r.noteRtf === undefined ? {} : { rtf: r.noteRtf }),
      }, o.profil, langue);
    });
  };
  for (const [rang, item] of notices.entries()) {
    if (item) continue;
    await rendreLeSegment(debut, rang);
    debut = rang + 1;
  }
  await rendreLeSegment(debut, notices.length);
  return refs;
}

/** La langue dans laquelle le moteur rendra, et donc celle que le profil doit juger. */
async function langueDuStyle(styleXml: string): Promise<string> {
  return (await import("./styles.ts")).entete(styleXml).locale ?? "en-US";
}

/** « , je souligne », que le moteur pose lui-même à la fin de la référence, avant son point.
 *  C'est le suffixe de CSL, celui que Zotero écrit : le champ le garde quand il se refait. */
const suffixeDe = (t: Trouvee, langue: string): string | null => {
  const dit = mentionDeSoulignement(t.marques, langue);
  return dit && `, ${dit}`;
};

/** Où la référence se pose, selon ce que le style dit de lui-même. */
async function placementDuStyle(styleXml?: string | null): Promise<"note" | "texte"> {
  if (!styleXml) return "note";
  const e = (await import("./styles.ts")).entete(styleXml);
  if (e.classe) return e.classe === "in-text" ? "texte" : "note";
  return e.format === "author-date" || e.format === "numeric" ? "texte" : "note";
}

/** La référence, passée par le profil typographique.
 *
 *  Le document de Zotero l'a appris : la fine insécable des signes doubles, l'insécable
 *  des guillemets et le trait d'union insécable de la pagination ne viennent pas de la
 *  notice — elle porte des espaces et un trait d'union ordinaires — mais de la LOCALE du
 *  moteur CSL. Elle les posait donc quoi que dise le profil, et `francais-insecables`,
 *  qui existe précisément pour les polices sans glyphe pour U+202F, ne pouvait pas
 *  empêcher la référence d'en contenir une. La même ligne rendue portait deux insécables
 *  différentes, et rien ne le signalait.
 *
 *  La langue est celle du STYLE, et non celle de la citation : une citation grecque dans
 *  un style `fr-FR` a une référence française, et c'est elle qu'il faut espacer. Un
 *  style sans `default-locale` est rendu en `en-US` par le moteur, où la règle française
 *  ne s'applique pas — ce que le profil décide tout seul, puisqu'il dit pour quelles
 *  langues il vaut. */
function selonLeProfil(ref: Ref, profil: Profil, langue: string): Ref {
  return {
    ...ref,
    note: espacer(ref.note, profil, langue),
    noteHtml: espacerHtml(ref.noteHtml, profil, langue),
    // Le RTF d'un champ décrit ce qui est VRAIMENT dans le document : il passe par la
    // même règle, dans sa propre écriture.
    ...(ref.rtf === undefined ? {} : { rtf: espacerRtf(ref.rtf, profil, langue) }),
  };
}

/** Monte les citations trouvées, selon un profil et, s'il y en a un, un style CSL. */
export async function monter(
  db: DatabaseSync,
  trouvees: readonly Trouvee[],
  o: { profil: Profil; styleXml?: string | null; suite?: boolean; champs?: boolean;
       bibliographie?: boolean; index?: boolean; niveaux?: readonly Niveau[] },
): Promise<Sortie> {
  const rendus: Rendu[] = [];
  const avis: Avis[] = [];
  const regles = o.profil;

  const refs = await references(db, trouvees, o, avis);
  // OÙ la référence se pose, et c'est le STYLE qui le dit — pas un réglage.
  // `styles.ts` le disait déjà dans son propre commentaire : « `note` veut des notes de
  // bas de page, `author-date` un appel dans le texte… ce n'est pas une nuance de
  // présentation ». Le module qui lit les styles le savait ; celui qui écrit le document
  // ne le lui avait jamais demandé, et sortait « (Bréan, 2021, p. 80) » au bas de la page.
  //
  // `class` plutôt que `citation-format` : CSL rend le premier obligatoire sur `<style>`
  // et laisse le second dans une catégorie facultative. Sans l'un ni l'autre, la note —
  // qui est le cas de la première installation réelle.
  const placement = await placementDuStyle(o.styleXml);
  const langueDeLAppareil = o.styleXml ? await langueDuStyle(o.styleXml) : "fr";
  // Le rang de la note DANS LE DOCUMENT, qui n'est pas le rang de la citation : une
  // citation sans aucune référence n'a pas de note, et le docx ne lui en numérote pas.
  // Le `noteIndex` d'un champ doit désigner la note que le lecteur voit, sinon
  // « Ibid. » se recalculerait à la relecture sur une place qui n'existe pas.
  let noteIndex = 0;
  // Chargé seulement si un index est demandé : une sortie qui n'en veut pas n'a pas à
  // connaître le nom d'un signet d'index.
  const { signetDeCitation, cheminsDe } = o.index
    ? await import("./passages-cites.ts")
    : { signetDeCitation: null, cheminsDe: null };
  const cites: Cite[] = [];

  for (const [rang, t] of trouvees.entries()) {
    const ref = refs[rang] ?? null;

    // Un locator que CSL ne sait pas nommer reste à notre charge : le moteur l'a laissé
    // dehors, il faut donc le dire ici ou il disparaîtrait.
    const dehors = ref && t.locator && t.typeLocator !== "page"
      ? ` (${annoncerLocator(t.locator, t.typeLocator)})` : "";

    // Le seuil se mesure sur le texte SOURCE : une règle d'espacement ne doit pas
    // pouvoir faire basculer une citation en bloc en ajoutant trois caractères
    // invisibles.
    const bloc = enBloc(t.texte, regles);
    // Une version figée ne passe pas par la règle d'espacement : son espacement EST son
    // texte. Les isolants, eux, restent — ils ne modifient pas le texte, ils le
    // protègent de ce qui l'entoure, ce qu'une version figée demande précisément.
    const espace = t.figee ? t.texte : espacer(t.texte, regles, t.langue);
    const texte = isoler(espace, t.langue, regles);
    const marques = surLeRendu(t.texte, texte, t.marques);
    const vu = { ...t, texte, marques };

    // Sans style, l'appareil critique est en français, comme la forme minimale elle-même.
    const minimale = [reference(t), mentionDeSoulignement(t.marques, "fr")].filter(Boolean).join(", ");
    const refTexte = ref ? ref.note + dehors : minimale;
    const refHtml = ref ? ref.noteHtml + dehors : minimale;

    // Le signet de cette citation, quand un index est demandé : c'est lui dont l'index
    // donnera la page. Dérivé du rang, donc stable d'une exécution à l'autre.
    const signet = signetDeCitation ? signetDeCitation(rang + 1) : null;
    if (signet)
      cites.push({
        // Le libellé NU : l'index range déjà sous l'œuvre, l'abréviation y serait redite.
        passage: t.passage, libelle: t.adresseNue, tri: t.tri,
        chemins: cheminsDe!(db, t.passage, o.niveaux ?? ["oeuvre"]),
        apercu: t.texte.length > 60 ? `${t.texte.slice(0, 59)}…` : t.texte,
        signet,
      });

    const noteDuDocument = ref ? refHtml : echapper(minimale);
    if (noteDuDocument) noteIndex++;

    // Le champ, quand la note peut VRAIMENT se reconstruire — et seulement alors.
    //
    // `dehors` est la raison du refus la plus intéressante : un emplacement Kindle ou un
    // CFI d'EPUB n'a pas d'étiquette CSL, le moteur l'a laissé dehors, et nous l'ajoutons
    // à la main après la référence. Un champ prétendrait alors reconstruire un texte
    // qu'il ne porte pas, et la première mise à jour le ferait disparaître. Mieux vaut
    // pas de champ qu'un champ qui ment : la note reste du texte, et elle est juste.
    const champ = o.champs && ref?.rtf !== undefined && ref.item && noteDuDocument && !dehors
      ? codeDeChamp({
          item: ref.item,
          locator: t.locator,
          label: t.typeLocator === "page" ? "page" : null,
          noteIndex,
          rtf: ref.rtf,
          suffixe: suffixeDe(t, langueDeLAppareil),
          texte: ref.note,
        }, `${t.version}-${noteIndex}`)
      : undefined;

    // « Un texte non vérifié ne se colle pas dans un travail sans que la marque soit
    // dite. » L'avis est le seul endroit possible : il se dit AU MOMENT de rendre, et il
    // ne touche pas au texte — écrire « [à vérifier] » dans la citation serait modifier
    // ce qu'on colle, ce que l'invariant 1 interdit et ce que personne ne veut dans une
    // thèse.
    if (t.aVerifier)
      avis.push({
        version: t.version,
        // Deux raisons d'être à vérifier, et il faut dire la bonne : une machine l'a lue et
        // personne ne l'a relue, ou quelqu'un a posé la marque à la main.
        message: t.moteur
          ? `Non relue — ce texte a été lu par ${t.moteur}, et personne ne l'a vérifié.\n` +
            `La relire : npm run corriger -- --version ${t.version} --texte "…"\n` +
            `L'accepter telle quelle : npm run corriger -- --version ${t.version} --relu`
          : "À vérifier — cette citation est marquée à reprendre au livre.",
      });

    rendus.push({
      version: t.version,
      aVerifier: t.aVerifier,
      langue: t.langue,
      source: t.texte,
      texte,
      bloc,
      reference: refTexte,
      referenceHtml: refHtml,
      parStyle: Boolean(ref),
      plat: bloc ? enBlocTexte(texte, refTexte)
                 : ref ? enNote(vu, refTexte) : enTexte(vu, minimale),
      // La forme minimale vaut pour les DEUX sorties : en HTML, un bloc sans style
      // perdait sa référence en silence — dans la sortie même qui part vers Word.
      html: bloc ? enBlocHtml(texte, t.langue, refHtml, Boolean(ref), marques)
                 : ref ? enNoteHtml(vu, refHtml) : enHtml(vu, minimale),
      paragraphe: {
        // En bloc, pas de guillemets : c'est le retrait qui dit que c'est une citation.
        html: bloc ? baliser(texte, marques) : `&#171;&#160;${baliser(texte, marques)}&#160;&#187;`,
        langue: t.langue,
        retrait: bloc,
        note: noteDuDocument || undefined,
        placement,
        ...(signet ? { signet } : {}),
        ...(champ ? { champ } : {}),
        appelAvantPonctuation: regles.appelDeNote === "avant-ponctuation",
      },
    });
  }

  // La bibliographie vient des ouvrages qu'on a VRAIMENT cités : ceux dont une notice
  // était au cache. Une citation sortie en référence minimale n'a pas d'ouvrage à mettre
  // dans une bibliographie — et l'avis qui le dit a déjà été rendu plus haut.
  const avecCites = o.index ? { cites } : {};
  if (!o.bibliographie || !o.styleXml) return { rendus, avis, ...avecCites };
  const ouvrages = refs.filter((r) => r?.item).map((r) => r!.item!);
  const { bibliographieDe } = await import("./document.ts");
  const brute = await bibliographieDe(ouvrages, o.styleXml);
  const langue = await langueDuStyle(o.styleXml);
  return {
    rendus,
    avis,
    ...avecCites,
    bibliographie: {
      entrees: brute.entrees.map((e) => espacer(e, regles, langue)),
      entreesHtml: brute.entreesHtml.map((e) => espacerHtml(e, regles, langue)),
      prevue: brute.prevue,
      langue,
    },
  };
}
