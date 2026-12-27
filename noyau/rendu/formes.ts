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

/** Ce que le locator NE DOIT PAS porter : l'étiquette que le rendu lui ajoutera.
 *
 *  LA CONVENTION ÉTAIT ÉCRITE ET N'ÉTAIT PAS TENUE. Le 19 septembre, le jeu d'essai
 *  stockait « p. 273 » là où la convention veut « 273 », et toute référence sortait
 *  « p. p. 273 ». La fixture a été corrigée, la convention notée là où l'on saisit — et
 *  la porte a continué d'accepter la forme fautive. Quelqu'un qui tape la chose naturelle
 *  obtient donc le même doublon, sans erreur et sans avertissement, visible seulement
 *  dans le document rendu.
 *
 *  Le contrôle vit ICI, à côté de la fonction qui ajoute l'étiquette : c'est la même
 *  connaissance, et la tenir à deux endroits, c'est la faire diverger. Rend la plainte,
 *  ou `null`. */
const ETIQUETTES: Array<[string, RegExp, string]> = [
  ["page", /^(pp?\.\s*|pages?\s+)(?=\S)/i, "p."],
  ["kindle_location", /^(empl\.\s*|emplacements?\s+|loc\.\s*)(?=\S)/i, "empl."],
  ["epub_cfi", /^epub\s+(?=\S)/i, "EPUB"],
];

export function plainteDuLocator(locator: string, type: string | null): string | null {
  const vu = ETIQUETTES.find(([t]) => t === type);
  if (!vu || !vu[1].test(locator.trim())) return null;
  const nu = locator.trim().replace(vu[1], "");
  return `le locator se donne NU : « ${nu} », et non « ${locator.trim()} ».\n` +
    `L'étiquette « ${vu[2]} » s'ajoute au RENDU, qui seul sait qu'une page s'annonce ` +
    "ainsi\net qu'une position EPUB ne s'abrège pas. Stockée ici, elle sortirait deux " +
    `fois :\n  « ${annoncerLocator(locator.trim(), type)} »`;
}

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

/** La référence, dans l'ordre où on la lit : l'auteur, la source, ce qu'on
 *  sait de sa publication, puis le lieu
 *  dans le texte, puis la page — qui appartient à la version et non au passage. */
export function reference(t: Trouvee): string {
  // Le traducteur APRÈS la source et avant le lieu : « trad. » qualifie l'édition qu'on
  // lit, pas le passage. Sans lui, une traduction personnelle se citait comme un texte
  // tombé du ciel.
  const { auteurs: qui } = t;
  return [qui.length > 1 ? `${qui.slice(0, -1).join(", ")} et ${qui.at(-1)}` : qui[0], t.source, t.traducteurs.length ? `trad. ${t.traducteurs.join(", ")}` : null,
          t.publication, t.adresse, t.locator && annoncerLocator(t.locator, t.typeLocator)]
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

// L'échappement vient de `docx.ts`, et n'est plus recopié ici. La copie locale avait
// divergé — elle n'échappait pas le guillemet droit et ne retirait pas les caractères de
// contrôle —, et le commentaire de l'original disait déjà pourquoi il était exporté : « en
// recopier un second ferait deux règles pour une ». Les deux règles existaient quand même.
//
// La divergence n'était pas cosmétique : l'étiquette de langue part dans un attribut, et
// elle vient de `--langue`. Un guillemet droit dedans sortait de l'attribut et cassait le
// balisage de la citation — dans la sortie même qui va vers Word.
import { echapper } from "./docx.ts";
import { baliser } from "./mise-en-forme.ts";
import type { Marque } from "../modele/mise-en-forme.ts";

/** Le texte d'une citation, en HTML.
 *
 *  UN SAUT DE LIGNE DE `text_raw` EST UN SAUT DE LIGNE, et c'est la décision du
 *  20 septembre. Un `\n` dans un `<p>` est une espace : sans cette conversion, une
 *  citation en vers collée dans Word devenait de la prose, silencieusement, dans un projet
 *  dont les sources sont Homère et les Psaumes.
 *
 *  Le docx dit la même chose dans sa langue — `w:br` —, et c'est `runsDe` qui l'écrit :
 *  deux formats pour une règle, et non deux règles. */
export const htmlDuTexte = (s: string, marques: readonly Marque[] = []) =>
  baliser(s, marques).replace(/\n/g, "<br/>");

/** La même chose en HTML : c'est la représentation que Word, LibreOffice et Google
 *  Docs consomment tous en préservant la mise en forme. */
export function enHtml(t: Trouvee, ref = reference(t), refEstDuHtml = false): string {
  return `<p lang="${echapper(t.langue)}">&#171;&#160;${htmlDuTexte(t.texte, t.marques)}&#160;&#187;` +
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

export function enBlocHtml(texte: string, langue: string, ref: string, refEstDuHtml = false,
                           marques: readonly Marque[] = []): string {
  return `<blockquote lang="${echapper(langue)}"><p>${htmlDuTexte(texte, marques)}</p></blockquote>` +
         (ref ? `\n<p class="reference">${refEstDuHtml ? ref : echapper(ref)}</p>` : "");
}

/** La même chose pour un style à notes : la référence descend dans son propre bloc.
 *
 *  Le HTML de `citeproc` traverse tel quel — il porte les italiques des titres, qui
 *  sont exactement ce qu'un collage dans Word doit conserver. L'échapper le
 *  détruirait ; c'est pour ça qu'il arrive par un chemin séparé du texte de la
 *  citation, qui, lui, est toujours échappé. */
export function enNoteHtml(t: Trouvee, noteHtml: string): string {
  return `<p lang="${echapper(t.langue)}">&#171;&#160;${htmlDuTexte(t.texte, t.marques)}&#160;&#187;</p>\n` +
         `<p class="reference">${noteHtml}</p>`;
}
