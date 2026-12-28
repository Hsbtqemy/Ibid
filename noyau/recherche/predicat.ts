// RCH-1 — le prédicat de recherche.
//
// Une recherche est une DONNÉE, pas une chaîne de requête. C'est ce que le cadrage
// exigeait sans le dire tout à fait : « une recherche sauvegardée survit au renommage
// d'un tag qu'elle utilise ». Stockée en toutes lettres — « tag:mimèsis » —, elle
// mourrait au premier renommage, en silence, et ce qu'elle rendrait ensuite serait faux
// sans être vide. Ici elle référence des IDENTIFIANTS, comme les affectations de MOD-2.
//
// Le texte cherché, lui, reste du texte : c'est ce qu'on cherche, pas ce qu'on désigne.
// La distinction est exactement celle des affectations — un identifiant pour ce qui a une
// identité, du texte pour ce qui n'en a pas.
//
// ─── Comment les axes se combinent ───────────────────────────────────────────
//
// À l'intérieur d'un axe, OU : demander deux concepts rend ce qui porte l'un OU l'autre,
// parce que c'est ce qu'on veut en cochant deux cases d'une même liste. Entre les axes,
// ET : un concept ET une langue restreignent l'un l'autre. C'est le comportement des
// facettes partout, et le seul qui ne surprenne pas.
//
// ─── Deux étages, et c'est la clé de tout ────────────────────────────────────
//
// Certains axes qualifient le PASSAGE — le lieu textuel dans l'œuvre : les concepts, les
// collections. D'autres qualifient une VERSION — le texte, la langue, l'édition.
//
// Les seconds doivent être satisfaits par UNE MÊME version, et c'est le piège multilingue
// que la fiche nomme. Une requête « en français » sur un passage dont seul l'original grec
// porte les mots cherchés ne doit pas remonter ce passage : la requête restreinte à une
// langue ignore les autres versions. Les évaluer séparément — « un passage qui a une
// version française » ET « un passage dont une version porte ces mots » — rendrait une
// réponse fausse sans qu'aucune erreur ne se produise.
//
// Et l'unité de résultat est le PASSAGE, jamais la version : sans quoi le même passage
// sortirait deux fois parce qu'il existe en grec et en traduction.

import { plier, plainteRequeteMuette } from "../typo/regles.ts";
import { Refusable } from "../refus.ts";
import type { Composante } from "../modele/locus.ts";

/** Un lieu dans l'œuvre, comme critère : « le livre VII », « Rép. 514a–517a ».
 *
 *  Par les RANGS, dans le système nommé, avec la même écriture qu'à la saisie : `debut`
 *  et `fin` sont des composantes, et la clé de tri se calcule à l'exécution — c'est elle
 *  qui compare, jamais le libellé. Pour un système de forme opaque, une cote sans ordre
 *  textuel, c'est le `libelle` qui compare, à l'identique. */
export type AdresseCherchee = {
  systeme: string;
  debut?: readonly Composante[];
  fin?: readonly Composante[];
  libelle?: string;
};

export type Predicat = {
  /** Cherché dans la clé de repli : sans accents, sans casse, césures recollées. Une
   *  locution se cherche telle quelle — c'est la recherche d'expression exacte, et elle
   *  ne coûte rien de plus que le mot seul. */
  texte?: string;
  /** Le texte cherché garde ses accents et ses esprits : ἤ ne rend plus ἥ. Il ne
   *  qualifie que `texte`, et n'existe pas sans lui. Le reste de la règle s'applique —
   *  casse, césures, ponctuation —, et seul le repli des marques est suspendu. */
  accentsExacts?: boolean;
  /** Identifiants de concepts. L'héritage est le défaut : demander « rhétorique » rend
   *  ce qui porte « métaphore ». C'est ce qu'on veut en cherchant, et l'autre réponse
   *  s'obtient par `conceptsStricts`. */
  concepts?: readonly string[];
  conceptsStricts?: boolean;
  /** Plusieurs concepts, TOUS exigés du passage, et non l'un ou l'autre : c'est ainsi
   *  que les tags cliqués dans la Bibliothèque resserrent la liste. */
  conceptsTous?: boolean;
  /** Identifiants de collections : les passages qu'elles citent. */
  collections?: readonly string[];
  /** Identifiants de dossiers : les passages qui y sont rangés. Un axe du PASSAGE, et
   *  l'héritage est le défaut, comme pour les concepts : « Platon » rend ce qui est rangé
   *  sous « Platon › République ». C'est la case « avec les sous-dossiers », cochée. */
  dossiers?: readonly string[];
  dossiersStricts?: boolean;
  /** Les passages rangés dans AUCUN dossier : « Non classées ». Il ne se combine pas
   *  avec `dossiers` — la question n'aurait aucune réponse, et une liste vide passerait
   *  pour un fait. */
  nonClasses?: boolean;
  /** Ce que RIEN ne renseigne : aucune version de la citation n'a d'auteur, de titre — ni
   *  œuvre ni livre —, ou aucun tag n'y est posé. C'est le complément des listes qu'on
   *  parcourt : sans lui, une citation sans auteur n'est sous aucun auteur, et rien n'y
   *  mène. Contrairement aux autres axes, plusieurs manques s'EXIGENT ensemble : « sans
   *  auteur et sans tag » est une question, « l'un ou l'autre » un fourre-tout. */
  sans?: readonly string[];
  /** Toute la base, DEMANDÉE. Le seul critère qui n'en est pas un, et qui se dit en
   *  toutes lettres : la Bibliothèque ouvre sur « Toute la base » et la liste par pages,
   *  avec son total. Un prédicat qui n'a RIEN reste refusé — c'est l'oubli d'un critère,
   *  pas la demande de tout, et les deux ne doivent pas s'écrire pareil. */
  tout?: boolean;
  /** Étiquettes de langue, comparées sur leur base : `fr` rend aussi `fr-CA`. */
  langues?: readonly string[];
  /** Identifiants d'éditions. */
  editions?: readonly string[];
  /** Identifiants d'œuvres : les passages qui en sont des lieux. Un axe du PASSAGE,
   *  comme les concepts — c'est l'œuvre qui a le passage, pas la version. */
  oeuvres?: readonly string[];
  /** Identifiants de personnes : les passages des œuvres dont elles sont AUTEURS. Un
   *  traducteur n'est pas un auteur, et la question « mes citations de Platon » ne veut
   *  pas des traductions de Chambry vers d'autres. */
  auteurs?: readonly string[];
  /** Identifiants de personnes : les VERSIONS qu'elles ont faites — traduites,
   *  translittérées, modernisées. Un axe de version, comme la langue : « mes citations
   *  dans la traduction de Chambry » désigne un texte, pas un lieu de l'œuvre. */
  traducteurs?: readonly string[];
  /** Un lieu dans l'œuvre. Un axe du PASSAGE, et le seul qui ORDONNE : avec lui, la
   *  liste sort dans l'ordre du texte — c'est la phrase de l'invariant 6, « mes citations
   *  du livre VII dans l'ordre », et elle n'avait aucune porte. */
  adresse?: AdresseCherchee;
  /** Ce qu'une machine a lu et que personne n'a relu. Un axe de version : la marque
   *  pend de la version, et « ce qu'il me reste à relire » est une liste que rien ne
   *  savait donner, alors que la marque se voit partout. */
  aVerifier?: boolean;
  /** Le moteur qui a océrisé — « tesseract » —, relu ou non : « ce qu'un moteur reconnu
   *  fautif a lu » est la question qu'OCR-1 posait sans pouvoir y répondre. */
  moteur?: string;
  /** Cherché dans ce que les usages servent à établir : « il interroge sa base par les
   *  idées », et le claim est l'idée en toutes lettres. Casse indifférente, accents tels
   *  quels — un claim est du texte à nous, pas un texte de source, et il n'a pas de clé
   *  de repli. */
  claim?: string;
  /** Ce que le texte EST — original, translation, transliteration, modernized — et par
   *  qui il fait autorité — published, own, unpublished_other. Deux axes de version, sur
   *  le vocabulaire fermé du schéma : « mes traductions personnelles » est `role:
   *  translation` et `autorite: own`. Un mot inventé est refusé, nommément. */
  roles?: readonly string[];
  autorites?: readonly string[];
};

export const MANQUES = ["auteur", "titre", "tag"] as const;
export type Manque = (typeof MANQUES)[number];
export class ManqueInconnu extends Refusable {}
/** Un mot inventé est refusé, nommément : il rendrait sinon une liste plus longue que demandée. */
export function verifierManque(m: string): Manque {
  if (!(MANQUES as readonly string[]).includes(m))
    throw new ManqueInconnu(`« sans ${m} » ne se cherche pas. Ce qui peut manquer : ${MANQUES.join(", ")}.`);
  return m as Manque;
}

export class PredicatVide extends Refusable {}
export class TexteIndicible extends Refusable {}

/** La clé sur laquelle un texte se cherche — et le refus quand il n'y en a pas.
 *
 *  La règle de repli efface des signes : tirets, marques combinantes, et la ponctuation
 *  depuis la version 5. Un texte qui n'est fait que de ceux-là se replie sur RIEN, et
 *  c'est le pire cas possible pour une recherche.
 *
 *  L'ÉNUMÉRATION N'EST PLUS DANS LE MESSAGE, et c'est la leçon : il listait « tirets,
 *  marques, espaces » et a cessé d'être vrai le jour où la ponctuation est entrée dans
 *  la règle. Une phrase qui décrit une règle doit vivre AVEC elle — `regles.ts` la porte
 *  maintenant, et elle restera juste au prochain changement. Sans ce refus, chercher « — » en français rendait
 *  toutes les citations françaises : le critère de texte s'évaporait, les autres axes
 *  restaient, et la liste sortait plus longue que demandée — plausible, et fausse.
 *
 *  Ni vide non plus : une citation dont le texte est « — » a bien une clé vide, donc la
 *  chercher devrait tout rendre. Il n'y a pas de bonne réponse, il y a un refus qui
 *  dit pourquoi. */
export function cleDeTexte(texte: string): string {
  const cle = plier(texte);
  if (!cle) throw new TexteIndicible(
    plainteRequeteMuette(texte) ?? `« ${texte.trim()} » ne se cherche pas.`);
  return cle;
}

/** Un prédicat sans aucun critère rendrait la base entière sous couleur de recherche.
 *  Ce n'est pas une recherche, et le dire vaut mieux que de sortir dix mille lignes. */
export function vide(p: Predicat): boolean {
  return !p.tout && !p.texte?.trim() && !p.concepts?.length && !p.collections?.length
      && !p.dossiers?.length && !p.nonClasses && !p.sans?.length
      && !p.langues?.length && !p.editions?.length && !p.oeuvres?.length && !p.auteurs?.length
      && !p.traducteurs?.length && !p.adresse?.systeme?.trim()
      && !p.aVerifier && !p.moteur?.trim() && !p.claim?.trim()
      && !p.roles?.length && !p.autorites?.length;
}

/** Ce qu'on enregistre et ce qu'on relit : la forme canonique, débarrassée de ce qui ne
 *  dit rien. Deux prédicats équivalents s'écrivent pareil, donc se comparent. */
export function normaliser(p: Predicat): Predicat {
  const liste = (l?: readonly string[]) => {
    const propre = [...new Set((l ?? []).map((x) => x.trim()).filter(Boolean))].sort();
    return propre.length ? propre : undefined;
  };
  const n: Predicat = {};
  const texte = p.texte?.trim();
  if (texte) n.texte = texte;
  // Sans texte, l'option ne qualifie rien : la garder ferait deux écritures d'un même
  // prédicat — le cas de `conceptsStricts`, juste en dessous.
  if (texte && p.accentsExacts) n.accentsExacts = true;
  const concepts = liste(p.concepts);
  if (concepts) {
    n.concepts = concepts;
    // Sans concepts, « strict » ne qualifie rien : le garder ferait deux écritures d'un
    // même prédicat.
    if (p.conceptsStricts) n.conceptsStricts = true;
    // « Tous » d'un seul concept ne dit rien de plus que ce concept.
    if (p.conceptsTous && concepts.length > 1) n.conceptsTous = true;
  }
  const collections = liste(p.collections);
  if (collections) n.collections = collections;
  const dossiers = liste(p.dossiers);
  if (dossiers) {
    n.dossiers = dossiers;
    if (p.dossiersStricts) n.dossiersStricts = true;
  }
  if (p.nonClasses) n.nonClasses = true;
  const sans = liste(p.sans);
  if (sans) n.sans = sans;
  const langues = liste(p.langues?.map((l) => l.toLowerCase()));
  if (langues) n.langues = langues;
  const editions = liste(p.editions);
  if (editions) n.editions = editions;
  const oeuvres = liste(p.oeuvres);
  if (oeuvres) n.oeuvres = oeuvres;
  const auteurs = liste(p.auteurs);
  if (auteurs) n.auteurs = auteurs;
  const traducteurs = liste(p.traducteurs);
  if (traducteurs) n.traducteurs = traducteurs;
  if (p.adresse?.systeme?.trim()) {
    const a: AdresseCherchee = { systeme: p.adresse.systeme.trim() };
    if (p.adresse.debut?.length) a.debut = [...p.adresse.debut];
    if (p.adresse.fin?.length) a.fin = [...p.adresse.fin];
    if (p.adresse.libelle?.trim()) a.libelle = p.adresse.libelle.trim();
    n.adresse = a;
  }
  if (p.aVerifier) n.aVerifier = true;
  const moteur = p.moteur?.trim();
  if (moteur) n.moteur = moteur;
  const claim = p.claim?.trim();
  if (claim) n.claim = claim;
  const roles = liste(p.roles);
  if (roles) n.roles = roles;
  const autorites = liste(p.autorites);
  if (autorites) n.autorites = autorites;
  // « Tout » ne se garde que seul : à côté d'un autre critère, il ne restreint rien, et
  // le garder ferait deux écritures d'un même prédicat.
  if (p.tout && vide(n)) n.tout = true;
  return n;
}

/** Relit un prédicat écrit en JSON, en refusant ce qui n'en est pas un.
 *
 *  Une recherche sauvegardée traverse le temps, les sauvegardes et les versions du
 *  logiciel. Accepter n'importe quelle forme ferait sortir l'erreur au moment de la
 *  rejouer, c'est-à-dire devant une liste de résultats qu'on croit complète. */
export function lire(json: string): Predicat {
  const brut: unknown = JSON.parse(json);
  if (!brut || typeof brut !== "object" || Array.isArray(brut))
    throw new TypeError("un prédicat est un objet");
  const o = brut as Record<string, unknown>;

  const chaines = (v: unknown, nom: string): string[] | undefined => {
    if (v === undefined || v === null) return undefined;
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string"))
      throw new TypeError(`${nom} : une liste de chaînes`);
    return v as string[];
  };
  if (o.texte !== undefined && typeof o.texte !== "string")
    throw new TypeError("texte : une chaîne");
  if (o.accentsExacts !== undefined && typeof o.accentsExacts !== "boolean")
    throw new TypeError("accentsExacts : un booléen");
  if (o.conceptsStricts !== undefined && typeof o.conceptsStricts !== "boolean")
    throw new TypeError("conceptsStricts : un booléen");
  if (o.conceptsTous !== undefined && typeof o.conceptsTous !== "boolean")
    throw new TypeError("conceptsTous : un booléen");
  if (o.aVerifier !== undefined && typeof o.aVerifier !== "boolean")
    throw new TypeError("aVerifier : un booléen");
  for (const nom of ["dossiersStricts", "nonClasses", "tout"] as const)
    if (o[nom] !== undefined && typeof o[nom] !== "boolean") throw new TypeError(`${nom} : un booléen`);
  for (const nom of ["moteur", "claim"] as const)
    if (o[nom] !== undefined && typeof o[nom] !== "string") throw new TypeError(`${nom} : une chaîne`);
  const composantes = (v: unknown, nom: string): Composante[] | undefined => {
    if (v === undefined || v === null) return undefined;
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string" && typeof x !== "number"))
      throw new TypeError(`${nom} : une liste de rangs, nombres ou lettres`);
    return v as Composante[];
  };
  let adresse: AdresseCherchee | undefined;
  if (o.adresse !== undefined && o.adresse !== null) {
    if (typeof o.adresse !== "object" || Array.isArray(o.adresse))
      throw new TypeError("adresse : un objet");
    const a = o.adresse as Record<string, unknown>;
    if (typeof a.systeme !== "string") throw new TypeError("adresse.systeme : une chaîne");
    if (a.libelle !== undefined && typeof a.libelle !== "string")
      throw new TypeError("adresse.libelle : une chaîne");
    adresse = {
      systeme: a.systeme,
      debut: composantes(a.debut, "adresse.debut"),
      fin: composantes(a.fin, "adresse.fin"),
      libelle: a.libelle as string | undefined,
    };
  }

  return normaliser({
    texte: o.texte as string | undefined,
    accentsExacts: o.accentsExacts as boolean | undefined,
    concepts: chaines(o.concepts, "concepts"),
    conceptsStricts: o.conceptsStricts as boolean | undefined,
    conceptsTous: o.conceptsTous as boolean | undefined,
    collections: chaines(o.collections, "collections"),
    dossiers: chaines(o.dossiers, "dossiers"),
    dossiersStricts: o.dossiersStricts as boolean | undefined,
    nonClasses: o.nonClasses as boolean | undefined,
    sans: chaines(o.sans, "sans"),
    tout: o.tout as boolean | undefined,
    langues: chaines(o.langues, "langues"),
    editions: chaines(o.editions, "editions"),
    oeuvres: chaines(o.oeuvres, "oeuvres"),
    auteurs: chaines(o.auteurs, "auteurs"),
    traducteurs: chaines(o.traducteurs, "traducteurs"),
    adresse,
    aVerifier: o.aVerifier as boolean | undefined,
    moteur: o.moteur as string | undefined,
    claim: o.claim as string | undefined,
    roles: chaines(o.roles, "roles"),
    autorites: chaines(o.autorites, "autorites"),
  });
}

export function ecrire(p: Predicat): string {
  return JSON.stringify(normaliser(p));
}
