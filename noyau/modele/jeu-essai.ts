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
import { type Composante } from "./locus.ts";
import { saisir } from "./saisie.ts";
import { versionner } from "./versionner.ts";
import { adresser } from "./adresser.ts";
import { oeuvreDeTitre, auteurDeNom } from "./oeuvres.ts";
import { nommerEdition } from "./editions.ts";
import { Refusable } from "../refus.ts";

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
  /** Qui a fait cette version. Par la porte, comme tout le reste : le jeu d'essai est le
   *  premier à ÉCRIRE `text_version_creator`, et il le fait sans SQL. */
  traducteur?: string;
  traducteurTri?: string;
};
type Adresse = {
  system: string;
  // Pas de `form` : elle se lit dans `locus_system`, et la déclarer ici la laissait
  // contredire la base. C'est la porte qui la dérive maintenant.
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
    adresses: [{ system: "stephanus", label: "Rép. 514a", debut: [514, "a"], preferee: true }],
    versions: [
      { role: "original", language: "grc", text_raw: "Μετὰ ταῦτα δή, εἶπον, ἀπείκασον…", authority: "published", is_base: true },
      { role: "translation", language: "fr", text_raw: "Représente-toi maintenant…", authority: "published", edition: "chambry", locator: "273", locator_kind: "page", traducteur: "Émile Chambry", traducteurTri: "Chambry, Émile" },
      { role: "translation", language: "en", text_raw: "And now, I said, let me show…", authority: "published", locator: "193", locator_kind: "page", traducteur: "Benjamin Jowett", traducteurTri: "Jowett, Benjamin" },
    ],
  },
  {
    cle: "colere",
    oeuvre: "Iliade",
    auteur: "Homère",
    adresses: [{ system: "book-line", label: "Il. I, 1–7", debut: [1, 1], fin: [1, 7], preferee: true }],
    versions: [{ role: "original", language: "grc", text_raw: "Μῆνιν ἄειδε, θεά…", authority: "published", is_base: true }],
  },
  {
    cle: "fleuve",
    oeuvre: "Fragments",
    auteur: "Héraclite",
    // Un fragment n'a pas d'édition : c'est le cas qui interdisait une page sur la
    // citation, et il n'a rien d'exceptionnel.
    adresses: [{ system: "diels-kranz", label: "DK 22 B 12", debut: [22, "B", 12], preferee: true }],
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
      { system: "masoretic", label: "Ps 51, 1", debut: [51, 1], preferee: true },
      { system: "vulgate", label: "Ps 50, 1", debut: [50, 1] },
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
    adresses: [{ system: "papyrus-inventory", label: "P.Oxy. 1234", preferee: true }],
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

export class BaseHabitee extends Refusable {}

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
 *  écrivait dans `ibid.db` par défaut, comme tous les outils du noyau — sauf que les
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

  for (const cas of CAS) {
    const oeuvre = cas.oeuvre ? oeuvreDeTitre(db, cas.oeuvre, cas.tri) : undefined;
    if (oeuvre && cas.auteur) auteurDeNom(db, oeuvre, cas.auteur, cas.auteurTri);

    const editions = new Map<string, string>();
    for (const [cle, label] of Object.entries(cas.editions ?? {}))
      editions.set(cle, nommerEdition(db, label, oeuvre ?? null));

    // La version de base est la PREMIÈRE, et le jeu le déclarait deux fois — par son
    // rang et par `is_base`. Une donnée dite deux fois finit par se contredire : c'est
    // vérifié ici plutôt que supposé.
    const [base, ...suite] = cas.versions;
    if (!base?.is_base)
      throw new Error(`${cas.cle} : la première version doit être la base`);
    if (suite.some((v) => v.is_base))
      throw new Error(`${cas.cle} : une seule base par passage`);

    // De même pour l'adresse préférée : `saisir` pose la sienne comme préférée, et les
    // suivantes viennent par `adresser`. Le jeu doit donc mettre la préférée en tête.
    const [premiere, ...autresAdresses] = cas.adresses;
    if (premiere && !premiere.preferee)
      throw new Error(`${cas.cle} : la première adresse doit être la préférée`);
    if (autresAdresses.some((a) => a.preferee))
      throw new Error(`${cas.cle} : une seule adresse préférée`);

    const posee = saisir(db, {
      texte: base.text_raw, langue: base.language, role: base.role,
      autorite: base.authority,
      ...(oeuvre ? { oeuvre } : {}),
      ...(base.edition ? { edition: editions.get(base.edition)! } : {}),
      ...(base.locator
        ? { locator: base.locator, typeLocator: base.locator_kind } : {}),
      ...(premiere
        ? { adresse: {
              systeme: premiere.system, libelle: premiere.label,
              debut: premiere.debut ?? [],
              ...(premiere.fin ? { fin: premiere.fin } : {}),
            } }
        : {}),
    });

    // LA SEULE ÉCRITURE DIRECTE QUI RESTE, ET ELLE EST DÉLIBÉRÉE. `origin` dit d'OÙ le
    // texte est venu ; une porte de saisie à la main écrit « manual » en dur, et c'est
    // juste — lui laisser déclarer qu'un texte vient d'une annotation Zotero, ce serait
    // offrir de forger une provenance. Le seul chemin honnête vers `zotero_annotation`
    // est l'import, qui demande une bibliothèque et le réseau. Le jeu d'essai écrit donc
    // ce champ-là lui-même : c'est exactement ce qu'une fixture a le droit de faire —
    // poser un état que le produit ne doit PAS savoir produire.
    if (base.origin && base.origin !== "manual")
      db.prepare("UPDATE text_version SET origin = ?, origin_key = ? WHERE id = ?")
        .run(base.origin, base.origin_key ?? null, posee.version);

    const versions = [posee.version];
    for (const v of suite)
      versions.push(versionner(db, {
        passage: posee.passage, texte: v.text_raw, langue: v.language,
        role: v.role, autorite: v.authority,
        ...(v.traducteur ? { traducteur: v.traducteur, traducteurTri: v.traducteurTri } : {}),
        ...(v.edition ? { edition: editions.get(v.edition)! } : {}),
        ...(v.locator ? { locator: v.locator, typeLocator: v.locator_kind } : {}),
      }));

    for (const a of autresAdresses)
      adresser(db, {
        passage: posee.passage, systeme: a.system, libelle: a.label,
        debut: a.debut ?? [], ...(a.fin ? { fin: a.fin } : {}),
      });

    sortie[cas.cle] = { passage: posee.passage, versions };
  }
  return sortie;
}

// Chargeable en ligne de commande, comme tout ce qui est dans le noyau.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir } = await import("./entree.ts");
  // Pas de base par défaut, et c'est le fond de l'affaire : `ibid.db` était le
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
