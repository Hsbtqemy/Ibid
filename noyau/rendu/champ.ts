// REN-1 — le champ de citation, lisible par une machine.
//
// Une citation exportée en texte statique est morte : changer de style ne la reformate
// pas, corriger une source ne la met pas à jour. Ce qui la rend vivante est un CHAMP —
// un code que le traitement de texte garde à côté du texte affiché, et qui porte de quoi
// tout reconstruire. C'est le préalable de n'importe quel greffon, et c'est utile sans
// aucun greffon : un document exporté devient reformatable.
//
// ─── La forme vient d'un document réel ───────────────────────────────────────
//
// Elle n'est pas inventée : elle est lue dans les champs `ADDIN ZOTERO_ITEM
// CSL_CITATION` d'un `.docx` produit par Zotero 10.0.3, et `docs/2026-09-20-greffon-
// traitement-de-texte.md` en garde l'anatomie. Le JSON porte `citationID`,
// `properties`, `citationItems` et `schema` ; `properties.formattedCitation` est du RTF,
// que `citeproc` produit lui-même — vérifié caractère pour caractère contre ce document.
//
// ─── Pourquoi la forme de Zotero, et non la nôtre ────────────────────────────
//
// Un champ que nous serions seuls à savoir lire ne reconstruit rien chez personne.
// Celui-ci est la convention que lisent les greffons, et l'invariant 4 dit déjà que
// Zotero fait foi pour les métadonnées. On écrit donc sa forme, et le document emporte
// la notice avec lui : `itemData` complet, comme Zotero le fait.
//
// ─── Ce qu'on n'écrit PAS, et pourquoi ───────────────────────────────────────
//
// `uris`. L'URI d'un item s'écrit `http://zotero.org/users/<id>/items/<clé>` pour une
// bibliothèque personnelle et `.../groups/<id>/...` pour un groupe. Le type est stocké
// depuis la migration 032 (`zotero_library_type`), mais l'URI n'est pas encore écrite :
// c'est une case de REN-1, et une URI fausse désignerait l'item de quelqu'un d'autre. Omise, la citation se
// reconstruit quand même — c'est à ça que sert `itemData` — et Zotero la traite pour ce
// qu'elle est : une notice venue d'ailleurs.
//
// Les préférences du document non plus : `ZOTERO_PREF_1`, `ZOTERO_PREF_2`… sont la
// mémoire d'une SESSION Zotero, et nous n'en sommes pas une. Sans elles, Zotero demande
// un style la première fois et prend le document en charge proprement, ce qui est le
// comportement juste. Les revendiquer serait prétendre être ce qu'on n'est pas.

/** Ce qu'un champ porte, avant d'être écrit. */
export type Citation = {
  /** La notice, en CSL-JSON, telle que Zotero l'a produite et que le cache la garde. */
  item: Record<string, unknown>;
  locator?: string | null;
  /** L'étiquette CSL du lieu — `page` et rien d'autre aujourd'hui. */
  label?: string | null;
  /** Le rang de la note dans le document, à partir de 1. C'est LUI qui permet à
   *  `position` de se recalculer à la relecture : l'état n'est pas dans le moteur, il
   *  est dans le document. Une note insérée au milieu se renumérote, et « Ibid. »
   *  redevient juste. */
  noteIndex: number;
  /** La citation rendue, en RTF et en texte plat. Zotero s'en sert pour savoir si
   *  quelqu'un a modifié le champ à la main, et ne pas écraser sa correction. */
  rtf: string;
  texte: string;
};

const SCHEMA =
  "https://github.com/citation-style-language/schema/raw/master/csl-citation.json";

/** Le code d'un champ, tel qu'il s'écrit dans le document.
 *
 *  `cle` est l'identifiant de la citation. Zotero en tire un au hasard ; ici il est
 *  DONNÉ par l'appelant, et c'est délibéré : `zip.ts` fixe la date des entrées pour
 *  qu'un document dont rien n'a changé ait les mêmes octets, et un identifiant tiré au
 *  hasard reprendrait d'une main ce que cette date donne de l'autre. */
export function codeDeChamp(c: Citation, cle: string): string {
  const item = { ...c.item };
  const lieu = c.locator ? { locator: String(c.locator), label: c.label ?? "page" } : {};
  // Les espaces qui entourent le code sont la convention de Word, et nos documents en
  // étaient dépourvus. Zotero les lit dans les deux formes — vérifié dans Word sur un
  // document sans elles —, mais un lecteur qui s'ancre strictement, comme le nôtre le
  // faisait encore il y a dix lignes, ne lirait que la forme conventionnelle. On écrit
  // donc ce que Word écrit.
  return ` ADDIN ZOTERO_ITEM CSL_CITATION ${JSON.stringify({
    citationID: cle,
    properties: {
      formattedCitation: c.rtf,
      plainCitation: c.texte,
      noteIndex: c.noteIndex,
    },
    citationItems: [{ id: item.id, ...lieu, itemData: item }],
    schema: SCHEMA,
  })} `;
}

export type ChampLu = {
  cle: string;
  noteIndex: number;
  rtf: string;
  texte: string;
  items: Array<{
    id: unknown;
    locator?: string;
    label?: string;
    itemData?: Record<string, unknown>;
    /** Les URI Zotero de l'item, quand le champ en porte. Nous n'en écrivons pas — nous
     *  ne savons pas le type d'une bibliothèque —, mais un champ écrit par Zotero en
     *  porte, et c'est la seule identité qui ne bouge pas quand on corrige une notice.
     *  Les jeter à la lecture serait jeter ce qui permet de rapprocher. */
    uris?: string[];
  }>;
};

// Le code d'un champ est ENTOURÉ D'ESPACES dans un document Word : ce que l'API rend
// est « ADDIN ZOTERO_ITEM CSL_CITATION {…} », espace au début et à la fin. Notre
// lecture s'ancrait sur le premier caractère, et rejetait donc TOUTES les citations
// d'un document réel — mesuré contre celui de Zotero 10.0.3, trois champs trouvés,
// trois déclarés illisibles.
const PREFIXE = /^\s*ADDIN\s+ZOTERO_ITEM\s+CSL_CITATION\s+/;

/** Le champ relu, ou `null` si ce n'en est pas un.
 *
 *  `null` et non une exception : un document contient des champs qui ne sont pas des
 *  citations — une table des matières, un renvoi, un numéro de page. Ne pas reconnaître
 *  n'est pas une panne. Un champ de citation ILLISIBLE, lui, rend `null` aussi : on ne
 *  sait pas le reconstruire, et le dire autrement serait prétendre savoir. */
export function lireChamp(code: string): ChampLu | null {
  if (!PREFIXE.test(code)) return null;
  let brut: unknown;
  try { brut = JSON.parse(code.replace(PREFIXE, "")); } catch { return null; }
  if (!brut || typeof brut !== "object") return null;
  const d = brut as Record<string, unknown>;
  const props = (d.properties ?? {}) as Record<string, unknown>;
  const items = Array.isArray(d.citationItems) ? d.citationItems : [];
  return {
    cle: String(d.citationID ?? ""),
    noteIndex: Number(props.noteIndex ?? 0),
    rtf: String(props.formattedCitation ?? ""),
    texte: String(props.plainCitation ?? ""),
    items: items.map((i) => {
      const it = (i ?? {}) as Record<string, unknown>;
      return {
        id: it.id,
        ...(it.locator === undefined ? {} : { locator: String(it.locator) }),
        ...(it.label === undefined ? {} : { label: String(it.label) }),
        ...(it.itemData ? { itemData: it.itemData as Record<string, unknown> } : {}),
        ...(Array.isArray(it.uris) ? { uris: it.uris.map((u) => String(u)) } : {}),
      };
    }),
  };
}
