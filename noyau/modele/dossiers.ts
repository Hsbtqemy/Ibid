// MOD — les dossiers.
//
// Le troisième contenant, et le seul qui manquait pour naviguer dans une base comme dans
// une bibliothèque plutôt que dans une liste. Trois rôles, que l'écran ne doit jamais
// confondre (`docs/2026-12-14-ecrans.md`, §2) :
//
//   la BASE      un fichier, qui contient tout ;
//   le DOSSIER   des PASSAGES — un corpus, emboîtable ;
//   le TRAVAIL   (`collection`) des USAGES, avec leur `claim`.
//
// Un dossier range le passage, jamais une version : l'original et sa traduction sont une
// seule citation (invariant 2). Un passage peut être dans plusieurs dossiers, et en
// sortir d'un ne le fait sortir d'aucun autre.
//
// Le compte d'un dossier inclut ses sous-dossiers par défaut — c'est ce qu'on veut en
// cliquant sur « Platon » quand on a rangé sous « Platon › République » — et l'autre
// réponse, ce qui est rangé ICI, s'obtient par `strict`. Exactement la règle du thésaurus
// (`concepts.ts`), et pour la même raison.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { trier } from "../typo/collation.ts";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";

export type Dossier = {
  id: string;
  label: string;
  /** La forme sur laquelle on trie, quand elle diffère du libellé. Voir `Concept`. */
  sortLabel: string;
  parent: string | null;
};

/** Un dossier tel que l'arbre le montre : à sa place, avec ses deux comptes. */
export type Noeud = Dossier & {
  /** 0 à la racine. L'arbre est rendu à plat, dans l'ordre où il se lit. */
  profondeur: number;
  /** Les libellés de la racine jusqu'à lui, inclus : le fil d'Ariane. */
  chemin: string[];
  /** Les citations rangées ICI. */
  citations: number;
  /** Les citations rangées ici OU plus bas, chacune une fois. C'est le compte que rend
   *  un clic avec « avec les sous-dossiers » coché — les deux doivent concorder. */
  avecSousDossiers: number;
};

export class Introuvable extends Refusable {}
export class DejaPris extends Refusable {}
export class CycleRefuse extends Refusable {}
export class DossierPorteur extends Refusable {}

/** Ce qui sépare les étages d'un chemin, à l'écran comme au terminal : « Platon ›
 *  République ». `>` se lit aussi, parce que `›` ne se tape pas. */
export const SEPARATEUR = " › ";
const COUPURE = /\s*[›>]\s*/;

const lire = (db: DatabaseSync, id: string): Dossier | null => {
  const l = db.prepare("SELECT id, label, sort_label, parent_id FROM folder WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return l
    ? { id: String(l.id), label: String(l.label), sortLabel: String(l.sort_label),
        parent: l.parent_id === null || l.parent_id === undefined ? null : String(l.parent_id) }
    : null;
};

export function dossier(db: DatabaseSync, id: string): Dossier {
  const d = lire(db, id);
  if (!d) throw new Introuvable(`aucun dossier ${id}`);
  return d;
}

/** Le dossier qui porte ce libellé SOUS ce parent, ou rien.
 *
 *  Le libellé n'est unique qu'entre frères : « Livre VII » sous « République » et sous
 *  « Lois » sont deux dossiers, et c'est l'usage ordinaire d'un corpus. */
export function enfantNomme(db: DatabaseSync, parent: string | null, label: string): Dossier | null {
  const l = (parent === null
    ? db.prepare("SELECT id FROM folder WHERE parent_id IS NULL AND label = ?").get(label.trim())
    : db.prepare("SELECT id FROM folder WHERE parent_id = ? AND label = ?").get(parent, label.trim())) as
    { id?: string } | undefined;
  return l?.id ? dossier(db, String(l.id)) : null;
}

const vide = (label: string) => {
  const propre = label.trim();
  if (!propre) throw new DejaPris("un dossier sans libellé n'en est pas un");
  return propre;
};

/** Crée un dossier, ou rend celui qui porte déjà ce libellé sous ce parent.
 *
 *  Idempotent, comme un tag ou un travail : ranger dans « Livre VII » ne doit pas
 *  échouer parce qu'on l'a déjà créé. Et la MÊME règle pour la forme à trier : donnée,
 *  elle s'applique, même sur une ligne déjà là — on ne découvre un tri faux qu'une fois
 *  l'arbre affiché. */
export function creer(
  db: DatabaseSync, label: string, o: { parent?: string | null; sortLabel?: string } = {},
): Dossier {
  const propre = vide(label);
  const parent = o.parent ?? null;
  if (parent) dossier(db, parent);
  const deja = enfantNomme(db, parent, propre);
  if (deja) {
    const tri = o.sortLabel?.trim();
    if (!tri || tri === deja.sortLabel) return deja;
    db.prepare("UPDATE folder SET sort_label = ? WHERE id = ?").run(tri, deja.id);
    return dossier(db, deja.id);
  }
  const id = ulid();
  db.prepare("INSERT INTO folder (id, parent_id, label, sort_label) VALUES (?, ?, ?, ?)")
    .run(id, parent, propre, (o.sortLabel ?? propre).trim() || propre);
  return dossier(db, id);
}

/** Renomme, sans toucher à ce qu'il contient : l'appartenance pointe l'identifiant.
 *
 *  La forme à trier délibérée survit au renommage ; celle qui suivait le libellé continue
 *  de le suivre — la règle de `concepts.renommer`, et pour la même raison. */
export function renommer(db: DatabaseSync, id: string, label: string, sortLabel?: string): Dossier {
  const propre = vide(label);
  const avant = dossier(db, id);
  const autre = enfantNomme(db, avant.parent, propre);
  if (autre && autre.id !== id)
    throw new DejaPris(`« ${propre} » est déjà un dossier à cet endroit`);
  const deliberee = avant.sortLabel !== avant.label;
  const tri = (sortLabel ?? (deliberee ? avant.sortLabel : propre)).trim() || propre;
  db.prepare("UPDATE folder SET label = ?, sort_label = ? WHERE id = ?").run(propre, tri, id);
  return dossier(db, id);
}

/** Le dossier et tous ceux qui pendent de lui, à toute profondeur. */
export function descendants(db: DatabaseSync, id: string): string[] {
  return db.prepare(`
    WITH RECURSIVE sous(id) AS (
      SELECT id FROM folder WHERE id = ?
      UNION
      SELECT f.id FROM folder f JOIN sous s ON f.parent_id = s.id
    )
    SELECT id FROM sous`)
    .all(id).map((l) => String((l as { id: unknown }).id));
}

/** Les ancêtres, du parent immédiat à la racine — dans cet ordre, tenu par `ORDER BY`. */
export function ancetres(db: DatabaseSync, id: string): string[] {
  return db.prepare(`
    WITH RECURSIVE remontee(id, profondeur) AS (
      SELECT parent_id, 1 FROM folder WHERE id = ?
      UNION
      SELECT f.parent_id, r.profondeur + 1 FROM folder f JOIN remontee r ON f.id = r.id
    )
    SELECT id FROM remontee WHERE id IS NOT NULL ORDER BY profondeur`)
    .all(id).map((l) => String((l as { id: unknown }).id));
}

/** Les libellés de la racine jusqu'au dossier, inclus. */
export function chemin(db: DatabaseSync, id: string): string[] {
  return [...ancetres(db, id)].reverse().concat(id).map((x) => dossier(db, x).label);
}

/** Déplace un dossier sous un autre, ou à la racine (`null`). Ce qu'il contient le suit,
 *  sous-dossiers compris : rien ne pointe un chemin, tout pointe un identifiant.
 *
 *  Le cycle long ne se voit d'aucune contrainte de table — elle ne regarde qu'une ligne —,
 *  il se refuse donc ici. Et un frère du même nom à l'arrivée se refuse en phrase, plutôt
 *  qu'en erreur de contrainte. */
export function deplacer(db: DatabaseSync, id: string, parent: string | null): Dossier {
  const d = dossier(db, id);
  if (parent) {
    dossier(db, parent);
    if (parent === id) throw new CycleRefuse("un dossier ne peut pas être son propre parent");
    if (descendants(db, id).includes(parent))
      throw new CycleRefuse(
        `« ${dossier(db, parent).label} » est rangé dans « ${d.label} » : l'y mettre fermerait une boucle`);
  }
  const autre = enfantNomme(db, parent, d.label);
  if (autre && autre.id !== id)
    throw new DejaPris(
      `il y a déjà un dossier « ${d.label} » ${parent ? `dans « ${dossier(db, parent).label} »` : "à la racine"}`);
  db.prepare("UPDATE folder SET parent_id = ? WHERE id = ?").run(parent, id);
  return dossier(db, id);
}

export type Suppression = {
  dossier: string;
  label: string;
  /** Les citations rangées ICI, dont l'appartenance partirait. Aucune citation ne part. */
  citations: number;
  /** Les dossiers qui pendent de lui. Non nul, la suppression est refusée. */
  sousDossiers: number;
  ecrit: boolean;
};

/** Supprime un dossier. Ses citations restent ; seule leur appartenance part.
 *
 *  Annoncer d'abord, n'écrire que sur demande, comme `retirerUsage` : sans `ecrire`,
 *  rien n'est touché, et l'annonce dit ce qui partirait. Un dossier qui en porte d'autres
 *  est refusé à l'écriture — le schéma le refuserait aussi (RESTRICT), mais en erreur de
 *  contrainte —, et l'annonce le dit avant qu'on essaie. */
export function supprimer(db: DatabaseSync, id: string, o: { ecrire?: boolean } = {}): Suppression {
  const d = dossier(db, id);
  const un = (sql: string) => Number((db.prepare(sql).get(id) as { n: number }).n);
  const s: Suppression = {
    dossier: id, label: d.label,
    citations: un("SELECT count(*) AS n FROM folder_passage WHERE folder_id = ?"),
    sousDossiers: un("SELECT count(*) AS n FROM folder WHERE parent_id = ?"),
    ecrit: false,
  };
  if (!o.ecrire) return s;
  if (s.sousDossiers > 0)
    throw new DossierPorteur(
      `${s.sousDossiers} dossier(s) sont rangés dans « ${d.label} » : les déplacer ou les supprimer d'abord`);
  db.prepare("DELETE FROM folder WHERE id = ?").run(id);
  return { ...s, ecrit: true };
}

const passageExiste = (db: DatabaseSync, passage: string) => {
  if (!db.prepare("SELECT 1 FROM passage WHERE id = ?").get(passage))
    throw new Introuvable(`aucun passage ${passage}`);
};

/** Range un passage dans un dossier. Idempotent ; rend vrai si l'appartenance est neuve. */
export function ranger(db: DatabaseSync, passage: string, dossierId: string): boolean {
  dossier(db, dossierId);
  passageExiste(db, passage);
  const r = db.prepare(
    "INSERT INTO folder_passage (folder_id, passage_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
    .run(dossierId, passage);
  return Number(r.changes) > 0;
}

/** Range plusieurs passages d'un coup, tout ou rien : un passage inconnu au milieu de la
 *  liste ne laisse pas la moitié rangée. Rend le nombre d'appartenances neuves. */
export function rangerTous(db: DatabaseSync, passages: readonly string[], dossierId: string): number {
  const t = commencer(db);
  try {
    let neufs = 0;
    for (const p of passages) if (ranger(db, p, dossierId)) neufs++;
    t.valider();
    return neufs;
  } catch (e) {
    t.annuler();
    throw e;
  }
}

/** Sort un passage d'un dossier — de celui-là seulement. Rend vrai s'il y était. */
export function sortir(db: DatabaseSync, passage: string, dossierId: string): boolean {
  dossier(db, dossierId);
  const r = db.prepare("DELETE FROM folder_passage WHERE folder_id = ? AND passage_id = ?")
    .run(dossierId, passage);
  return Number(r.changes) > 0;
}

/** Une citation, pour ce module, est un passage qui a encore un texte : c'est l'unité que
 *  `chercher` compte, et un compte qui n'est pas celui de la liste qu'il ouvre fait douter
 *  de la liste. */
const A_UN_TEXTE = (col: string) =>
  `EXISTS (SELECT 1 FROM text_version v WHERE v.passage_id = ${col})`;

/** Les passages d'un dossier — et, par défaut, de ses sous-dossiers, chacun une fois. */
export function passages(db: DatabaseSync, dossierId: string, o: { strict?: boolean } = {}): string[] {
  dossier(db, dossierId);
  const ids = o.strict ? [dossierId] : descendants(db, dossierId);
  return db.prepare(`
    SELECT DISTINCT passage_id FROM folder_passage
     WHERE folder_id IN (${ids.map(() => "?").join(", ")}) AND ${A_UN_TEXTE("passage_id")}
     ORDER BY passage_id`)
    .all(...ids as never[]).map((l) => String((l as { passage_id: unknown }).passage_id));
}

/** Les dossiers d'un passage, chacun avec son chemin, dans l'ordre de l'arbre. */
export function dossiersDe(db: DatabaseSync, passage: string, langue = "fr"): Noeud[] {
  const ici = new Set(db.prepare("SELECT folder_id FROM folder_passage WHERE passage_id = ?")
    .all(passage).map((l) => String((l as { folder_id: unknown }).folder_id)));
  return arbre(db, langue).filter((n) => ici.has(n.id));
}

/** Toute la base, en citations — la même unité que les comptes de l'arbre. */
export function total(db: DatabaseSync): number {
  return Number((db.prepare(
    "SELECT count(DISTINCT passage_id) AS n FROM text_version").get() as { n: number }).n);
}

/** Les citations rangées dans AUCUN dossier : « Non classées ». */
export function nonClasses(db: DatabaseSync): number {
  return Number((db.prepare(`
    SELECT count(DISTINCT v.passage_id) AS n FROM text_version v
     WHERE NOT EXISTS (SELECT 1 FROM folder_passage fp WHERE fp.passage_id = v.passage_id)`)
    .get() as { n: number }).n);
}

/** L'arbre entier, à plat, dans l'ordre où il se lit : chaque dossier suivi de ses
 *  enfants, les frères dans l'ordre alphabétique d'une langue.
 *
 *  Les comptes en DEUX requêtes pour tout l'arbre, et non deux par dossier : l'écran le
 *  demande à chaque ouverture, et un corpus de thèse a vite cent dossiers. */
export function arbre(db: DatabaseSync, langue = "fr"): Noeud[] {
  const tous = db.prepare("SELECT id FROM folder").all()
    .map((l) => dossier(db, String((l as { id: unknown }).id)));
  const comptes = (sql: string) => new Map(db.prepare(sql).all().map((l) => {
    const r = l as { id: unknown; n: unknown };
    return [String(r.id), Number(r.n)] as const;
  }));
  const ici = comptes(`
    SELECT folder_id AS id, count(*) AS n FROM folder_passage
     WHERE ${A_UN_TEXTE("passage_id")} GROUP BY folder_id`);
  const dessous = comptes(`
    WITH RECURSIVE sous(racine, id) AS (
      SELECT id, id FROM folder
      UNION
      SELECT s.racine, f.id FROM folder f JOIN sous s ON f.parent_id = s.id
    )
    SELECT s.racine AS id, count(DISTINCT fp.passage_id) AS n
      FROM sous s JOIN folder_passage fp ON fp.folder_id = s.id
     WHERE ${A_UN_TEXTE("fp.passage_id")}
     GROUP BY s.racine`);

  const enfants = new Map<string | null, Dossier[]>();
  for (const d of tous) enfants.set(d.parent, [...(enfants.get(d.parent) ?? []), d]);
  const rendu: Noeud[] = [];
  const descendre = (parent: string | null, profondeur: number, avant: string[]) => {
    for (const d of trier(enfants.get(parent) ?? [], langue, (x) => x.sortLabel)) {
      const chemin = [...avant, d.label];
      rendu.push({ ...d, profondeur, chemin,
                   citations: ici.get(d.id) ?? 0, avecSousDossiers: dessous.get(d.id) ?? 0 });
      descendre(d.id, profondeur + 1, chemin);
    }
  };
  descendre(null, 0, []);
  return rendu;
}

/** Le dossier que cette désignation vise, sans ambiguïté.
 *
 *  Dans l'ordre : l'identifiant, le CHEMIN entier (« Platon › République »), le libellé
 *  exact s'il n'est porté qu'une fois, puis un fragment s'il ne désigne qu'un dossier.
 *  Deux candidats refusent en se nommant par leur chemin — ranger dans le mauvais
 *  « Livre VII », c'est ranger dans la mauvaise œuvre. */
export function designerDossier(db: DatabaseSync, designation: string): Dossier {
  const propre = designation.trim();
  if (!propre) throw new Introuvable("aucun dossier n'est désigné : la désignation est vide.");
  const parId = lire(db, propre);
  if (parId) return parId;

  const noeuds = arbre(db);
  const joint = (n: Noeud) => n.chemin.join(SEPARATEUR);
  const etages = propre.split(COUPURE).filter(Boolean);
  // Le chemin peut ne donner que sa FIN — « République › Livre VII » sans « Platon » :
  // c'est la façon ordinaire de lever l'ambiguïté entre deux « Livre VII ».
  const finissePar = (n: Noeud) => n.chemin.length >= etages.length &&
    etages.every((l, i) => n.chemin[n.chemin.length - etages.length + i] === l);
  if (etages.length > 1) {
    const parChemin = noeuds.filter(finissePar);
    const entier = parChemin.filter((n) => n.chemin.length === etages.length);
    if (entier.length === 1) return entier[0]!;
    if (parChemin.length === 1) return parChemin[0]!;
  }

  const refuser = (vus: Noeud[]): never => {
    throw new Introuvable(
      `« ${propre} » désigne ${vus.length} dossiers :\n` +
      vus.map((n) => `  ${joint(n)}`).join("\n") +
      `\nDonner le chemin entier, par exemple « ${joint(vus[0]!)} ».`);
  };
  const exacts = noeuds.filter((n) => n.label === propre);
  if (exacts.length === 1) return exacts[0]!;
  if (exacts.length > 1) refuser(exacts);

  const cherche = propre.toLocaleLowerCase();
  // Le fragment se cherche dans le LIBELLÉ, pas dans le chemin : « plat » désigne
  // « Platon », et non chacun des dossiers qui pendent de lui.
  const vus = noeuds.filter((n) => n.label.toLocaleLowerCase().includes(cherche));
  if (vus.length === 1) return vus[0]!;
  if (!vus.length) throw new Introuvable(
    `aucun dossier ne répond à « ${propre} ».\n` +
    "  Les lister : npm run dossiers -- --liste\n" +
    '  En créer un : npm run dossiers -- --creer "Platon"');
  return refuser(vus);
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// « Tout dans le noyau s'exerce en ligne de commande » : sans ça, les dossiers
// n'existeraient que pour l'écran et pour les tests.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { designer, expliquer } = await import("./designer.ts");
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } =
    await import("./entree.ts");

  const args = process.argv.slice(2);
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "citations", "creer", "dans", "deplacer", "ecrire",
    "en", "langue", "liste", "racine", "ranger", "renommer", "sortir", "sous", "strict", "supprimer",
    "tri", "trouve", "version"],
    "le geste aurait visé un autre dossier, ou une autre citation.");
  const arg = lecteur(args);
  const base = baseDemandee(arg("base"));

  if (drapeau(args, "help") || drapeau(args, "aide")) {
    console.error(
      "usage : dossiers --liste\n" +
      "        dossiers --creer \"République\" [--sous \"Platon\"] [--tri \"…\"]\n" +
      "        dossiers --ranger \"Platon › République\" --trouve \"mots de la citation\"\n\n" +
      "  Un dossier range des CITATIONS — pas des usages, qui sont aux chantiers. Une\n" +
      "  citation peut être dans plusieurs dossiers ; les dossiers s'emboîtent.\n" +
      "  Un dossier se désigne par son chemin (« Platon › République », ou avec >),\n" +
      "  par son libellé s'il est seul à le porter, ou par un fragment sans ambiguïté.\n\n" +
      "  --creer LIBELLÉ         le crée (ou rend celui qui existe déjà à cet endroit)\n" +
      "  --sous DOSSIER          sous quel dossier (avec --creer, --deplacer)\n" +
      "  --racine                à la racine (avec --deplacer)\n" +
      "  --tri LIBELLÉ           la forme sous laquelle on le RANGE, si elle diffère\n" +
      "  --ranger DOSSIER        y range la citation désignée\n" +
      "  --sortir DOSSIER        l'en sort, de celui-là seulement\n" +
      "  --trouve \"mots\"         la citation visée\n" +
      "  --version IDENTIFIANT   la même, désignée sans ambiguïté\n" +
      "  --renommer DOSSIER --en LIBELLÉ\n" +
      "  --deplacer DOSSIER (--sous DOSSIER | --racine)\n" +
      "  --citations DOSSIER     ce qu'il contient, sous-dossiers compris (--strict : ici seulement)\n" +
      "  --supprimer DOSSIER     annonce ce qui partirait ; --ecrire pour le faire.\n" +
      "                          Aucune citation ne disparaît.\n" +
      "  --base FICHIER          défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(base);
  migrer(db);
  const fin = (code = 0): never => { db.close(); process.exit(code); };
  const refus = (e: unknown): never => {
    if (e instanceof Refusable) { console.error(e.message); return fin(1); }
    throw e;
  };
  const designe = (d: string) => { try { return designerDossier(db, d); } catch (e) { return refus(e); } };
  const nom = (id: string) => chemin(db, id).join(SEPARATEUR);

  try {
    if (arg("creer") !== undefined) {
      const sous = arg("sous");
      const d = creer(db, arg("creer")!, { parent: sous ? designe(sous).id : null, sortLabel: arg("tri") });
      console.log(`« ${nom(d.id)} » existe.`);
      if (d.sortLabel !== d.label) console.log(`Rangé sous « ${d.sortLabel} ».`);
      fin();
    }

    if (arg("ranger") !== undefined || arg("sortir") !== undefined) {
      const sortant = arg("sortir") !== undefined;
      const d = designe((sortant ? arg("sortir") : arg("ranger"))!);
      const c = (() => {
        try { return designer(db, { trouve: arg("trouve"), version: arg("version") }, (m) => console.error(`${m}\n`)); }
        catch (e) { console.error(expliquer(e)); return fin(1); }
      })();
      const extrait = `${c.texte.slice(0, 60)}${c.texte.length > 60 ? "…" : ""}`;
      if (sortant) {
        const y_etait = sortir(db, c.passage, d.id);
        console.log(y_etait ? `Sortie de « ${nom(d.id)} » : ${extrait}`
                            : `Elle n'était pas dans « ${nom(d.id)} » : rien n'a bougé.`);
      } else {
        const neuf = ranger(db, c.passage, d.id);
        console.log(neuf ? `Rangée dans « ${nom(d.id)} » : ${extrait}`
                         : `Elle était déjà dans « ${nom(d.id)} ».`);
      }
      const ou = dossiersDe(db, c.passage).map((n) => n.chemin.join(SEPARATEUR));
      console.log(ou.length ? `Cette citation est dans : ${ou.join(" · ")}` : "Elle n'est plus dans aucun dossier.");
      fin();
    }

    if (arg("renommer") !== undefined) {
      const en = arg("en");
      if (!en) { console.error("--renommer veut --en \"nouveau libellé\"."); fin(2); }
      const d = designe(arg("renommer")!);
      const apres = renommer(db, d.id, en!, arg("tri"));
      console.log(`« ${d.label} » s'appelle « ${apres.label} ». Ce qu'il contient n'a pas bougé.`);
      fin();
    }

    if (arg("deplacer") !== undefined) {
      const sous = arg("sous");
      if (!sous && !drapeau(args, "racine")) {
        console.error("--deplacer veut --sous \"dossier\" ou --racine."); fin(2);
      }
      const d = designe(arg("deplacer")!);
      const apres = deplacer(db, d.id, sous ? designe(sous).id : null);
      console.log(`Déplacé : « ${nom(apres.id)} ». Ce qu'il contient l'a suivi.`);
      fin();
    }

    if (arg("supprimer") !== undefined) {
      const d = designe(arg("supprimer")!);
      const s = supprimer(db, d.id, { ecrire: drapeau(args, "ecrire") });
      if (!s.ecrit) {
        console.log(`« ${nom(d.id)} » contient ${s.citations} citation(s), rangée(s) ici.`);
        if (s.sousDossiers)
          console.log(`${s.sousDossiers} dossier(s) y sont rangés : il faudra les déplacer d'abord.`);
        console.log("Le supprimer retire ces appartenances, et aucune citation.");
        console.log("\nRien n'a été supprimé. Relancer avec --ecrire.");
      } else {
        console.log(`« ${s.label} » supprimé. ${s.citations} appartenance(s) retirée(s), aucune citation.`);
      }
      fin();
    }

    if (arg("citations") !== undefined) {
      const d = designe(arg("citations")!);
      const strict = drapeau(args, "strict");
      const ids = passages(db, d.id, { strict });
      const ici = strict ? ids.length : passages(db, d.id, { strict: true }).length;
      console.log(strict
        ? `« ${nom(d.id)} » : ${ids.length} citation(s) rangée(s) ici.`
        : `« ${nom(d.id)} » : ${ids.length} citation(s), sous-dossiers compris, dont ${ici} rangée(s) ici.`);
      const texte = db.prepare(
        "SELECT text_raw FROM text_version WHERE passage_id = ? ORDER BY is_base DESC, id LIMIT 1");
      for (const p of ids) {
        const t = (texte.get(p) as { text_raw?: string } | undefined)?.text_raw ?? "—";
        console.log(`  ${p}  ${t.slice(0, 60)}`);
      }
      fin();
    }

    // Par défaut, et avec --liste : l'arbre.
    const noeuds = arbre(db, arg("langue") || "fr");
    console.log(`Toute la base : ${total(db)} citation(s) · non classées : ${nonClasses(db)}`);
    if (!noeuds.length) {
      console.log('\nAucun dossier. En créer un : npm run dossiers -- --creer "Platon"');
      fin();
    }
    console.log("");
    for (const n of noeuds) {
      const dessous = n.avecSousDossiers !== n.citations ? `, ${n.avecSousDossiers} avec les sous-dossiers` : "";
      console.log(`${"  ".repeat(n.profondeur + 1)}${n.label}  (${n.citations}${dessous})`);
    }
    fin();
  } catch (e) {
    refus(e);
  }
}
