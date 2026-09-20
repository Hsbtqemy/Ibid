// IMP-1 — relever un `My Clippings.txt`, sans rien en conclure.
//
// La fiche demande une zone entière de RELEVÉS avant d'écrire une ligne d'import, et la
// raison est écrite dedans : « un `My Clippings.txt` réel dira en une heure ce qu'une
// semaine de suppositions dirait mal ». Ce module est l'instrument de ce relevé. Il lit,
// il compte, il rend compte. Il n'écrit rien, n'interprète rien, et ne décide rien.
//
// ─── Ce qu'il refuse de deviner ───────────────────────────────────────────────
//
// La ligne de métadonnées est écrite DANS LA LANGUE DE L'APPAREIL. « Your Highlight on
// page 12 | Location 145-147 | Added on… » en anglais, « Votre surlignement sur la page
// 12 | emplacement 145-147 | Ajouté le… » en français, et ainsi de suite. La reconnaître
// par ses mots anglais est la faute qui attend tout le monde ici.
//
// Ce module ne la reconnaît donc pas : il en rend la FORME. Chaque champ séparé par `|`
// est réduit à ce qui précède son premier chiffre — « Votre surlignement sur la page »,
// « emplacement », « Ajouté le » —, ce qui efface la date et le numéro et laisse la
// tournure. Un fichier de trois mille entrées se résume alors à trois ou quatre formes,
// et c'est l'humain qui dit laquelle est un surlignage, laquelle une note, laquelle un
// signet. L'instrument ne le sait pas, et ne fait pas semblant.
//
// ─── Ce qui ne sort pas ───────────────────────────────────────────────────────
//
// AUCUN TEXTE DE CITATION. Le relevé d'une liseuse est le relevé d'une lecture : ce que
// quelqu'un a surligné dans dix ans de livres dit de lui plus qu'il ne l'imagine. On rend
// des comptes, des longueurs et des formes — jamais un passage. Les titres d'ouvrages,
// eux, sortent : sans eux le relevé ne dirait pas sur quoi il porte, et un titre de livre
// n'est pas une lecture.
//
// C'est la même discipline que la reconnaissance de Zotero, qui « ne fait sortir aucun
// contenu de note », et un essai l'y tient.

/** Le séparateur d'entrées, qui est la seule constante du format. */
const SEPARATEUR = /^={5,}$/;

// ─── L'encodage, qui se lit dans les OCTETS et non dans le texte ──────────────
//
// Le premier jet lisait le fichier en UTF-8 et rendait compte de l'encodage APRÈS, en
// comptant les caractères de remplacement U+FFFD. Ça marchait pour un fichier français
// mal réenregistré, dont les accents se cassent bruyamment.
//
// Et ça se taisait sur le cas le plus courant du monde anglophone : un `My Clippings.txt`
// d'un livre en anglais, réenregistré en UTF-16 par un éditeur Windows. Tout y est de
// l'ASCII, donc chaque caractère devient « lettre, octet nul » — deux octets parfaitement
// valides en UTF-8. Aucun U+FFFD, aucun avertissement. Mais le séparateur de dix signes
// égal ne se reconnaît plus, et SIX ENTRÉES SE PRÉSENTAIENT COMME UNE, tous les comptes
// qui suivent étant faux sans qu'un mot le dise. Vu en conduisant l'instrument sur un
// fichier tout en ASCII.
//
// D'où cette lecture : les octets d'abord, le texte ensuite. Un octet nul sur deux n'est
// pas une hypothèse, c'est une signature — de l'UTF-8 n'en porte jamais.

export type Encodage = {
  /** Comment le fichier a été LU. Dit dans le relevé, parce que tout le reste en dépend. */
  lu: "utf-8" | "utf-8 (BOM)" | "utf-16le (BOM)" | "utf-16be (BOM)"
    | "utf-16le (deviné)" | "utf-16be (deviné)";
  bom: boolean;
  crlf: number;
  lf: number;
  /** Les U+FFFD qui restent APRÈS le bon décodage : là, c'est vraiment du texte abîmé. */
  remplacements: number;
};

/** Le texte du fichier, et comment il a fallu le lire. */
export function lireOctets(octets: Buffer): { texte: string; encodage: Encodage } {
  let lu: Encodage["lu"] = "utf-8";
  let corps = octets;
  let bom = false;

  if (octets.length >= 3 && octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf) {
    lu = "utf-8 (BOM)"; bom = true; corps = octets.subarray(3);
  } else if (octets.length >= 2 && octets[0] === 0xff && octets[1] === 0xfe) {
    lu = "utf-16le (BOM)"; bom = true; corps = octets.subarray(2);
  } else if (octets.length >= 2 && octets[0] === 0xfe && octets[1] === 0xff) {
    lu = "utf-16be (BOM)"; bom = true; corps = octets.subarray(2);
  } else {
    const vu = octets.subarray(0, Math.min(octets.length, 64 * 1024));
    let nulsPairs = 0, nulsImpairs = 0;
    for (let i = 0; i < vu.length; i++) if (vu[i] === 0) (i % 2 ? nulsImpairs++ : nulsPairs++);
    const nuls = nulsPairs + nulsImpairs;
    if (vu.length >= 16 && nuls * 5 > vu.length)
      lu = nulsImpairs >= nulsPairs ? "utf-16le (deviné)" : "utf-16be (deviné)";
  }

  let texte: string;
  if (lu.startsWith("utf-16be")) {
    // Node ne décode pas l'UTF-16BE : on retourne les paires d'octets et on lit en LE.
    // `swap16` travaille en place, d'où la copie — l'appelant garde ses octets intacts.
    const copie = Buffer.from(corps);
    if (copie.length % 2 === 0) copie.swap16();
    texte = copie.toString("utf16le");
  } else if (lu.startsWith("utf-16le")) {
    texte = corps.toString("utf16le");
  } else {
    texte = corps.toString("utf8");
  }
  texte = texte.replace(/^\uFEFF/, "");

  return {
    texte,
    encodage: {
      lu, bom,
      crlf: (texte.match(/\r\n/g) ?? []).length,
      lf: (texte.match(/(?<!\r)\n/g) ?? []).length,
      remplacements: (texte.match(/\uFFFD/g) ?? []).length,
    },
  };
}

export type Entree = {
  /** La première ligne, telle quelle : le titre, avec son auteur entre parenthèses. */
  titre: string;
  /** La ligne de métadonnées, telle quelle. */
  meta: string;
  /** Le texte, tel quel — jamais rendu par le relevé, seulement mesuré. */
  texte: string;
  /** Le rang dans le fichier, à partir de 1. Sert à situer une entrée mal formée. */
  rang: number;
};

export type Malformee = { rang: number; lignes: number; pourquoi: string };

/** Découpe le fichier en entrées, et NOMME ce qui ne se découpe pas.
 *
 *  Une entrée bien formée porte un titre, une ligne de métadonnées, une ligne vide et un
 *  texte. Ce qui n'a pas cette forme est compté à part plutôt que rattrapé : un fichier
 *  qui a été édité à la main, tronqué par un débranchement, ou concaténé deux fois, doit
 *  se voir dans le relevé. C'est le « compter ce qu'on ne reconnaît pas » de la
 *  reconnaissance Zotero, et c'est la moitié utile. */
export function decouper(contenu: string): { entrees: Entree[]; malformees: Malformee[] } {
  // Le BOM part ici : laissé en place, il collerait au premier titre et en ferait un
  // ouvrage distinct de tous les autres du même nom.
  const sans = contenu.replace(/^﻿/, "");
  const lignes = sans.split(/\r\n|\r|\n/);

  const entrees: Entree[] = [];
  const malformees: Malformee[] = [];
  let bloc: string[] = [];
  let rang = 0;

  const fermer = () => {
    // Un bloc vide entre deux séparateurs n'est pas une entrée manquée : c'est la fin de
    // fichier, ou deux séparateurs de suite. On ne le compte pas comme une malformation.
    while (bloc.length && !bloc[bloc.length - 1]!.trim()) bloc.pop();
    if (!bloc.length) { bloc = []; return; }
    rang++;
    const titre = (bloc[0] ?? "").trim();
    const meta = (bloc[1] ?? "").trim();
    // Le texte commence après la ligne vide qui suit la métadonnée. Quand il n'y a pas de
    // ligne vide, on prend tout ce qui reste : mievaut un texte trop long qu'une entrée
    // perdue, et le relevé dira que la forme n'était pas celle attendue.
    const debut = bloc[2] !== undefined && !bloc[2]!.trim() ? 3 : 2;
    const texte = bloc.slice(debut).join("\n").trim();
    if (!titre || !meta) {
      malformees.push({ rang, lignes: bloc.length,
                        pourquoi: !titre ? "aucun titre" : "aucune ligne de métadonnées" });
    } else if (debut === 2 && bloc.length > 2) {
      // `bloc.length > 2` : une entrée SANS TEXTE n'est pas malformée, c'est un signet.
      // Sans cette borne, chaque signet était compté comme une malformation — et un
      // fichier réel en porte des centaines, qui auraient noyé les vraies. Un compte de
      // défauts qui compte le cas normal ne sert plus à rien, et c'est pire que pas de
      // compte : on le croit.
      malformees.push({ rang, lignes: bloc.length,
                        pourquoi: "pas de ligne vide entre la métadonnée et le texte" });
    }
    entrees.push({ titre, meta, texte, rang });
    bloc = [];
  };

  for (const l of lignes) {
    if (SEPARATEUR.test(l.trim())) { fermer(); continue; }
    bloc.push(l);
  }
  fermer();
  return { entrees, malformees };
}

/** Le champ de DATE se reconnaît à son horloge, et non à sa langue.
 *
 *  C'est le seul champ qu'il faut savoir mettre à part, et le premier jet ne le faisait
 *  pas — d'où deux mesures fausses, vues au premier relevé d'un fichier fabriqué à la main.
 *
 *  Son prix : « Ajouté le mardi 3 mars » et « Ajouté le jeudi 5 mars » sont la même
 *  tournure, et le jour de la semaine précède le premier chiffre. Réduire le champ à ce qui
 *  précède son chiffre gardait donc le jour, et une seule tournure se présentait en sept
 *  formes — l'instrument promettait de résumer trois mille entrées à trois ou quatre formes
 *  et n'en faisait rien.
 *
 *  Son autre prix, le pire : la date porte des chiffres. Les prendre pour une position
 *  faisait de deux surlignages du même emplacement, ajoutés deux jours différents, deux
 *  positions distinctes — et les comptes de l'arbitrage, qui portent précisément là-dessus,
 *  rendaient zéro sur un fichier bâti pour les faire parler.
 *
 *  L'HORLOGE est la reconnaissance qu'on peut se permettre : `14:22:31` s'écrit pareil dans
 *  toutes les langues de l'appareil, là où « Ajouté » ne s'écrit pareil dans aucune. */
const HORLOGE = /\d{1,2}:\d{2}/;
export const estUneDate = (champ: string): boolean => HORLOGE.test(champ);

/** La FORME d'une ligne de métadonnées : la tournure, sans les nombres ni la date. */
export function forme(meta: string): string {
  return meta.split("|")
    .map((champ) => {
      if (estUneDate(champ)) return "<date>";
      const avant = champ.split(/\d/)[0] ?? champ;
      return avant.trim().replace(/\s+/g, " ") || "—";
    })
    .join(" | ");
}

/** Les nombres d'une ligne de métadonnées, DATE EXCLUE : la page, l'emplacement, et rien
 *  d'autre. C'est ce qui peut servir de position, et donc d'identité. */
export const nombres = (meta: string): number[] =>
  meta.split("|").filter((c) => !estUneDate(c))
    .flatMap((c) => [...c.matchAll(/\d+/g)].map((m) => Number(m[0])));

export type Releve = {
  fichier: string;
  octets: number;
  encodage: Encodage;
  /** Les longueurs de séparateur rencontrées. Le format n'en connaît qu'une — dix signes
   *  égal — et en voir d'autres dit qu'on a pris pour un séparateur une ligne de texte. */
  separateurs: Record<string, number>;
  /** Combien d'entrées dont AUCUN champ ne porte d'horloge : leur date n'a pas été
   *  reconnue, donc ses chiffres ont pu passer pour une position. Compter ce qu'on ne
   *  reconnaît pas est la moitié utile du relevé. */
  sansDate: number;
  entrees: number;
  malformees: Malformee[];
  /** Les formes de ligne de métadonnées, la plus fréquente d'abord, avec un exemple réel.
   *  L'exemple est la ligne de métadonnées SEULE : elle ne porte aucun texte de citation. */
  formes: Array<{ forme: string; combien: number; exemple: string; champs: number }>;
  ouvrages: {
    distincts: number;
    /** Combien de titres DISTINCTS portent un auteur entre parenthèses, comme Kindle les
     *  écrit. Le premier jet comptait les entrées et les annonçait comme des titres :
     *  « 8 titres sur 4 », ce qui n'a aucun sens et se voyait à la première lecture. */
    avecParenthese: number;
    /** Les dix plus fournis, pour savoir sur quoi porte le gisement. */
    plusFournis: Array<{ titre: string; entrees: number }>;
  };
  texte: {
    /** Combien d'entrées n'ont aucun texte — un signet, en principe. */
    vides: number;
    /** Des longueurs, jamais des textes. */
    longueurMin: number;
    longueurMediane: number;
    longueurMax: number;
    /** Combien portent un caractère de contrôle, qui a déjà cassé un export docx. */
    avecControle: number;
  };
  /** LE CHIFFRE DE L'ARBITRAGE : l'identité d'un surlignage Kindle est à fabriquer, et
   *  ces deux nombres disent ce qu'elle doit affronter. */
  identite: {
    /** Des entrées rigoureusement identiques — même titre, même métadonnée, même texte.
     *  Une réimportation du fichier, ou un fichier concaténé deux fois. */
    identiques: number;
    /** Même ouvrage, mêmes nombres dans la métadonnée, textes DIFFÉRENTS. C'est le
     *  surlignage étendu depuis la dernière lecture : Kindle le réécrit sans dire qu'il
     *  remplace le précédent, et une identité fabriquée sur (ouvrage, position) les
     *  confondrait. */
    memePositionTextesDifferents: number;
    /** Même position, et les deux textes COMMENCENT pareil sur au moins vingt caractères.
     *
     *  Un seuil, et il est assumé. Le premier jet cherchait un préfixe STRICT — le texte
     *  de l'une contenu au début de l'autre — et rendait zéro sur un fichier bâti pour le
     *  faire parler : un surlignage étendu est réextrait du livre, et sa ponctuation finale
     *  bouge. « …de l'éducation. » n'est pas un préfixe de « …de l'éducation et du
     *  manque. », alors que c'est manifestement le même surlignage allongé.
     *
     *  Mesurer le PLUS LONG DÉBUT COMMUN attrape le phénomène réel au lieu de sa version
     *  idéale. Vingt caractères : assez pour que deux phrases distinctes ne se ressemblent
     *  pas par hasard, assez peu pour qu'un surlignage court compte. */
    debutCommun: number;
    /** Combien d'entrées ne portent AUCUN nombre dans leur métadonnée : ni page, ni
     *  emplacement. Sans position, il ne reste que le texte pour faire identité. */
    sansPosition: number;
  };
};

const mediane = (xs: number[]): number => {
  if (!xs.length) return 0;
  const t = [...xs].sort((a, b) => a - b);
  return t[Math.floor(t.length / 2)]!;
};

const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

/** Le seuil au-delà duquel deux textes « commencent pareil ». */
export const DEBUT_COMMUN = 20;

/** Le plus long début commun à deux textes, en caractères. */
export function longueurDuDebutCommun(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

export function relever(octets: Buffer | string, fichier: string): Releve {
  const brut = typeof octets === "string" ? Buffer.from(octets, "utf8") : octets;
  const { texte: contenu, encodage } = lireOctets(brut);
  const { entrees, malformees } = decouper(contenu);

  const separateurs: Record<string, number> = {};
  for (const l of contenu.split(/\r\n|\r|\n/))
    if (SEPARATEUR.test(l.trim())) {
      const n = String(l.trim().length);
      separateurs[n] = (separateurs[n] ?? 0) + 1;
    }

  const parForme = new Map<string, { combien: number; exemple: string; champs: number }>();
  const parTitre = new Map<string, number>();
  const longueurs: number[] = [];
  let vides = 0, avecControle = 0, sansPosition = 0, sansDate = 0;

  for (const e of entrees) {
    const f = forme(e.meta);
    const deja = parForme.get(f);
    if (deja) deja.combien++;
    else parForme.set(f, { combien: 1, exemple: e.meta, champs: e.meta.split("|").length });
    parTitre.set(e.titre, (parTitre.get(e.titre) ?? 0) + 1);
    if (!e.texte) vides++; else longueurs.push(e.texte.length);
    if (CONTROLE.test(e.texte)) avecControle++;
    if (!nombres(e.meta).length) sansPosition++;
    if (!e.meta.split("|").some(estUneDate)) sansDate++;
  }

  const avecParenthese = [...parTitre.keys()].filter((t) => /\([^)]+\)\s*$/.test(t)).length;

  // L'identité, par ouvrage : le rapprochement n'a de sens qu'à l'intérieur d'un même
  // livre, et le borner par ouvrage évite un carré sur le fichier entier.
  const parOuvrage = new Map<string, Entree[]>();
  for (const e of entrees) {
    const l = parOuvrage.get(e.titre);
    if (l) l.push(e); else parOuvrage.set(e.titre, [e]);
  }
  let identiques = 0, memePosition = 0, debutCommun = 0;
  for (const liste of parOuvrage.values()) {
    const vues = new Set<string>();
    const parPosition = new Map<string, string[]>();
    for (const e of liste) {
      const cle = `${e.meta}\u0000${e.texte}`;
      if (vues.has(cle)) identiques++; else vues.add(cle);
      const pos = nombres(e.meta).join(",");
      if (!pos) continue;
      const l = parPosition.get(pos);
      if (l) l.push(e.texte); else parPosition.set(pos, [e.texte]);
    }
    for (const textes of parPosition.values()) {
      const uniques = [...new Set(textes)];
      if (uniques.length > 1) memePosition += uniques.length - 1;
      for (let i = 0; i < uniques.length; i++)
        for (let j = i + 1; j < uniques.length; j++)
          if (longueurDuDebutCommun(uniques[i]!, uniques[j]!) >= DEBUT_COMMUN) debutCommun++;
    }
  }

  return {
    fichier,
    octets: brut.length,
    encodage,
    separateurs,
    sansDate,
    entrees: entrees.length,
    malformees,
    formes: [...parForme.entries()]
      .map(([forme, d]) => ({ forme, ...d }))
      .sort((a, b) => b.combien - a.combien),
    ouvrages: {
      distincts: parTitre.size,
      avecParenthese,
      plusFournis: [...parTitre.entries()]
        .map(([titre, entrees]) => ({ titre, entrees }))
        .sort((a, b) => b.entrees - a.entrees).slice(0, 10),
    },
    texte: {
      vides,
      longueurMin: longueurs.length ? Math.min(...longueurs) : 0,
      longueurMediane: mediane(longueurs),
      longueurMax: longueurs.length ? Math.max(...longueurs) : 0,
      avecControle,
    },
    identite: { identiques, memePositionTextesDifferents: memePosition, debutCommun, sansPosition },
  };
}
