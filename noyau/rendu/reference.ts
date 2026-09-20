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

import { moteurCsl } from "./moteur.ts";
import { locale } from "./locales.ts";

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

export class StyleIllisible extends Error {}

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

/** L'entrée seule, sans l'enveloppe que `citeproc` met autour en HTML.
 *
 *  Exportée parce que `document.ts` en a besoin : une entrée de bibliographie rendue à
 *  deux endroits ne doit pas être nettoyée de deux façons. */
export const nettoyer = (s: string): string => (DIV.exec(s)?.[1] ?? s).trim();

/** Rend la référence d'une notice, dans le style donné.
 *
 *  Un moteur par appel : le style s'analyse en quelques millisecondes, et un moteur
 *  partagé porterait l'état d'un document — ce qui produit des « ibid. » sans document
 *  pour les justifier. Le jour où l'on rendra un document entier, c'est ce document
 *  qui tiendra son moteur. */
export async function referenceCsl(
  item: Record<string, unknown>,
  styleXml: string,
  o: { locator?: string | null; typeLocator?: string | null; rtf?: boolean } = {},
): Promise<Reference> {
  const CSL = await moteurCsl();
  const id = String(item.id ?? "ibid:sans-id");
  const sys = {
    retrieveLocale: (etiquette: string) => locale(etiquette),
    retrieveItem: (demande: string) => (demande === id ? item : undefined),
  };

  let moteur: { updateItems: (i: string[]) => void; setOutputFormat: (f: string) => void;
                makeCitationCluster: (c: unknown[]) => string;
                makeBibliography: () => [unknown, string[]] };
  try {
    moteur = new (CSL.Engine as unknown as new (s: unknown, x: string) => typeof moteur)(sys, styleXml);
    moteur.updateItems([id]);
  } catch (e) {
    // Un style illisible est une donnée de l'utilisateur, pas une panne de l'outil :
    // le dire nommément vaut mieux qu'une pile d'appels venue du moteur.
    throw new StyleIllisible(`style CSL illisible — ${(e as Error).message}`);
  }

  const lieu = lieuCsl(o.locator, o.typeLocator);
  const grappe = [{ id, ...(lieu ?? {}) }];
  const rendre = (format: string) => {
    moteur.setOutputFormat(format);
    return {
      note: moteur.makeCitationCluster(grappe).trim(),
      bibliographie: nettoyer(moteur.makeBibliography()[1].join("")),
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
