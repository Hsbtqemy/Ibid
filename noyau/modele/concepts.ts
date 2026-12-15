// MOD-2 — les tags libres et le thésaurus.
//
// Une seule table, deux natures. Un tag libre est ce qu'on saisit à 23 h sans rien
// valider ; un nœud de thésaurus est contrôlé et hiérarchique. Les promouvoir de l'un
// vers l'autre ne déplace AUCUNE donnée — c'est une colonne qui change sur une ligne,
// et les affectations, qui pointent un identifiant, n'ont aucune raison de bouger.
//
// La recherche par tag remonte les descendants : chercher « rhétorique » doit rendre ce
// qui porte « métaphore », sans quoi un thésaurus ne sert à rien.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { trier, avertirEtiquette, avertirArticle } from "../typo/collation.ts";
import { Refusable } from "../refus.ts";
import { commencer } from "./transaction.ts";

export type Nature = "free" | "thesaurus";

export type Concept = {
  id: string;
  label: string;
  /** La forme sur laquelle on trie, quand elle diffère du libellé — « Rhétorique, La »
   *  pour « La Rhétorique ». Par défaut c'est le libellé lui-même.
   *
   *  Ce n'est PAS une clé de collation : JavaScript n'en produit pas, et SQLite ne sait
   *  pas appeler ICU. C'est une forme à trier, et l'ordre se fait dans le noyau, après
   *  lecture — comme le dit `noyau/typo/collation.ts`. Ordonner en SQL placerait
   *  « Étude » après « Zèbre ». */
  sortLabel: string;
  nature: Nature;
  parent: string | null;
};

export class Introuvable extends Refusable {}
export class DejaPris extends Refusable {}
export class CycleRefuse extends Refusable {}
export class NatureRefusee extends Refusable {}

const lire = (db: DatabaseSync, id: string): Concept | null => {
  const l = db.prepare(
    "SELECT id, label, sort_label, nature, parent_id FROM concept WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return l
    ? { id: String(l.id), label: String(l.label), sortLabel: String(l.sort_label),
        nature: l.nature as Nature,
        parent: l.parent_id === null || l.parent_id === undefined ? null : String(l.parent_id) }
    : null;
};

export function concept(db: DatabaseSync, id: string): Concept {
  const c = lire(db, id);
  if (!c) throw new Introuvable(`aucun concept ${id}`);
  return c;
}

/** Le concept qui porte ce libellé, ou rien. Le libellé est unique : deux tags du même
 *  nom seraient deux tags que rien ne distingue. */
export function parLibelle(db: DatabaseSync, label: string): Concept | null {
  const l = db.prepare("SELECT id FROM concept WHERE label = ?").get(label.trim()) as
    { id?: string } | undefined;
  return l?.id ? concept(db, String(l.id)) : null;
}

/** Crée un tag, ou rend celui qui porte déjà ce libellé.
 *
 *  Idempotent à dessein : la saisie rapide est le cas d'usage du tag libre, et
 *  s'interrompre parce qu'il existe déjà serait un obstacle là où l'on veut une
 *  soupape.
 *
 *  UNE FORME À TRIER DONNÉE S'APPLIQUE, même si la ligne existe déjà. Elle était
 *  silencieusement jetée : `--tri "Rhétorique, La"` sur un thème déjà posé ne faisait
 *  rien, et l'index continuait de le ranger sous L sans qu'un mot le dise. Or personne
 *  n'écrit une forme à trier par accident — c'est une correction, et c'est le geste le
 *  plus fréquent puisqu'on ne découvre la forme fausse qu'une fois l'index rendu.
 *
 *  Le libellé, lui, ne bouge pas : renommer est un autre geste, qui a sa fonction. */
export function creer(
  db: DatabaseSync, label: string,
  o: { nature?: Nature; parent?: string | null; sortLabel?: string } = {},
): Concept {
  const propre = label.trim();
  if (!propre) throw new DejaPris("un concept sans libellé n'en est pas un");
  const deja = parLibelle(db, propre);
  if (deja) {
    const tri = o.sortLabel?.trim();
    if (!tri || tri === deja.sortLabel) return deja;
    db.prepare("UPDATE concept SET sort_label = ? WHERE id = ?").run(tri, deja.id);
    return concept(db, deja.id);
  }

  const nature = o.nature ?? "free";
  const parent = o.parent ?? null;
  if (parent && nature !== "thesaurus")
    throw new NatureRefusee("un tag libre n'a pas de parent : la hiérarchie est au thésaurus");
  if (parent) concept(db, parent);

  const id = ulid();
  db.prepare(`INSERT INTO concept (id, label, sort_label, nature, parent_id)
              VALUES (?, ?, ?, ?, ?)`)
    .run(id, propre, (o.sortLabel ?? propre).trim() || propre, nature, parent);
  return concept(db, id);
}

/** Renomme, sans toucher aux affectations.
 *
 *  Les affectations pointent l'identifiant : c'est ce qui fait que renommer ne casse
 *  rien, et ce n'est pas une précaution du code mais une propriété de la forme des
 *  données.
 *
 *  LA FORME À TRIER DÉLIBÉRÉE SURVIT. Elle était écrasée par le nouveau libellé, en
 *  silence : « La Rhétorique » rangée sous R redevenait rangée sous L au premier
 *  renommage, et l'index changeait d'ordre sans que rien le dise. Or elle ne diffère du
 *  libellé que quand quelqu'un l'a voulue.
 *
 *  Quand elle suivait le libellé, elle continue de le suivre — garder l'ancienne ferait
 *  ranger « Poétique » sous R. C'est donc la seule règle qui ne perd rien dans les deux
 *  cas ; à la commande de DIRE laquelle s'est appliquée. */
export function renommer(
  db: DatabaseSync, id: string, label: string, sortLabel?: string,
): Concept {
  const propre = label.trim();
  if (!propre) throw new DejaPris("un concept sans libellé n'en est pas un");
  const avant = concept(db, id);
  const autre = parLibelle(db, propre);
  if (autre && autre.id !== id)
    throw new DejaPris(`« ${propre} » est déjà porté par un autre concept`);
  const deliberee = avant.sortLabel !== avant.label;
  const tri = (sortLabel ?? (deliberee ? avant.sortLabel : propre)).trim() || propre;
  db.prepare("UPDATE concept SET label = ?, sort_label = ? WHERE id = ?")
    .run(propre, tri, id);
  return concept(db, id);
}

/** La chaîne des ancêtres, du parent immédiat à la racine — DANS CET ORDRE.
 *
 *  L'ordre est maintenant tenu par un `ORDER BY` et non par l'implémentation : la
 *  récursion de SQLite rend les rangs par profondeur croissante en pratique, mais rien
 *  ne le garantit, et l'en-tête le promettait déjà. L'essai s'en défiait — il triait
 *  avant de comparer, ce qui est le signe qu'une promesse n'était pas éprouvée.
 *
 *  Un index qui empile le thésaurus en paliers lit cette chaîne à l'envers pour aller
 *  de la racine vers la feuille : un ordre faux y donnerait un arbre retourné. */
export function ancetres(db: DatabaseSync, id: string): string[] {
  return db.prepare(`
    WITH RECURSIVE remontee(id, profondeur) AS (
      SELECT parent_id, 1 FROM concept WHERE id = ?
      UNION
      SELECT c.parent_id, r.profondeur + 1 FROM concept c JOIN remontee r ON c.id = r.id
    )
    SELECT id FROM remontee WHERE id IS NOT NULL ORDER BY profondeur`)
    .all(id).map((l) => String((l as { id: unknown }).id));
}

/** Le concept et tous ses descendants. C'est ce qui rend un thésaurus utile : chercher
 *  « rhétorique » doit rendre ce qui porte « métaphore ». */
export function descendants(db: DatabaseSync, id: string): string[] {
  return db.prepare(`
    WITH RECURSIVE sous(id) AS (
      SELECT id FROM concept WHERE id = ?
      UNION
      SELECT c.id FROM concept c JOIN sous s ON c.parent_id = s.id
    )
    SELECT id FROM sous`)
    .all(id).map((l) => String((l as { id: unknown }).id));
}

/** Promeut un tag libre en nœud de thésaurus, ou déplace un nœud existant.
 *
 *  Aucune affectation ne bouge : elles pointent l'identifiant, qui ne change pas. C'est
 *  la raison d'être de la table unique — deux tables auraient obligé à recréer la ligne
 *  ailleurs et à repointer tout ce qui la vise, opération qui perd des données le jour
 *  où elle est interrompue. */
export function promouvoir(db: DatabaseSync, id: string, parent: string | null = null): Concept {
  concept(db, id);
  if (parent) {
    concept(db, parent);
    if (parent === id) throw new CycleRefuse("un concept ne peut pas être son propre parent");
    // Le cycle long ne se voit pas d'un CHECK : une contrainte de table ne regarde
    // qu'une ligne. C'est donc ici qu'il se refuse, et une case le vérifie.
    if (descendants(db, id).includes(parent))
      throw new CycleRefuse(
        `${parent} descend de ${id} : le rattacher fermerait une boucle`);
  }
  db.prepare("UPDATE concept SET nature = 'thesaurus', parent_id = ? WHERE id = ?")
    .run(parent, id);
  return concept(db, id);
}

/** D'où vient une affectation. Ce n'est pas une décoration : c'est ce qui permet à un
 *  import de ne défaire que ce qu'il a fait. Sans elle, rafraîchir une annotation dont
 *  la couleur a changé retirerait aussi bien le tag posé à la main. */
export type Origine = "manual" | "zotero";

/** Affecte un concept à un passage. Idempotent.
 *
 *  Une affectation posée à la main l'emporte sur la même, posée par un import : la
 *  seconde ne la dégrade pas en « venue de Zotero », ce qui la rendrait rétractable par
 *  un import ultérieur. Le geste humain ne se laisse pas reprendre par une machine. */
export function affecter(
  db: DatabaseSync, passage: string, conceptId: string, o: { origine?: Origine } = {},
): void {
  concept(db, conceptId);
  const origine = o.origine ?? "manual";
  db.prepare(`INSERT INTO passage_concept (passage_id, concept_id, origine) VALUES (?, ?, ?)
              ON CONFLICT (passage_id, concept_id) DO UPDATE
                SET origine = CASE WHEN excluded.origine = 'manual' THEN 'manual'
                                   ELSE passage_concept.origine END`)
    .run(passage, conceptId, origine);
}

/** Retire une affectation. `origine` borne le retrait à ce qui vient de là : c'est ce
 *  qui permet à un import de rétracter son propre tag sans toucher au même, posé à la
 *  main. Sans borne, tout retrait est permis — c'est ce que fait l'utilisateur. */
export function retirer(
  db: DatabaseSync, passage: string, conceptId: string, o: { origine?: Origine } = {},
): boolean {
  const r = o.origine
    ? db.prepare("DELETE FROM passage_concept WHERE passage_id = ? AND concept_id = ? AND origine = ?")
        .run(passage, conceptId, o.origine)
    : db.prepare("DELETE FROM passage_concept WHERE passage_id = ? AND concept_id = ?")
        .run(passage, conceptId);
  return Number(r.changes) > 0;
}

export class NoeudPorteur extends Refusable {}

/** Supprime un concept. Ses affectations partent avec lui ; aucune citation ne bouge.
 *
 *  C'est le bon sens de la cascade, et il est dans le schéma : l'inverse — refuser de
 *  supprimer un tag affecté — obligerait à le retirer partout à la main avant de pouvoir
 *  le jeter. Un nœud dont d'AUTRES NŒUDS pendent est refusé, lui : effacer une branche
 *  entière du thésaurus sur un seul geste n'est pas une suppression, c'est un accident.
 *
 *  Rend le nombre d'affectations retirées — un compte qu'on veut voir avant de confirmer. */
export function supprimer(db: DatabaseSync, id: string): number {
  concept(db, id);
  const enfants = db.prepare("SELECT count(*) AS n FROM concept WHERE parent_id = ?")
    .get(id) as { n: number };
  if (Number(enfants.n) > 0)
    throw new NoeudPorteur(
      `${enfants.n} nœud(s) pendent de « ${concept(db, id).label} » : les déplacer d'abord`);
  const perdues = Number((db.prepare(
    "SELECT count(*) AS n FROM passage_concept WHERE concept_id = ?").get(id) as { n: number }).n);
  db.prepare("DELETE FROM concept WHERE id = ?").run(id);
  return perdues;
}

export class FusionRefusee extends Refusable {}

/** Rend un nœud de thésaurus libre : il quitte l'arbre, ses affectations restent. Un
 *  nœud dont d'autres pendent est refusé — l'arbre se déferait sous eux. */
export function liberer(db: DatabaseSync, id: string): Concept {
  const c = concept(db, id);
  const enfants = Number((db.prepare("SELECT count(*) AS n FROM concept WHERE parent_id = ?").get(id) as { n: number }).n);
  if (enfants)
    throw new NoeudPorteur(`${enfants} nœud(s) pendent de « ${c.label} » : les déplacer d'abord`);
  db.prepare("UPDATE concept SET nature = 'free', parent_id = NULL WHERE id = ?").run(id);
  return concept(db, id);
}

/** Fusionne `absorbe` dans `garde`, en UNE transaction, et rend combien de citations ont
 *  reçu `garde` par la fusion.
 *
 *  Rien ne se perd. Les affectations passent sur `garde` (une affectation posée à la main
 *  le reste) ; les nœuds qui pendaient d'`absorbe` pendent de `garde`, qui entre au
 *  thésaurus s'il n'y était pas ; la couleur Zotero qui menait à `absorbe` mène à
 *  `garde` ; les recherches sauvegardées qui le nommaient nomment `garde` — sans quoi
 *  elles répondraient, après la fusion, à une question amputée. Puis `absorbe` disparaît. */
export function fusionner(db: DatabaseSync, garde: string, absorbe: string): { citations: number; label: string } {
  const g = concept(db, garde);
  const a = concept(db, absorbe);
  if (g.id === a.id) throw new FusionRefusee("un tag ne se fusionne pas avec lui-même");
  if (descendants(db, a.id).includes(g.id))
    throw new FusionRefusee(`« ${g.label} » pend de « ${a.label} » : fusionner fermerait une boucle`);
  const t = commencer(db);
  try {
    const avant = Number((db.prepare("SELECT count(*) AS n FROM passage_concept WHERE concept_id = ?").get(g.id) as { n: number }).n);
    db.prepare(`INSERT INTO passage_concept (passage_id, concept_id, origine, created_at)
                SELECT passage_id, ?, origine, created_at FROM passage_concept WHERE concept_id = ?
                ON CONFLICT (passage_id, concept_id) DO UPDATE
                  SET origine = CASE WHEN excluded.origine = 'manual' THEN 'manual' ELSE passage_concept.origine END`)
      .run(g.id, a.id);
    const apres = Number((db.prepare("SELECT count(*) AS n FROM passage_concept WHERE concept_id = ?").get(g.id) as { n: number }).n);
    const enfants = Number((db.prepare("SELECT count(*) AS n FROM concept WHERE parent_id = ?").get(a.id) as { n: number }).n);
    if (enfants) {
      if (g.nature !== "thesaurus") db.prepare("UPDATE concept SET nature = 'thesaurus' WHERE id = ?").run(g.id);
      db.prepare("UPDATE concept SET parent_id = ? WHERE parent_id = ?").run(g.id, a.id);
    }
    db.prepare("UPDATE OR IGNORE zotero_couleur SET concept_id = ? WHERE concept_id = ?").run(g.id, a.id);
    for (const r of db.prepare("SELECT id, predicate FROM saved_search").all() as Array<{ id: string; predicate: string }>) {
      const p = JSON.parse(r.predicate) as { concepts?: string[] };
      if (!p.concepts?.includes(a.id)) continue;
      p.concepts = [...new Set(p.concepts.map((c) => (c === a.id ? g.id : c)))];
      db.prepare("UPDATE saved_search SET predicate = ? WHERE id = ?").run(JSON.stringify(p), r.id);
    }
    db.prepare("DELETE FROM concept WHERE id = ?").run(a.id);
    t.valider();
    return { citations: apres - avant, label: g.label };
  } catch (e) {
    t.annuler();
    throw e;
  }
}

/** « Ce sont deux tags » : la paire ne sera plus proposée. Idempotent. */
export function declarerDistincts(db: DatabaseSync, x: string, y: string): void {
  concept(db, x);
  concept(db, y);
  if (x === y) throw new FusionRefusee("un tag n'est pas distinct de lui-même");
  const [a, b] = x < y ? [x, y] : [y, x];
  db.prepare("INSERT OR IGNORE INTO concept_distinct (a_id, b_id) VALUES (?, ?)").run(a, b);
}

/** L'origine d'une affectation, ou rien si elle n'existe pas. */
export function origineDe(db: DatabaseSync, passage: string, conceptId: string): Origine | null {
  const l = db.prepare("SELECT origine FROM passage_concept WHERE passage_id = ? AND concept_id = ?")
    .get(passage, conceptId) as { origine?: string } | undefined;
  return (l?.origine as Origine | undefined) ?? null;
}

/** Les passages portant ce concept — et, par défaut, ses descendants.
 *
 *  Le défaut est l'héritage, parce que c'est ce qu'on veut en cherchant. `strict` rend
 *  l'autre réponse, qui sert à savoir ce qui est affecté ICI et non plus bas. */
export function passages(
  db: DatabaseSync, conceptId: string, o: { strict?: boolean } = {},
): string[] {
  const ids = o.strict ? [conceptId] : descendants(db, conceptId);
  if (!ids.length) return [];
  return db.prepare(`
    SELECT DISTINCT passage_id FROM passage_concept
     WHERE concept_id IN (${ids.map(() => "?").join(", ")})
     ORDER BY passage_id`)
    .all(...ids as never[]).map((l) => String((l as { passage_id: unknown }).passage_id));
}

/** Les concepts d'un passage, dans l'ordre alphabétique d'une langue.
 *
 *  Le tri se fait APRÈS lecture, et non par un `ORDER BY` : SQLite ne sait pas appeler
 *  ICU, et son ordre binaire placerait « Étude » après « Zèbre ». C'est la conséquence
 *  que `noyau/typo/collation.ts` annonce, et voici le premier endroit où elle se paie. */
export function conceptsDe(db: DatabaseSync, passage: string, langue = "fr"): Concept[] {
  const lus = db.prepare(`
    SELECT c.id FROM passage_concept pc JOIN concept c ON c.id = pc.concept_id
     WHERE pc.passage_id = ?`)
    .all(passage).map((l) => concept(db, String((l as { id: unknown }).id)));
  return trier(lus, langue, (c) => c.sortLabel);
}

/** Tous les concepts, dans l'ordre alphabétique. */
export function tous(db: DatabaseSync, langue = "fr"): Concept[] {
  const lus = db.prepare("SELECT id FROM concept")
    .all().map((l) => concept(db, String((l as { id: unknown }).id)));
  return trier(lus, langue, (c) => c.sortLabel);
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// « Tout dans le noyau s'exerce en ligne de commande » : sans ça, le thésaurus
// n'existerait que pour les tests, et la première question qu'on se pose devant sa
// base — « qu'est-ce que j'ai tagué, et sous quoi ? » — resterait sans réponse.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { designer, expliquer } = await import("./designer.ts");

  const args = process.argv.slice(2);
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "citations", "ecrire", "en", "langue", "liste", "promouvoir", "renommer", "retirer",
     "sous", "supprimer", "tag", "tri", "trouve", "version"],
    "le thème serait posé sans ce qu'il porte — sa forme à trier, son parent.");
  const arg = lecteur(args);
  const base = baseDemandee(arg("base"));
  const lister = drapeau(args, "liste") || args.length === 0;

  if (drapeau(args, "help")) {
    console.error(
      "usage : classer --liste\n" +
      "        classer --tag \"métaphore\" --trouve \"mots de la citation\"\n" +
      "        classer --promouvoir \"métaphore\" [--sous \"rhétorique\"]\n\n" +
      "  Les tags libres et les nœuds du thésaurus sont la MÊME chose : promouvoir\n" +
      "  change la nature du nœud, aucune affectation ne bouge.\n\n" +
      "  --tag LIBELLÉ           crée le tag s'il manque, puis l'affecte\n" +
      "  --retirer               retire ce tag de la citation au lieu de l'affecter\n" +
      "  --trouve \"mots\"         la citation visée\n" +
      "  --version IDENTIFIANT   la même, désignée sans ambiguïté\n" +
      "  --promouvoir LIBELLÉ    le fait passer au thésaurus\n" +
      "  --sous LIBELLÉ          sous quel nœud (avec --promouvoir)\n" +
      "  --renommer LIBELLÉ --en LIBELLÉ\n" +
      "  --tri LIBELLÉ           la forme sous laquelle on RANGE ce tag, quand elle\n" +
      "                          diffère du libellé : « Rhétorique, La » pour « La\n" +
      "                          Rhétorique ». Vaut avec --tag comme avec --renommer.\n" +
      "                          Sans elle, le libellé sert de forme à trier, et un\n" +
      "                          index rangera « La Rhétorique » sous L.\n" +
      "  --citations LIBELLÉ     ce que porte ce nœud, descendants compris\n" +
      "  --supprimer LIBELLÉ     le jette ; aucune citation ne disparaît\n" +
      "  --base FICHIER          défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(base);
  migrer(db);
  const fin = (code = 0) => { db.close(); process.exit(code); };

  /** Un libellé donné en ligne de commande désigne un nœud existant — sauf pour --tag,
   *  où l'absence est le cas normal. */
  const exigerNoeud = (label: string) => {
    const c = parLibelle(db, label);
    if (!c) { console.error(`Aucun tag « ${label} ».`); fin(1); }
    return c!;
  };

  const promu = arg("promouvoir");
  const ancien = arg("renommer");
  const tag = arg("tag");
  const citations = arg("citations");

  if (promu) {
    const noeud = exigerNoeud(promu);
    const sous = arg("sous");
    const c = promouvoir(db, noeud.id, sous ? exigerNoeud(sous).id : null);
    const portees = passages(db, c.id).length;
    console.log(`« ${c.label} » est au thésaurus${sous ? `, sous « ${sous} »` : ""}.`);
    console.log(`${portees} citation(s) — les mêmes qu'avant : l'identifiant n'a pas changé.`);
    fin();
  } else if (ancien) {
    const en = arg("en");
    if (!en) { console.error("--renommer veut --en \"nouveau libellé\"."); fin(2); }
    const noeud = exigerNoeud(ancien);
    const c = renommer(db, noeud.id, en!, arg("tri"));
    console.log(`« ${ancien} » s'appelle « ${c.label} ». ${passages(db, c.id).length} citation(s), inchangées :`);
    console.log("une affectation pointe un identifiant, jamais un libellé.");
    // La forme à trier décide de la place dans un index. Elle était écrasée en
    // silence ; maintenant qu'elle survit, il faut dire laquelle s'applique — sinon on
    // range sous une lettre qu'on n'a pas choisie, et l'index le montre trop tard.
    if (c.sortLabel !== c.label)
      console.log(`\nRangé sous « ${c.sortLabel} »${
        arg("tri") ? "" : ", forme conservée du libellé précédent"}.` +
        `\n  Pour la changer : --renommer "${c.label}" --en "${c.label}" --tri "…"`);
    fin();
  } else if (tag) {
    const trouve = arg("trouve"), version = arg("version");
    if (!trouve && !version) {
      // Sans citation visée, on crée le tag et rien d'autre : c'est la soupape de 23 h.
      const c = creer(db, tag, { sortLabel: arg("tri") });
      console.log(`« ${c.label} » existe (${c.nature === "free" ? "tag libre" : "thésaurus"}).`);
      if (c.sortLabel !== c.label) console.log(`Rangé sous « ${c.sortLabel} ».`);
      else { const p = avertirArticle(c.label, "--tri"); if (p) console.log(p); }
      fin();
    }
    let d;
    try { d = designer(db, { trouve, version }, (m) => console.error(`${m}\n`)); }
    catch (e) { console.error(expliquer(e)); fin(1); }
    const c = creer(db, tag, { sortLabel: arg("tri") });
    if (c.sortLabel === c.label) {
      const plainte = avertirArticle(c.label, "--tri");
      if (plainte) console.error(plainte);
    }
    if (drapeau(args, "retirer")) {
      retirer(db, d!.passage, c.id);
      console.log(`« ${c.label} » retiré de : ${d!.texte.slice(0, 60)}…`);
    } else {
      affecter(db, d!.passage, c.id);
      console.log(`« ${c.label} » posé sur : ${d!.texte.slice(0, 60)}…`);
      const noms = conceptsDe(db, d!.passage).map((x) => x.label);
      console.log(`Ce passage porte : ${noms.join(", ")}`);
    }
    fin();
  } else if (arg("supprimer")) {
    const c = exigerNoeud(arg("supprimer")!);
    const portees = passages(db, c.id, { strict: true }).length;
    if (!drapeau(args, "ecrire")) {
      console.log(`« ${c.label} » est posé sur ${portees} citation(s).`);
      console.log("Le supprimer retire ces affectations, et aucune citation.");
      console.log("\nRien n'a été supprimé. Relancer avec --ecrire.");
      fin();
    }
    const perdues = supprimer(db, c.id);
    console.log(`« ${c.label} » supprimé. ${perdues} affectation(s) retirée(s), aucune citation.`);
    fin();
  } else if (citations) {
    const c = exigerNoeud(citations);
    const ici = passages(db, c.id, { strict: true }).length;
    const tout = passages(db, c.id);
    // L'héritage se dit, sinon le compte paraît faux à qui a tagué plus bas.
    console.log(`« ${c.label} » : ${tout.length} citation(s), dont ${ici} affectée(s) ici.`);
    for (const p of tout) {
      const t = db.prepare(
        "SELECT text_raw FROM text_version WHERE passage_id = ? AND is_base = 1").get(p) as
        { text_raw?: string } | undefined;
      console.log(`  ${p}  ${(t?.text_raw ?? "—").slice(0, 60)}`);
    }
    fin();
  } else if (lister) {
    const triLangue = arg("langue") || "fr";
    const plainte = avertirEtiquette(triLangue);
    if (plainte) console.error(`${plainte}\n`);
    const noeuds = tous(db, triLangue);
    if (!noeuds.length) { console.log("Aucun tag. En poser un : classer --tag \"métaphore\" --trouve \"…\""); fin(); }
    // L'arbre se dessine par la profondeur, mais l'ordre alphabétique reste celui du
    // noyau : un ORDER BY placerait « étude » après « zèbre ».
    const parNature = (n: Nature) => noeuds.filter((c) => c.nature === n);
    const dessiner = (parent: string | null, creux: number) => {
      for (const c of parNature("thesaurus").filter((c) => c.parent === parent)) {
        console.log(`${"  ".repeat(creux + 1)}${c.label}  (${passages(db, c.id).length})`);
        dessiner(c.id, creux + 1);
      }
    };
    if (parNature("thesaurus").length) { console.log("Thésaurus :"); dessiner(null, 0); }
    const libres = parNature("free");
    if (libres.length) {
      console.log("\nTags libres :");
      for (const c of libres) console.log(`  ${c.label}  (${passages(db, c.id).length})`);
    }
    fin();
  }
}
