// REN-2 — l'index des passages cités.
//
// L'appareil que Zotero ne peut pas produire, et pas par manque de soin : son unité est
// la SOURCE. Il ne saura jamais qu'on cite trois fois le même endroit de la République,
// ni dans quel ordre textuel ces endroits se suivent. Notre unité est la citation, et un
// passage est un lieu textuel — d'où cet index, qui est l'index locorum d'une
// monographie : pour chaque passage cité, dans l'ordre du texte, les occurrences où il
// sert.
//
// ─── Tout était déjà là, et pas par hasard ───────────────────────────────────
//
// `locus.sort_start` est l'invariant 6, dont la justification écrite dans `CLAUDE.md`
// est mot pour mot ce besoin : « mes citations du livre VII dans l'ordre » est
// infaisable sans elle. `collection` est « un contenant de TRAVAIL : elle naît avec un
// chapitre, un article, un séminaire ». Et `passage_use` est l'acte de citer — « elle ne
// contient pas des citations : elle contient des USAGES ». Une occurrence EST un usage.
// Cet index ne demande donc aucune migration : il lit.
//
// ─── Ce qu'un rang n'est pas ─────────────────────────────────────────────────
//
// Une PAGE. Un `.docx` ne stocke aucune pagination — les pages n'existent qu'après mise
// en page, et c'est le traitement de texte qui les calcule. Le rang rendu ici est celui
// de l'usage DANS SA COLLECTION, par ordre de création : il identifie l'occurrence, il
// ne dit pas où elle tombe sur le papier. Confondre les deux ferait un index faux, et un
// index faux est pire qu'un index absent — personne ne vérifie un renvoi de page.

import type { DatabaseSync } from "node:sqlite";
import { contenu, orphelins } from "../modele/collections.ts";
import { conceptsDe, ancetres, concept } from "../modele/concepts.ts";
import { comparateur } from "../typo/collation.ts";

// ─── Les paliers de l'index ──────────────────────────────────────────────────
//
// Un index locorum de monographie se range rarement sur un seul axe. « Niveau 1
// auteur, niveau 2 œuvre, niveau 3 thème » donne l'index classique ; et l'inverse —
// « Mythe de l'Atlantide » d'abord, puis Platon, puis le Timée et le Critias — donne
// l'index des motifs, qui rassemble ce que le premier disperse. Le même corpus, deux
// livres.
//
// AUCUNE MIGRATION : les trois axes existent depuis la première migration, et chacun
// porte déjà sa forme à trier. `person.sort_name`, `work.sort_title`,
// `concept.sort_label` — c'est la même exigence que l'invariant 6 pose au locus, tenue
// trois fois de plus. Il ne manquait que de pouvoir les EMPILER.
//
// Ce que ces paliers ne font pas : remplacer l'entrée. **Le feuillet reste le passage**,
// nommé par son locus. Un index dont la feuille serait « mythe de la caverne » ne dirait
// plus OÙ, et dire où est la seule chose qu'un index locorum doit faire. Les paliers
// groupent ; ils ne se substituent pas.

export type Niveau = "auteur" | "oeuvre" | "concept" | "thesaurus";
export const NIVEAUX: readonly Niveau[] = ["auteur", "oeuvre", "concept", "thesaurus"];

/** Ce qu'on écrit quand le palier est vide. Il se DIT : un passage sans thème rangé
 *  sous rien disparaîtrait de l'index, et un « (sans) » qui trierait en tête le ferait
 *  passer pour premier. */
const SANS: Record<Niveau, string> = {
  auteur: "(sans auteur)",
  oeuvre: "(ouvrage non identifié)",
  concept: "(sans thème)",
  thesaurus: "(sans thème)",
};

/** Un axe DONNE PLUSIEURS PALIERS quand il en donne un.
 *
 *  `thesaurus` est le seul, et c'est toute sa raison d'être : « Mythes platoniciens ›
 *  Mythe de l'Atlantide » est un chemin, pas une étiquette. Les autres axes rendent un
 *  palier par valeur ; celui-ci rend la chaîne entière, de la racine à la feuille.
 *
 *  D'où le type : une liste d'ALTERNATIVES — un passage porte deux thèmes, donc deux
 *  chemins — dont chacune est une SUITE de paliers. Les deux dimensions sont
 *  différentes, et les confondre donnerait soit un arbre plat, soit un produit
 *  cartésien entre un thème et son propre parent. */
type Alternative = Palier[];

export type Palier = {
  axe: Niveau;
  libelle: string | null;
  /** La forme à trier. `null` quand le palier est vide : il passe alors en dernier. */
  tri: string | null;
};

export const libelleDuPalier = (p: Palier): string => p.libelle ?? SANS[p.axe];

export class NiveauInconnu extends Refusable {}

/** Les niveaux demandés, lus d'une chaîne « auteur,concept ». */
export function niveauxDemandes(donne: string | undefined): Niveau[] {
  if (!donne) return ["oeuvre"];
  const mots = donne.split(/[\s,]+/).filter(Boolean);
  const mauvais = mots.filter((m) => !NIVEAUX.includes(m as Niveau));
  if (mauvais.length)
    throw new NiveauInconnu(
      `niveau inconnu : ${mauvais.join(", ")}\n` +
      `Ceux qui existent : ${NIVEAUX.join(", ")}\n` +
      "  concept    le thème affecté, seul\n" +
      "  thesaurus  le thème ET ses ancêtres, un palier chacun\n" +
      "Le feuillet est toujours le passage lui-même, nommé par son locus.");
  // Deux fois le même axe ferait un palier qui se répète à l'identique.
  const vus = new Set<Niveau>();
  return mots.filter((m) => !vus.has(m as Niveau) && vus.add(m as Niveau)) as Niveau[];
}

const UN_PALIER_VIDE = (axe: Niveau): Alternative[] => [[{ axe, libelle: null, tri: null }]];

/** Les valeurs d'un axe pour un passage. Plusieurs quand l'axe est multiple, et
 *  plusieurs paliers par valeur quand l'axe est le thésaurus. */
function valeurs(db: DatabaseSync, passage: string, axe: Niveau): Alternative[] {
  if (axe === "oeuvre") {
    const l = db.prepare(`SELECT w.title AS libelle, w.sort_title AS tri
                            FROM passage p LEFT JOIN work w ON w.id = p.work_id
                           WHERE p.id = ?`).get(passage) as Record<string, unknown> | undefined;
    return l?.libelle === undefined || l?.libelle === null
      ? UN_PALIER_VIDE(axe)
      : [[{ axe, libelle: String(l.libelle), tri: String(l.tri ?? l.libelle) }]];
  }
  if (axe === "auteur") {
    // `work_creator` porte les auteurs depuis la première migration, et RIEN ne l'avait
    // jamais lue. Le rôle compte : un éditeur scientifique n'est pas l'auteur du texte
    // cité, et le ranger comme tel mettrait Platon sous le nom de son éditeur.
    const lignes = db.prepare(`SELECT pe.name AS libelle, pe.sort_name AS tri
                                 FROM passage p
                                 JOIN work_creator wc ON wc.work_id = p.work_id
                                 JOIN person pe ON pe.id = wc.person_id
                                WHERE p.id = ? AND wc.role = 'author'
                                ORDER BY wc.rank`).all(passage) as Record<string, unknown>[];
    return lignes.length
      ? lignes.map((l) => [{ axe, libelle: String(l.libelle), tri: String(l.tri ?? l.libelle) }])
      : UN_PALIER_VIDE(axe);
  }
  const cs = conceptsDe(db, passage);
  if (!cs.length) return UN_PALIER_VIDE(axe);
  if (axe === "concept") return cs.map((c) => [{ axe, libelle: c.label, tri: c.sortLabel }]);
  // `thesaurus` : la chaîne complète, de la racine à la feuille. `ancetres` rend du
  // parent immédiat à la racine — on la retourne. Un tag libre n'a pas de parent et
  // rend donc un seul palier : cet axe est un `concept` qui déplie ce qu'il a au-dessus
  // de lui, jamais moins.
  return cs.map((c) => [
    ...ancetres(db, c.id).reverse().map((id) => {
      const a = concept(db, id);
      return { axe, libelle: a.label, tri: a.sortLabel };
    }),
    { axe, libelle: c.label, tri: c.sortLabel },
  ]);
}

/** Les chemins d'un passage dans l'index — PLUSIEURS quand un axe est multiple.
 *
 *  Un passage portant deux thèmes paraît sous les deux, et un ouvrage à deux auteurs
 *  sous chacun. C'est juste pour un index — on cherche par l'un OU par l'autre — mais
 *  ça veut dire que l'index n'est pas une partition : le même passage s'y compte une
 *  fois par chemin. Le rendu doit donc compter les passages DISTINCTS, sans quoi son
 *  total serait faux. */
export function cheminsDe(
  db: DatabaseSync, passage: string, niveaux: readonly Niveau[],
): Palier[][] {
  let chemins: Palier[][] = [[]];
  for (const axe of niveaux) {
    const vs = valeurs(db, passage, axe);
    // `...v` et non `v` : une alternative du thésaurus est une SUITE de paliers, et
    // l'imbriquer donnerait un palier dont le libellé serait un tableau.
    chemins = chemins.flatMap((c) => vs.map((v) => [...c, ...v]));
  }
  return chemins;
}

export type Occurrence = {
  usage: string;
  /** Le rang de l'usage dans sa collection, par ordre de création. PAS une page. */
  rang: number;
  claim: string | null;
};

export type Entree = {
  passage: string;
  /** Le libellé du locus préféré — « Rép. 514a » —, ou `null` si le passage n'en a pas. */
  libelle: string | null;
  /** La clé de tri du locus préféré : l'ordre du TEXTE. `null` pour une forme opaque,
   *  qui échappe au tri par construction — un papyrus coté « P.Oxy. 1234 » ne se place
   *  pas dans l'ordre d'un texte. */
  tri: string | null;
  /** Les paliers sous lesquels cette entrée se range — auteur, œuvre, thème… Le
   *  MÊME passage peut paraître sous plusieurs chemins : voir `cheminsDe`. */
  chemin: Palier[];
  /** Les premiers mots du texte, pour reconnaître un passage que son locus ne nomme
   *  pas. Jamais le texte entier : un index n'est pas un recueil. */
  apercu: string;
  occurrences: Occurrence[];
};

const APERCU = 60;

/** L'index des passages cités par une collection, dans l'ordre du texte.
 *
 *  Groupé par ouvrage, puis trié par la clé du locus. Ce qui n'a pas de clé vient
 *  APRÈS, et se reconnaît à son `tri` nul : le rendu doit le dire plutôt que de le
 *  glisser dans une liste qui prétend être dans l'ordre. C'est l'invariant 7 appliqué à
 *  un index — ce qui n'est pas ordonnable ne se mêle pas à ce qui l'est. */
export function passagesCites(
  db: DatabaseSync, collectionId: string | null,
  niveaux: readonly Niveau[] = ["oeuvre"], langue = "fr",
): Entree[] {
  // `null` : les usages détachés, ceux dont la collection a été supprimée. Ils ne
  // s'ajoutent à AUCUNE collection — c'est l'invariant 7 — mais ils doivent rester
  // lisibles quelque part, sinon leur survie ne sert à rien.
  const usages = collectionId === null ? orphelins(db) : contenu(db, collectionId);

  const fiche = db.prepare(`
    SELECT (SELECT l.label      FROM locus l WHERE l.passage_id = p.id
             ORDER BY l.is_preferred DESC, l.created_at LIMIT 1) AS libelle,
           (SELECT l.sort_start FROM locus l WHERE l.passage_id = p.id
             ORDER BY l.is_preferred DESC, l.created_at LIMIT 1) AS tri,
           (SELECT v.text_raw   FROM text_version v WHERE v.passage_id = p.id
             ORDER BY v.role = 'original' DESC, v.created_at LIMIT 1) AS texte
      FROM passage p
     WHERE p.id = ?`);

  // Un passage, ses occurrences. Le chemin ne s'applique qu'ENSUITE : le même passage
  // cité trois fois compte trois occurrences, quel que soit le nombre de chemins sous
  // lesquels il paraîtra.
  const par = new Map<string, Omit<Entree, "chemin">>();
  usages.forEach((u, i) => {
    const vu = par.get(u.passage);
    const occurrence = { usage: u.id, rang: i + 1, claim: u.claim };
    if (vu) { vu.occurrences.push(occurrence); return; }
    const l = fiche.get(u.passage) as Record<string, unknown> | undefined;
    const texte = String(l?.texte ?? "");
    par.set(u.passage, {
      passage: u.passage,
      libelle: l?.libelle === null || l?.libelle === undefined ? null : String(l.libelle),
      tri: l?.tri === null || l?.tri === undefined ? null : String(l.tri),
      apercu: texte.length > APERCU ? `${texte.slice(0, APERCU - 1)}…` : texte,
      occurrences: [occurrence],
    });
  });

  const entrees = [...par.values()].flatMap((e) =>
    cheminsDe(db, e.passage, niveaux).map((chemin) => ({ ...e, chemin })));
  return entrees.sort(comparerEntrees(langue));
}

// Les nuls en DERNIER, dans toutes les clés : un palier vide et un locus sans clé ne se
// placent pas, et les mettre en tête les ferait passer pour premiers.
const apres = (a: string | null, b: string | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1;

/** L'ordre des PALIERS, et il n'est pas celui des locus.
 *
 *  Un nom d'auteur, un titre, un thème sont de la langue : ils s'ordonnent par
 *  collation, sinon « Épicure » passe après « Zénon » — `concept.sort_label` l'écrit
 *  dans son propre commentaire, « ordonner en SQL placerait Étude après Zèbre », et
 *  comparer par `<` fait exactement la même faute un étage plus haut.
 *
 *  Une clé de locus, elle, reste lexicographique : elle est FABRIQUÉE pour ça —
 *  « composantes numériques cadrées à gauche par des zéros, de sorte que l'ordre
 *  lexicographique soit l'ordre du texte ». La passer au collateur serait remplacer un
 *  ordre construit par un ordre deviné. */
const comparerPaliers = (langue: string) => {
  const collate = comparateur(langue);
  return (a: string | null, b: string | null) =>
    a === b ? 0 : a === null ? 1 : b === null ? -1 : collate(a, b);
};

/** L'ordre de l'index : les paliers d'abord, par collation, dans l'ordre demandé ; puis
 *  la clé du locus — l'ordre du TEXTE, qui est l'invariant 6. */
const comparerEntrees = (langue: string) => {
  const paliers = comparerPaliers(langue);
  return (a: Entree, b: Entree): number => {
    for (let i = 0; i < Math.max(a.chemin.length, b.chemin.length); i++) {
      const rang = paliers(a.chemin[i]?.tri ?? null, b.chemin[i]?.tri ?? null);
      if (rang) return rang;
    }
    return apres(a.tri, b.tri) || apres(a.libelle, b.libelle)
      || (a.passage < b.passage ? -1 : 1);
  };
};

/** L'index, mis en forme pour être lu — ou collé dans une annexe.
 *
 *  Les entrées sans clé de tri sont rendues À PART, sous leur propre titre. Les glisser
 *  dans la liste ordonnée donnerait une liste qui prétend être dans l'ordre du texte et
 *  qui ne l'est pas : c'est l'invariant 7, appliqué à un index. */
export function rendreIndex(entrees: readonly Entree[], titre: string): string {
  if (entrees.length === 0)
    // Sans nommer une collection : le même rendu sert aux usages détachés, qui n'en
    // ont plus.
    return `Index des passages cités — ${titre}\n\n  Rien n'est cité ici.`;

  // Le feuillet est indenté SOUS son dernier palier : la profondeur dit la place.
  const ligne = (e: Entree) => {
    const creux = "  ".repeat(e.chemin.length + 1);
    const nom = e.libelle ?? `(sans locus) ${e.apercu}`;
    const rangs = e.occurrences.map((o) => o.rang).join(", ");
    const points = ".".repeat(Math.max(3, 54 - creux.length - nom.length));
    return `${creux}${nom} ${points} ${rangs}`;
  };

  const l = [`Index des passages cités — ${titre}`, ""];
  const ordonnees = entrees.filter((e) => e.tri !== null);
  const sansOrdre = entrees.filter((e) => e.tri === null);

  // Un palier ne se réécrit que s'il CHANGE — et il change aussi quand un palier plus
  // haut a changé, sinon deux œuvres homonymes de deux auteurs se confondraient en une.
  let precedent: Palier[] = [];
  const paliers = (e: Entree) => {
    let depuis = 0;
    while (depuis < e.chemin.length && depuis < precedent.length
           && e.chemin[depuis]!.libelle === precedent[depuis]!.libelle) depuis++;
    for (let i = depuis; i < e.chemin.length; i++)
      l.push(`${"  ".repeat(i + 1)}${libelleDuPalier(e.chemin[i]!)}`);
    precedent = e.chemin;
  };

  for (const e of ordonnees) { paliers(e); l.push(ligne(e)); }
  if (sansOrdre.length) {
    l.push("", "  Hors de l'ordre du texte — un locus de forme opaque ne s'y place pas :");
    precedent = [];
    for (const e of sansOrdre) { paliers(e); l.push(ligne(e)); }
  }

  // Des passages DISTINCTS, et des occurrences distinctes : un passage qui porte deux
  // thèmes paraît sous les deux, et le compter deux fois ferait mentir le total.
  const passages = new Set(entrees.map((e) => e.passage)).size;
  const occurrences = new Set(
    entrees.flatMap((e) => e.occurrences.map((o) => o.usage))).size;
  const repetes = entrees.length - passages;
  l.push("", `  ${passages} passage(s), ${occurrences} occurrence(s).`
         + (repetes ? ` ${repetes} entrée(s) reparaissent sous un autre palier.` : ""),
         // « dans cette liste », et non « dans la collection » : les usages détachés
         // n'en ont plus.
         "  Les nombres sont les rangs des usages dans cette liste, et NON des pages :",
         "  un .docx ne stocke aucune pagination.");
  return l.join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const { baseOuSortir, baseDemandee, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "collection", "detaches", "json", "niveaux"],
    "l'index sortirait celui d'une autre collection, ou à d'autres niveaux.");
  const valeur = (mot: string) => {
    const i = args.indexOf(mot);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const demandee = valeur("--collection");
  // Les usages détachés : ceux dont la collection a été supprimée. Une survie que rien
  // ne sait montrer est une survie nominale.
  const detaches = drapeau(args, "detaches");

  // Les deux à la fois : `--detaches` était ignoré en silence, et l'index sortait celui
  // de la collection sous un titre qui n'était pas le sien. Deux modes, un seul à la
  // fois — le dire coûte une ligne, le taire coûte un index qu'on croit lire.
  if (demandee && detaches) {
    console.error("--collection et --detaches ne vont pas ensemble : les usages détachés " +
                  "n'appartiennent à aucune collection, c'est ce qui les définit.");
    process.exit(2);
  }

  if (!demandee && !detaches) {
    console.error(
      "usage : passages --collection LIBELLE|ID [--base FICHIER] [--json]\n" +
      "        passages --detaches [les mêmes options]\n\n" +
      "  L'index des passages cités par un travail, dans l'ordre du texte : pour chaque\n" +
      "  passage, les occurrences où il sert. C'est l'index locorum d'une monographie.\n\n" +
      "  Les collections : npm run ranger -- --liste\n\n" +
      "  Les nombres rendus sont les rangs des usages dans la liste, et non des\n" +
      "  pages : un .docx ne stocke aucune pagination, et un renvoi de page faux est\n" +
      "  pire qu'un renvoi absent.\n\n" +
      "  --niveaux LISTE les paliers de regroupement, dans l'ordre, séparés par des\n" +
      "                  virgules. Défaut : « oeuvre ».\n" +
      "                    auteur     l'auteur de l'œuvre\n" +
      "                    oeuvre     l'œuvre dont le passage est un lieu\n" +
      "                    concept    le thème affecté, seul\n" +
      "                    thesaurus  le thème ET ses ancêtres, un palier chacun :\n" +
      "                               « Mythes platoniciens › Mythe de l'Atlantide »\n" +
      "                    --niveaux auteur,oeuvre,concept    l'index classique\n" +
      "                    --niveaux thesaurus,auteur,oeuvre  l'index des motifs\n" +
      "                  Le FEUILLET reste le passage, nommé par son locus : un index\n" +
      "                  dont la feuille serait un thème ne dirait plus où.\n" +
      "                  Un passage qui porte deux thèmes paraît sous les deux, et le\n" +
      "                  compte des passages le dit.\n" +
      "  --detaches      les usages qui n'appartiennent plus à aucun travail, parce que\n" +
      "                  leur collection a été supprimée. Ils survivent — un claim est\n" +
      "                  du travail de chercheur — et c'est ici qu'on les relit.\n" +
      "  --json          la même chose en JSON");
    process.exit(2);
  }

  const { migrer } = await import("../modele/migrer.ts");
  const db = baseOuSortir(baseDemandee(valeur("--base")));
  migrer(db);

  let trouvee: { id: string; label: string } | null = null;
  if (demandee) {
    const { collection, parLibelle, Introuvable } = await import("../modele/collections.ts");
    try {
      // Par libellé d'abord : c'est ce qu'un utilisateur a sous la main. L'identifiant
      // reste accepté, pour qu'un script n'ait pas à passer par le nom.
      trouvee = parLibelle(db, demandee) ?? collection(db, demandee);
    } catch (e) {
      if (!(e instanceof Introuvable)) throw e;
      // Et NON « cette collection ne cite aucun passage » : une liste vide donnée pour
      // entière est ce que l'invariant 7 interdit. Une collection supprimée n'a pas un
      // index vide, elle n'a pas d'index.
      console.error(`Aucune collection « ${demandee} ».\nLes lister : npm run ranger -- --liste`);
      db.close();
      process.exit(1);
    }
  }

  let niveaux;
  try {
    niveaux = niveauxDemandes(valeur("--niveaux"));
  } catch (e) {
    if (!(e instanceof NiveauInconnu)) throw e;
    console.error((e as Error).message);
    db.close();
    process.exit(1);
  }

  const titre = trouvee ? `« ${trouvee.label} »` : "les usages détachés";
  const entrees = passagesCites(db, trouvee?.id ?? null, niveaux!);
  db.close();
  console.log(drapeau(args, "json")
    ? JSON.stringify({ collection: trouvee?.label ?? null, detaches: !trouvee,
                       niveaux, entrees }, null, 2)
    : rendreIndex(entrees, titre));
}

// ─── L'autre voie, et ce que l'épreuve dans Word en a fait ───────────────────
//
// La première proposition était de laisser Word assembler l'index lui-même, par des
// champs `XE` et un champ `INDEX`. L'essai a eu lieu le 21 septembre, sur une machine
// réelle. Le mécanisme marche : Word reconnaît les entrées, les groupe par œuvre — le
// deux-points fait le sous-niveau — et applique ses styles `Index 1` et `Index 2`.
//
// Et il trie ALPHABÉTIQUEMENT SUR CE QUI S'AFFICHE. Mesuré :
//
//   ordre du texte, par sort_start : Il. IX, 1 | Rép. 9a | Il. X, 1 | Rép. 10a | Rép. 514a
//   ordre de Word, alphabétique    : Il. IX, 1 | Il. X, 1 | Rép. 10a | Rép. 514a | Rép. 9a
//
// « Rép. 10a » et « Rép. 514a » avant « Rép. 9a » : c'est exactement la faute que
// l'invariant 6 existe pour empêcher, et un index locorum dans le désordre n'est pas un
// index locorum. Word range aussi « La République » sous L, là où l'usage français ignore
// l'article initial. Il ne peut pas faire autrement : nos clés de tri ne lui sont pas
// accessibles.
//
// D'où cette voie-ci, qui prend à chacun ce qu'il sait faire. NOUS ordonnons, par les
// clés de tri ; WORD compte les pages, par des champs `PAGEREF` qui renvoient à des
// signets posés sur les citations, et qu'il recalcule à chaque repagination. C'est le
// mécanisme de sa propre table des matières.
//
// Bénéfice de bord : plus de champ `INDEX`, donc plus de sauts de section. L'essai les
// avait signalés — ils venaient de `\c "1"`.

import type { Paragraphe } from "./docx.ts";
import { echapper } from "./docx.ts";
import { Refusable } from "../refus.ts";

/** Une citation telle que le document la porte : de quoi l'indexer et la retrouver. */
export type Cite = {
  passage: string;
  libelle: string | null;
  tri: string | null;
  /** Les paliers sous lesquels cette citation se range — plusieurs chemins quand un
   *  axe est multiple. Calculés par `cheminsDe`, la même fonction que l'index depuis
   *  la base : deux copies d'une règle divergent. */
  chemins: Palier[][];
  /** Les premiers mots, pour reconnaître un passage qu'aucun locus ne nomme. */
  apercu: string;
  /** Le signet posé sur cette occurrence, dont l'index donnera la page. */
  signet: string;
};

/** Le nom du signet d'une citation, dérivé de son rang.
 *
 *  Dérivé et non tiré au hasard : `zip.ts` fixe la date de ses entrées pour qu'un
 *  document dont rien n'a changé ait les mêmes octets, et un nom aléatoire reprendrait
 *  d'une main ce que cette date donne de l'autre. */
export const signetDeCitation = (rang: number): string =>
  `ibid_cit_${String(rang).padStart(4, "0")}`;

const ordonner = (a: string | null, b: string | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1;

/** L'index des passages cités PAR CE DOCUMENT, en paragraphes prêts à écrire.
 *
 *  Groupé par œuvre, trié par les clés de tri, et chaque entrée donne les pages de ses
 *  occurrences par des renvois que Word résout. Ce qui n'a pas de clé vient après, sous
 *  son propre titre : l'invariant 7 appliqué à un index. */
export function indexDuDocument(
  cites: readonly Cite[], titre = "Index des passages cités", langue = "fr",
): Paragraphe[] {
  if (cites.length === 0) return [];

  // La clé groupe le passage ET son chemin : le même passage rangé sous deux thèmes
  // fait deux entrées, chacune portant tous ses signets.
  type Groupe = Omit<Cite, "chemins"> & { chemin: Palier[]; signets: string[] };
  const par = new Map<string, Groupe>();
  for (const c of cites)
    for (const chemin of c.chemins.length ? c.chemins : [[]]) {
      const cle = `${chemin.map((x) => x.libelle ?? "\u0000").join("\u0001")}\u0002${c.passage}`;
      const vu = par.get(cle);
      if (vu) { vu.signets.push(c.signet); continue; }
      par.set(cle, { ...c, chemin, signets: [c.signet] });
    }
  const ordrePaliers = comparerPaliers(langue);
  const entrees = [...par.values()].sort((a, b) => {
    for (let i = 0; i < Math.max(a.chemin.length, b.chemin.length); i++) {
      const rang = ordrePaliers(a.chemin[i]?.tri ?? null, b.chemin[i]?.tri ?? null);
      if (rang) return rang;
    }
    return ordonner(a.tri, b.tri) || ordonner(a.libelle, b.libelle)
      || (a.passage < b.passage ? -1 : 1);
  });

  // Les styles d'index de Word plutôt que du gras et du retrait posés à la main. Ce
  // sont ceux que son propre champ `INDEX` appliquait — `Index 1` pour l'œuvre,
  // `Index 2` pour l'entrée — et les nommer laisse au document d'accueil le dernier mot
  // sur leur apparence. `docx.ts` les définit, faute de quoi ils seraient ignorés sans
  // un mot et l'index sortirait en Normal.
  //
  // Et un saut de page : un index est une annexe, et une annexe commence sur une page.
  const pages: Paragraphe[] = [
    { html: echapper(titre), langue: "und", style: "IndexHeading", sautDePage: true },
  ];
  // L'italique du titre d'œuvre reste posée à la main : elle ne dit pas « ceci est un
  // titre d'index », elle dit « ceci est un titre d'ouvrage ». Ça relève du domaine, pas
  // de la mise en page, et aucun style d'accueil n'a à en décider. Les autres paliers —
  // un auteur, un thème — n'en portent pas.
  // Word définit `Index 1` à `Index 9`. Au-delà, le palier se range au dernier niveau
  // plutôt que de nommer un style qui n'existe pas et d'être ignoré sans un mot.
  const niveau = (i: number) => `Index${Math.min(i + 1, 9)}`;
  const tete = (p: Palier, i: number): Paragraphe => ({
    html: p.axe === "oeuvre" && p.libelle
      ? `<i>${echapper(p.libelle)}</i>`
      : echapper(libelleDuPalier(p)),
    langue: "und", style: niveau(i),
  });
  const entree = (e: Groupe): Paragraphe => ({
    html: echapper(e.libelle ?? `(sans locus) ${e.apercu}`),
    langue: "und", style: niveau(e.chemin.length), renvois: e.signets,
  });

  // Un palier ne se réécrit que s'il CHANGE — et il change aussi quand un palier plus
  // haut a changé, sinon deux œuvres homonymes de deux auteurs se confondraient.
  let precedent: Palier[] = [];
  const paliers = (e: Groupe) => {
    let depuis = 0;
    while (depuis < e.chemin.length && depuis < precedent.length
           && e.chemin[depuis]!.libelle === precedent[depuis]!.libelle) depuis++;
    for (let i = depuis; i < e.chemin.length; i++) pages.push(tete(e.chemin[i]!, i));
    precedent = e.chemin;
  };

  for (const e of entrees.filter((x) => x.tri !== null)) { paliers(e); pages.push(entree(e)); }
  const sansOrdre = entrees.filter((x) => x.tri === null);
  if (sansOrdre.length) {
    pages.push({ html: "<i>Hors de l\u2019ordre du texte</i>", langue: "und", style: "Index1" });
    precedent = [];
    // Sous ce titre-là, les paliers repartent d'un cran : le titre occupe le premier.
    for (const e of sansOrdre) { paliers(e); pages.push(entree(e)); }
  }
  return pages;
}
