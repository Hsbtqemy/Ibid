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
import { espacer, espacerHtml, isoler, enBloc } from "./typographie.ts";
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

export type Sortie = { rendus: Rendu[]; avis: Avis[] };

type Ref = { note: string; noteHtml: string };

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
  o: { profil: Profil; styleXml?: string | null; suite?: boolean },
  avis: Avis[],
): Promise<(Ref | null)[]> {
  const refs: (Ref | null)[] = new Array(trouvees.length).fill(null);
  // Chargé seulement si un style est demandé : une sortie sans style ne doit pas payer
  // le méga-octet de `citeproc`.
  if (!o.styleXml) return refs;

  // Lue une fois : `entete` est une expression régulière sur l'en-tête, pas une analyse.
  // Sans `default-locale`, `citeproc` rend en `en-US` — et c'est la même absence de
  // règle française des deux côtés.
  const langueDuStyle = (await import("./styles.ts")).entete(o.styleXml).locale ?? "en-US";

  const { csl } = await import("../zotero/cache.ts");
  const notices = trouvees.map((t) => {
    if (!t.bibliotheque || !t.cleItem) return null;
    const item = csl(db, t.bibliotheque, t.cleItem);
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
                                   { locator: t.locator, typeLocator: t.typeLocator });
      refs[rang] = selonLeProfil({ note: r.note, noteHtml: r.noteHtml },
                                 o.profil, langueDuStyle);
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
        return { item: item!, locator: t.locator, typeLocator: t.typeLocator };
      }), o.styleXml!);
    rendues.forEach((r, k) => {
      refs[de + k] = selonLeProfil(r, o.profil, langueDuStyle);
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
    note: espacer(ref.note, profil, langue),
    noteHtml: espacerHtml(ref.noteHtml, profil, langue),
  };
}

/** Monte les citations trouvées, selon un profil et, s'il y en a un, un style CSL. */
export async function monter(
  db: DatabaseSync,
  trouvees: readonly Trouvee[],
  o: { profil: Profil; styleXml?: string | null; suite?: boolean },
): Promise<Sortie> {
  const rendus: Rendu[] = [];
  const avis: Avis[] = [];
  const regles = o.profil;

  const refs = await references(db, trouvees, o, avis);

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
    const vu = { ...t, texte };

    const minimale = reference(t);
    const refTexte = ref ? ref.note + dehors : minimale;
    const refHtml = ref ? ref.noteHtml + dehors : minimale;

    // « Un texte non vérifié ne se colle pas dans un travail sans que la marque soit
    // dite. » L'avis est le seul endroit possible : il se dit AU MOMENT de rendre, et il
    // ne touche pas au texte — écrire « [à vérifier] » dans la citation serait modifier
    // ce qu'on colle, ce que l'invariant 1 interdit et ce que personne ne veut dans une
    // thèse.
    if (t.aVerifier)
      avis.push({
        version: t.version,
        message: `Non relue — ce texte vient de ${t.moteur ?? "une océrisation"} et ` +
          "personne ne l'a vérifié.\n" +
          `La relire : npm run corriger -- --version ${t.version} --texte "…"\n` +
          `L'accepter telle quelle : npm run corriger -- --version ${t.version} --relu`,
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
                 : ref ? enNote(vu, refTexte) : enTexte(vu),
      // La forme minimale vaut pour les DEUX sorties : en HTML, un bloc sans style
      // perdait sa référence en silence — dans la sortie même qui part vers Word.
      html: bloc ? enBlocHtml(texte, t.langue, refHtml, Boolean(ref))
                 : ref ? enNoteHtml(vu, refHtml) : enHtml(vu),
      paragraphe: {
        // En bloc, pas de guillemets : c'est le retrait qui dit que c'est une citation.
        html: bloc ? echapper(texte) : `&#171;&#160;${echapper(texte)}&#160;&#187;`,
        langue: t.langue,
        retrait: bloc,
        note: (ref ? ref.noteHtml + dehors : echapper(minimale)) || undefined,
        appelAvantPonctuation: regles.appelDeNote === "avant-ponctuation",
      },
    });
  }

  return { rendus, avis };
}
