// TYP-1 / MOD-1 — le calcul des clés de rapprochement.
//
// Il ne touche jamais `text_version` : la clé est dérivée, elle vit à part, et sa
// mise à jour ne doit pas faire passer un texte pour modifié.
//
// Rejouable sans condition : ce qui est à jour n'est pas recalculé, ce qui manque ou
// porte une règle ancienne l'est.

import type { DatabaseSync } from "node:sqlite";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import { commencer } from "./transaction.ts";

/** Les versions dont la clé manque ou date d'une règle antérieure. */
export function perimees(db: DatabaseSync): number {
  return db.prepare(`
    SELECT count(*) AS n FROM text_version v
      LEFT JOIN text_version_fold f ON f.version_id = v.id
     WHERE f.version_id IS NULL OR f.rule_version <> ?`).get(REGLE_VERSION)!.n as number;
}

/** Calcule ce qui manque et rend le nombre de clés écrites.
 *
 *  Par lots, et une transaction par lot : une bibliothèque entière ne tient pas en
 *  mémoire, et un réindexage interrompu doit laisser derrière lui ce qu'il a déjà
 *  fait — il est idempotent, donc reprendre coûte ce qui reste et rien de plus. */
export function indexer(db: DatabaseSync, lot = 500): number {
  const aFaire = db.prepare(`
    SELECT v.id AS id, v.text_raw AS text_raw FROM text_version v
      LEFT JOIN text_version_fold f ON f.version_id = v.id
     WHERE f.version_id IS NULL OR f.rule_version <> ?
     LIMIT ?`);

  const ecrire = db.prepare(`
    INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?, ?, ?)
    ON CONFLICT (version_id) DO UPDATE
       SET fold_key = excluded.fold_key,
           rule_version = excluded.rule_version,
           computed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`);

  let total = 0;
  for (;;) {
    const lignes = aFaire.all(REGLE_VERSION, lot);
    if (lignes.length === 0) return total;
    const transaction = commencer(db);
    try {
      for (const l of lignes) ecrire.run(String(l.id), plier(String(l.text_raw)), REGLE_VERSION);
      transaction.valider();
    } catch (e) {
      transaction.annuler();
      throw e;
    }
    total += lignes.length;
  }
}

/** L'avertissement à donner avant tout résultat, ou rien.
 *
 *  L'invariant 7 est en jeu, et directement : « ce qui est donné pour une liste de
 *  résultats l'est intégralement ». Une clé périmée est exclue des recherches — c'est
 *  voulu, une clé produite par une règle ancienne ne doit pas répondre pour la
 *  nouvelle —, mais alors la liste rendue est INCOMPLÈTE, et le taire la donnerait
 *  pour entière.
 *
 *  Le cas arrive à chaque amélioration de la règle de pliage. La version 2, qui recolle
 *  les mots coupés en fin de ligne, a périmé d'un coup toutes les clés de toutes les
 *  bases existantes. */
export function avertirIndex(db: DatabaseSync): string | null {
  const n = perimees(db);
  return n === 0 ? null
    : `${n} citation(s) ont une clé périmée et n'apparaissent dans AUCUN résultat.\n` +
      "Cette liste est donc incomplète. La compléter : npm run indexer";
}

/** Les citations dont la clé de rapprochement est VIDE : aucun mot ne les retrouvera.
 *
 *  Ce n'est pas un index en retard, et c'est ce qui le rend plus sournois. La clé est à
 *  jour, elle est simplement vide — parce que le texte ne contient que des signes que la
 *  règle de pliage retire : un tiret, une suite de tirets, une ligne de caractères sans
 *  largeur. Un surlignage de Zotero qui n'attrape qu'un cadratin, un clipping qui ne
 *  garde qu'un ornement.
 *
 *  La citation existe, elle s'affiche, elle se cite, elle se range dans une collection —
 *  et elle ne remontera JAMAIS d'une recherche par les mots. Aucun avertissement ne
 *  couvrait ce cas : `avertirIndex` parle de ce qui est périmé, or rien ici ne l'est.
 *
 *  On ne refuse pas pour autant. L'invariant 1 dit que `text_raw` est ce que la source
 *  portait, et un surlignage d'un seul tiret est un geste réel, maladroit mais réel : le
 *  perdre serait pire que le garder muet. Ce qui manquait n'est pas un refus, c'est que
 *  ça se SACHE — au moment où on l'écrit, et partout où l'on compte ce que la base
 *  contient. */
export function muettes(db: DatabaseSync): number {
  return db.prepare(
    "SELECT count(*) AS n FROM text_version_fold WHERE rule_version = ? AND fold_key = ''")
    .get(REGLE_VERSION)!.n as number;
}

/** Vrai si CETTE citation ne se retrouvera par aucun mot. Sert à le dire au moment de
 *  l'écrire, qui est le seul moment où l'auteur peut encore la recouper. */
export function estMuette(db: DatabaseSync, version: string): boolean {
  const l = db.prepare("SELECT fold_key k FROM text_version_fold WHERE version_id = ?")
    .get(version) as { k?: string } | undefined;
  return l !== undefined && l.k === "";
}

export const AVIS_MUETTE =
  "Cette citation ne se retrouvera par AUCUN mot : son texte ne contient que des signes\n" +
  "que la règle de rapprochement retire. Elle reste citable et rangeable ; la recouper\n" +
  "sur un fragment qui porte des mots la rendrait trouvable.";

// `%` et `_` sont les jokers de LIKE. Les laisser passer rendait « % » égal à toute la
// base et faisait de « a_b » un motif qui attrape « axb ».
const ECHAPPE_LIKE = /[\\%_]/g;

/** Les versions dont le texte se rapproche de la requête, sous la règle courante.
 *
 *  Provisoire, et assumé comme tel : c'est une recherche par sous-chaîne, qui sert à
 *  prouver que la règle s'applique des deux côtés. La vraie recherche — mots,
 *  locutions, classement — est l'affaire de RCH-1. */
export function chercher(db: DatabaseSync, requete: string): string[] {
  // Chercher contre un index en retard, c'est rendre moins que ce qui existe sans
  // rien dire. C'est le défaut que ce chantier interdit : on refuse plutôt.
  const enRetard = perimees(db);
  if (enRetard > 0)
    throw new Error(`${enRetard} version(s) non indexée(s) : appeler indexer() avant de chercher`);

  const cle = plier(requete);
  // Une requête vide ne veut pas dire « tout » : elle ne veut rien dire.
  if (cle === "") return [];

  return db.prepare(`
    SELECT version_id FROM text_version_fold
     WHERE rule_version = ? AND fold_key LIKE '%' || ? || '%' ESCAPE '\\'`)
    .all(REGLE_VERSION, cle.replace(ECHAPPE_LIKE, "\\$&")).map((l) => String(l.version_id));
}

// ─── ligne de commande ────────────────────────────────────────────────────────
//
// Elle agit sans `--ecrire`, contrairement à l'import, à `oublier` et à `supprimer`.
// Ce n'est pas une inconséquence : ces commandes-là touchent ce qui est à
// l'utilisateur, celle-ci ne recalcule qu'une donnée DÉRIVÉE, déjà périmée, qu'aucun
// texte ne perd. Exiger un drapeau pour réparer ce qui est cassé serait une friction
// sans contrepartie — et l'utilisateur arrive ici parce qu'une autre commande vient de
// lui dire que son index est en retard.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const args = process.argv.slice(2);
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE],
    "l'indexation aurait porté sur une autre base.");
  const arg = lecteur(args);

  if (drapeau(args, "help")) {
    console.error(
      "usage : indexer [--base FICHIER]\n\n" +
      "  Recalcule les clés de rapprochement qui manquent ou qui datent d'une règle\n" +
      "  antérieure. Rejouable, et interrompable : ce qui est fait reste fait.\n\n" +
      "  Aucun texte n'est touché — la clé est dérivée et vit à part.");
    process.exit(2);
  }

  // Le chemin peut rester positionnel : c'est ainsi qu'il était, et le casser
  // gratuitement n'apporte rien.
  const db = baseOuSortirNommee(arg("base") ?? args.find((a) => !a.startsWith("--")));
  migrer(db);
  const avant = perimees(db);
  if (avant === 0) console.log("Toutes les clés sont à jour.");
  else {
    const faites = indexer(db);
    const reste = perimees(db);
    console.log(`${avant} clé(s) à recalculer — ${faites} écrite(s)` +
                (reste ? `, ${reste} encore en retard` : ", aucune en retard"));
  }
  // Après le compte, et quel que soit le travail fait : une clé vide n'est pas en
  // retard, elle est à jour et muette. Personne ne la verrait sans cette ligne.
  const sansMots = muettes(db);
  if (sansMots)
    console.log(`\n${sansMots} citation(s) ne se retrouvent par aucun mot : leur texte ne ` +
                "porte que des signes\nque la règle de rapprochement retire.");
  db.close();
}
