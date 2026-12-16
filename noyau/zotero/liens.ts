// ZOT-2 — le retour à la source.
//
// Les liens se DÉRIVENT de ce que la base garde, et ne se stockent pas : la forme du
// protocole est celle de Zotero, et elle peut changer sans que nos données aient tort.

/** Le lien qui rouvre l'annotation dans Zotero. Dérivé de la clé, donc rien à stocker. */
export const lienZotero = (cleAnnotation: string): string =>
  `zotero://select/library/items/${cleAnnotation}`;

/** La pièce jointe d'où vient une annotation : sa clé, et son `contentType`. */
export type Piece = { cle: string; format: string | null };

/** Le lien qui rouvre le PDF sur la page de l'annotation, et l'y désigne.
 *
 *  Seulement pour un PDF, et seulement quand on SAIT que c'en est un : un EPUB n'a pas de
 *  page, et un format inconnu — une ligne d'avant la migration 021, pas encore relue —
 *  n'autorise pas à promettre une page. Dans ces cas, le lien de sélection, qui ne promet
 *  rien de plus que ce qu'il fait.
 *
 *  La page vient de `pageIndex`, que Zotero compte à partir de zéro ; le protocole est
 *  pris ici pour compter à partir de un. Le LIBELLÉ de page (« xii », « 273 ») ne sert
 *  pas : c'est celui qu'on cite, pas celui qu'on ouvre, et les deux divergent dès qu'un
 *  livre a des liminaires. Sans `pageIndex` lisible, l'annotation seule doit suffire à
 *  Zotero pour s'y rendre.
 *
 *  CE QUI N'EST PAS VÉRIFIÉ : que `page` soit bien un numéro de page du fichier compté
 *  depuis un, et non un libellé. Le code de Zotero n'a pas pu être lu d'ici, et des
 *  gabarits répandus lui passent le libellé : c'est pourquoi la case de ZOT-2 reste ouverte
 *  jusqu'à l'épreuve dans un vrai Zotero. Si `page` se révélait un libellé, il suffirait de changer
 *  cette fonction et son appel dans `voir` : la position et le libellé sont tous deux
 *  en base.
 *
 *  `library` désigne la bibliothèque de l'utilisateur, comme le lien de sélection : une
 *  bibliothèque de groupe demanderait `groups/<id>` ; la base garde le type depuis la
 *  migration 032, le lien ne s'en sert pas encore — c'est une case de REN-1. */
export function lienSource(cleAnnotation: string, piece: Piece | null, position: string | null): string {
  if (!piece || piece.format !== "application/pdf") return lienZotero(cleAnnotation);
  let page: number | null = null;
  try {
    const p = (JSON.parse(position ?? "null") as { pageIndex?: unknown } | null)?.pageIndex;
    if (Number.isInteger(p) && (p as number) >= 0) page = (p as number) + 1;
  } catch { /* une position illisible ne fait pas tomber le lien, seulement la page */ }
  const requete = new URLSearchParams();
  if (page !== null) requete.set("page", String(page));
  requete.set("annotation", cleAnnotation);
  return `zotero://open-pdf/library/items/${piece.cle}?${requete}`;
}
