// REN-1 — les formes d'une citation.
//
// Ce qu'une citation devient à l'écrit, et rien d'autre : pas de base, pas de réseau,
// pas de sortie. Des fonctions pures, qu'on peut lire côte à côte pour vérifier que le
// texte et sa référence ne se contredisent pas d'une forme à l'autre.
//
// Sorties de la ligne de commande où elles vivaient, et c'est structurel : une coque
// devra les appeler, et un module qui porte une ligne de commande porte aussi un `await`
// de haut niveau — donc un cycle d'imports le jour où la bibliothèque et son appelant se
// citent l'un l'autre. Le cas s'est produit deux fois cette semaine.

import type { Trouvee } from "../modele/saisie.ts";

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
