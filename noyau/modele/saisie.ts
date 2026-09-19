// MOD-1 — la saisie d'une citation.
//
// Le chemin d'écriture manquait : le schéma existait, la lecture existait, mais rien
// n'entrait jamais dans la base hors du jeu d'essai. C'est pourtant le geste que la
// première bibliothèque réelle a désigné — les citations n'arrivent pas par import,
// elles se saisissent.
//
// Un passage, sa version, son adresse s'il y en a une, et la clé de rapprochement
// calculée dans la foulée pour que la citation soit retrouvable immédiatement.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "./id.ts";
import { encoderIntervalle, type Composante } from "./locus.ts";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import { sqlAVerifier, sqlMoteur } from "./ocr.ts";
import { AVIS_MUETTE } from "./indexer.ts";

export type Adresse = {
  systeme: string;
  libelle: string;
  debut: Composante[];
  fin?: Composante[];
};

export type Citation = {
  /** L'édition d'où vient le texte, rapatriée de Zotero — ou rien. */
  edition?: string;
  /** L'œuvre, quand elle est connue sans édition. */
  oeuvre?: string;
  texte: string;
  langue: string;
  role?: "original" | "translation" | "transliteration" | "modernized";
  autorite?: "published" | "own" | "unpublished_other";
  /** La page, la position EPUB — elle appartient à la version, jamais au passage.
   *
   *  NUE, et c'est la convention que tout le reste suppose : « 273 », jamais « p. 273 ».
   *  L'étiquette s'ajoute au RENDU, par `annoncerLocator`, qui seul sait qu'une page
   *  s'annonce « p. » et une position EPUB autrement. La stocker ici la ferait écrire
   *  deux fois — « p. p. 273 » —, et le jeu d'essai le faisait. */
  locator?: string;
  typeLocator?: "page" | "epub_cfi" | "kindle_location" | "other";
  adresse?: Adresse;
  /** Ce qu'une machine a cru lire, quand le texte vient d'une océrisation.
   *
   *  ICI et non dans un second appel, et c'est la raison d'être de ce champ : entre un
   *  `saisir` et un `enregistrerLecture` séparés, il y a un intervalle où la version
   *  existe SANS sa marque « à vérifier ». Un processus qui meurt dans cet intervalle
   *  laisserait un texte de machine passant pour un texte d'humain — la seule chose que
   *  toute cette mécanique existe pour empêcher. Une transaction, donc un champ. */
  ocr?: Lecture;
};

/** Ce qu'un moteur a rendu, tel qu'on le range à côté du texte. */
export type Lecture = {
  moteur: string;
  versionMoteur: string;
  /** La langue DEMANDÉE au moteur, qui n'est pas forcément celle de la version. */
  langue: string;
  confiance?: number;
};

export type Saisie = { passage: string; version: string; locus: string | null };

export class SystemeInconnu extends Error {}
export class EditionInconnue extends Error {}

export function saisir(db: DatabaseSync, c: Citation): Saisie {
  if (!c.texte.trim()) throw new Error("une citation sans texte n'est pas une citation");
  if (c.locator && !c.typeLocator) throw new Error("un locator sans son type n'est pas lisible");

  // Une édition qu'on nomme et que la base ne connaît pas : dit ici, plutôt que par une
  // violation de clé étrangère trois lignes plus bas. C'est la même erreur, et l'une des
  // deux s'explique.
  const ligneEdition = c.edition
    ? db.prepare("SELECT work_id FROM edition WHERE id = ?").get(c.edition) as
        { work_id?: string } | undefined
    : undefined;
  if (c.edition && !ligneEdition)
    throw new EditionInconnue(
      `aucune édition ne porte l'identifiant ${c.edition}.\n` +
      "Les éditions viennent de Zotero : les rapatrier avec `npm run importer`, ou saisir " +
      "sans source.");
  const oeuvre = c.oeuvre ?? ligneEdition?.work_id;

  const passage = ulid(), version = ulid();
  let locus: string | null = null;

  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO passage (id, work_id) VALUES (?,?)").run(passage, oeuvre ?? null);

    if (c.adresse) {
      const forme = db.prepare("SELECT form FROM locus_system WHERE id = ?").get(c.adresse.systeme) as
        { form?: string } | undefined;
      if (!forme?.form)
        throw new SystemeInconnu(
          `système de référence inconnu : ${c.adresse.systeme}\n` +
          "Ceux que la base connaît : " +
          db.prepare("SELECT id FROM locus_system ORDER BY id").all()
            .map((l) => String((l as { id: unknown }).id)).join(", "));
      const bornes = encoderIntervalle(c.adresse.debut, c.adresse.fin ?? c.adresse.debut);
      locus = ulid();
      db.prepare(`INSERT INTO locus (id, passage_id, system_id, form, label, sort_start, sort_end, is_preferred)
                  VALUES (?,?,?,?,?,?,?,1)`)
        .run(locus, passage, c.adresse.systeme, forme.form, c.adresse.libelle,
             bornes.sort_start, bornes.sort_end);
    }

    db.prepare(`INSERT INTO text_version
                (id, passage_id, role, language, text_raw, authority, origin,
                 edition_id, locator, locator_kind, is_base)
                VALUES (?,?,?,?,?,?,'manual',?,?,?,1)`)
      .run(version, passage, c.role ?? "original", c.langue, c.texte,
           c.autorite ?? (c.edition ? "published" : "unpublished_other"),
           c.edition ?? null, c.locator ?? null, c.typeLocator ?? null);

    // La clé se calcule ici plutôt qu'à un passage d'indexeur plus tard : une citation
    // qu'on vient de saisir et qu'on ne retrouve pas donne l'impression que rien n'a
    // été enregistré.
    db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
      .run(version, plier(c.texte), REGLE_VERSION);

    // La marque « à vérifier » naît avec le texte : `reviewed_at` reste nul, et c'est
    // l'absence de date qui porte la marque.
    if (c.ocr)
      db.prepare(`INSERT INTO ocr_reading
                  (version_id, engine, engine_version, language, confidence)
                  VALUES (?,?,?,?,?)`)
        .run(version, c.ocr.moteur, c.ocr.versionMoteur, c.ocr.langue,
             c.ocr.confiance ?? null);

    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { passage, version, locus };
}

export type Trouvee = {
  version: string;
  texte: string;
  langue: string;
  locator: string | null;
  /** Ce que le locator EST. Sans lui, le rendu l'annonçait « p. » quoi qu'il arrive,
   *  et une position EPUB sortait en fausse page. */
  typeLocator: string | null;
  adresse: string | null;
  source: string | null;
  /** De quelle notice Zotero vient la source, quand elle en vient d'une. C'est par là
   *  qu'on retrouve sa forme CSL, et sans ces deux-là il faudrait une seconde requête
   *  par citation rendue. */
  bibliotheque: string | null;
  cleItem: string | null;
  /** La typographie de cette version est déclarée figée : le rendu la laisse telle
   *  quelle. Pour un texte dont l'espacement EST le texte. */
  figee: boolean;
  /** Ce texte vient d'une machine et personne ne l'a encore relu.
   *
   *  Il voyage AVEC la citation, et pas dans une requête à part, pour une raison qui
   *  tient en une phrase : « la marque se voit partout où le texte s'affiche, se cherche
   *  et se rend ». Une marque qu'il faut penser à aller chercher est une marque qu'un
   *  écran sur deux oubliera, et l'invariant 7 dit exactement le contraire — ce qui est
   *  approchant se présente à part et s'annonce comme tel. */
  aVerifier: boolean;
  /** Le moteur qui l'a lu, quand le texte vient d'une océrisation. */
  moteur: string | null;
};

/** Les colonnes d'une citation prête à citer, écrites une seule fois.
 *
 *  Deux appelants les veulent : la recherche par les mots, et la lecture par
 *  identifiant. Recopier la liste ferait deux formes à tenir à la main, donc deux formes
 *  qui divergent — on l'a payé six fois cette semaine. */
const COLONNES = `
    SELECT v.id AS version, v.text_raw AS texte, v.language AS langue, v.locator AS locator,
           v.locator_kind AS type_locator, v.typography_frozen AS figee,
           (SELECT label FROM locus l WHERE l.passage_id = v.passage_id
             ORDER BY l.is_preferred DESC LIMIT 1) AS adresse,
           e.label AS source, e.zotero_library_id AS bibliotheque,
           e.zotero_item_key AS cle_item,
           -- En sous-requêtes et non en jointure : le FROM de ces colonnes est écrit à
           -- chaque appel, et une jointure de plus serait une chose de plus à ne pas
           -- oublier au prochain appelant. Deux lectures par clé primaire ne coûtent rien.
           ${sqlAVerifier("v.id")} AS a_verifier,
           ${sqlMoteur("v.id")} AS moteur`;

const enTrouvee = (l: Record<string, unknown>): Trouvee => ({
  version: String(l.version), texte: String(l.texte), langue: String(l.langue),
  locator: l.locator as string | null,
  typeLocator: l.type_locator as string | null,
  adresse: l.adresse as string | null,
  source: l.source as string | null,
  bibliotheque: l.bibliotheque as string | null,
  cleItem: l.cle_item as string | null,
  figee: l.figee === 1,
  aVerifier: l.a_verifier === 1,
  moteur: l.moteur as string | null,
});

/** Une citation par son identifiant, sans passer par l'index de repli.
 *
 *  La distinction n'est pas théorique : une clé périmée exclut une citation de toute
 *  recherche PAR LE TEXTE, mais elle reste trouvable par un tag ou une collection. La
 *  lire pour la rendre en passant par l'index refusait alors de copier une citation que
 *  l'écran venait d'afficher — une liste qui montre ce qu'elle ne sait pas rendre. */
export function parVersion(db: DatabaseSync, version: string): Trouvee | null {
  const l = db.prepare(`${COLONNES}
      FROM text_version v
 LEFT JOIN edition e ON e.id = v.edition_id
     WHERE v.id = ?`).get(version) as Record<string, unknown> | undefined;
  return l ? enTrouvee(l) : null;
}

/** Retrouver ce qu'on a saisi, avec de quoi le citer. */
export function retrouver(db: DatabaseSync, requete: string): Trouvee[] {
  const cle = plier(requete);
  if (!cle) return [];
  return db.prepare(`${COLONNES}
      FROM text_version_fold f
      JOIN text_version v ON v.id = f.version_id
 LEFT JOIN edition e ON e.id = v.edition_id
     WHERE f.rule_version = ? AND f.fold_key LIKE '%' || ? || '%' ESCAPE '\\'
  ORDER BY v.created_at`)
    .all(REGLE_VERSION, cle.replace(/[\\%_]/g, "\\$&"))
    .map((l) => enTrouvee(l as Record<string, unknown>));
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// Provisoire et assumée comme telle : c'est une béquille jusqu'à ce qu'il y ait une
// coque. Elle existe pour qu'une citation réelle puisse entrer dès ce soir, parce
// qu'aucune n'est jamais entrée.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee } = await import("./entree.ts");
  const { texteEntrant, EntreeIllisible } = await import("./entree.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };
  const base = baseDemandee(arg("base"));
  const bibliotheque = arg("bibliotheque");
  const cleItem = arg("source");
  let texte = "";
  try { texte = texteEntrant(arg); }
  catch (e) {
    if (!(e instanceof EntreeIllisible)) throw e;
    // Pas d'aide entière pour un fichier manquant : la plainte doit tenir sur une
    // ligne, et l'aide reste à un `--help` de distance.
    if (arg("fichier") || arg("texte")) { console.error(e.message); process.exit(2); }
  }

  if (!texte || (!cleItem && !arg("sans-source")) || args.includes("--help")) {
    console.error(
      // Pas de chevrons dans les exemples : sous `cmd`, « < » et « > » sont des
      // redirections, et un exemple copié tel quel va chercher un fichier.
      "usage : citer --bibliotheque ID --source CLE_ITEM [options]\n" +
      "        citer --sans-source [options]\n\n" +
      "  Le texte vient de --texte, de --fichier <chemin>, ou de l'entrée standard.\n\n" +
      "  --langue <étiquette>     grc, fr, hbo, la…  (défaut : fr)\n" +
      "  --page <libellé>         « 273 » — appartient à la version, jamais au passage\n" +
      "  --systeme <id>           stephanus, book-line, diels-kranz, masoretic…\n" +
      "  --composantes \"514 a\"    les rangs de l'adresse, dans l'ordre\n" +
      "  --jusqu-a \"517 a\"        la borne haute, quand la citation en couvre un\n" +
      "                           intervalle : « Il. I, 1–7 » s'écrit --composantes \"1 1\"\n" +
      "                           --jusqu-a \"1 7\", et JAMAIS --composantes \"1-7\", qui\n" +
      "                           se rangerait après tous les rangs numériques\n" +
      "  --libelle \"Rép. 514a\"    comment elle s'écrit\n" +
      "  --base FICHIER           défaut : ibid.db\n\n" +
      "  La clé d'un item se lit dans Zotero, ou avec : npm run reconnaitre.\n\n" +
      "  Exemple, en une seule ligne :\n" +
      "    npm run citer -- --sans-source --langue grc --systeme stephanus " +
      "--composantes \"514 a\" --libelle \"Rep. 514a\" --texte \"...\"");
    process.exit(2);
  }

  const db = baseOuSortir(base);
  migrer(db);

  let edition: string | undefined;
  if (cleItem) {
    if (!bibliotheque) { console.error("--source demande --bibliotheque"); process.exit(2); }
    const { ClientZotero, verifierBibliotheque, CleAbsente, cleZotero } =
      await import("../zotero/client.ts");
    const plainte = verifierBibliotheque(bibliotheque, "users");
    if (plainte) { console.error(plainte); process.exit(2); }
    const { rapatrierParCle } = await import("../zotero/cache.ts");
    const client = new ClientZotero({ bibliotheque, cle: cleZotero() });
    const source = await rapatrierParCle(db, client, bibliotheque, cleItem)
      .catch((e: unknown) => {
        if (!(e instanceof CleAbsente)) throw e;
        console.error(e.message);
        db.close();
        process.exit(1);
      });
    edition = source.edition;
    console.log(`source  ${source.label}`);
  }

  // Les deux bornes se lisent pareil. Une citation réelle est presque toujours un
  // intervalle — « Il. I, 1–7 » est l'un des six cas du jeu d'essai —, et la ligne de
  // commande ne savait pas en exprimer un : seule la borne basse se saisissait. Qui
  // écrivait l'intervalle comme on l'écrit partout, en un seul morceau, obtenait une
  // composante textuelle qui se rangeait après tous les rangs numériques.
  const { rangs, adresseDemandee } = await import("./entree.ts");
  const composantes = rangs(arg("composantes"));
  const jusquA = rangs(arg("jusqu-a"));
  const systeme = arg("systeme");

  // Une adresse refusée est une manœuvre à corriger, pas une panne : son message nomme
  // déjà ce qu'il faut faire, et le noyer sous une pile d'appels le rendrait invisible.
  const { passage, version } = ((): { passage: string; version: string } => {
    try { return poser(); } catch (e) {
      if (e instanceof SystemeInconnu) { console.error(e.message); db.close(); process.exit(1); }
      if (!(e instanceof RangeError)) throw e;
      // Le noyau dit la règle, la ligne de commande dit son geste : un message qui nomme
      // une fonction ne sert à rien devant un terminal.
      console.error(`${(e as Error).message}\n` +
                    '    --composantes "1 1" --jusqu-a "1 7"');
      db.close();
      process.exit(1);
    }
  })();

  function poser() { return saisir(db, {
    edition, texte, langue: arg("langue") ?? "fr",
    // `|| undefined` et non `arg("page")` : une option vide rend la chaîne vide, qui
    // n'est pas `undefined`. La version partait alors avec un locator vide et un type
    // absent, et la base refusait la ligne sur un CHECK — une erreur SQL brute pour une
    // option qu'on a laissée vide.
    ...adresseDemandee(arg),
  }); }

  // Rendre compte de ce qui a été ÉCRIT, et non de ce qu'on croit avoir demandé.
  // Sous `cmd`, un guillemet mangé transforme « 514 a » en « 514 » : le libellé reste
  // juste, la clé de tri devient fausse, et rien ne le dirait.
  const ecrit = db.prepare(`
    SELECT v.language AS langue, v.locator AS page, v.text_raw AS texte,
           e.label AS source,
           l.label AS adresse, l.system_id AS systeme, l.sort_start AS debut, l.sort_end AS fin
      FROM text_version v
 LEFT JOIN edition e ON e.id = v.edition_id
 LEFT JOIN locus l ON l.passage_id = v.passage_id
     WHERE v.id = ?`).get(version) as Record<string, string | null>;

  const lignes = [
    `texte    ${String(ecrit.texte).slice(0, 70)}${String(ecrit.texte).length > 70 ? "…" : ""}`,
    `langue   ${ecrit.langue}`,
    ...(ecrit.source ? [`source   ${ecrit.source}`] : []),
    ...(ecrit.page ? [`page     ${ecrit.page}`] : []),
    ...(ecrit.adresse
      ? [`adresse  ${ecrit.adresse}   [${ecrit.systeme}]`,
         `         clé de tri ${ecrit.debut}${ecrit.fin !== ecrit.debut ? ` → ${ecrit.fin}` : ""}`]
      : ["adresse  aucune"]),
    "",
    `passage  ${passage}`,
    `version  ${version}`,
    "",
    // La clé de repli est montrée parce qu'elle est ce qui rend la citation trouvable.
    // Vide, elle ne le dit pas assez : c'est un avis qu'il faut, au seul moment où
    // l'auteur a encore le texte sous les yeux et peut le recouper.
    ...(plier(texte) === ""
      ? ["", AVIS_MUETTE]
      : [`retrouvable par : ${plier(texte).slice(0, 60)}${plier(texte).length > 60 ? "…" : ""}`]),
  ];
  console.log(lignes.join("\n"));
  db.close();
}
