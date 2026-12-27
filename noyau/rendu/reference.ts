// REN-1 — la référence, dans le style de l'utilisateur.
//
// Trois moitiés se rejoignent ici, et chacune vient d'ailleurs : le STYLE, qui vient du
// dossier Zotero de l'utilisateur ; les LOCALISATIONS, versées au dépôt ; et le
// CSL-JSON de la notice, qui vient du cache et que Zotero a produit. Aucune des trois
// n'est écrite par nous, et c'est voulu — une référence bibliographique juste est un
// travail de spécialistes qui a déjà été fait.
//
// Ce module ne touche jamais au texte de la citation. Il ne produit que ce qui
// l'entoure.

import { moteurCsl, monterLeMoteur, StyleIllisible } from "./moteur.ts";
import { locale } from "./locales.ts";

// Ré-exportée : elle a longtemps vécu ici, et les appelants la nomment par ce chemin.
export { StyleIllisible } from "./moteur.ts";

export type Reference = {
  /** La note, telle qu'un style à notes la veut : c'est la forme du geste unitaire. */
  note: string;
  noteHtml: string;
  /** La même en RTF, quand on l'a demandée. C'est la forme que porte un champ de
   *  citation — et, vérifié caractère pour caractère contre un document produit par
   *  Zotero 10.0.3, c'est exactement ce que Zotero y écrit. */
  noteRtf?: string;
  /** L'entrée de bibliographie du même ouvrage, qui n'est pas la même chose. */
  bibliographie: string;
  bibliographieHtml: string;
};

/** Le locator tel que CSL le comprend, ou rien.
 *
 *  Exportée parce que `document.ts` en a besoin : la même règle appliquée deux fois
 *  finirait par l'être de deux façons, et le rendu d'une note seule cesserait de dire
 *  ce que dit la même note dans une suite.
 *
 *  CSL ne connaît que des lieux de texte imprimé — page, chapitre, vers, paragraphe.
 *  Un emplacement Kindle ou un CFI d'EPUB n'y a pas d'étiquette, et lui en donner une
 *  ferait écrire « p. 4521 » pour une position qui n'est pas une page. On le laisse
 *  donc dehors : la commande qui appelle sait l'annoncer pour ce qu'il est. */
export function lieuCsl(locator?: string | null, type?: string | null):
    { locator: string; label: string } | null {
  return locator && type === "page" ? { locator, label: "page" } : null;
}

const DIV = /^\s*<div class="csl-entry">([\s\S]*?)<\/div>\s*$/;

// Les `<div>` que `citeproc` met À L'INTÉRIEUR d'une entrée quand le style demande un
// `second-field-align` — `csl-left-margin` pour le numéro ou l'étiquette,
// `csl-right-inline` pour le reste. C'est le cas de la plupart des styles numériques.
//
// Le format ne sait pas faire deux colonnes, et ce n'est pas le problème : le problème
// est qu'un `<div>` collé dans Word fait un BLOC, donc « [1] » tomberait sur sa propre
// ligne. Les balises partent, le contenu reste — et avec lui l'espace que `citeproc` a
// mis à la fin de la première partie, qui est ce qui les sépare.
const DIVS_INTERNES = /<\/?div[^>]*>/g;

/** L'entrée seule, sans les enveloppes que `citeproc` met autour et dedans en HTML.
 *
 *  Exportée parce que `document.ts` en a besoin : une entrée de bibliographie rendue à
 *  deux endroits ne doit pas être nettoyée de deux façons. */
export const nettoyer = (s: string): string =>
  (DIV.exec(s)?.[1] ?? s).replace(DIVS_INTERNES, "").trim();

/** Rend la référence d'une notice, dans le style donné.
 *
 *  Un moteur par appel : le style s'analyse en quelques millisecondes, et un moteur
 *  partagé porterait l'état d'un document — ce qui produit des « ibid. » sans document
 *  pour les justifier. Le jour où l'on rendra un document entier, c'est ce document
 *  qui tiendra son moteur. */
/** L'entrée de bibliographie, ou la chaîne vide quand le style n'en prévoit pas.
 *
 *  Vide et non absente : l'appelant affiche ce qu'il a, et un style à notes sans
 *  `<bibliography>` est un style valide, pas un style cassé. */
const bibliographieOuRien = (faite: [unknown, string[]] | false): string =>
  faite === false ? "" : nettoyer(faite[1].join(""));

export async function referenceCsl(
  item: Record<string, unknown>,
  styleXml: string,
  o: { locator?: string | null; typeLocator?: string | null; rtf?: boolean; suffixe?: string | null } = {},
): Promise<Reference> {
  const CSL = await moteurCsl();
  const id = String(item.id ?? "ibid:sans-id");
  const sys = {
    retrieveLocale: (etiquette: string) => locale(etiquette),
    retrieveItem: (demande: string) => (demande === id ? item : undefined),
  };

  // La surface du moteur est décrite UNE fois, dans `moteur.ts` : elle vivait ici et en
  // deux autres exemplaires, et ils avaient divergé sur `makeBibliography`.
  const moteur = monterLeMoteur(CSL, sys, styleXml);
  moteur.updateItems([id]);

  const lieu = lieuCsl(o.locator, o.typeLocator);
  const grappe = [{ id, ...(lieu ?? {}), ...(o.suffixe ? { suffix: o.suffixe } : {}) }];
  const rendre = (format: string) => {
    moteur.setOutputFormat(format);
    return {
      note: moteur.makeCitationCluster(grappe).trim(),
      bibliographie: bibliographieOuRien(moteur.makeBibliography()),
    };
  };

  const texte = rendre("text");
  const html = rendre("html");
  // Le même moteur : un format de plus ne coûte qu'un rendu, pas une analyse de style.
  const rtf = o.rtf ? rendre("rtf") : null;
  return {
    note: texte.note, bibliographie: texte.bibliographie,
    noteHtml: html.note, bibliographieHtml: html.bibliographie,
    ...(rtf ? { noteRtf: rtf.note } : {}),
  };
}
