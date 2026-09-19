// MOD-1 — le jeu d'essai.
//
// Six cas, choisis pour que le schéma ait à tenir ce qui le mettrait en défaut, et
// non pour montrer qu'il marche. Ensemble ils couvrent les quatre formes de locus,
// l'intervalle, la coexistence de deux systèmes sur un même passage, l'absence de
// locus, et la distinction entre une version publiée et une version personnelle.
//
//   caverne     Rép. 514a         canonique, ponctuel, trois versions, une édition
//   colere      Il. I, 1–7        hiérarchique, intervalle
//   fleuve      DK 22 B 12        identifiant de corpus, sans édition, traduction perso
//   miserere    Ps 51 = Ps 50     deux systèmes sur le même passage
//   papyrus     P.Oxy. 1234       opaque, sans clé de tri, système à lui
//   surlignage  —                 aucun locus : une annotation importée
//
// Le psautier plutôt que la Genèse pour le cas des deux systèmes : la Genèse est
// numérotée pareil partout, alors que la Vulgate fusionne deux psaumes et décale tout
// le reste d'un rang. Le Miserere est le 51 de l'hébreu et le 50 de la Vulgate.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { cleDeTri, encoderIntervalle, type Composante } from "./locus.ts";

type Version = {
  role: "original" | "translation" | "transliteration" | "modernized";
  language: string;
  text_raw: string;
  authority: "published" | "own" | "unpublished_other";
  origin?: "manual" | "zotero_annotation" | "file_import";
  origin_key?: string;
  locator?: string;
  locator_kind?: "page" | "epub_cfi" | "kindle_location" | "other";
  edition?: string;
  is_base?: boolean;
};
type Adresse = {
  system: string;
  form: "hierarchical" | "canonical" | "corpus_id" | "opaque";
  label: string;
  debut?: Composante[];
  fin?: Composante[];
  preferee?: boolean;
};
type Cas = {
  cle: string;
  oeuvre: string | null;
  // Forme sous laquelle on classe, et non forme repliée : trier n'est pas
  // rapprocher. La collation véritable est l'affaire de TYP.
  tri?: string;
  auteur?: string;
  auteurTri?: string;
  editions?: Record<string, string>;
  adresses: Adresse[];
  versions: Version[];
};

export const CAS: Cas[] = [
  {
    cle: "caverne",
    oeuvre: "La République",
    tri: "République, La",
    auteur: "Platon",
    editions: { chambry: "Les Belles Lettres, 1932" },
    adresses: [{ system: "stephanus", form: "canonical", label: "Rép. 514a", debut: [514, "a"], preferee: true }],
    versions: [
      { role: "original", language: "grc", text_raw: "Μετὰ ταῦτα δή, εἶπον, ἀπείκασον…", authority: "published", is_base: true },
      { role: "translation", language: "fr", text_raw: "Représente-toi maintenant…", authority: "published", edition: "chambry", locator: "273", locator_kind: "page" },
      { role: "translation", language: "en", text_raw: "And now, I said, let me show…", authority: "published", locator: "193", locator_kind: "page" },
    ],
  },
  {
    cle: "colere",
    oeuvre: "Iliade",
    auteur: "Homère",
    adresses: [{ system: "book-line", form: "hierarchical", label: "Il. I, 1–7", debut: [1, 1], fin: [1, 7], preferee: true }],
    versions: [{ role: "original", language: "grc", text_raw: "Μῆνιν ἄειδε, θεά…", authority: "published", is_base: true }],
  },
  {
    cle: "fleuve",
    oeuvre: "Fragments",
    auteur: "Héraclite",
    // Un fragment n'a pas d'édition : c'est le cas qui interdisait une page sur la
    // citation, et il n'a rien d'exceptionnel.
    adresses: [{ system: "diels-kranz", form: "corpus_id", label: "DK 22 B 12", debut: [22, "B", 12], preferee: true }],
    versions: [
      { role: "original", language: "grc", text_raw: "ποταμοῖσι τοῖσιν αὐτοῖσιν ἐμβαίνουσιν…", authority: "published", is_base: true },
      // Traduction personnelle : aucune édition, et l'autorité le dit sans qu'on ait
      // à interpréter un `edition_id` nul.
      { role: "translation", language: "fr", text_raw: "À ceux qui descendent dans les mêmes fleuves…", authority: "own" },
    ],
  },
  {
    cle: "miserere",
    oeuvre: "Psaumes",
    adresses: [
      { system: "masoretic", form: "hierarchical", label: "Ps 51, 1", debut: [51, 1], preferee: true },
      { system: "vulgate", form: "hierarchical", label: "Ps 50, 1", debut: [50, 1] },
    ],
    versions: [
      { role: "original", language: "hbo", text_raw: "חָנֵּנִי אֱלֹהִים כְּחַסְדֶּךָ", authority: "published", is_base: true },
      { role: "translation", language: "la", text_raw: "Miserere mei, Deus, secundum magnam misericordiam tuam", authority: "published" },
    ],
  },
  {
    cle: "papyrus",
    oeuvre: "Fragment adespote",
    // Forme opaque : une cote d'inventaire n'a aucun ordre textuel à retrouver, et
    // le schéma l'assume au lieu d'inventer un tri qui mentirait.
    adresses: [{ system: "papyrus-inventory", form: "opaque", label: "P.Oxy. 1234", preferee: true }],
    versions: [{ role: "original", language: "grc", text_raw: "] ἀνδρὸς [", authority: "unpublished_other", is_base: true }],
  },
  {
    cle: "surlignage",
    oeuvre: "Vies des douze Césars",
    auteur: "Suétone",
    // Aucune adresse : une annotation importée n'apporte qu'une position dans une
    // édition, et la position appartient à la version. C'est le cas majoritaire dès
    // qu'on importe, et c'est ce qui rend MOD-3 nécessaire.
    adresses: [],
    versions: [{
      role: "translation", language: "fr", text_raw: "Il ajouta au calendrier…",
      authority: "published", origin: "zotero_annotation", origin_key: "ABCD2345/XYZ789",
      locator: "epubcfi(/6/14[chap05]!/4/2/16)", locator_kind: "epub_cfi", is_base: true,
    }],
  },
];

export type Charge = Record<string, { passage: string; versions: string[] }>;

export class BaseHabitee extends Error {}

/** Charge le jeu dans une base migrée et VIDE. Aucune intervention : tout ce qu'il faut
 *  est ici, y compris les œuvres, les personnes et les éditions.
 *
 *  Le refus d'une base habitée est la moitié utile du geste. Un second chargement était
 *  déjà repoussé, mais par accident : la clé d'origine du surlignage est unique, et le
 *  second passage butait dessus. Une base qui porte du VRAI travail, elle, n'a aucune
 *  clé en commun avec le jeu — les six cas s'y ajoutaient sans un mot, mêlés au reste et
 *  impossibles à retrouver, puisque rien ne garde la liste de leurs identifiants.
 *
 *  Le chemin par lequel on y arrivait tenait en une touche : la ligne de commande
 *  écrivait dans `sitacion.db` par défaut, comme tous les outils du noyau — sauf que les
 *  autres demandent `--ecrire`, et que celui-ci écrit pour toute réponse. */
export function charger(db: DatabaseSync): Charge {
  const n = Number((db.prepare("SELECT count(*) AS n FROM passage").get() as { n: number }).n);
  if (n > 0)
    throw new BaseHabitee(
      `cette base porte déjà ${n} passage(s) : le jeu d'essai s'y mêlerait sans qu'on ` +
      "puisse l'en retirer.\nLe charger dans une base neuve.");

  db.exec("BEGIN");
  try {
    const charge = poser(db);
    db.exec("COMMIT");
    return charge;
  } catch (e) {
    // Un jeu d'essai à moitié chargé est pire qu'un jeu absent : on croit l'avoir.
    db.exec("ROLLBACK");
    throw e;
  }
}

function poser(db: DatabaseSync): Charge {
  const sortie: Charge = {};
  const personnes = new Map<string, string>();

  for (const cas of CAS) {
    let workId: string | null = null;
    if (cas.oeuvre) {
      workId = ulid();
      db.prepare("INSERT INTO work (id, title, sort_title) VALUES (?,?,?)")
        .run(workId, cas.oeuvre, cas.tri ?? cas.oeuvre);
      if (cas.auteur) {
        let p = personnes.get(cas.auteur);
        if (!p) {
          p = ulid();
          personnes.set(cas.auteur, p);
          db.prepare("INSERT INTO person (id, name, sort_name) VALUES (?,?,?)")
            .run(p, cas.auteur, cas.auteurTri ?? cas.auteur);
        }
        db.prepare("INSERT INTO work_creator (work_id, person_id, role, rank) VALUES (?,?,'author',0)").run(workId, p);
      }
    }

    const editions = new Map<string, string>();
    for (const [cle, label] of Object.entries(cas.editions ?? {})) {
      const id = ulid();
      editions.set(cle, id);
      db.prepare("INSERT INTO edition (id, work_id, label) VALUES (?,?,?)").run(id, workId, label);
    }

    const passage = ulid();
    db.prepare("INSERT INTO passage (id, work_id) VALUES (?,?)").run(passage, workId);

    for (const a of cas.adresses) {
      const bornes = a.form === "opaque"
        ? { sort_start: null, sort_end: null }
        : encoderIntervalle(a.debut!, a.fin ?? a.debut!);
      db.prepare(`INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end, is_preferred)
                  VALUES (?,?,?,?,?,?,?,?)`)
        .run(ulid(), passage, a.system, a.form, a.label, bornes.sort_start, bornes.sort_end, a.preferee ? 1 : 0);
    }

    const versions: string[] = [];
    for (const v of cas.versions) {
      const id = ulid();
      versions.push(id);
      db.prepare(`INSERT INTO text_version
                  (id, passage_id, role, language, text_raw, authority, origin, origin_key,
                   edition_id, locator, locator_kind, is_base)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, passage, v.role, v.language, v.text_raw, v.authority, v.origin ?? "manual",
             v.origin_key ?? null, v.edition ? editions.get(v.edition)! : null,
             v.locator ?? null, v.locator_kind ?? null, v.is_base ? 1 : 0);
    }
    sortie[cas.cle] = { passage, versions };
  }
  return sortie;
}

// Chargeable en ligne de commande, comme tout ce qui est dans le noyau.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir } = await import("./entree.ts");
  // Pas de base par défaut, et c'est le fond de l'affaire : `sitacion.db` était le
  // défaut, et taper la commande sans argument suffisait à mêler six cas d'essai au
  // travail réel.
  const chemin = process.argv[2];
  if (!chemin || chemin.startsWith("--")) {
    console.error(
      "usage : jeu-essai FICHIER.db\n\n" +
      "  Charge les six cas d'essai dans une base NEUVE. Le chemin est exigé : ce\n" +
      "  qu'on charge ici ne se retire pas d'une base qui porte du vrai travail.");
    process.exit(2);
  }
  const db = baseOuSortir(chemin);
  migrer(db);
  try {
    const charge = charger(db);
    console.log(`chargé : ${Object.keys(charge).join(", ")}`);
  } catch (e) {
    if (!(e instanceof BaseHabitee)) throw e;
    console.error((e as Error).message);
    db.close();
    process.exit(1);
  }
  db.close();
}
