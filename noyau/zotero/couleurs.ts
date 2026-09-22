// ZOT-2 — la couleur d'une annotation devient un tag.
//
// Des tags LIBRES, décidé au cadrage : le sens d'une couleur est propre à chaque
// lecteur — jaune veut dire « à citer » chez l'un et « à vérifier » chez l'autre —, et
// une facette suppose un vocabulaire partagé. Le tag libre est justement la soupape
// qui accueille un sens qu'on n'a pas encore formulé, et MOD-2 donne le geste qui
// achève le mouvement : promouvoir ce tag dans le thésaurus, le jour où le sens se
// stabilise, sans perdre une seule affectation.
//
// Trois règles tiennent ce module, et aucune n'est cosmétique.
//
//   · Le tag se retrouve par un IDENTIFIANT, jamais par son libellé. L'utilisateur a
//     le droit de renommer « zotero:jaune » en « à citer » ; un import qui chercherait
//     par libellé en recréerait un second, et les affectations se disperseraient entre
//     deux tags qui désignent la même chose.
//   · L'import ne défait QUE ce que l'import a fait. C'est l'origine de l'affectation
//     qui le permet, et c'est ce qui rend vraie la phrase « sans effacer les tags
//     ajoutés localement ».
//   · Une couleur inconnue se range quand même. La palette de Zotero a déjà changé une
//     fois ; un nom manquant ne doit pas faire perdre l'information.

import type { DatabaseSync } from "node:sqlite";
import { creer, affecter, retirer, concept, type Concept } from "../modele/concepts.ts";

/** La palette de Zotero, telle qu'elle sort de l'API. Les noms sont français parce
 *  qu'ils s'affichent ; le code hexadécimal, lui, est ce que Zotero dit, et c'est lui
 *  qui fait l'identité. */
export const PALETTE: Record<string, string> = {
  "#ffd400": "jaune",
  "#ff6666": "rouge",
  "#5fb236": "vert",
  "#2ea8e5": "bleu",
  "#a28ae5": "violet",
  "#e56eee": "magenta",
  "#f19837": "orange",
  "#aaaaaa": "gris",
};

/** Le préfixe dit l'origine, comme le cadrage le demandait : ce tag n'est pas un mot
 *  du domaine, c'est une observation sur la façon dont quelqu'un a lu. En minuscules et
 *  sans espace, pour qu'il se tape en ligne de commande sans guillemets.
 *
 *  L'utilisateur peut le renommer aussitôt : le préfixe est un défaut honnête, pas une
 *  contrainte. Rien ici ne relit ce libellé. */
export function libelle(couleur: string): string {
  const c = couleur.trim().toLowerCase();
  return `zotero:${PALETTE[c] ?? c}`;
}

/** Le tag d'une couleur, créé s'il manque.
 *
 *  Idempotent, et sur l'identifiant : rappelé cent fois, il rend le même tag, même si
 *  l'utilisateur l'a renommé ou promu dans son thésaurus entre-temps. */
export function conceptDeCouleur(db: DatabaseSync, couleur: string): Concept {
  const c = couleur.trim().toLowerCase();
  const deja = db.prepare("SELECT concept_id FROM zotero_couleur WHERE couleur = ?")
    .get(c) as { concept_id?: string } | undefined;
  if (deja?.concept_id) return concept(db, String(deja.concept_id));

  // `creer` rend le tag qui porte déjà ce libellé s'il existe : une base où l'on aurait
  // tapé « zotero:jaune » à la main ne se retrouve pas avec deux tags homonymes — le
  // schéma l'interdit d'ailleurs, et échouer ici serait échouer à l'import.
  const tag = creer(db, libelle(c));
  db.prepare("INSERT INTO zotero_couleur (couleur, concept_id) VALUES (?, ?)").run(c, tag.id);
  return tag;
}

export type Effet = { pose: string | null; retire: string | null };

/** Porte la couleur d'une annotation sur le passage de sa citation.
 *
 *  `ancienne` est la couleur que la base connaissait avant cet import. Quand elle
 *  diffère, le tag de l'ancienne est rétracté — mais seulement s'il vient de l'import.
 *  Une affectation posée à la main survit : elle n'a pas la même origine, et c'est la
 *  base qui le sait, pas la prudence de ce code.
 *
 *  Une annotation sans couleur ne pose rien et ne retire rien de ce qui a été posé
 *  autrement : l'absence de couleur n'est pas une décision de déclassement. */
export function appliquer(
  db: DatabaseSync,
  a: { passage: string; couleur?: string | null; ancienne?: string | null },
): Effet {
  const neuve = a.couleur?.trim().toLowerCase() || null;
  const vieille = a.ancienne?.trim().toLowerCase() || null;
  const effet: Effet = { pose: null, retire: null };

  if (vieille && vieille !== neuve) {
    const ancien = db.prepare("SELECT concept_id FROM zotero_couleur WHERE couleur = ?")
      .get(vieille) as { concept_id?: string } | undefined;
    if (ancien?.concept_id && retirer(db, a.passage, String(ancien.concept_id), { origine: "zotero" }))
      effet.retire = String(ancien.concept_id);
  }
  if (neuve) {
    const tag = conceptDeCouleur(db, neuve);
    affecter(db, a.passage, tag.id, { origine: "zotero" });
    effet.pose = tag.id;
  }
  return effet;
}

export type Recensement = {
  couleur: string;
  concept: Concept;
  /** Toutes les citations qui portent ce tag. */
  passages: number;
  /** Celles que l'import y a posées. L'écart avec le total est ce que l'utilisateur a
   *  ajouté lui-même — et c'est justement ce qu'un import ne rétractera jamais. Donner
   *  le seul total ferait passer son travail pour celui de la machine. */
  importees: number;
};

/** Ce que les couleurs sont devenues : leur tag actuel, renommages compris, et combien
 *  de citations le portent. C'est la réponse à « où sont passées mes couleurs ? », que
 *  ni la palette ni la liste des tags ne donnent à elles seules. */
export function recenser(db: DatabaseSync): Recensement[] {
  return db.prepare("SELECT couleur, concept_id FROM zotero_couleur ORDER BY couleur")
    .all().map((l) => {
      const r = l as { couleur: string; concept_id: string };
      const compter = (ou: string, ...p: string[]) => Number((db.prepare(
        `SELECT count(*) AS n FROM passage_concept WHERE concept_id = ?${ou}`)
        .get(String(r.concept_id), ...p as never[]) as { n: number }).n);
      return {
        couleur: String(r.couleur),
        concept: concept(db, String(r.concept_id)),
        passages: compter(""),
        importees: compter(" AND origine = ?", "zotero"),
      };
    });
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// À part de `classer`, et pas par goût de la symétrie : `couleurs.ts` importe
// `concepts.ts`, donc faire l'inverse depuis la ligne de commande de `classer` créerait
// un cycle — Node l'a refusé en s'arrêtant sur un `await` de haut niveau jamais résolu.
// La frontière est la bonne de toute façon : ce que Zotero dit de nos tags regarde la
// zone Zotero, pas le modèle.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../modele/migrer.ts");
  const args = process.argv.slice(2);
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE],
    "les couleurs auraient été lues dans une autre base.");
  const arg = lecteur(args);

  if (drapeau(args, "help")) {
    console.error(
      "usage : couleurs [--base FICHIER]\n\n" +
      "  Ce que les couleurs d'annotation sont devenues : leur tag actuel, son\n" +
      "  libellé d'aujourd'hui, et combien de citations le portent.\n\n" +
      "  Les tags posés par l'import se renomment et se promeuvent comme les autres :\n" +
      "    npm run classer -- --renommer \"zotero:jaune\" --en \"à citer\"\n" +
      "    npm run classer -- --promouvoir \"à citer\" --sous \"méthode\"\n\n" +
      "  La correspondance pointe un identifiant : après renommage, l'import retrouve\n" +
      "  le même tag et n'en crée pas un second.");
    process.exit(2);
  }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);
  const r = recenser(db);
  if (!r.length) {
    console.log("Aucune couleur importée.");
    console.log("Elles deviennent des tags à l'import : npm run importer -- --bibliotheque ID --ecrire");
  } else {
    for (const x of r)
      console.log(`  ${x.couleur}  ${(PALETTE[x.couleur] ?? "?").padEnd(8)} → ` +
                  `${x.concept.label}  (${x.passages} citation(s)` +
                  (x.passages > x.importees ? `, dont ${x.passages - x.importees} posée(s) à la main` : "") +
                  ")" + (x.concept.nature === "thesaurus" ? "  [thésaurus]" : ""));
    // La palette de Zotero peut changer ; une couleur qu'on ne sait pas nommer se
    // range quand même, sous son code. Le dire évite de croire à une anomalie.
    const inconnues = r.filter((x) => !PALETTE[x.couleur]).length;
    if (inconnues) console.log(`\n${inconnues} couleur(s) hors palette connue, rangée(s) sous leur code.`);
  }
  db.close();
}
