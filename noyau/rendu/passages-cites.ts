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
import { contenu } from "../modele/collections.ts";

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
  ouvrage: string | null;
  ouvrageTri: string | null;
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
export function passagesCites(db: DatabaseSync, collectionId: string): Entree[] {
  const usages = contenu(db, collectionId);

  const fiche = db.prepare(`
    SELECT w.title AS ouvrage, w.sort_title AS ouvrageTri,
           (SELECT l.label      FROM locus l WHERE l.passage_id = p.id
             ORDER BY l.is_preferred DESC, l.created_at LIMIT 1) AS libelle,
           (SELECT l.sort_start FROM locus l WHERE l.passage_id = p.id
             ORDER BY l.is_preferred DESC, l.created_at LIMIT 1) AS tri,
           (SELECT v.text_raw   FROM text_version v WHERE v.passage_id = p.id
             ORDER BY v.role = 'original' DESC, v.created_at LIMIT 1) AS texte
      FROM passage p LEFT JOIN work w ON w.id = p.work_id
     WHERE p.id = ?`);

  const par = new Map<string, Entree>();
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
      ouvrage: l?.ouvrage === null || l?.ouvrage === undefined ? null : String(l.ouvrage),
      ouvrageTri: l?.ouvrageTri === null || l?.ouvrageTri === undefined ? null : String(l.ouvrageTri),
      apercu: texte.length > APERCU ? `${texte.slice(0, APERCU - 1)}…` : texte,
      occurrences: [occurrence],
    });
  });

  // Les nuls en DERNIER, dans les deux clés : un ouvrage sans titre de tri et un locus
  // sans clé ne se placent pas, et les mettre en tête les ferait passer pour premiers.
  const apres = (a: string | null, b: string | null) =>
    a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1;
  return [...par.values()].sort((a, b) =>
    apres(a.ouvrageTri, b.ouvrageTri) || apres(a.tri, b.tri)
    || apres(a.libelle, b.libelle) || (a.passage < b.passage ? -1 : 1));
}

/** L'index, mis en forme pour être lu — ou collé dans une annexe.
 *
 *  Les entrées sans clé de tri sont rendues À PART, sous leur propre titre. Les glisser
 *  dans la liste ordonnée donnerait une liste qui prétend être dans l'ordre du texte et
 *  qui ne l'est pas : c'est l'invariant 7, appliqué à un index. */
export function rendreIndex(entrees: readonly Entree[], titre: string): string {
  if (entrees.length === 0)
    return `Index des passages cités — ${titre}\n\n  Cette collection ne cite aucun passage.`;

  const ligne = (e: Entree) => {
    const nom = e.libelle ?? `(sans locus) ${e.apercu}`;
    const rangs = e.occurrences.map((o) => o.rang).join(", ");
    const points = ".".repeat(Math.max(3, 52 - nom.length));
    return `    ${nom} ${points} ${rangs}`;
  };

  const l = [`Index des passages cités — ${titre}`, ""];
  const ordonnees = entrees.filter((e) => e.tri !== null);
  const sansOrdre = entrees.filter((e) => e.tri === null);

  let ouvrage: string | null | undefined;
  for (const e of ordonnees) {
    if (e.ouvrage !== ouvrage) { l.push(`  ${e.ouvrage ?? "(ouvrage non identifié)"}`); ouvrage = e.ouvrage; }
    l.push(ligne(e));
  }
  if (sansOrdre.length) {
    l.push("", "  Hors de l'ordre du texte — un locus de forme opaque ne s'y place pas :");
    for (const e of sansOrdre) l.push(ligne(e));
  }

  const occurrences = entrees.reduce((n, e) => n + e.occurrences.length, 0);
  l.push("", `  ${entrees.length} passage(s), ${occurrences} occurrence(s).`,
         "  Les nombres sont les rangs des usages dans la collection, et NON des pages :",
         "  un .docx ne stocke aucune pagination.");
  return l.join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const valeur = (mot: string) => {
    const i = args.indexOf(mot);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const demandee = valeur("--collection");

  if (!demandee) {
    console.error(
      "usage : passages --collection LIBELLE|ID [--base FICHIER] [--json]\n\n" +
      "  L'index des passages cités par un travail, dans l'ordre du texte : pour chaque\n" +
      "  passage, les occurrences où il sert. C'est l'index locorum d'une monographie.\n\n" +
      "  Les collections : npm run ranger -- --liste\n\n" +
      "  Les nombres rendus sont les rangs des usages dans la collection, et non des\n" +
      "  pages : un .docx ne stocke aucune pagination, et un renvoi de page faux est\n" +
      "  pire qu'un renvoi absent.\n\n" +
      "  --json          la même chose en JSON");
    process.exit(2);
  }

  const { baseOuSortir, baseDemandee } = await import("../modele/entree.ts");
  const { migrer } = await import("../modele/migrer.ts");
  const db = baseOuSortir(baseDemandee(valeur("--base")));
  migrer(db);

  const { collection, parLibelle, Introuvable } = await import("../modele/collections.ts");
  let trouvee;
  try {
    // Par libellé d'abord : c'est ce qu'un utilisateur a sous la main. L'identifiant
    // reste accepté, pour qu'un script n'ait pas à passer par le nom.
    trouvee = parLibelle(db, demandee) ?? collection(db, demandee);
  } catch (e) {
    if (!(e instanceof Introuvable)) throw e;
    console.error(`Aucune collection « ${demandee} ».\nLes lister : npm run ranger -- --liste`);
    db.close();
    process.exit(1);
  }

  const entrees = passagesCites(db, trouvee!.id);
  db.close();
  console.log(args.includes("--json")
    ? JSON.stringify({ collection: trouvee!.label, entrees }, null, 2)
    : rendreIndex(entrees, `« ${trouvee!.label} »`));
}

// ─── L'autre voie : laisser le traitement de texte compter les pages ─────────
//
// Celle-ci donne de VRAIES pages, et c'est la seule. Un champ `XE` marque une entrée à
// l'endroit du texte dont on veut la page ; un champ `INDEX` les assemble, avec les
// numéros, et les recalcule à chaque repagination. `\f` nomme un index à part, de sorte
// qu'un index des passages cités ne se mêle pas à un index des matières.
//
// PRÉCAUTION : la syntaxe ci-dessous est écrite de mémoire et n'a pas été éprouvée dans
// Word depuis cet environnement. C'est exactement le statut qu'avait le champ
// `ADDIN ZOTERO_ITEM` avant d'être essayé sur une machine réelle — et il s'est avéré
// juste à une convention près, les espaces qui l'entourent. Tant que l'essai n'a pas eu
// lieu, cette voie est une proposition, pas un acquis.

/** Le nom de l'index séparé, pour que les passages cités ne se mêlent pas aux matières. */
export const INDEX_LOCI = "loci";

/** Ce qu'un champ `XE` doit porter dans une chaîne entre guillemets.
 *
 *  Le DEUX-POINTS sépare l'entrée de sa sous-entrée : un titre qui en contient un
 *  couperait l'entrée au mauvais endroit, et « Platon : œuvres complètes » deviendrait
 *  une entrée « Platon » avec une sous-entrée « œuvres complètes ». D'où l'échappement,
 *  qui vaut aussi pour le guillemet et la barre oblique inverse. */
const echapperXe = (t: string): string =>
  t.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/:/g, "\\:");

/** Le code d'un champ `XE` pour un passage, ou `null` s'il n'y a rien à indexer.
 *
 *  `null` quand le passage n'a pas de locus : une entrée d'index est un LIEU, et indexer
 *  par le début du texte ferait un index qui n'est pas dans l'ordre du texte et qui
 *  prétend l'être. Mieux vaut une entrée absente qu'une entrée fausse — personne ne
 *  vérifie un renvoi d'index. */
export function entreeXe(titreOeuvre: string | null, locus: string | null): string | null {
  if (!locus) return null;
  const entree = titreOeuvre ? `${echapperXe(titreOeuvre)}:${echapperXe(locus)}`
                             : echapperXe(locus);
  return `"${entree}" \\f "${INDEX_LOCI}"`;
}

/** Le code du champ qui assemble l'index. `\\c "1"` : une colonne, comme une annexe. */
export const champIndex = `INDEX \\f "${INDEX_LOCI}" \\c "1"`;
