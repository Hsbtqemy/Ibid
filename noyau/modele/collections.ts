// MOD-2 — les collections, et l'acte de citer.
//
// Une collection contient des USAGES, pas des citations. C'est tout le chantier : « la
// même citation portée par deux collections y porte deux `claim` distincts », donc ce
// qui appartient à un chapitre est l'acte de citer — avec ce qu'il sert à établir — et
// non le texte cité, qui n'appartient à personne.
//
// Le passage n'est jamais dupliqué. Deux usages le visent, chacun avec son `claim`.
//
// Pour le chercheur, un usage est son appareil critique vivant : il interroge sa base
// par les idées, pas par les auteurs. Pour l'étudiant, c'est le recto de la carte de
// révision. Un seul objet, deux produits — et c'est pourquoi il est ici et non dans un
// chantier d'interface.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { trier, avertirEtiquette } from "../typo/collation.ts";
import { base } from "../typo/langue.ts";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";

export type Collection = { id: string; label: string; sortLabel: string; note: string | null };

export type Usage = {
  id: string;
  passage: string;
  collection: string | null;
  claim: string | null;
  contexte: string | null;
  /** Les versions effectivement rendues, dans l'ordre. Vide : on retombe sur le texte
   *  de base du passage. */
  versions: string[];
  /** Quand on l'a écarté du travail, ou null s'il est en jeu (migration 031). */
  ecarteLe: string | null;
  /** Quand on l'a copié pour le coller dans le document, la dernière fois (migration 033). */
  copieeLe: string | null;
};

export class Introuvable extends Refusable {}
export class DejaPris extends Refusable {}
export class HorsDuPassage extends Refusable {}

// ─── collections ──────────────────────────────────────────────────────────────

export function collection(db: DatabaseSync, id: string): Collection {
  const l = db.prepare("SELECT id, label, sort_label, note FROM collection WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!l) throw new Introuvable(`aucune collection ${id}`);
  return { id: String(l.id), label: String(l.label), sortLabel: String(l.sort_label),
           note: l.note === null || l.note === undefined ? null : String(l.note) };
}

/** La collection qui porte ce libellé, ou rien. Le libellé est ce que l'humain tape ;
 *  l'identifiant est ce que la base retient. */
export function parLibelle(db: DatabaseSync, label: string): Collection | null {
  const l = db.prepare("SELECT id FROM collection WHERE label = ?").get(label.trim()) as
    { id?: string } | undefined;
  return l?.id ? collection(db, String(l.id)) : null;
}

/** La collection que cette désignation vise, sans ambiguïté.
 *
 *  QUATRE PORTES, TROIS COMPORTEMENTS, mesurés le 23 septembre : `chercher --dans` ne
 *  prenait que le libellé, `reviser --creer --collection` que l'identifiant — un ULID,
 *  qu'on ne tape pas —, `rendre` et `passages` les deux, par un idiome recopié à
 *  l'identique dans les deux fichiers. Aucune ne prenait un fragment.
 *
 *  Le libellé EXACT l'emporte sur le fragment, comme pour les éditions : une collection
 *  nommée « chapitre » ne devient pas indésignable parce qu'il existe un « chapitre II ».
 *  Et un fragment qui en désigne deux REFUSE en les nommant, plutôt que d'en choisir une —
 *  se tromper de travail, c'est écrire dans le mauvais chapitre. */
export function designerCollection(db: DatabaseSync, designation: string): Collection {
  const propre = designation.trim();
  // UNE DÉSIGNATION VIDE NE DÉSIGNE RIEN. `includes("")` est vrai de tout libellé : une
  // chaîne vide choisissait donc la seule collection de la base, ou refusait comme « ambiguë »
  // s'il y en avait deux. Mesuré le 23 septembre — `--edition=` a attaché une édition à
  // une version dont l'auteur venait de dire qu'elle n'en avait pas.
  if (!propre) throw new Introuvable(
    "aucune collection n'est désignée : la désignation est vide.");
  const exact = parLibelle(db, propre);
  if (exact) return exact;
  try { return collection(db, propre); } catch (e) { if (!(e instanceof Introuvable)) throw e; }
  const cherche = propre.toLocaleLowerCase();
  const vues = collections(db).filter((c) => c.label.toLocaleLowerCase().includes(cherche));
  if (vues.length === 1) return vues[0]!;
  if (!vues.length) throw new Introuvable(
    `aucune collection ne répond à « ${propre} ».\n` +
    "  Les lister : npm run ranger -- --liste\n" +
    '  En créer une : npm run ranger -- --dans "chapitre II" --trouve "…"');
  throw new Introuvable(
    `« ${propre} » désigne ${vues.length} collections :\n` +
    vues.map((c) => `  ${c.label}`).join("\n") +
    "\nEn donner le libellé entier.");
}

/** Crée une collection, ou rend celle qui porte déjà ce libellé. */
export function creerCollection(
  db: DatabaseSync, label: string, o: { note?: string; sortLabel?: string } = {},
): Collection {
  const propre = label.trim();
  if (!propre) throw new DejaPris("une collection sans libellé n'en est pas une");
  const deja = parLibelle(db, propre);
  if (deja) {
    // La MÊME règle que pour un concept et pour une œuvre : une forme à trier donnée
    // s'applique, même sur une ligne déjà là. Les trois posaient la même question et y
    // répondaient de deux façons — deux la jetaient en silence, `oeuvreDeTitre`
    // l'appliquait. Un seul de ces comportements laisse corriger un tri qu'on ne
    // découvre faux qu'une fois l'index rendu.
    const tri = o.sortLabel?.trim();
    if (!tri || tri === deja.sortLabel) return deja;
    db.prepare("UPDATE collection SET sort_label = ? WHERE id = ?").run(tri, deja.id);
    return collection(db, deja.id);
  }

  const id = ulid();
  db.prepare("INSERT INTO collection (id, label, sort_label, note) VALUES (?,?,?,?)")
    .run(id, propre, (o.sortLabel ?? propre).trim() || propre, o.note ?? null);
  return collection(db, id);
}

/** Renomme une collection. Le nom est unique : en prendre un déjà porté refuse, plutôt
 *  que de fondre deux travaux en un — ce serait mêler deux chapitres sans retour.
 *
 *  La forme à trier suit le nom quand elle n'était que lui ; une forme posée exprès
 *  (« chapitre 02 » pour trier « chapitre II ») reste, puisqu'on l'a choisie. */
export function renommerCollection(db: DatabaseSync, id: string, label: string): Collection {
  const avant = collection(db, id);
  const propre = label.trim();
  if (!propre) throw new DejaPris("un travail sans nom n'en est pas un.");
  if (propre === avant.label) return avant;
  const autre = parLibelle(db, propre);
  if (autre && autre.id !== id)
    throw new DejaPris(`« ${propre} » est déjà le nom d'un autre travail.`);
  const tri = avant.sortLabel === avant.label ? propre : avant.sortLabel;
  db.prepare("UPDATE collection SET label = ?, sort_label = ? WHERE id = ?").run(propre, tri, id);
  return collection(db, id);
}

/** Pose, change ou retire la note d'une collection. Vide, elle est retirée : une note
 *  faite d'espaces n'en est pas une. */
export function noterCollection(db: DatabaseSync, id: string, note: string | null): Collection {
  collection(db, id);
  const propre = note?.trim() || null;
  db.prepare("UPDATE collection SET note = ? WHERE id = ?").run(propre, id);
  return collection(db, id);
}

/** Les collections, dans l'ordre alphabétique d'une langue — trié après lecture, comme
 *  partout : SQLite ne sait pas collationner. */
export function collections(db: DatabaseSync, langue = "fr"): Collection[] {
  const lues = db.prepare("SELECT id FROM collection")
    .all().map((l) => collection(db, String((l as { id: unknown }).id)));
  return trier(lues, langue, (c) => c.sortLabel);
}

/** Supprime une collection. Ses usages survivent, détachés.
 *
 *  Un `claim` est du travail de chercheur : il survit au chapitre qui l'a fait naître.
 *  Ce qui contient ne détruit pas ce qu'il contenait — c'est le raisonnement de
 *  l'invariant 5, appliqué entre nos propres tables. */
export function supprimerCollection(db: DatabaseSync, id: string): number {
  collection(db, id);
  const detaches = Number((db.prepare(
    "SELECT count(*) AS n FROM passage_use WHERE collection_id = ?").get(id) as { n: number }).n);
  db.prepare("DELETE FROM collection WHERE id = ?").run(id);
  return detaches;
}

// ─── l'acte de citer ──────────────────────────────────────────────────────────

export function usage(db: DatabaseSync, id: string): Usage {
  const l = db.prepare(
    "SELECT id, passage_id, collection_id, claim, context, set_aside_at, copied_at FROM passage_use WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!l) throw new Introuvable(`aucun usage ${id}`);
  const versions = db.prepare(
    "SELECT version_id FROM passage_use_version WHERE use_id = ? ORDER BY rank")
    .all(id).map((v) => String((v as { version_id: unknown }).version_id));
  return {
    id: String(l.id), passage: String(l.passage_id),
    collection: l.collection_id === null || l.collection_id === undefined ? null : String(l.collection_id),
    claim: l.claim === null || l.claim === undefined ? null : String(l.claim),
    contexte: l.context === null || l.context === undefined ? null : String(l.context),
    versions,
    ecarteLe: l.set_aside_at === null || l.set_aside_at === undefined ? null : String(l.set_aside_at),
    copieeLe: l.copied_at === null || l.copied_at === undefined ? null : String(l.copied_at),
  };
}

/** Cite un passage : un acte, dans un travail, pour établir quelque chose.
 *
 *  Les versions rendues sont facultatives — sans elles on retombe sur le texte de base.
 *  Mais si elles sont données, elles doivent appartenir au passage cité : la base
 *  l'exige déjà par une clé composée, et on le dit ici plutôt que de laisser sortir une
 *  erreur de contrainte. */
export function citer(
  db: DatabaseSync,
  a: { passage: string; collection?: string | null; claim?: string; contexte?: string;
       versions?: readonly string[] },
): Usage {
  const p = db.prepare("SELECT id FROM passage WHERE id = ?").get(a.passage) as
    { id?: string } | undefined;
  if (!p?.id) throw new Introuvable(`aucun passage ${a.passage}`);
  if (a.collection) collection(db, a.collection);

  const vues = new Set<string>();
  for (const v of a.versions ?? []) {
    // Une clé composée l'interdit déjà, mais elle sortirait en erreur de contrainte au
    // COMMIT — donc loin du geste qui l'a causée, et illisible.
    if (vues.has(v))
      throw new DejaPris(`la version ${v} est rendue deux fois par le même usage`);
    vues.add(v);
    const l = db.prepare("SELECT passage_id FROM text_version WHERE id = ?").get(v) as
      { passage_id?: string } | undefined;
    if (!l?.passage_id) throw new Introuvable(`aucune version ${v}`);
    if (String(l.passage_id) !== a.passage)
      throw new HorsDuPassage(
        `la version ${v} n'appartient pas au passage cité : un usage ne rend que des ` +
        "versions du passage qu'il cite");
  }

  const id = ulid();
  const transaction = commencer(db);
  try {
    db.prepare(`INSERT INTO passage_use (id, passage_id, collection_id, claim, context)
                VALUES (?,?,?,?,?)`)
      .run(id, a.passage, a.collection ?? null, a.claim ?? null, a.contexte ?? null);
    const poser = db.prepare(
      "INSERT INTO passage_use_version (use_id, version_id, passage_id, rank) VALUES (?,?,?,?)");
    (a.versions ?? []).forEach((v, rang) => poser.run(id, v, a.passage, rang));
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return usage(db, id);
}

/** Les usages d'un passage, tous travaux confondus. */
export function usagesDe(db: DatabaseSync, passage: string): Usage[] {
  return db.prepare("SELECT id FROM passage_use WHERE passage_id = ? ORDER BY created_at, id")
    .all(passage).map((l) => usage(db, String((l as { id: unknown }).id)));
}

export type Retrait = {
  usage: string;
  /** Ce que l'usage servait à établir, et qui part avec lui. */
  claim: string | null;
  /** Le libellé du travail où il était rangé, s'il l'était encore. */
  collection: string | null;
  /** Les versions qu'il nommait : leur liste part, les versions restent. */
  versions: number;
  /** La carte de thème posée sur cet usage part avec lui ; son journal de réponses reste. */
  carte: boolean;
  ecrit: boolean;
};

/** Retire un usage : l'acte de citer, avec son `claim`. La citation, elle, ne bouge pas.
 *
 *  LE GESTE MANQUAIT, et deux refus y renvoyaient : « une citation employée dans un
 *  travail ne s'efface pas sous le travail qui l'emploie — retirer l'usage d'abord »,
 *  dit `supprimer`, et `oublier` dit la même chose. Or rien ne retirait un usage.
 *  Supprimer une collection les DÉTACHE, exprès, parce qu'un claim est du travail qui
 *  survit au chapitre ; et c'était la seule chose qui les touchait. Une citation citée
 *  une fois était donc ineffaçable, et le refus pointait vers une porte qui n'existait
 *  pas.
 *
 *  Comme `supprimer` : annoncer d'abord, n'écrire que sur demande. Rien ne bloque — un
 *  usage n'a pas de dépendant qu'on ne puisse perdre — mais ce qui part se dit : le
 *  claim, et la carte de thème que MEM-1 fait pendre de l'usage. Sans `ecrire`, rien
 *  n'est touché. */
export function retirerUsage(
  db: DatabaseSync, id: string, options: { ecrire?: boolean } = {},
): Retrait {
  const u = usage(db, id);
  const r: Retrait = {
    usage: id,
    claim: u.claim,
    collection: u.collection ? collection(db, u.collection).label : null,
    versions: u.versions.length,
    carte: Number((db.prepare("SELECT count(*) AS n FROM card_claim WHERE use_id = ?")
      .get(id) as { n: number }).n) > 0,
    ecrit: false,
  };
  if (!options.ecrire) return r;
  // La liste des versions et la carte partent d'elles-mêmes : elles pendent de l'usage
  // en CASCADE, et la carte suit sa liaison par déclencheur.
  db.prepare("DELETE FROM passage_use WHERE id = ?").run(id);
  r.ecrit = true;
  return r;
}

/** Ce qu'une collection contient : des usages, dans l'ordre du travail — celui qu'on a
 *  donné en les déplaçant, puis, pour ceux qu'on n'a jamais déplacés, l'ordre de
 *  création. Les écartés y sont, avec leur date : c'est à l'appelant de dire s'il les
 *  veut. */
export function contenu(db: DatabaseSync, collectionId: string): Usage[] {
  collection(db, collectionId);
  return db.prepare(`SELECT id FROM passage_use WHERE collection_id = ?
                      ORDER BY collection_rank IS NULL, collection_rank, created_at, id`)
    .all(collectionId).map((l) => usage(db, String((l as { id: unknown }).id)));
}

/** Écarte un usage de son travail, ou l'y reprend. Rien d'autre ne bouge : ni le passage,
 *  ni le `claim`, ni les versions. */
export function ecarterUsage(db: DatabaseSync, id: string, ecarter = true): Usage {
  usage(db, id);
  db.prepare(`UPDATE passage_use SET set_aside_at = ${ecarter ? "strftime('%Y-%m-%dT%H:%M:%fZ','now')" : "NULL"}
               WHERE id = ?`).run(id);
  return usage(db, id);
}

/** Note qu'on vient de copier cet usage pour le coller dans son document. Ne touche à rien
 *  d'autre : la copie est un geste, pas une modification. */
export function noterLaCopie(db: DatabaseSync, id: string): Usage {
  usage(db, id);
  db.prepare("UPDATE passage_use SET copied_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(id);
  return usage(db, id);
}

/** Les travaux, par libellé, avec ce qu'ils portent : les usages en jeu et les écartés. */
export function travaux(db: DatabaseSync): Array<{ id: string; libelle: string; enJeu: number; ecartes: number }> {
  const compte = db.prepare(
    "SELECT count(*) AS n, count(set_aside_at) AS e FROM passage_use WHERE collection_id = ?");
  return collections(db).map((c) => {
    const n = compte.get(c.id) as { n: number; e: number };
    return { id: c.id, libelle: c.label, enJeu: Number(n.n) - Number(n.e), ecartes: Number(n.e) };
  });
}

/** Ce que la citation établit dans ce travail. Vide : rien d'établi encore. */
export function poserClaim(db: DatabaseSync, id: string, claim: string | null): Usage {
  usage(db, id);
  db.prepare("UPDATE passage_use SET claim = ? WHERE id = ?").run(claim?.trim() || null, id);
  return usage(db, id);
}

export class OrdreIncomplet extends Refusable {}

/** Donne l'ordre des usages d'un travail. La liste doit être celle des usages du
 *  travail, chacun une fois : un ordre partiel laisserait les autres à une place que
 *  personne n'a choisie. */
export function ordonnerUsages(db: DatabaseSync, collectionId: string, ordre: readonly string[]): Usage[] {
  const la = contenu(db, collectionId).map((u) => u.id);
  const donnes = new Set(ordre);
  if (donnes.size !== ordre.length || la.length !== ordre.length || la.some((id) => !donnes.has(id)))
    throw new OrdreIncomplet(
      `l'ordre donné ne reprend pas exactement les ${la.length} usage(s) de ce travail, ` +
      "chacun une fois : rien n'a été déplacé.");
  const transaction = commencer(db);
  try {
    const poser = db.prepare("UPDATE passage_use SET collection_rank = ? WHERE id = ?");
    ordre.forEach((id, rang) => poser.run(rang, id));
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return contenu(db, collectionId);
}

/** Les usages qui n'appartiennent plus à aucun travail.
 *
 *  Supprimer une collection détache ses usages sans les détruire — `ON DELETE SET
 *  NULL`, et la migration 009 dit pourquoi : « un `claim` est du travail de chercheur ;
 *  il survit au chapitre qui l'a fait naître ». Mais une survie qu'aucune commande ne
 *  sait montrer est une survie nominale : le raisonnement est dans la base et personne
 *  ne peut plus le lire. D'où cette porte, qui est la seconde moitié de la règle. */
export function orphelins(db: DatabaseSync): Usage[] {
  return db.prepare(`SELECT id FROM passage_use WHERE collection_id IS NULL
                      ORDER BY created_at, id`)
    .all().map((l) => usage(db, String((l as { id: unknown }).id)));
}

/** Les passages cités par une collection, sans doublon. Un passage cité deux fois dans
 *  le même chapitre n'y figure qu'une fois : ce sont les usages qui se comptent, pas
 *  les textes. */
export function passagesDe(db: DatabaseSync, collectionId: string): string[] {
  collection(db, collectionId);
  return db.prepare(`SELECT DISTINCT passage_id FROM passage_use
                      WHERE collection_id = ? ORDER BY passage_id`)
    .all(collectionId).map((l) => String((l as { passage_id: unknown }).passage_id));
}

// ─── la seule facette que les invariants imposent ─────────────────────────────

/** Les versions dans une langue donnée.
 *
 *  Une FACETTE, et non un tag : elle vit dans une colonne de la version, et se filtre
 *  sans toucher au thésaurus ni au nuage. Le cadrage l'a tranché — poser un mécanisme
 *  générique de facettes avant de savoir lesquelles survivent à l'usage serait de l'EAV
 *  par anticipation —, et la langue est la seule que les invariants imposent : sans
 *  elle, « une requête restreinte à une langue ignore les autres versions du passage »
 *  est infaisable.
 *
 *  L'étiquette se compare sur sa base : `fr` rend aussi `fr-CA`. */
export function versionsEnLangue(db: DatabaseSync, langue: string): string[] {
  const primaire = base(langue);
  if (!primaire) return [];
  return db.prepare(`
    SELECT id FROM text_version
     WHERE lower(language) = ? OR lower(language) LIKE ? || '-%'
     ORDER BY id`)
    .all(primaire, primaire).map((l) => String((l as { id: unknown }).id));
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// Le geste central du chercheur, et le seul que rien n'exerçait encore : ranger une
// citation dans un travail en disant ce qu'elle y sert à établir.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { designer, expliquer } = await import("./designer.ts");

  const args = process.argv.slice(2);
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE, OPTIONS_DU_TEXTE } = await import("./entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, ...OPTIONS_DU_TEXTE, "claim", "contenu", "contexte", "dans", "ecrire", "langue",
     "liste", "note", "retirer", "supprimer", "tri-langue", "trouve", "usages", "version"],
    "l'usage serait entré sans ce qu'il porte, et la commande aurait dit que tout allait bien.");
  const arg = lecteur(args);
  const base = baseDemandee(arg("base"));

  if (drapeau(args, "help")) {
    console.error(
      "usage : ranger --dans \"chapitre II\" --trouve \"mots\" --claim \"ce qu'elle établit\"\n" +
      "        ranger --liste\n" +
      "        ranger --contenu \"chapitre II\"\n\n" +
      "  Une collection contient des USAGES, pas des citations : la même citation\n" +
      "  rangée dans deux travaux y porte deux claim distincts, sans être copiée.\n\n" +
      "  --dans LIBELLÉ          la collection (créée si elle manque)\n" +
      "  --trouve \"mots\"         la citation à ranger\n" +
      "  --version IDENTIFIANT   la même, désignée sans ambiguïté\n" +
      "  --claim \"...\"           ce qu'elle sert à établir ICI\n" +
      "  --contexte \"...\"        où, dans le travail\n" +
      "  --usages                les usages de cette citation, tous travaux confondus\n" +
      "  --retirer IDENTIFIANT   retire un usage — son claim part, la citation reste.\n" +
      "                          Sans --ecrire, dit seulement ce qui partirait\n" +
      "  --contenu LIBELLÉ       ce qu'une collection contient\n" +
      "  --supprimer LIBELLÉ     la supprime ; ses usages survivent, détachés\n" +
      "  --langue ÉTIQUETTE      les citations dans cette langue (la facette)\n" +
      "  --base FICHIER          défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(base);
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };
  const court = (t: string, n = 60) => `${t.slice(0, n)}${t.length > n ? "…" : ""}`;

  /** Le texte de base d'un passage, pour que la ligne affichée soit lisible. */
  const texteDe = (passage: string) => String((db.prepare(
    "SELECT text_raw FROM text_version WHERE passage_id = ? AND is_base = 1")
    .get(passage) as { text_raw?: string } | undefined)?.text_raw ?? "—");

  const exigerCollection = (label: string) => {
    const c = parLibelle(db, label);
    if (!c) { console.error(`Aucune collection « ${label} ».`); fin(1); }
    return c!.id;
  };

  const dans = arg("dans");
  const contenuDe = arg("contenu");
  const supprime = arg("supprimer");
  const retire = arg("retirer");
  const langue = arg("langue");

  if (retire) {
    // L'usage AVANT le geste : après, il n'y a plus rien à lire, et le texte qu'on
    // affiche est celui de la citation, qui reste.
    let u;
    try { u = usage(db, retire); }
    catch (e) {
      if (!(e instanceof Introuvable)) throw e;
      console.error(`${(e as Error).message} — « ranger --usages --trouve … » les liste, avec leur identifiant.`);
      fin(1);
    }
    const ecrire = drapeau(args, "ecrire");
    const r = retirerUsage(db, retire, { ecrire });
    // Chaque ligne n'apparaît que si elle est vraie de CET usage, comme dans `supprimer`.
    console.log([
      court(texteDe(u!.passage), 200),
      `  cité dans ${r.collection ? `« ${r.collection} »` : "aucun travail (détaché)"}`,
      "",
      ecrire ? "Sont partis avec l'usage :" : "Partiraient avec l'usage :",
      ...(r.claim ? [`  ce qu'il établissait : ${court(r.claim, 120)}`] : ["  — il ne formulait aucun claim"]),
      ...(r.versions ? [`  la liste des ${r.versions} version(s) qu'il rendait — les versions restent`] : []),
      ...(r.carte ? ["  sa carte de thème — son journal de réponses reste"] : []),
      "La citation reste entière : c'est l'acte de citer qui part, pas le texte cité.",
    ].join("\n"));
    console.log(ecrire ? "\nRetiré." : "\nRien n'a été retiré. Relancer avec --ecrire.");
    fin();
  } else if (supprime) {
    const id = exigerCollection(supprime);
    const dedans = contenu(db, id);
    if (!drapeau(args, "ecrire")) {
      console.log(`« ${supprime} » contient ${dedans.length} usage(s).`);
      console.log("Ils survivraient, détachés : un claim est du travail, il ne meurt pas");
      console.log("avec le chapitre qui l'a fait naître. Aucune citation ne disparaît.");
      console.log("\nRien n'a été supprimé. Relancer avec --ecrire.");
      fin();
    }
    const detaches = supprimerCollection(db, id);
    console.log(`« ${supprime} » supprimée. ${detaches} usage(s) détaché(s), et gardés.`);
    fin();
  } else if (dans) {
    const trouve = arg("trouve"), version = arg("version");
    if (!trouve && !version) {
      const c = creerCollection(db, dans, { note: arg("note") });
      console.log(`« ${c.label} » existe. Y ranger une citation : --dans "${c.label}" --trouve "…"`);
      fin();
    }
    let d;
    try { d = designer(db, { trouve, version }, (m) => console.error(`${m}\n`)); }
    catch (e) { console.error(expliquer(e)); fin(1); }
    const c = creerCollection(db, dans);
    const u = citer(db, {
      passage: d!.passage, collection: c.id, claim: arg("claim"), contexte: arg("contexte"),
      // La version désignée est rendue explicitement : l'usage dit quel texte il cite,
      // et c'est lui qui porte la page (invariant 3).
      versions: [d!.version],
    });
    console.log(`Rangée dans « ${c.label} » : ${court(d!.texte)}`);
    if (u.claim) console.log(`  elle y établit : ${u.claim}`);
    const autres = usagesDe(db, d!.passage).filter((x) => x.id !== u.id);
    // Le dire ici, c'est montrer la propriété plutôt que la promettre : la citation
    // n'a pas été copiée, elle est visée une fois de plus.
    if (autres.length)
      console.log(`  la même citation sert déjà ${autres.length} autre(s) fois, ailleurs, ` +
                  "avec son propre claim.");
    fin();
  } else if (drapeau(args, "usages")) {
    let d;
    try { d = designer(db, { trouve: arg("trouve"), version: arg("version") }, (m) => console.error(`${m}\n`)); }
    catch (e) { console.error(expliquer(e)); fin(1); }
    const us = usagesDe(db, d!.passage);
    console.log(court(d!.texte, 200));
    if (!us.length) {
      // Et ce n'est pas un défaut : une citation sans usage déclaré reste entière et
      // retrouvable. Ranger n'est pas une condition d'entrée.
      console.log("\nAucun usage déclaré.");
      fin();
    }
    console.log(`\n${us.length} usage(s) :`);
    for (const u of us) {
      const ou = u.collection ? collection(db, u.collection).label : "détaché";
      console.log(`  ${u.id}  [${ou}] ${u.claim ?? "— sans claim"}${u.contexte ? `  (${u.contexte})` : ""}`);
    }
    fin();
  } else if (contenuDe) {
    const id = exigerCollection(contenuDe);
    const dedans = contenu(db, id);
    const distincts = passagesDe(db, id).length;
    console.log(`« ${contenuDe} » : ${dedans.length} usage(s), ${distincts} citation(s) distincte(s).`);
    for (const u of dedans) {
      console.log(`  ${u.id}  ${court(texteDe(u.passage))}`);
      console.log(`    ${u.claim ?? "— sans claim"}${u.contexte ? `  (${u.contexte})` : ""}`);
    }
    fin();
  } else if (langue) {
    const ids = versionsEnLangue(db, langue);
    console.log(`${ids.length} version(s) en « ${langue} » :`);
    for (const v of ids) {
      const t = db.prepare("SELECT text_raw, language FROM text_version WHERE id = ?").get(v) as
        { text_raw?: string; language?: string };
      console.log(`  ${v}  [${t.language}]  ${court(String(t.text_raw ?? ""))}`);
    }
    fin();
  } else {
    const triLangue = arg("tri-langue") || "fr";
    const plainte = avertirEtiquette(triLangue);
    if (plainte) console.error(`${plainte}\n`);
    const liste = collections(db, triLangue);
    if (!liste.length) { console.log("Aucune collection. En créer une : ranger --dans \"chapitre II\""); fin(); }
    for (const c of liste) {
      const n = contenu(db, c.id).length;
      console.log(`  ${c.label}  (${n} usage${n > 1 ? "s" : ""})${c.note ? `  — ${c.note}` : ""}`);
    }
    // Un usage détaché ne se voit dans aucune collection : le taire ferait croire à une
    // liste exhaustive de ce que contient la base (invariant 7).
    const orphelins = Number((db.prepare(
      "SELECT count(*) AS n FROM passage_use WHERE collection_id IS NULL").get() as { n: number }).n);
    if (orphelins) console.log(`\n${orphelins} usage(s) hors collection — « ranger --usages --trouve … » les montre.`);
    fin();
  }
}
