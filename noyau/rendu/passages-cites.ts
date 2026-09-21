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
export function passagesCites(db: DatabaseSync, collectionId: string | null): Entree[] {
  // `null` : les usages détachés, ceux dont la collection a été supprimée. Ils ne
  // s'ajoutent à AUCUNE collection — c'est l'invariant 7 — mais ils doivent rester
  // lisibles quelque part, sinon leur survie ne sert à rien.
  const usages = collectionId === null ? orphelins(db) : contenu(db, collectionId);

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
    // Sans nommer une collection : le même rendu sert aux usages détachés, qui n'en
    // ont plus.
    return `Index des passages cités — ${titre}\n\n  Rien n'est cité ici.`;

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
         // « dans cette liste », et non « dans la collection » : les usages détachés
         // n'en ont plus.
         "  Les nombres sont les rangs des usages dans cette liste, et NON des pages :",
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
  // Les usages détachés : ceux dont la collection a été supprimée. Une survie que rien
  // ne sait montrer est une survie nominale.
  const detaches = args.includes("--detaches");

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
      "  --detaches      les usages qui n'appartiennent plus à aucun travail, parce que\n" +
      "                  leur collection a été supprimée. Ils survivent — un claim est\n" +
      "                  du travail de chercheur — et c'est ici qu'on les relit.\n" +
      "  --json          la même chose en JSON");
    process.exit(2);
  }

  const { baseOuSortir, baseDemandee } = await import("../modele/entree.ts");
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

  const titre = trouvee ? `« ${trouvee.label} »` : "les usages détachés";
  const entrees = passagesCites(db, trouvee?.id ?? null);
  db.close();
  console.log(args.includes("--json")
    ? JSON.stringify({ collection: trouvee?.label ?? null, detaches: !trouvee, entrees }, null, 2)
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

/** Une citation telle que le document la porte : de quoi l'indexer et la retrouver. */
export type Cite = {
  passage: string;
  libelle: string | null;
  tri: string | null;
  oeuvre: string | null;
  triOeuvre: string | null;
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
export function indexDuDocument(cites: readonly Cite[], titre = "Index des passages cités"): Paragraphe[] {
  if (cites.length === 0) return [];

  const par = new Map<string, Cite & { signets: string[] }>();
  for (const c of cites) {
    const vu = par.get(c.passage);
    if (vu) { vu.signets.push(c.signet); continue; }
    par.set(c.passage, { ...c, signets: [c.signet] });
  }
  const entrees = [...par.values()].sort((a, b) =>
    ordonner(a.triOeuvre, b.triOeuvre) || ordonner(a.tri, b.tri)
    || ordonner(a.libelle, b.libelle) || (a.passage < b.passage ? -1 : 1));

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
  // L'italique de l'œuvre reste posée à la main : elle ne dit pas « ceci est un titre
  // d'index », elle dit « ceci est un titre d'ouvrage ». Ça relève du domaine, pas de
  // la mise en page, et aucun style d'accueil n'a à en décider.
  const tete = (html: string): Paragraphe => ({ html, langue: "und", style: "Index1" });
  const entree = (e: Cite & { signets: string[] }): Paragraphe => ({
    html: echapper(e.libelle ?? `(sans locus) ${e.apercu}`),
    langue: "und", style: "Index2", renvois: e.signets,
  });

  let oeuvre: string | null | undefined;
  for (const e of entrees.filter((x) => x.tri !== null)) {
    if (e.oeuvre !== oeuvre) {
      pages.push(tete(`<i>${echapper(e.oeuvre ?? "(ouvrage non identifié)")}</i>`));
      oeuvre = e.oeuvre;
    }
    pages.push(entree(e));
  }
  const sansOrdre = entrees.filter((x) => x.tri === null);
  if (sansOrdre.length) {
    pages.push(tete("<i>Hors de l\u2019ordre du texte</i>"));
    for (const e of sansOrdre) pages.push(entree(e));
  }
  return pages;
}
