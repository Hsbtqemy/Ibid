// MOD — les œuvres et les personnes, et de quoi les corriger.
//
// UN HOME À ELLES, parce qu'elles n'en avaient aucun. `work` et `work_creator` sont dans
// la première migration et n'étaient écrites que par le jeu d'essai et par l'import
// Zotero : un passage saisi à la main n'avait pas d'œuvre, et rien n'avait JAMAIS lu
// `work_creator`. L'index par auteur de REN-2 est le premier à s'en servir.
//
// Ce que ce module ajoute au-delà de la saisie : la CORRECTION. Une forme à trier se
// donne au moment de la saisie — mais elle se découvre fausse plus tard, quand l'index
// range « La République » sous L. Sans porte pour la reprendre, la seule issue était de
// saisir une autre citation, ou d'ouvrir le SQL.
//
// Invariant 4 : rien ici ne touche au cache Zotero. Une œuvre et une personne nous
// appartiennent en propre — « les personnes — auteurs, traducteurs — et tout ce qui
// relève de la citation nous appartiennent ».

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { trier } from "../typo/collation.ts";
import { Refusable } from "../refus.ts";
import { plier } from "../typo/regles.ts";

export class Introuvable extends Refusable {}
export class DejaPris extends Refusable {}

export type Oeuvre = { id: string; titre: string; tri: string; auteurs: string[] };
export type Personne = { id: string; nom: string; tri: string };

/** L'œuvre de ce titre, créée si elle n'existe pas.
 *
 *  `Citation.oeuvre` est un IDENTIFIANT, et rien ne savait en fabriquer un : `work`
 *  n'était écrite que par le jeu d'essai et par l'import Zotero. Un passage saisi à la
 *  main n'avait donc aucune œuvre — et l'index par ouvrage, qui existe depuis REN-2,
 *  ne pouvait rien grouper.
 *
 *  `tri` est la forme SOUS LAQUELLE ON RANGE, et non une clé de collation : « La
 *  République » se range sous R en usage français. Faute de mieux, c'est le titre — et
 *  la commande le dit plutôt que de laisser croire. */
export function oeuvreDeTitre(db: DatabaseSync, titre: string, tri?: string): string {
  const vue = db.prepare("SELECT id FROM work WHERE title = ?").get(titre) as
    { id?: unknown } | undefined;
  if (vue?.id) {
    // Le tri se corrige sur une œuvre déjà là : il est plus souvent faux que le titre.
    if (tri) db.prepare("UPDATE work SET sort_title = ? WHERE id = ?").run(tri, String(vue.id));
    return String(vue.id);
  }
  const id = ulid();
  db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)")
    .run(id, titre, tri ?? titre);
  return id;
}

/** L'auteur de ce nom, attaché à cette œuvre. Créé s'il n'existe pas.
 *
 *  `work_creator` porte les auteurs depuis la première migration et RIEN ne l'écrivait
 *  hors du jeu d'essai. Le rôle est `author` : un éditeur scientifique n'est pas
 *  l'auteur du texte cité, et le ranger comme tel mettrait Platon sous le nom de son
 *  éditeur. */
export function auteurDeNom(
  db: DatabaseSync, oeuvre: string, nom: string, tri?: string,
): string {
  const id = personneDeNom(db, nom, tri);
  const rang = Number((db.prepare(
    `SELECT coalesce(max(rank), -1) + 1 AS n FROM work_creator
      WHERE work_id = ? AND role = 'author'`).get(oeuvre) as { n: number }).n);
  db.prepare(`INSERT OR IGNORE INTO work_creator (work_id, person_id, role, rank)
              VALUES (?,?,'author',?)`).run(oeuvre, id, rang);
  return id;
}


/** La personne de ce nom, créée si elle manque. Une seule par nom : « Platon » auteur
 *  de deux œuvres, ou « Bréan » traducteur de deux versions, est la même ligne. */
function personneDeNom(db: DatabaseSync, nom: string, tri?: string): string {
  const vue = db.prepare("SELECT id FROM person WHERE name = ?").get(nom) as
    { id?: unknown } | undefined;
  if (vue?.id) {
    const id = String(vue.id);
    if (tri) db.prepare("UPDATE person SET sort_name = ? WHERE id = ?").run(tri, id);
    return id;
  }
  const id = ulid();
  db.prepare("INSERT INTO person (id, name, sort_name) VALUES (?,?,?)")
    .run(id, nom, tri ?? nom);
  return id;
}

/** Le nom qu'on affiche et celui sous lequel on range, d'un nom et d'un prénom donnés à
 *  part. « Proust » et « Marcel » font « Marcel Proust », rangé « Proust, Marcel ». La
 *  particule se met avec le prénom, à l'usage français : « Beauvoir », « Simone de ».
 *  Sans prénom, « Proust, Marcel » tapé d'un trait se lit pareil, et « Platon » reste seul. */
export function nomEtPrenom(nom: string, prenom = ""): { nom: string; tri: string } {
  let famille = nom.trim(), petit = prenom.trim();
  if (!petit) {
    const [avant, apres, ...reste] = famille.split(",").map((x) => x.trim());
    if (!avant || !apres || reste.length) return { nom: famille, tri: famille };
    famille = avant;
    petit = apres;
  }
  return { nom: `${petit}${/['’]$/.test(petit) ? "" : " "}${famille}`, tri: `${famille}, ${petit}` };
}

/** Le nom de famille seul, pour une référence courte : « Proust ». La virgule de la forme
 *  à trier est la seule chose qui dise où il s'arrête ; sans elle, le nom sort entier. */
export function nomCourt(nom: string, tri: string): string {
  const [famille, prenom, ...reste] = tri.split(",").map((x) => x.trim());
  if (!famille || !prenom || reste.length) return nom;
  return nom === tri || plier(nomEtPrenom(famille, prenom).nom) === plier(nom) ? famille : nom;
}

/** Le nom tel qu'une liste le montre : « Proust, Marcel ». Le nom entier quand rien ne dit
 *  où s'arrête le nom de famille. */
export function nomDeListe(nom: string, tri: string): string {
  return nomCourt(nom, tri) === nom ? nom : tri;
}

/** Attache un auteur à une œuvre, en reconnaissant celui qui y est déjà. « Proust » et
 *  « Marcel Proust » sur la MÊME œuvre sont la même personne : le nom le plus complet
 *  reste. Les autres œuvres de « Proust » ne changent pas. Rend faux quand l'œuvre a des
 *  auteurs et qu'aucun n'est celui-là. */
export function reconnaitreLAuteur(
  db: DatabaseSync, oeuvre: string, a: { nom: string; tri?: string },
): boolean {
  const la = db.prepare(`SELECT pe.id, pe.name AS nom, pe.sort_name AS tri FROM work_creator wc
      JOIN person pe ON pe.id = wc.person_id WHERE wc.work_id = ? AND wc.role = 'author' ORDER BY wc.rank`)
    .all(oeuvre) as Array<{ id: string; nom: string; tri: string }>;
  const tri = a.tri ?? a.nom;
  const court = plier(nomCourt(a.nom, tri));
  const exact = la.find((x) => plier(x.nom) === plier(a.nom));
  if (exact) {
    if (a.tri) db.prepare("UPDATE person SET sort_name = ? WHERE id = ?").run(a.tri, exact.id);
    return true;
  }
  if (la.some((x) => court === plier(a.nom) && plier(nomCourt(x.nom, x.tri)) === court)) return true;
  const nu = la.find((x) => plier(x.nom) === court);
  if (!nu) return false;
  const id = personneDeNom(db, a.nom, a.tri);
  db.prepare("UPDATE work_creator SET person_id = ? WHERE work_id = ? AND person_id = ? AND role = 'author'")
    .run(id, oeuvre, nu.id);
  return true;
}

export class SansTraducteur extends Refusable {}

/** Le rôle que `text_version_creator` admet pour une version de ce rôle-là. On
 *  translittère, on traduit, on modernise : trois gestes, trois mots, et l'original
 *  n'en a aucun — son auteur est celui de l'ŒUVRE. */
const ROLE_DU_CREATEUR: Record<string, "translator" | "transliterator" | "editor" | null> = {
  translation: "translator", transliteration: "transliterator", modernized: "editor",
  original: null,
};

/** Le traducteur de ce nom, attaché à cette version. Créé s'il n'existe pas.
 *
 *  `text_version_creator` est dans le schéma depuis la première migration, l'invariant 4
 *  la promet — « les personnes, auteurs, traducteurs, nous appartiennent en propre » —
 *  et RIEN ne l'écrivait, pas même le jeu d'essai. C'est l'état où était `work_creator`
 *  avant `auteurDeNom`, en pire. Une traduction personnelle ne pouvait donc pas nommer
 *  qui l'a faite, ni une traduction publiée sa traductrice.
 *
 *  Le rôle suit celui de la version : on ne dit pas « traducteur » d'une
 *  translittération. Un original est refusé — son auteur est celui de l'œuvre, et le
 *  poser ici mettrait Platon sous les traducteurs de Platon. */
export function traducteurDeNom(
  db: DatabaseSync, version: string, nom: string, tri?: string,
): string {
  const v = db.prepare("SELECT role FROM text_version WHERE id = ?").get(version) as
    { role?: unknown } | undefined;
  if (!v) throw new Introuvable(`aucune version ${version}`);
  const role = ROLE_DU_CREATEUR[String(v.role)] ?? null;
  if (!role)
    throw new SansTraducteur(
      "un original n'a pas de traducteur : son auteur est celui de l'œuvre (--auteur).\n" +
      "Une traduction se dit --role translation.");
  const id = personneDeNom(db, nom, tri);
  const rang = Number((db.prepare(
    `SELECT coalesce(max(rank), -1) + 1 AS n FROM text_version_creator
      WHERE version_id = ? AND role = ?`).get(version, role) as { n: number }).n);
  db.prepare(`INSERT OR IGNORE INTO text_version_creator (version_id, person_id, role, rank)
              VALUES (?,?,?,?)`).run(version, id, role, rang);
  return id;
}

/** Les traducteurs d'une version, d'un trait, dans la forme que « Modifier » relit :
 *  « Robin, Léon ; Moreau, Joseph ». */
export function traducteursDUnTrait(db: DatabaseSync, version: string): string {
  return (db.prepare(`SELECT pe.name AS nom, pe.sort_name AS tri FROM text_version_creator tc
                        JOIN person pe ON pe.id = tc.person_id
                       WHERE tc.version_id = ? ORDER BY tc.rank`).all(version) as Array<{ nom: string; tri: string }>)
    .map((x) => nomDeListe(String(x.nom), String(x.tri))).join(" ; ");
}

/** Remplace TOUS les traducteurs d'une version. Vide : elle n'en a plus. Rend faux quand rien
 *  n'a changé. */
export function poserLesTraducteurs(db: DatabaseSync, version: string, texte: string): boolean {
  if (texte.trim() === traducteursDUnTrait(db, version)) return false;
  db.prepare("DELETE FROM text_version_creator WHERE version_id = ?").run(version);
  for (const x of texte.split(";").map((n) => n.trim()).filter(Boolean)) {
    const { nom, tri } = nomEtPrenom(x);
    traducteurDeNom(db, version, nom, tri === nom ? undefined : tri);
  }
  return true;
}

/** Le rôle des traducteurs suit celui de la version : une traduction reclassée en
 *  translittération a un translittérateur. Un original garde les siens jusqu'à ce qu'on les
 *  retire : les effacer d'ici perdrait un nom sans le dire. */
export function accorderLesTraducteurs(db: DatabaseSync, version: string, role: string): void {
  const leur = ROLE_DU_CREATEUR[role];
  if (leur) db.prepare("UPDATE text_version_creator SET role = ? WHERE version_id = ?").run(leur, version);
}

/** Les noms de ceux qui ont fait cette version — traduit, translittéré, modernisé —,
 *  dans l'ordre où on les a donnés. */
export function traducteursDe(db: DatabaseSync, version: string): string[] {
  return (db.prepare(`SELECT pe.name AS nom FROM text_version_creator tc
                        JOIN person pe ON pe.id = tc.person_id
                       WHERE tc.version_id = ? ORDER BY tc.rank`).all(version) as Array<{ nom: string }>)
    .map((x) => String(x.nom));
}

/** Les œuvres, dans l'ordre de leur forme à trier — par COLLATION, pas par `<` : un
 *  titre est de la langue, et `<` placerait « Éthique » après « Zohar ». */
export function oeuvres(db: DatabaseSync, langue = "fr"): Oeuvre[] {
  const lues = db.prepare("SELECT id, title, sort_title FROM work").all() as Record<string, unknown>[];
  const auteurs = db.prepare(`SELECT pe.name AS nom FROM work_creator wc
                                JOIN person pe ON pe.id = wc.person_id
                               WHERE wc.work_id = ? AND wc.role = 'author' ORDER BY wc.rank`);
  return trier(lues.map((l) => ({
    id: String(l.id), titre: String(l.title), tri: String(l.sort_title),
    auteurs: (auteurs.all(String(l.id)) as Record<string, unknown>[]).map((a) => String(a.nom)),
  })), langue, (o) => o.tri);
}

export function personnes(db: DatabaseSync, langue = "fr"): Personne[] {
  const lues = db.prepare("SELECT id, name, sort_name FROM person").all() as Record<string, unknown>[];
  return trier(lues.map((l) => ({
    id: String(l.id), nom: String(l.name), tri: String(l.sort_name),
  })), langue, (p) => p.tri);
}

/** Combien de citations — de PASSAGES — chaque œuvre a, par identifiant. Le compte
 *  qu'une facette annonce doit être celui qu'un clic dessus rend : c'est la même
 *  unité que la recherche, le passage, jamais la version. */
export function citationsParOeuvre(db: DatabaseSync): Map<string, number> {
  return new Map((db.prepare(
    "SELECT work_id AS id, count(*) AS n FROM passage WHERE work_id IS NOT NULL GROUP BY work_id")
    .all() as Array<{ id: string; n: number }>).map((l) => [String(l.id), Number(l.n)]));
}

/** Combien de citations chaque personne a en tant qu'AUTEUR, par identifiant. Un
 *  passage d'une œuvre à deux auteurs compte pour chacun. */
export function citationsParAuteur(db: DatabaseSync): Map<string, number> {
  return new Map((db.prepare(`
    SELECT wc.person_id AS id, count(DISTINCT p.id) AS n
      FROM work_creator wc JOIN passage p ON p.work_id = wc.work_id
     WHERE wc.role = 'author' GROUP BY wc.person_id`)
    .all() as Array<{ id: string; n: number }>).map((l) => [String(l.id), Number(l.n)]));
}

/** Combien de citations chaque personne a FAITES — traduites, translittérées,
 *  modernisées —, par identifiant. En passages, comme les autres comptes. */
export function citationsParTraducteur(db: DatabaseSync): Map<string, number> {
  return new Map((db.prepare(`
    SELECT tc.person_id AS id, count(DISTINCT v.passage_id) AS n
      FROM text_version_creator tc JOIN text_version v ON v.id = tc.version_id
     GROUP BY tc.person_id`)
    .all() as Array<{ id: string; n: number }>).map((l) => [String(l.id), Number(l.n)]));
}

export function oeuvreDeLibelle(db: DatabaseSync, titre: string): Oeuvre | null {
  return oeuvres(db).find((o) => o.titre === titre || o.id === titre) ?? null;
}

export function personneDeLibelle(db: DatabaseSync, nom: string): Personne | null {
  return personnes(db).find((p) => p.nom === nom || p.id === nom) ?? null;
}

/** La forme à trier qui survit à un renommage.
 *
 *  Elle ne diffère du libellé que quand quelqu'un l'a voulue : dans ce cas la garder est
 *  la seule règle qui ne perd rien. Quand elle suivait le libellé, elle continue — sans
 *  quoi renommer « Le Banquet » en « Phèdre » le rangerait sous B.
 *
 *  La même règle que `concepts.renommer`, et pour la même raison : une forme à trier
 *  écrasée en silence change l'ordre d'un index sans que rien le dise. */
const triQuiSurvit = (
  avantLibelle: string, avantTri: string, nouveau: string, donne?: string,
): string => (donne ?? (avantTri !== avantLibelle ? avantTri : nouveau)).trim() || nouveau;

/** Renomme une œuvre, et corrige sa forme à trier. Les passages pointent l'identifiant :
 *  aucun ne bouge. */
export function renommerOeuvre(
  db: DatabaseSync, id: string, titre: string, tri?: string,
): Oeuvre {
  const propre = titre.trim();
  if (!propre) throw new DejaPris("une œuvre sans titre n'en est pas une");
  const avant = oeuvres(db).find((o) => o.id === id);
  if (!avant) throw new Introuvable(`aucune œuvre ${id}`);
  const autre = oeuvres(db).find((o) => o.titre === propre && o.id !== id);
  if (autre) throw new DejaPris(`« ${propre} » est déjà le titre d'une autre œuvre`);
  db.prepare("UPDATE work SET title = ?, sort_title = ? WHERE id = ?")
    .run(propre, triQuiSurvit(avant.titre, avant.tri, propre, tri), id);
  return oeuvres(db).find((o) => o.id === id)!;
}

export function renommerPersonne(
  db: DatabaseSync, id: string, nom: string, tri?: string,
): Personne {
  const propre = nom.trim();
  if (!propre) throw new DejaPris("une personne sans nom n'en est pas une");
  const avant = personnes(db).find((p) => p.id === id);
  if (!avant) throw new Introuvable(`aucune personne ${id}`);
  const autre = personnes(db).find((p) => p.nom === propre && p.id !== id);
  if (autre) throw new DejaPris(`« ${propre} » est déjà le nom d'une autre personne`);
  db.prepare("UPDATE person SET name = ?, sort_name = ? WHERE id = ?")
    .run(propre, triQuiSurvit(avant.nom, avant.tri, propre, tri), id);
  return personnes(db).find((p) => p.id === id)!;
}

/** Détache un auteur d'une œuvre. La personne SURVIT : elle a d'autres œuvres, et de
 *  toute façon une personne n'est pas une ligne de liaison — c'est le même raisonnement
 *  que l'invariant 5, entre nos propres tables. */
export function detacherAuteur(db: DatabaseSync, oeuvre: string, personne: string): boolean {
  const avant = db.prepare(
    "SELECT count(*) n FROM work_creator WHERE work_id = ? AND person_id = ? AND role = 'author'")
    .get(oeuvre, personne) as { n: number };
  db.prepare("DELETE FROM work_creator WHERE work_id = ? AND person_id = ? AND role = 'author'")
    .run(oeuvre, personne);
  return Number(avant.n) > 0;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// « Tout dans le noyau s'exerce en ligne de commande. » Sans elle, une forme à trier
// fausse ne se reprenait qu'en SQL — et c'est justement celle qu'on découvre fausse,
// puisqu'on ne la voit qu'une fois l'index rendu.

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, lecteur, drapeau } = await import("./entree.ts");
  const { avertirArticle } = await import("../typo/collation.ts");

  const args = process.argv.slice(2);
  const arg = lecteur(args);

  const { OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  const CONNUES = [...OPTIONS_DE_LA_PORTE, "liste", "renommer", "en", "tri", "auteur",
                   "auteur-tri", "a", "retirer", "help", "aide"];
  const inconnues = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => !CONNUES.includes(n));
  if (inconnues.length) {
    console.error(`option inconnue : ${inconnues.map((n) => `--${n}`).join(", ")}\n` +
                  `Celles qui existent : ${CONNUES.map((n) => `--${n}`).join(" ")}`);
    process.exit(2);
  }

  if (drapeau(args, "help") || drapeau(args, "aide")) {
    console.error(
      "usage : oeuvres --liste\n" +
      "        oeuvres --renommer \"La République\" --tri \"République, La\"\n" +
      "        oeuvres --auteur \"Platon\" --a \"La République\"\n\n" +
      "  Les œuvres et les personnes, et de quoi les corriger. Une forme à trier se\n" +
      "  découvre fausse une fois l'index rendu — c'est là qu'on la reprend.\n\n" +
      "  --liste                  les œuvres, leurs auteurs, leurs formes à trier\n" +
      "  --renommer TITRE|NOM     l'œuvre ou la personne à reprendre\n" +
      "  --en TITRE               son nouveau titre ou nom (facultatif avec --tri)\n" +
      "  --tri FORME              la forme sous laquelle on RANGE. Une forme délibérée\n" +
      "                           SURVIT à un renommage : elle ne s'écrase qu'ici.\n" +
      "  --auteur NOM --a TITRE   attache cet auteur à cette œuvre\n" +
      "  --auteur NOM --a TITRE --retirer   l'en détache ; la personne survit\n" +
      "  --auteur-tri FORME       la forme sous laquelle on range l'auteur\n" +
      "  --base FICHIER           défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(baseDemandee(arg("base")));
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };

  const repris = arg("renommer");
  const auteur = arg("auteur");

  // ─── Une option que le MODE ne lit pas est refusée ──────────────────────────
  //
  // Le nom seul ne suffit pas : `--tri` existe, mais il ne vaut que pour `--renommer`.
  // Donné avec `--auteur`, il était accepté et IGNORÉ — c'est le défaut corrigé le
  // matin même dans `citer`, reparu l'après-midi dans une commande écrite après. Une
  // liste de noms connus ne protège que de la faute de frappe, pas du malentendu.
  const MODES: Array<[string, string[]]> = [
    ["--auteur", ["a", "auteur-tri", "retirer"]],
    ["--renommer", ["en", "tri"]],
    ["--liste", []],
  ];
  const mode = auteur ? "--auteur" : repris ? "--renommer" : "--liste";
  const propres = new Set(MODES.flatMap(([, o]) => o));
  const permises = new Set(MODES.find(([m]) => m === mode)![1]);
  const hors = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => propres.has(n) && !permises.has(n));
  if (hors.length) {
    console.error(
      `${hors.map((n) => `--${n}`).join(", ")} ne vaut pas avec ${mode} : ` +
      "l'option serait ignorée sans un mot.\n" +
      `Avec ${mode} : ${[...permises].map((n) => `--${n}`).join(" ") || "aucune autre"}.` +
      (mode === "--auteur" && hors.includes("tri")
        ? "\n  Pour la forme à trier d'un auteur, c'est --auteur-tri." : ""));
    process.exit(2);
  }

  if (auteur) {
    const titre = arg("a");
    if (!titre) { console.error("--auteur veut --a \"titre de l'œuvre\"."); fin(2); }
    const o = oeuvreDeLibelle(db, titre!);
    if (!o) { console.error(`Aucune œuvre « ${titre} ».\n  Les lister : npm run oeuvres -- --liste`); fin(1); }
    if (drapeau(args, "retirer")) {
      const p = personneDeLibelle(db, auteur);
      if (!p) { console.error(`Aucune personne « ${auteur} ».`); fin(1); }
      const retire = detacherAuteur(db, o!.id, p!.id);
      console.log(retire
        ? `« ${p!.nom} » n'est plus auteur de « ${o!.titre} ». La personne existe toujours.`
        : `« ${p!.nom} » n'était pas auteur de « ${o!.titre} » : rien à faire.`);
      fin();
    }
    auteurDeNom(db, o!.id, auteur, arg("auteur-tri"));
    const relu = oeuvreDeLibelle(db, o!.id)!;
    console.log(`« ${relu.titre} » : ${relu.auteurs.join(", ")}`);
    const p = personneDeLibelle(db, auteur)!;
    if (p.tri === p.nom && /\s/.test(p.nom) && !p.nom.includes(","))
      console.log(`\n« ${p.nom} » se rangera sous « ${p.nom[0]!.toUpperCase()} ».` +
                  '\n  Pour le ranger sur son nom de famille : --auteur-tri "Nom, Prénom"');
    fin();
  }

  if (repris) {
    const en = arg("en"), tri = arg("tri");
    if (!en && !tri) { console.error("--renommer veut --en \"nouveau nom\" ou --tri \"forme\"."); fin(2); }
    const o = oeuvreDeLibelle(db, repris);
    const p = o ? null : personneDeLibelle(db, repris);
    if (!o && !p) {
      console.error(`Ni œuvre ni personne « ${repris} ».\n  Les lister : npm run oeuvres -- --liste`);
      fin(1);
    }
    try {
      if (o) {
        const r = renommerOeuvre(db, o.id, en ?? o.titre, tri);
        console.log(`« ${o.titre} » → « ${r.titre} », rangée sous « ${r.tri} ».`);
        if (r.tri === r.titre) {
          const plainte = avertirArticle(r.titre, "--tri");
          if (plainte) console.log(`\n${plainte}`);
        }
      } else {
        const r = renommerPersonne(db, p!.id, en ?? p!.nom, tri);
        console.log(`« ${p!.nom} » → « ${r.nom} », rangé sous « ${r.tri} ».`);
      }
    } catch (e) {
      if (!(e instanceof Refusable)) throw e;
      console.error((e as Error).message);
      fin(1);
    }
    console.log("Les passages pointent un identifiant : aucun n'a bougé.");
    fin();
  }

  const liste = oeuvres(db);
  // Les personnes détachées D'ABORD lues, et affichées même quand il n'y a aucune
  // œuvre. Le raccourci « aucune œuvre, on sort » les rendait invisibles : une personne
  // dont on vient de retirer la seule œuvre existait en base et aucune commande ne la
  // montrait. C'est exactement la survie nominale que `passages --detaches` a corrigée
  // ce jour-là — reparue dans la commande écrite pour la corriger.
  const sans = personnes(db).filter((p) => !liste.some((o) => o.auteurs.includes(p.nom)));
  const orphelines = () => {
    if (sans.length)
      console.log(`${liste.length ? "\n" : ""}Personnes sans œuvre : ` +
                  `${sans.map((p) => p.nom).join(", ")}`);
  };

  if (liste.length === 0) {
    console.log("Aucune œuvre. Il en naît une avec une citation :" +
                '\n  npm run citer -- --sans-source --oeuvre "La République" --texte "…"');
    orphelines();
    fin();
  }
  for (const o of liste) {
    const tri = o.tri === o.titre ? "" : `  [rangée sous « ${o.tri} »]`;
    console.log(`${o.titre}${tri}`);
    console.log(`  ${o.auteurs.length ? o.auteurs.join(", ") : "— sans auteur"}`);
  }
  orphelines();
  fin();
}

/** L'adresse telle qu'on l'écrit : « Rép. 514 a », l'abréviation de l'œuvre devant le lieu.
 *
 *  Le libellé d'un locus se tape librement — « 514 a », ou déjà « Rép. 514a ». L'abréviation
 *  ne s'ajoute donc que si le libellé ne la porte pas déjà, comparés pliés (casse et
 *  accents) : « Rep. 514a » ne devient pas « Rép. Rep. 514a ». Rien n'est écrit : c'est
 *  une forme d'affichage, et le libellé enregistré reste ce qu'on a tapé. */
export function abreger(libelle: string | null, abreviation: string | null): string | null {
  if (!libelle) return libelle;
  const abr = abreviation?.trim();
  if (!abr) return libelle;
  return plier(libelle).startsWith(plier(abr)) ? libelle : `${abr} ${libelle}`;
}

/** L'abréviation de l'œuvre d'un passage, en sous-requête : `passage` est l'expression SQL
 *  qui désigne son identifiant. */
export const sqlAbreviation = (passage: string): string =>
  `(SELECT w.abbreviation FROM passage p_ab JOIN work w ON w.id = p_ab.work_id WHERE p_ab.id = ${passage})`;

