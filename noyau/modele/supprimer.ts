// MOD-1 — supprimer une citation.
//
// Le geste manquait, et il manquait dans le sens le plus gênant : on pouvait saisir et
// corriger, jamais défaire. Une erreur de saisie restait en base indéfiniment.
//
// Il obéit à la forme que `oublier` a dégagée : annoncer d'abord, refuser ce qui
// emporterait autre chose, n'agir que sur demande explicite. Effacer ne doit jamais
// être le moyen de découvrir ce qu'on perdait.
//
// Ce qui part avec la citation, et pourquoi :
//   · sa clé de repli et ce que Zotero disait de son annotation — ce sont des dépendants
//     purs, ils n'ont aucun sens sans elle ;
//   · ses cartes de révision, et ce qu'un moteur avait lu si elle est océrisée. Ce sont
//     des dépendants purs aussi, mais ils sont arrivés APRÈS cette commande — MEM-1 et
//     OCR-1 les ont fait pendre de la version par cascade, et l'annonce les taisait.
//     Une carte qui disparaît sans être nommée est exactement ce que le mot « annoncer »
//     promettait d'empêcher. Le journal des révisions, lui, reste : c'est une suite
//     d'apprentissage, pas un dépendant ;
//   · son passage et les adresses de ce passage, MAIS seulement s'il devient vide. Un
//     passage qui porte encore une traduction reste : le passage est un lieu dans
//     l'œuvre, pas la propriété d'une version. Avec le passage partent ses tags — ils
//     qualifient ce que le passage dit, et il n'y a plus rien qui le dise.
//
// Ce qui ne part jamais : l'édition et l'œuvre. Elles viennent de Zotero, elles sont
// partagées, et l'invariant 4 dit que nous n'en sommes pas propriétaires.
//
// Ce qui BLOQUE, en plus d'un usage : une version qui dérive de celle-ci. On translittère
// LE GREC ; la translittération seule ne translittère plus rien, et le schéma le refuse
// déjà — par une clé différée, donc par « FOREIGN KEY constraint failed » à la validation,
// après que l'annonce a dit que tout partait. Le refus se dit ici, avant, et en français.

import { plainteRequeteMuette } from "../typo/regles.ts";
import type { DatabaseSync } from "node:sqlite";
import { ecarter } from "../zotero/ecarter.ts";
import { ecarterSurlignage } from "../import/liseuse.ts";
import { commencer } from "./transaction.ts";
import { Refusable } from "../refus.ts";

export class Introuvable extends Refusable {}

export type Consequence = {
  version: string;
  texte: string;
  source: string | null;
  locator: string | null;
  /** Le passage part aussi : cette citation en était la seule version. */
  passage: boolean;
  /** Les adresses qui partiraient avec ce passage. */
  loci: number;
  /** Ce qui bloque : des usages citent cette version — nommément, ou en retombant sur
   *  le texte de base du passage, ce qui est la forme ordinaire d'un usage. */
  usages: number;
  /** Ce qui bloque aussi : des versions dérivent de celle-ci — une translittération, une
   *  orthographe modernisée — et n'auraient plus de source. */
  derivees: number;
  /** Les cartes de révision qui partiraient : celles posées sur cette version, et les
   *  confrontations qui la nomment. Leur journal de réponses, lui, reste. */
  cartes: number;
  /** Ce qu'un moteur avait lu, si la citation est océrisée : la lecture part avec
   *  elle, et la marque « à vérifier » avec la lecture. */
  lecture: boolean;
  /** Les tags que le passage perdrait en partant. Zéro tant que le passage reste. */
  concepts: number;
  /** Les dossiers dont le passage sortirait en partant. Zéro tant que le passage reste :
   *  un dossier range le passage, pas la version. */
  dossiers: number;
  /** La clé de l'annotation Zotero d'où elle vient, s'il y en a une. */
  origine: string | null;
  /** Le surlignage de liseuse d'où elle vient : l'appareil (la portée) et la clé. */
  liseuse: { portee: string; cle: string; note: boolean } | null;
  /** Le passage garde des versions mais perd son texte de base. */
  sansBase: boolean;
  /** L'annotation d'origine a été écartée, donc l'import ne la ramènera pas. */
  ecarte: boolean;
  ecrit: boolean;
};

const un = (db: DatabaseSync, sql: string, ...p: unknown[]): number =>
  Number((db.prepare(sql).get(...p as never[]) as { n: number }).n);

/** Ce qu'on retirerait, ou ce qu'on a retiré. Sans `ecrire`, rien n'est touché. */
export function supprimer(
  db: DatabaseSync, version: string, options: { ecrire?: boolean; raison?: string } = {},
): Consequence {
  const l = db.prepare(`
    SELECT v.id, v.passage_id, v.text_raw, v.locator, v.is_base, v.origin, v.origin_key,
           v.origin_scope,
           e.label AS source, rh.ouvrage AS rh_ouvrage, rh.note AS rh_note
      FROM text_version v
 LEFT JOIN edition e ON e.id = v.edition_id
 LEFT JOIN reader_highlight rh ON rh.version_id = v.id
     WHERE v.id = ?`).get(version) as Record<string, unknown> | undefined;
  if (!l) throw new Introuvable(`aucune citation ne porte l'identifiant ${version}`);

  const passage = String(l.passage_id);
  const restantes = un(db,
    "SELECT count(*) AS n FROM text_version WHERE passage_id = ? AND id <> ?", passage, version);

  // Trois verrous, et il a fallu les trois. Un usage peut citer CETTE version ; il peut
  // ne citer que le passage par une autre ; et — c'est celui qui manquait — il peut ne
  // nommer AUCUNE version, auquel cas il rend le texte de base du passage.
  //
  // Ce troisième cas est le plus fréquent : `citer` sans liste de versions est la forme
  // ordinaire d'un usage, et la fiche l'annonce comme telle. Il ne laissait pourtant
  // aucune trace dans `passage_use_version`, donc il ne bloquait rien : supprimer la
  // citation effaçait le texte sous le raisonnement qui l'employait, et le `claim`
  // survivait en pointant un passage devenu muet. La garantie « une citation employée
  // dans un travail ne s'efface pas » ne tenait que pour l'une des deux formes du même
  // fait.
  const citantes = un(db, "SELECT count(*) AS n FROM passage_use_version WHERE version_id = ?", version);
  const retombantes = l.is_base === 1
    ? un(db, `SELECT count(*) AS n FROM passage_use u
               WHERE u.passage_id = ?
                 AND NOT EXISTS (SELECT 1 FROM passage_use_version WHERE use_id = u.id)`, passage)
    : 0;
  const usages = citantes + retombantes;
  const usagesDuPassage = un(db, "SELECT count(*) AS n FROM passage_use WHERE passage_id = ?", passage);

  const derivees = un(db, "SELECT count(*) AS n FROM text_version WHERE derived_from_id = ?", version);

  const videLePassage = restantes === 0 && usagesDuPassage === 0;
  // Trois tables, une par mode d'ancrage, et aucune carte ne peut figurer dans deux : la
  // somme est un compte de cartes. La carte de thème pend de l'usage, et un usage bloque.
  const cartes =
    un(db, "SELECT count(*) AS n FROM card_cloze WHERE version_id = ?", version) +
    un(db, "SELECT count(*) AS n FROM card_source WHERE version_id = ?", version) +
    un(db, "SELECT count(*) AS n FROM card_confrontation WHERE version_a_id = ? OR version_b_id = ?",
       version, version);
  const c: Consequence = {
    version,
    texte: String(l.text_raw),
    source: l.source === null || l.source === undefined ? null : String(l.source),
    locator: l.locator === null || l.locator === undefined ? null : String(l.locator),
    passage: videLePassage,
    loci: videLePassage ? un(db, "SELECT count(*) AS n FROM locus WHERE passage_id = ?", passage) : 0,
    usages,
    derivees,
    cartes,
    lecture: un(db, "SELECT count(*) AS n FROM ocr_reading WHERE version_id = ?", version) > 0,
    concepts: videLePassage ? un(db, "SELECT count(*) AS n FROM passage_concept WHERE passage_id = ?", passage) : 0,
    dossiers: videLePassage ? un(db, "SELECT count(*) AS n FROM folder_passage WHERE passage_id = ?", passage) : 0,
    origine: l.origin === "zotero_annotation" && l.origin_key ? String(l.origin_key) : null,
    // Toute version recueillie d'une liseuse porte `file_import` ET une ligne de
    // `reader_highlight` : la seconde condition écarte les autres imports de fichier
    // qui viendraient un jour sous la même origine.
    liseuse: l.origin === "file_import" && l.origin_key && l.rh_ouvrage !== null && l.rh_ouvrage !== undefined
      ? { portee: String(l.origin_scope ?? ""), cle: String(l.origin_key), note: !!l.rh_note }
      : null,
    sansBase: restantes > 0 && l.is_base === 1,
    ecarte: false,
    ecrit: false,
  };

  if (!options.ecrire || usages > 0 || derivees > 0) return c;

  const transaction = commencer(db);
  try {
    // La clé de repli, la ligne d'annotation, la lecture du moteur et les cartes partent
    // d'elles-mêmes : elles pendent de la version en CASCADE, et la carte suit sa liaison
    // par déclencheur. Les effacer à la main ici ferait croire que le schéma ne s'en
    // charge pas.
    db.prepare("DELETE FROM text_version WHERE id = ?").run(version);
    if (videLePassage) db.prepare("DELETE FROM passage WHERE id = ?").run(passage);
    // DANS la transaction, et dans l'opération plutôt que dans la commande.
    //
    // C'était le défaut : l'écartement vivait dans la ligne de commande, si bien que
    // supprimer par le code effaçait une citation que l'import suivant recréait. La
    // garantie appartient au geste, pas à l'une de ses façades — une coque, un script,
    // un autre appelant en auraient hérité sans rien y pouvoir.
    // Avec la BIBLIOTHÈQUE : une clé Zotero n'est unique que là, et écarter sans la
    // nommer écartait la même clé dans toutes les autres.
    if (c.origine) {
      ecarter(db, String(l.origin_scope ?? ""), c.origine, options.raison);
      c.ecarte = true;
    }
    // Même raison pour une liseuse : le fichier de l'appareil porte toujours ce
    // surlignage, et le recueil suivant le recréerait.
    if (c.liseuse) {
      ecarterSurlignage(db, c.liseuse.portee, c.liseuse.cle,
        { ouvrage: String(l.rh_ouvrage), texte: c.texte, raison: options.raison ?? null });
      c.ecarte = true;
    }
    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  c.ecrit = true;
  return c;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { retrouver } = await import("./saisie.ts");
  const { reprendre, listerEcartees } = await import("../zotero/ecarter.ts");
  const { reprendreSurlignage, listerSurlignagesEcartes } = await import("../import/liseuse.ts");

  const args = process.argv.slice(2);
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "ecartees", "ecrire", "raison", "reprendre", "trouve", "version"],
    "la suppression aurait visé autre chose — et elle détruit.");
  const arg = lecteur(args);
  const base = baseDemandee(arg("base"));
  const version = arg("version");
  const trouve = arg("trouve");
  const repris = arg("reprendre");
  const lister = drapeau(args, "ecartees");

  if ((!version && !trouve && !repris && !lister) || drapeau(args, "help")) {
    console.error(
      "usage : supprimer --trouve \"mots\" [--ecrire]\n" +
      "        supprimer --version IDENTIFIANT [--ecrire]\n\n" +
      "  Supprime une citation. Sans --ecrire, rien n'est touché : la commande dit ce\n" +
      "  qui disparaîtrait avec elle.\n\n" +
      "  Elle refuse si un usage cite cette version : une citation employée dans un\n" +
      "  chantier ne s'efface pas sous le chantier qui l'emploie. Elle refuse aussi si une\n" +
      "  autre version en dérive : une translittération seule ne translittère plus rien.\n\n" +
      "  Une citation venue de Zotero ou d'une liseuse est en outre ÉCARTÉE : sans ça\n" +
      "  l'import suivant la recrée, et la décision est défaite en silence. L'annotation\n" +
      "  reste entière dans Zotero, le surlignage sur l'appareil — c'est notre lecture\n" +
      "  d'eux qui change.\n\n" +
      "  --ecartees              liste les annotations et surlignages écartés, et pourquoi\n" +
      "  --reprendre CLE         les remet dans le champ de l'import\n" +
      "  --raison \"...\"          le motif gardé au registre\n" +
      "  --base FICHIER          défaut : ibid.db");
    process.exit(2);
  }

  const db = baseOuSortir(base);
  migrer(db);

  if (lister) {
    const e = listerEcartees(db);
    const s = listerSurlignagesEcartes(db);
    if (!e.length && !s.length) console.log("Aucune annotation ni aucun surlignage écarté.");
    if (e.length) {
      console.log("Annotations Zotero écartées :");
      for (const x of e) console.log(`  ${x.origin_key}  ${x.ecartee_at.slice(0, 10)}  ${x.raison ?? "—"}`);
    }
    if (s.length) {
      console.log(`${e.length ? "\n" : ""}Surlignages de liseuse écartés :`);
      for (const x of s)
        console.log(`  ${x.origin_key}  ${x.ecarte_at.slice(0, 10)}  ${x.origin_scope}  ${x.raison ?? "—"}\n` +
                    `      ${x.ouvrage ?? "?"} — « ${x.extrait ?? ""} »`);
    }
    if (e.length + s.length) console.log(`\n${e.length + s.length} écarté(s). Les reprendre : --reprendre CLE`);
    db.close();
  } else if (repris) {
    // La clé dit d'elle-même d'où elle vient : une clé Zotero a huit caractères, une
    // clé de liseuse est une empreinte ou un identifiant Kobo. On essaie les deux
    // registres plutôt que de le faire deviner.
    const z = reprendre(db, repris), l = reprendreSurlignage(db, repris);
    console.log(z || l
      ? `${repris} repris : le prochain ${z ? "import" : "recueil"} le relira.`
      : `${repris} n'était pas écarté — rien à reprendre.`);
    db.close();
  } else {
  let cible = version;
  if (!cible) {
    // Une liste incomplète donnée pour entière est ce que l'invariant 7 interdit.
    const alerte = (await import("./indexer.ts")).avertirIndex(db);
    if (alerte) console.error(`${alerte}\n`);
    const candidates = retrouver(db, trouve!);
    if (candidates.length === 0) {
      console.error(plainteRequeteMuette(trouve!) ?? `Rien pour « ${trouve} ».`);
      db.close(); process.exit(1);
    }
    if (candidates.length > 1) {
      // Supprimer « la première qui répond » effacerait la mauvaise sans le dire, et
      // c'est le geste le moins rattrapable de l'outil.
      console.error(`${candidates.length} citations répondent à « ${trouve} ». Préciser --version :\n`);
      for (const c of candidates)
        console.error(`  ${c.version}  ${c.texte.slice(0, 70)}${c.texte.length > 70 ? "…" : ""}`);
      db.close();
      process.exit(1);
    }
    // Les deux refus ci-dessus laissent passer exactement une candidate.
    cible = candidates[0]!.version;
  }

  const ecrire = drapeau(args, "ecrire");
  // `Introuvable` portait déjà la bonne phrase ; personne ne l'attrapait, et elle
  // sortait sous une pile d'appels. Un identifiant mal recopié est la faute la plus
  // courante de cette commande.
  let c;
  try {
    c = supprimer(db, cible, { ecrire, raison: arg("raison") });
  } catch (e) {
    if (!(e instanceof Introuvable)) throw e;
    console.error((e as Error).message);
    db.close();
    process.exit(1);
  }

  // Chaque ligne n'apparaît que si elle est vraie de CETTE citation. Annoncer « ce que
  // Zotero disait de son annotation » sous une citation saisie à la main, ou « restent
  // l'édition et l'œuvre » quand il n'y en a pas, c'est décrire une autre suppression
  // que celle qu'on va faire.
  const adresses = c.loci === 1 ? "son adresse" : `ses ${c.loci} adresses`;
  const tags = c.concepts === 1 ? "son tag" : `ses ${c.concepts} tags`;
  const dossiers = c.dossiers === 1 ? "sa place dans un dossier" : `sa place dans ${c.dossiers} dossiers`;
  console.log([
    `${c.texte.slice(0, 200)}${c.texte.length > 200 ? "…" : ""}`,
    `  — ${c.source ?? "source non identifiée"}${c.locator ? ` · ${c.locator}` : ""}`,
    "",
    "Partiraient avec elle :",
    "  sa clé de repli",
    ...(c.origine ? [`  ce que Zotero disait de l'annotation ${c.origine}`] : []),
    ...(c.liseuse ? [`  ce que la liseuse disait du surlignage${c.liseuse.note ? ", note du lecteur comprise" : ""}`] : []),
    ...(c.lecture ? ["  ce que le moteur avait lu, et la marque « à vérifier » avec"] : []),
    ...(c.cartes ? [`  ${c.cartes === 1 ? "sa carte de révision" : `ses ${c.cartes} cartes de révision`}` +
                    " — leur journal de réponses reste"] : []),
    ...(c.passage ? [`  son passage${c.loci ? `, et ${adresses}` : ""}` +
                     `${c.concepts ? `, et ${tags}` : ""}${c.dossiers ? `, et ${dossiers}` : ""}` +
                     " — elle en était la seule version"] : []),
    ...(c.sansBase ? ["  son passage garderait ses autres versions, mais plus de texte de base"] : []),
    // Une liseuse nomme son édition d'après le titre du livre : elle ne vient pas de
    // Zotero, et la phrase de Zotero décrivait une autre édition que celle qui reste.
    ...(c.source ? [c.liseuse ? "Reste : l'édition du livre, avec ses autres citations."
                              : "Reste : l'édition, qui vient de Zotero et ne nous appartient pas."] : []),
  ].join("\n"));

  if (c.usages > 0) {
    console.error([
      "",
      `${c.usages} usage(s) citent cette version, nommément ou par le texte de base :`,
      "rien n'a été supprimé.",
      "Une citation employée dans un chantier ne s'efface pas sous le chantier qui",
      "l'emploie. Retirer l'usage d'abord :",
      `    npm run ranger -- --usages --version ${c.version}`,
      "    npm run ranger -- --retirer IDENTIFIANT --ecrire",
    ].join("\n"));
    db.close();
    process.exit(1);
  }
  if (c.derivees > 0) {
    console.error([
      "",
      `${c.derivees} version(s) dérivent de celle-ci — translittération, orthographe`,
      "modernisée — et n'auraient plus de source : rien n'a été supprimé.",
      "Supprimer les dérivées d'abord.",
    ].join("\n"));
    db.close();
    process.exit(1);
  }

  if (!ecrire) {
    console.log("\nRien n'a été supprimé. Relancer avec --ecrire.");
    db.close();
  } else if (c.ecarte && c.liseuse) {
    console.log("\nSupprimée. Le surlignage est écarté : le recueil suivant ne le ramènera pas.");
    console.log(`Le reprendre un jour : npm run supprimer -- --reprendre ${c.liseuse.cle}`);
    db.close();
  } else if (c.ecarte) {
    console.log(`\nSupprimée. L'annotation ${c.origine} est écartée : l'import ne la ramènera pas.`);
    console.log(`La reprendre un jour : npm run supprimer -- --reprendre ${c.origine}`);
    db.close();
  } else {
    console.log("\nSupprimée.");
    db.close();
  }
  }
}
