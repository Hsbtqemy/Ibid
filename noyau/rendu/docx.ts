// REN-1 — l'export docx, en OOXML assemblé à la main.
//
// Le cadrage avait mesuré trois chemins sur 500 citations, dans un autre runtime :
// `python-docx` 171 ms, `docxtpl` 35 ms, OOXML brut 1,6 ms. Deux de ces chiffres sont
// morts avec le choix du TypeScript ; le troisième a survécu parce qu'il ne mesurait
// aucune bibliothèque — du XML dans un zip, c'est la même chose partout.
//
// C'est donc ce chemin-là qu'on refait, comme la fiche l'exige : le banc AVANT le
// choix, et non après.
//
// Ce que ce module ne fait pas : styliser. Pas de thème, pas de police imposée, pas de
// corps. Un document qui arrive avec sa propre mise en forme se bat avec celle du
// document où on le colle — et c'est celle du chercheur qui doit gagner. Le retrait
// d'un bloc est posé parce qu'il porte du sens : il dit que c'est une citation.
//
// Il y a bien une `styles.xml`, et seulement quand un paragraphe NOMME un style — voir
// `STYLES` plus bas. Nommer n'est pas dicter : c'est ce qui laisse au document
// d'accueil le dernier mot, là où le gras posé à la main le lui prend.

import { zipper } from "./zip.ts";
import { base } from "../typo/langue.ts";

export type Paragraphe = {
  /** Le contenu, en HTML restreint : `<i>` et `<b>`, le reste est retiré. C'est ce que
   *  `citeproc` produit, et c'est tout ce qu'une référence a besoin de porter. */
  html: string;
  langue: string;
  /** Un bloc de citation : en retrait, et sans guillemets — ceux-ci ont déjà été
   *  retirés par le rendu, qui est seul à connaître le seuil. */
  retrait?: boolean;
  /** L'identifiant d'un style de Word — `Index1`, `Index2`, `IndexHeading` —, plutôt
   *  qu'une mise en forme directe.
   *
   *  C'est le contraire d'une entorse au refus posé en tête de ce module : un
   *  `w:pStyle` NOMME l'apparence sans la dicter. Collé dans une thèse qui définit son
   *  « Index 1 », le paragraphe prend celui de la thèse — c'est le document d'accueil
   *  qui gagne, ce que le gras et le retrait posés à la main lui refusaient. */
  style?: string;
  /** Le paragraphe ouvre une page neuve. Une annexe commence sur une page. */
  sautDePage?: boolean;
  /** Où la référence se pose. `note` met une note de bas de page ; `texte` la met dans
   *  le corps, à la suite de la citation.
   *
   *  Ce n'est pas une préférence de présentation : c'est le style qui le décide, par son
   *  attribut `class`. Un style à notes VEUT sa référence au bas de la page ; un style
   *  auteur-date veut « (Bréan, 2021, p. 80) » dans la phrase, et le mettre en note le
   *  rend illisible — personne ne renvoie en bas de page pour lire un appel qui tient en
   *  huit caractères. Le défaut est `note`, qui est le cas de la première installation
   *  réelle. */
  placement?: "note" | "texte";
  /** La référence, en NOTE DE BAS DE PAGE ou dans le corps, dans le même HTML restreint.
   *
   *  C'est ce que le docx peut et que le presse-papier ne peut pas. Un style à notes —
   *  celui de la première installation réelle — veut sa référence au bas de la page, et
   *  on ne colle pas une note : Word ne lit pas « ceci est une note » dans un collage
   *  HTML. Ici, le format porte la chose elle-même. */
  note?: string;
  /** Placer l'appel de note AVANT la ponctuation finale, comme le veut l'usage
   *  français : « …quelque chose de plus positif¹ » et non « … »¹. */
  appelAvantPonctuation?: boolean;
  /** Le nom d'un signet posé sur ce paragraphe, pour qu'un autre puisse renvoyer à sa
   *  PAGE. C'est le mécanisme dont se sert la table des matières de Word, et le seul qui
   *  donne une vraie page sans laisser Word décider de l'ordre. */
  signet?: string;
  /** Les signets dont ce paragraphe donne les pages, par des champs `PAGEREF`.
   *
   *  C'est la forme d'une entrée d'index : le lieu cité, puis les pages où il sert. Word
   *  résout chaque renvoi et le recalcule à chaque repagination — mais c'est NOUS qui
   *  décidons de l'ordre des entrées, ce qui est tout l'objet. */
  renvois?: readonly string[];
  /** Le code d'un champ de citation, quand la note en porte un — voir `champ.ts`.
   *
   *  La référence cesse alors d'être du texte statique : elle devient le RÉSULTAT d'un
   *  champ, que le traitement de texte garde à côté de son code. Changer de style la
   *  reformate, corriger la source la met à jour. Sans code, la note reste ce qu'elle
   *  était — un champ vide ne vaut pas mieux que pas de champ. */
  champ?: string;
};

const ECHAPPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Les caractères que XML 1.0 n'a pas le droit de porter, échappés ou non.
 *
 *  En dessous de l'espace, XML n'accepte que la tabulation, le saut de ligne et le
 *  retour chariot. Les autres commandes de contrôle — C0 — n'ont AUCUNE représentation :
 *  `&#1;` est tout aussi interdit que l'octet lui-même. On ne peut donc pas les
 *  échapper, seulement les retirer. U+FFFE et U+FFFF sont exclus par la même règle.
 *
 *  Et elles arrivent pour de bon. Un saut de page U+000C est ce qu'un extracteur de PDF
 *  laisse à la place d'un changement de page, et l'océrisation en sème d'autres. Sans
 *  cette garde, UNE citation ainsi ponctuée rendait le document entier illisible : Word
 *  annonce un fichier corrompu, sans dire où ni pourquoi, et l'export d'une thèse
 *  entière était perdu pour un caractère invisible.
 *
 *  Les retirer ICI et nulle part ailleurs est l'invariant 1 dans sa lettre : `text_raw`
 *  garde ce que la source portait, et c'est le RENDU qui s'arrange avec ce que son
 *  format sait écrire. La recherche, la sauvegarde et le presse-papier continuent de
 *  voir le texte tel qu'il est. */
const INTERDITS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
/** Exporté parce que le montage d'un paragraphe se fait ailleurs : c'est CE
 *  échappement-là que `Paragraphe.html` attend, et en recopier un second ferait deux
 *  règles pour une. */
export const echapper = (s: string): string =>
  s.replace(INTERDITS, "").replace(/[&<>"]/g, (c) => ECHAPPE[c]!);

const ENTITES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00A0",
};

/** Décode les entités d'un HTML restreint. Numériques comprises : `citeproc` en produit
 *  — et nous aussi, pour les insécables des guillemets. */
export function decoder(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tout, corps: string) => {
    if (corps[0] === "#") {
      const n = corps[1] === "x" || corps[1] === "X"
        ? parseInt(corps.slice(2), 16) : parseInt(corps.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : tout;
    }
    return ENTITES[corps.toLowerCase()] ?? tout;
  });
}

export type Fragment = {
  texte: string;
  italique: boolean;
  gras: boolean;
  /** Ce que le style demande pour un nom d'auteur, et que `citeproc` écrit
   *  `<span style="font-variant:small-caps;">`. */
  petitesCapitales: boolean;
  /** `<sup>` et `<sub>` : l'exposant du « nᵒ », l'indice d'une formule. */
  exposant: boolean;
  indice: boolean;
};

const NEUTRE: Omit<Fragment, "texte"> = {
  italique: false, gras: false, petitesCapitales: false, exposant: false, indice: false,
};

/** Ce qu'une balise ouvrante change à l'état courant, ou `null` si on ne la comprend
 *  pas.
 *
 *  Les `<span style="…">` de `citeproc` en font partie, et pas seulement pour les
 *  petites capitales : il écrit `font-style:normal` pour ANNULER une italique à
 *  l'intérieur d'une autre — un titre cité dans un titre en italique se compose en
 *  romain. Ignorer ce span laissait le titre intérieur en italique, c'est-à-dire disait
 *  le contraire de ce que le style demande. */
function selonLaBalise(nom: string, attributs: string): Partial<Omit<Fragment, "texte">> | null {
  if (nom === "i" || nom === "em") return { italique: true };
  if (nom === "b" || nom === "strong") return { gras: true };
  if (nom === "sup") return { exposant: true, indice: false };
  if (nom === "sub") return { indice: true, exposant: false };
  if (nom !== "span") return null;
  const style = /style\s*=\s*"([^"]*)"/i.exec(attributs)?.[1]?.toLowerCase() ?? "";
  const change: Partial<Omit<Fragment, "texte">> = {};
  if (style.includes("font-variant:small-caps")) change.petitesCapitales = true;
  if (style.includes("font-style:italic")) change.italique = true;
  if (style.includes("font-style:normal")) change.italique = false;
  if (style.includes("font-weight:bold")) change.gras = true;
  if (style.includes("font-weight:normal")) change.gras = false;
  return Object.keys(change).length ? change : null;
}

/** Découpe un HTML restreint en fragments portant leur mise en forme.
 *
 *  Une balise qu'on ne comprend pas est RETIRÉE, et son contenu gardé : perdre une
 *  décoration vaut mieux que perdre un nom.
 *
 *  Ce module s'est longtemps contenté de l'italique et du gras, en assumant la perte —
 *  « perdre la casse d'un nom vaut mieux que perdre le nom ». L'arbitrage a changé le
 *  jour où la note est devenue un CHAMP : le champ annonce `{\scaps Br\uc0\u233{}an}`
 *  et `n\super o\nosupersub{}`, et un document qui affiche « no 23 » en romain dit le
 *  contraire de ce que son propre champ déclare. Un traitement de texte qui compare les
 *  deux en conclut que quelqu'un a modifié la citation à la main.
 *
 *  Une PILE, et non des compteurs : `font-style:normal` ÉTEINT l'italique là où un
 *  compteur ne sait que l'allumer, et une balise fermante doit rendre l'état d'avant son
 *  ouvrante, quelle qu'elle soit. */
export function fragments(html: string): Fragment[] {
  const sortie: Fragment[] = [];
  const pile: Array<{ nom: string; etat: Omit<Fragment, "texte"> }> = [];
  let etat = { ...NEUTRE };
  let i = 0;
  const pousser = (brut: string) => {
    if (!brut) return;
    const texte = decoder(brut);
    if (texte) sortie.push({ texte, ...etat });
  };
  for (;;) {
    const ouvre = html.indexOf("<", i);
    if (ouvre < 0) { pousser(html.slice(i)); break; }
    pousser(html.slice(i, ouvre));
    const ferme = html.indexOf(">", ouvre);
    if (ferme < 0) { pousser(html.slice(ouvre)); break; }
    const balise = html.slice(ouvre + 1, ferme).trim();
    const fermante = balise.startsWith("/");
    const nom = balise.replace(/^\//, "").split(/[\s>]/)[0]!.toLowerCase();
    if (fermante) {
      // La dernière ouvrante de ce nom, et tout ce qui traîne par-dessus : un balisage
      // mal fermé ne doit pas rendre l'état d'une autre balise.
      const rang = pile.map((e) => e.nom).lastIndexOf(nom);
      if (rang >= 0) { etat = pile[rang]!.etat; pile.length = rang; }
    } else if (!balise.endsWith("/")) {
      const change = selonLaBalise(nom, balise.slice(nom.length));
      if (change) { pile.push({ nom, etat }); etat = { ...etat, ...change }; }
    }
    i = ferme + 1;
  }
  return sortie;
}

const DROITE_A_GAUCHE = new Set(["he", "iw", "arc", "ar", "fa", "syc", "syr", "yi", "lad", "ur"]);
const estRtl = (langue: string) => DROITE_A_GAUCHE.has(base(langue));

/** Les runs de fragments déjà découpés. */
function runsDe(morceaux: readonly Fragment[], langue: string, rtl: boolean): string {
  return morceaux.filter((f) => f.texte).map((f) => {
    // L'ordre est celui du schéma de Word — `b`, `i`, `smallCaps`, `vertAlign`, `rtl`,
    // `lang` —, et non celui où on y a pensé. Word tolère beaucoup ; un validateur non.
    const rpr = [
      f.gras ? "<w:b/>" : "",
      f.italique ? "<w:i/>" : "",
      f.petitesCapitales ? "<w:smallCaps/>" : "",
      f.exposant ? '<w:vertAlign w:val="superscript"/>' : "",
      f.indice ? '<w:vertAlign w:val="subscript"/>' : "",
      rtl ? "<w:rtl/>" : "",
      // La langue voyage avec le texte : c'est elle qui décide du correcteur
      // orthographique de Word, et de la coupure des mots.
      `<w:lang w:val="${echapper(langue)}"/>`,
    ].join("");
    // `xml:space="preserve"` sans condition : sans lui, Word mange les espaces de
    // bordure — dont l'insécable qui précède un guillemet fermant.
    //
    // ET UN SAUT DE LIGNE DEVIENT `w:br`. Dans un `w:t`, un `\n` n'est que de l'espace :
    // Word le rendait par une espace, et une citation en vers sortait en prose. C'est la
    // décision du 20 septembre, dite ici dans la langue du format — la même que
    // `htmlDuTexte` dit en HTML.
    const contenu = f.texte.split("\n")
      .map((m) => `<w:t xml:space="preserve">${echapper(m)}</w:t>`)
      .join("<w:br/>");
    return `<w:r><w:rPr>${rpr}</w:rPr>${contenu}</w:r>`;
  }).join("");
}

/** Les fragments, coupés devant la ponctuation finale du TEXTE ENTIER.
 *
 *  Elle peut tenir sur plusieurs fragments : une citation qui finit en italique laisse son
 *  point d'un côté de la balise et le guillemet de l'autre. Ne regarder que le dernier
 *  mettait l'appel entre les deux. */
export function couperLaFinale(morceaux: readonly Fragment[], motif: RegExp): { avant: Fragment[]; finale: Fragment[] } {
  const entier = morceaux.map((f) => f.texte).join("");
  let reste = entier.length - (motif.exec(entier)?.[0].length ?? 0);
  const avant: Fragment[] = [], finale: Fragment[] = [];
  for (const f of morceaux) {
    const n = Math.max(0, Math.min(f.texte.length, reste));
    if (n) avant.push({ ...f, texte: f.texte.slice(0, n) });
    if (n < f.texte.length) finale.push({ ...f, texte: f.texte.slice(n) });
    reste -= f.texte.length;
  }
  return { avant, finale };
}

/** Les runs d'un HTML restreint, dans une langue donnée. */
const runs = (html: string, langue: string, rtl: boolean): string =>
  runsDe(fragments(html), langue, rtl);

// L'appel de note, en exposant. Posé à la main plutôt que par un style : sans
// `styles.xml`, un `w:rStyle` désignerait un style absent, et Word rendrait le numéro
// dans le corps du texte.
const EXPOSANT = "<w:rPr><w:vertAlign w:val=\"superscript\"/></w:rPr>";

// La ponctuation finale d'un paragraphe : guillemets fermants, isolant de fin, espaces
// — y compris insécables — et signes de ponctuation. C'est devant ce groupe que l'appel
// de note vient se placer.
//
// L'apostrophe n'en fait PAS partie : « l'homme' » n'existe pas, mais « aujourd'hui »
// oui, et un mot ne doit pas perdre sa fin parce qu'il s'achève sur une apostrophe.
const PONCTUATION_FINALE = /[\s\u00A0\u202F»"\)\]\u2069.,;:!?…]+$/u;

function paragraphe(p: Paragraphe, numeroNote: number | null): string {
  const rtl = estRtl(p.langue);
  // DANS L'ORDRE DU SCHÉMA, qui n'est pas celui du sens : `CT_PPrBase` fixe la suite
  // de ses enfants — pStyle, pageBreakBefore, … bidi, … ind —, et Word refuse d'ouvrir
  // un document qui les donne dans un autre ordre. Le `w:ind` venait AVANT le
  // `w:bidi` : une citation en hébreu rendue en bloc sortait donc hors schéma, et
  // aucun essai ne croisait les deux.
  const proprietes = [
    p.style ? `<w:pStyle w:val="${echapper(p.style)}"/>` : "",
    p.sautDePage ? "<w:pageBreakBefore/>" : "",
    rtl ? "<w:bidi/>" : "",
    p.retrait ? '<w:ind w:left="567"/>' : "",
  ].join("");
  const appel = numeroNote === null ? ""
    : `<w:r>${EXPOSANT}<w:footnoteReference w:id="${numeroNote}"/></w:r>`;

  // La référence dans le corps : à la suite de la citation, précédée d'une espace, et
  // dans son champ s'il y en a un. Le style fournit lui-même ses parenthèses — les
  // ajouter ici les doublerait pour les styles qui en mettent et en donnerait aux
  // styles numériques, qui veulent des crochets.
  const dansLeTexte = p.placement === "texte" && p.note
    ? `<w:r><w:t xml:space="preserve"> </w:t></w:r>` +
      enChamp(runs(p.note, p.langue, rtl), p.champ)
    : "";

  // Les renvois de page. Le résultat affiché est un point d'interrogation tant que le
  // document n'a pas été repaginé — Word le remplace au premier calcul, et un champ
  // vide se lirait comme un bogue.
  //
  // ─── Pourquoi le second renvoi et les suivants sont des champs `IF` ─────────
  //
  // Une suite de `PAGEREF` écrivait « 12, 12, 12 » dès que deux occurrences tombaient
  // sur la même page, et huit occurrences dans un chapitre dense rendaient la ligne
  // illisible. Nous ne pouvons pas dédoublonner nous-mêmes : nous ne connaissons pas
  // les pages, c'est tout l'objet du partage. Word, lui, sait comparer deux champs.
  //
  // Le `IF` ne compare qu'avec le renvoi PRÉCÉDENT, et cela suffit — parce que les
  // renvois sont dans l'ordre du DOCUMENT, par le rang des signets, donc leurs pages
  // sont croissantes. Deux pages égales sont forcément voisines. C'est l'essai de
  // repagination du 21 septembre qui l'a établi dans Word, et non un raisonnement :
  // les neuf renvois y donnaient 1, 1, 1, 2, 2, 3, 3, 3, 4.
  //
  // Et `\h` seulement sur le renvoi qui s'AFFICHE : un opérande de comparaison n'a pas
  // à être un lien. La syntaxe a été essayée sur une machine réelle avant d'entrer ici
  // — un champ dans le texte entre guillemets d'un `IF` n'était pas une évidence.
  const OUVRE = '<w:r><w:fldChar w:fldCharType="begin"/></w:r>';
  const SEPARE = '<w:r><w:fldChar w:fldCharType="separate"/></w:r>';
  const FERME = '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
  const CODE = (t: string) => `<w:r><w:instrText xml:space="preserve">${t}</w:instrText></w:r>`;
  const pageDe = (nom: string, lien: boolean) =>
    OUVRE + CODE(` PAGEREF ${echapper(nom)}${lien ? " \\h" : ""} `) +
    SEPARE + "<w:r><w:t>?</w:t></w:r>" + FERME;

  const listeRenvois = p.renvois ?? [];
  const renvois = listeRenvois.map((nom, i) => {
    // Une TABULATION avant le premier. Sans elle, le libellé et la page se collaient —
    // « Rép. 514a47 ». Et une virgule ne conviendrait pas là : un libellé de locus en
    // contient déjà une, « Il. I, 1–7 », et « Il. I, 1–7, 47 » ne se lit plus.
    if (i === 0) return "<w:r><w:tab/></w:r>" + pageDe(nom, true);
    // La virgule est DANS le champ : elle ne doit pas s'écrire quand la page ne
    // s'écrit pas, sinon on aurait « 12, » suivi de rien.
    return OUVRE + CODE(" IF ") + pageDe(nom, false) + CODE(" = ") +
      pageDe(listeRenvois[i - 1]!, false) + CODE(' "" ", ') + pageDe(nom, true) +
      CODE('" ') + SEPARE + "<w:r><w:t>?</w:t></w:r>" + FERME;
  }).join("");


  // L'appel se glisse avant la ponctuation finale. Découper
  // le texte plutôt que le HTML : une balise fermante traîne souvent après le dernier
  // mot, et couper le HTML à l'aveugle produirait du balisage impossible.
  if (appel && p.appelAvantPonctuation) {
    const { avant, finale } = couperLaFinale(fragments(p.html), PONCTUATION_FINALE);
    if (finale.length)
      // LA SUITE AUSSI. Ce paragraphe a deux sorties, et celle-ci — la branche du
      // profil français, qui glisse l'appel de note avant la ponctuation finale —
      // perdait les entrées d'index et le champ qui les assemble. Un document exporté
      // avec le profil par défaut sortait donc sans une seule marque, et l'index
      // s'assemblait vide : exactement le genre de sortie qui a l'air de marcher.
      return signer(p, `<w:p>${proprietes ? `<w:pPr>${proprietes}</w:pPr>` : ""}` +
        runsDe(avant, p.langue, rtl) + appel + runsDe(finale, p.langue, rtl) +
        `${dansLeTexte}${renvois}</w:p>`);
  }

  const corps = runs(p.html, p.langue, rtl);
  return signer(p, `<w:p>${proprietes ? `<w:pPr>${proprietes}</w:pPr>` : ""}` +
    `${corps}${appel}${dansLeTexte}${renvois}</w:p>`);
}

// Les identifiants de signet sont des ENTIERS, et Word exige qu'ils soient uniques dans
// le document. Un compteur de module serait partagé entre deux documents rendus dans le
// même processus — donc deux documents dont les octets dépendent de l'ordre d'appel, ce
// que `zip.ts` refuse en fixant ses dates. L'identifiant se dérive donc du NOM.
const idDeSignet = (nom: string): number => {
  let h = 5381;
  for (let i = 0; i < nom.length; i++) h = ((h * 33) ^ nom.charCodeAt(i)) >>> 0;
  // Zéro et les négatifs sont réservés par le format pour d'autres marques.
  return (h % 0x3fffffff) + 1;
};

/** Le paragraphe, entouré de son signet quand il en porte un. */
function signer(p: Paragraphe, xml: string): string {
  if (!p.signet) return xml;
  const id = idDeSignet(p.signet);
  return `<w:bookmarkStart w:id="${id}" w:name="${echapper(p.signet)}"/>` +
    `${xml}<w:bookmarkEnd w:id="${id}"/>`;
}

/** Le résultat, enfermé dans un champ dont `code` est le code.
 *
 *  Les quatre temps qu'un champ Word demande : on l'ouvre, on écrit son code, on
 *  sépare, on met le résultat, on ferme. Ce qui est entre `separate` et `end` est ce que
 *  le lecteur voit ; ce qui est dans `instrText` est ce qui permet de le refaire.
 *
 *  Sans code, on rend les runs tels quels : un champ vide ne vaut pas mieux que pas de
 *  champ, et il ferait mentir le document sur ce qu'il sait de lui-même. */
function enChamp(resultat: string, code: string | undefined): string {
  if (!code) return resultat;
  return '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
    `<w:r><w:instrText xml:space="preserve">${echapper(code)}</w:instrText></w:r>` +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
    resultat +
    '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
}

const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

/** Les numéros de note attribués, dans l'ordre des paragraphes. `null` quand il n'y en
 *  a pas. Les identifiants commencent à 1 : -1 et 0 sont pris par les séparateurs, que
 *  Word exige même quand on ne les voit jamais. */
function numeroter(paragraphes: readonly Paragraphe[]): Array<number | null> {
  let n = 0;
  return paragraphes.map((p) => (p.note && p.placement !== "texte" ? ++n : null));
}

export function documentXml(paragraphes: readonly Paragraphe[]): string {
  const numeros = numeroter(paragraphes);
  return ENTETE + `<w:document ${NS}><w:body>` +
    paragraphes.map((p, i) => paragraphe(p, numeros[i]!)).join("") +
    "<w:sectPr/></w:body></w:document>";
}

export function footnotesXml(paragraphes: readonly Paragraphe[]): string {
  const numeros = numeroter(paragraphes);
  const separateur = (type: string, id: number, balise: string) =>
    `<w:footnote w:type="${type}" w:id="${id}"><w:p><w:r><w:${balise}/></w:r></w:p></w:footnote>`;
  const notes = paragraphes.map((p, i) => {
    if (!p.note || p.placement === "texte") return "";
    const rtl = estRtl(p.langue);
    // Le numéro dans la note elle-même, puis une espace, puis la référence.
    const tete = `<w:r>${EXPOSANT}<w:footnoteRef/></w:r>` +
                 `<w:r><w:t xml:space="preserve"> </w:t></w:r>`;
    return `<w:footnote w:id="${numeros[i]}"><w:p>${tete}` +
           `${enChamp(runs(p.note, p.langue, rtl), p.champ)}</w:p></w:footnote>`;
  }).join("");
  return ENTETE + `<w:footnotes ${NS}>` +
    separateur("separator", -1, "separator") +
    separateur("continuationSeparator", 0, "continuationSeparator") +
    notes + "</w:footnotes>";
}

// ─── Les styles, et pourquoi il y en a maintenant ────────────────────────────
//
// La tête de ce module refuse de styliser, et ce refus tient : pas de police, pas de
// corps, pas de thème. Ce qui est posé ici n'est pas une apparence, c'est un NOM.
//
// `Index1`, `Index2` et `IndexHeading` sont les styles intégrés de Word pour un index
// — ce sont ceux que son propre champ `INDEX` applique, comme l'essai du 21 septembre
// l'a montré. Les désigner fait deux choses qu'une mise en forme directe ne peut pas
// faire : dans un document ouvert seul, l'index se lit ; collé dans une thèse qui a son
// « Index 1 », il prend celui de la thèse.
//
// Il faut pourtant les DÉFINIR, et pas seulement les nommer : un `w:pStyle` qui désigne
// un style absent est ignoré sans un mot, et l'index sortirait en Normal — un défaut
// qui ne se voit que sur l'écran de quelqu'un d'autre.
//
// Le minimum, donc : de quoi qu'un index fonctionne, et rien de ce qui relève du goût.
// Un niveau de retrait, un `keepNext` pour qu'un titre d'œuvre ne reste pas seul en bas
// d'une page, et une tabulation à DROITE avec des points de conduite — « Rép. 514a
// ......... 12, 47 », ce que le rendu en texte fait déjà avec ses points.
/** Les définitions des styles que le document NOMME, et d'eux seuls.
 *
 *  Un index à trois paliers nomme `Index1` à `Index4` ; à un seul, `Index1` et
 *  `Index2`. Définir les neuf d'office embarquerait dans chaque document des styles
 *  dont il ne se sert pas.
 *
 *  Le dernier palier nommé est le FEUILLET : c'est le seul qui ne porte pas
 *  `keepNext`. Un palier de groupement le porte, pour qu'un titre d'œuvre ne reste pas
 *  seul en bas d'une page ; le mettre aussi sur les feuillets collerait tout l'index en
 *  un bloc insécable.
 *
 *  LIMITE CONNUE, écrite ici plutôt que découverte. Un index dont les branches n'ont pas
 *  la même profondeur — ce qu'un thésaurus produit dès qu'un tag libre côtoie un nœud à
 *  deux étages — a des feuillets à des niveaux différents. Celui qui n'est pas au niveau
 *  le plus profond partage son style avec des titres, et hérite donc de leur `keepNext`.
 *  L'effet est qu'il reste collé à ce qui le suit : une coupure de page un peu moins
 *  libre, jamais un renvoi faux. Le corriger demanderait de poser `keepNext` à la main
 *  sur chaque paragraphe, donc un troisième mécanisme pour un détail de coupure. */
function stylesXml(nommes: ReadonlySet<string>): string {
  const niveaux = [...nommes]
    .map((n) => /^Index(\d)$/.exec(n)?.[1])
    .filter((n): n is string => Boolean(n)).map(Number).sort((a, b) => a - b);
  const feuillet = niveaux[niveaux.length - 1];
  const def = (n: number) =>
    `<w:style w:type="paragraph" w:styleId="Index${n}">` +
    `<w:name w:val="index ${n}"/>` +
    "<w:pPr>" + (n === feuillet ? "" : "<w:keepNext/>") +
    // 9360 twips = la largeur du texte d'une page aux marges par défaut. Un document
    // collé ailleurs prendra la tabulation du style d'accueil, qui connaît ses marges.
    '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9360"/></w:tabs>' +
    (n > 1 ? `<w:ind w:left="${284 * (n - 1)}"/>` : "") +
    "</w:pPr></w:style>";
  return ENTETE + `<w:styles ${NS}>` +
    (nommes.has("IndexHeading")
      ? '<w:style w:type="paragraph" w:styleId="IndexHeading">' +
        '<w:name w:val="index heading"/><w:next w:val="Index1"/>' +
        "<w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/></w:rPr></w:style>"
      : "") +
    niveaux.map(def).join("") +
    "</w:styles>";
}

const OFFICE = "application/vnd.openxmlformats-officedocument.wordprocessingml";

const types = (avecNotes: boolean, avecStyles: boolean) => ENTETE +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  `<Override PartName="/word/document.xml" ContentType="${OFFICE}.document.main+xml"/>` +
  (avecNotes ? `<Override PartName="/word/footnotes.xml" ContentType="${OFFICE}.footnotes+xml"/>` : "") +
  (avecStyles ? `<Override PartName="/word/styles.xml" ContentType="${OFFICE}.styles+xml"/>` : "") +
  "</Types>";

// Les notes ne sont référencées qu'en présence de notes : un document qui déclare une
// partie absente est refusé par Word, et un document qui n'en déclare aucune reste
// aussi simple qu'avant.
const relsDocument = (avecNotes: boolean, avecStyles: boolean) => ENTETE +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  (avecNotes
    ? '<Relationship Id="rId1" Target="footnotes.xml" ' +
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes"/>'
    : "") +
  // rId2 même sans notes : les identifiants n'ont pas à se suivre, et garder rId1 aux
  // notes laisse inchangés les octets des documents qui n'ont pas de style.
  (avecStyles
    ? '<Relationship Id="rId2" Target="styles.xml" ' +
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"/>'
    : "") +
  "</Relationships>";

const RELS = ENTETE +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  "</Relationships>";

/** Le document entier, prêt à écrire sur le disque. */
export function docx(paragraphes: readonly Paragraphe[]): Uint8Array {
  // La MÊME condition que `numeroter` : un document dont le style pose ses références
  // dans le texte n'a pas de notes, et embarquer une `footnotes.xml` vide le ferait
  // mentir sur ce qu'il contient.
  const avecNotes = paragraphes.some((p) => p.note && p.placement !== "texte");
  // Le MÊME raisonnement pour les styles : une `styles.xml` embarquée dans un document
  // qui ne nomme aucun style serait une mise en forme offerte à un document qui n'en
  // demandait pas.
  const nommes = new Set(paragraphes.map((p) => p.style).filter((x): x is string => Boolean(x)));
  const avecStyles = nommes.size > 0;
  return zipper([
    { chemin: "[Content_Types].xml", contenu: types(avecNotes, avecStyles) },
    { chemin: "_rels/.rels", contenu: RELS },
    { chemin: "word/_rels/document.xml.rels", contenu: relsDocument(avecNotes, avecStyles) },
    { chemin: "word/document.xml", contenu: documentXml(paragraphes) },
    ...(avecNotes ? [{ chemin: "word/footnotes.xml", contenu: footnotesXml(paragraphes) }] : []),
    ...(avecStyles ? [{ chemin: "word/styles.xml", contenu: stylesXml(nommes) }] : []),
  ]);
}
