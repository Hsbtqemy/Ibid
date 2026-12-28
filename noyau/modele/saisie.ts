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
import { oeuvreDeTitre, auteurDeNom, nomCourt } from "./oeuvres.ts";
import { lignePublication } from "./publication.ts";
import { commencer } from "./transaction.ts";
import { plainteDuLocator } from "../rendu/formes.ts";
import { plainteDeLangue, avisDeLangue, LangueMalformee } from "../typo/langue.ts";
import { traducteurDeNom, traducteursDe, abreger, sqlAbreviation } from "./oeuvres.ts";
import { sqlMarques, trierMarques, poserMarques, type Marque } from "./mise-en-forme.ts";
import { Refusable } from "../refus.ts";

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
  /** Qui a fait cette version, quand ce n'est pas un original : une traduction saisie
   *  seule — le cas courant — a une traductrice, et l'invariant 4 dit qu'elle est à
   *  nous. Créée si elle manque ; `traducteurTri` est la forme sous laquelle on la RANGE. */
  traducteur?: string;
  traducteurTri?: string;
  /** « À vérifier », posé à la main à la saisie : on a recopié vite et on veut reprendre
   *  au livre. Dans la même insertion que le texte, pour la même raison que `ocr`. */
  aVerifier?: boolean;
  /** L'italique, le gras, « je souligne » et le surlignage, à côté du texte nu. */
  marques?: readonly Marque[];
  /** La note du lecteur sur le passage (`passage.note`) : ses mots, jamais ceux du texte. */
  note?: string;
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

export class SystemeInconnu extends Refusable {}
/** Des rangs donnés à une cote, ou refusés à un lieu du texte : dans les deux cas
 *  l'adresse et son système ne parlent pas du même genre de lieu. */
export class LocusSansOrdre extends Refusable {}
export class EditionInconnue extends Refusable {}
// Nommés, et c'est ce qui décide de leur sort. La règle du dépôt est écrite en tête de la
// couture : « les refus que le noyau nomme deviennent des réponses lisibles ; ce qui n'est
// pas nommé remonte ». Ces deux-là étaient des `Error` nues — devant un terminal, une
// commande les arrêtait avant `saisir` ; depuis un écran, la faute la plus ordinaire de
// toutes, un texte vide, serait sortie en 500 avec une pile d'appels.
export class CitationVide extends Refusable {}
export class LocatorSansType extends Refusable {}
export class RoleInconnue extends Refusable {}
export class AutoriteInconnue extends Refusable {}

/** Les quatre rôles que le schéma admet, et le seul endroit qui les liste.
 *
 *  ICI, à la porte principale, et non chez `versionner` où ils vivaient : cette porte-là
 *  est venue après, et son commentaire affirmait déjà que « toutes les portes en
 *  héritent » — ce qui était faux de celle-ci, la seule que tout le monde emprunte. */
export const ROLES = ["original", "translation", "transliteration", "modernized"] as const;

/** Les trois autorités que le schéma admet. Écrites ici plutôt que devinées d'un CHECK :
 *  un refus doit pouvoir les NOMMER. */
export const AUTORITES = ["published", "own", "unpublished_other"] as const;

/** Le vocabulaire d'une version, contrôlé pour les DEUX portes.
 *
 *  Ce que la base contrôle, la commande doit le nommer : sans ça, un rôle inventé sort en
 *  `CHECK constraint failed` avec la pile. */
export function verifierVocabulaire(
  role: string | undefined, autorite: string | undefined,
): void {
  if (role && !(ROLES as readonly string[]).includes(role))
    throw new RoleInconnue(`rôle inconnu : ${role}\nCeux qui existent : ${ROLES.join(", ")}`);
  if (autorite && !(AUTORITES as readonly string[]).includes(autorite))
    throw new AutoriteInconnue(
      `autorité inconnue : ${autorite}\nCelles qui existent : ${AUTORITES.join(", ")}`);
}
/** Un locator qui porte déjà l'étiquette que le rendu lui ajoutera. */
export class LocatorEtiquete extends Refusable {}

/** Les systèmes de référence que la base connaît.
 *
 *  Une seule lecture, pour que le refus de `saisir` et la liste qu'un écran propose ne
 *  puissent pas se contredire — et parce que la liste EST le refus, en positif : qui
 *  choisit dans une liste ne se trompe pas de système. */
export function systemes(db: DatabaseSync): Array<{ id: string; libelle: string; forme: string }> {
  return db.prepare("SELECT id, label, form FROM locus_system ORDER BY label")
    .all().map((l) => {
      const r = l as { id: unknown; label: unknown; form: unknown };
      return { id: String(r.id), libelle: String(r.label), forme: String(r.form) };
    });
}


/** L'autorité qu'on suppose faute de la connaître.
 *
 *  Une édition connue veut dire qu'on cite un texte publié ; sans édition, on ne sait
 *  pas si c'est une traduction personnelle ou un inédit reçu d'ailleurs, et
 *  `unpublished_other` est le seul des trois qui ne prétende rien. Extrait ici parce que
 *  `versionner` pose la même question, et qu'une seconde copie aurait divergé. */
export const autoriteParDefaut = (edition: string | null | undefined) =>
  edition ? "published" as const : "unpublished_other" as const;

export function saisir(db: DatabaseSync, c: Citation): Saisie {
  if (!c.texte.trim()) throw new CitationVide("une citation sans texte n'est pas une citation");
  if (c.locator && !c.typeLocator) throw new LocatorSansType("un locator sans son type n'est pas lisible");
  // La langue AVANT tout le reste : elle décide du sens d'écriture, de la collation et
  // de ce qu'une recherche par langue rend. « francais » et « fr » font deux langues, et
  // la recherche restreinte à l'une rend moins que ce qu'on demande — en silence.
  verifierVocabulaire(c.role, c.autorite);

  const langueFautive = plainteDeLangue(c.langue);
  if (langueFautive) throw new LangueMalformee(langueFautive);

  const etiquete = c.locator ? plainteDuLocator(c.locator, c.typeLocator ?? null) : null;
  if (etiquete) throw new LocatorEtiquete(etiquete);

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
      "  Les lister : npm run editions\n" +
      "  Les rapatrier de Zotero : npm run importer\n" +
      '  En nommer une que Zotero ne connaît pas : npm run editions -- --nommer "…"');
  const oeuvre = c.oeuvre ?? ligneEdition?.work_id;

  const passage = ulid(), version = ulid();
  let locus: string | null = null;

  const transaction = commencer(db);
  try {
    db.prepare("INSERT INTO passage (id, work_id, note) VALUES (?,?,?)")
      .run(passage, oeuvre ?? null, c.note?.trim() || null);

    if (c.adresse) {
      const forme = db.prepare("SELECT form FROM locus_system WHERE id = ?").get(c.adresse.systeme) as
        { form?: string } | undefined;
      if (!forme?.form)
        throw new SystemeInconnu(
          `système de référence inconnu : ${c.adresse.systeme}\n` +
          "Ceux que la base connaît : " +
          systemes(db).map((x) => x.id).join(", "));
      // LA FORME OPAQUE N'A PAS DE CLÉ, et c'est le schéma qui l'exige : son CHECK veut
      // `sort_start IS NULL`. La saisie encodait pourtant un intervalle dans tous les
      // cas, ce qui fermait la porte à un papyrus par les deux bouts — sans rangs, une
      // `RangeError` sur « un locus ordonnable a au moins une composante » ; avec des
      // rangs, la violation du CHECK en erreur SQL brute. Aucun des deux messages ne
      // nommait la cause, et le système `papyrus-inventory` était dans la base depuis
      // la première migration.
      //
      // Découvert en montant une base d'épreuve par la porte normale, pour l'index de
      // REN-2 : sa section « hors de l'ordre du texte » n'existe que pour ces locus, et
      // la fixture qui l'éprouvait les posait en SQL à la main.
      const opaque = forme.form === "opaque";
      if (opaque && c.adresse.debut.length)
        throw new LocusSansOrdre(
          `« ${c.adresse.systeme} » est une cote, pas un lieu du texte : elle ne prend ` +
          "pas de rangs.\n" +
          "Des rangs lui donneraient un ordre qu'elle n'a pas, et « mes citations dans " +
          "l'ordre » mentirait.");
      if (!opaque && !c.adresse.debut.length)
        throw new LocusSansOrdre(
          `« ${c.adresse.systeme} » est un lieu du texte : il demande ses rangs.\n` +
          "Sans eux, la citation entrerait sans clé de tri, et rien ne le dirait " +
          "— c'est l'invariant 6.");
      const bornes = opaque
        ? { sort_start: null, sort_end: null }
        : encoderIntervalle(c.adresse.debut, c.adresse.fin ?? c.adresse.debut);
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
           c.autorite ?? autoriteParDefaut(c.edition),
           c.edition ?? null, c.locator ?? null, c.typeLocator ?? null);
    if (c.aVerifier)
      db.prepare("UPDATE text_version SET needs_review_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?")
        .run(version);

    // La clé se calcule ici plutôt qu'à un passage d'indexeur plus tard : une citation
    // qu'on vient de saisir et qu'on ne retrouve pas donne l'impression que rien n'a
    // été enregistré.
    db.prepare("INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)")
      .run(version, plier(c.texte), REGLE_VERSION);

    if (c.marques?.length) poserMarques(db, version, c.marques);

    // La marque « à vérifier » naît avec le texte : `reviewed_at` reste nul, et c'est
    // l'absence de date qui porte la marque.
    if (c.ocr)
      db.prepare(`INSERT INTO ocr_reading
                  (version_id, engine, engine_version, language, confidence)
                  VALUES (?,?,?,?,?)`)
        .run(version, c.ocr.moteur, c.ocr.versionMoteur, c.ocr.langue,
             c.ocr.confiance ?? null);

    // DANS la transaction, et APRÈS la version : le rôle décide du mot, et un original
    // qui nommerait un traducteur est refusé sans rien laisser derrière lui.
    if (c.traducteur?.trim())
      traducteurDeNom(db, version, c.traducteur.trim(), c.traducteurTri?.trim() || undefined);

    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return { passage, version, locus };
}

/** La dernière citation entrée à la main : son livre et sa langue. Pas le dernier import. */
export function derniereSaisie(db: DatabaseSync): { edition: string | null; langue: string } | null {
  const l = db.prepare(`SELECT edition_id, language FROM text_version WHERE origin = 'manual'
                         ORDER BY created_at DESC, id DESC LIMIT 1`).get() as
    { edition_id: string | null; language: string } | undefined;
  return l ? { edition: l.edition_id, langue: l.language } : null;
}

/** Ce qui a été ÉCRIT, relu depuis la base — et non ce qu'on croit avoir demandé.
 *
 *  La distinction n'est pas de la méfiance : sous `cmd`, un guillemet mangé transforme
 *  « 514 a » en « 514 », le libellé reste juste et la clé de tri devient fausse. Rien ne
 *  le dirait, sauf de relire.
 *
 *  Ici plutôt que dans la commande `citer`, parce qu'un écran doit rendre compte de la
 *  même chose, et que la seconde copie d'une lecture diverge — c'est la faute que ce
 *  dépôt a réparée six fois cette semaine. Chaque appelant met en forme ce qu'il veut ;
 *  aucun ne relit la base à sa façon.
 *
 *  `repli` est la clé qui rend la citation trouvable. Vide, elle ne le dit pas d'elle-
 *  même : c'est un avis qu'il faut, au seul moment où l'auteur a encore le texte sous les
 *  yeux et peut le recouper. */
export type Recu = {
  passage: string;
  version: string;
  texte: string;
  /** Sa mise en forme, relue de la base elle aussi. */
  marques: Marque[];
  langue: string;
  /** Ce que ce texte EST. Relu de la base, et non de ce qu'on croit avoir demandé. */
  role: string;
  /** L'œuvre dont ce passage est un lieu, et la forme sous laquelle elle se RANGE.
   *
   *  Les deux, parce que l'écart entre elles est ce qu'on ne voit pas autrement : « La
   *  République » entrée sans forme à trier se range sous L, et rien ne le dit. C'est
   *  exactement la raison pour laquelle le reçu porte déjà la clé de tri d'une adresse. */
  oeuvre: string | null;
  oeuvreTri: string | null;
  auteurs: string[];
  /** Qui a fait CETTE version. Relu de la base : un traducteur refusé ne s'affiche pas. */
  traducteurs: string[];
  source: string | null;
  page: string | null;
  adresse: string | null;
  systeme: string | null;
  debut: string | null;
  fin: string | null;
  repli: string;
};

export function recu(db: DatabaseSync, s: Saisie): Recu {
  const l = db.prepare(`
    SELECT v.language AS langue, v.locator AS page, v.text_raw AS texte, v.role AS role,
           e.label AS source, w.title AS oeuvre, w.sort_title AS oeuvre_tri,
           l.label AS adresse, w.abbreviation AS abreviation,
           l.system_id AS systeme, l.sort_start AS debut, l.sort_end AS fin,
           ${sqlMarques("v.id")} AS marques
      FROM text_version v
      JOIN passage p ON p.id = v.passage_id
 LEFT JOIN edition e ON e.id = v.edition_id
 LEFT JOIN work w ON w.id = p.work_id
 LEFT JOIN locus l ON l.id = ?
     WHERE v.id = ?`).get(s.locus, s.version) as Record<string, string | null> | undefined;
  if (!l) throw new Error(`aucune version ${s.version}`);
  const texte = String(l.texte);
  return {
    passage: s.passage, version: s.version, texte, marques: trierMarques(texte, l.marques).posees,
    langue: String(l.langue),
    role: String(l.role),
    oeuvre: l.oeuvre ?? null, oeuvreTri: l.oeuvre_tri ?? null,
    auteurs: (db.prepare(`
      SELECT pe.name AS nom FROM work_creator wc
        JOIN person pe ON pe.id = wc.person_id
        JOIN passage p ON p.work_id = wc.work_id
       WHERE p.id = ? AND wc.role = 'author' ORDER BY wc.rank`)
      .all(s.passage) as Array<{ nom: string }>).map((x) => String(x.nom)),
    traducteurs: traducteursDe(db, s.version),
    source: l.source ?? null, page: l.page ?? null,
    adresse: abreger(l.adresse ?? null, l.abreviation ?? null), systeme: l.systeme ?? null,
    debut: l.debut ?? null, fin: l.fin ?? null,
    repli: plier(texte),
  };
}

export type Trouvee = {
  version: string;
  texte: string;
  langue: string;
  locator: string | null;
  /** Ce que le locator EST. Sans lui, le rendu l'annonçait « p. » quoi qu'il arrive,
   *  et une position EPUB sortait en fausse page. */
  typeLocator: string | null;
  /** L'endroit de la liseuse quand une page est citée à sa place. Il se montre, il ne se
   *  cite pas. Seul, il est dans `locator`. */
  lecture: { locator: string; type: string } | null;
  /** Le passage dont cette version est une version : deux citations du MÊME lieu
   *  textuel partagent une entrée d'index. */
  passage: string;
  /** L'adresse telle qu'on l'écrit, l'abréviation de l'œuvre devant : « Rép. 514 a ».
   *  C'est elle que la référence porte, et que l'écran montre. */
  adresse: string | null;
  /** Le libellé du locus tel qu'il est enregistré, sans l'abréviation : l'index des
   *  passages cités range déjà sous l'œuvre, et l'y répéter ne dirait rien. */
  adresseNue: string | null;
  /** La clé de tri du locus préféré — l'ordre du TEXTE, invariant 6. `null` pour une
   *  forme opaque, qui échappe au tri par construction. */
  tri: string | null;
  /** Le TITRE de l'œuvre dont le passage est un lieu, quand le passage en a une.
   *
   *  Pas l'édition : un index des passages cités groupe par œuvre, puisqu'un passage est
   *  un lieu dans l'œuvre et non dans un tirage (invariant 2).
   *
   *  `triOeuvre` porte son titre de tri : l'usage français ignore l'article initial, et
   *  trier sur ce qui s'affiche rangerait « La République » sous L.
   *
   *  `titreOeuvre` et non `oeuvre` : `Citation.oeuvre`, dix lignes plus haut, est un
   *  IDENTIFIANT. Le même mot pour un identifiant et pour un titre dans le même module
   *  est le piège que le dépôt s'est interdit sur `version`. */
  titreOeuvre: string | null;
  triOeuvre: string | null;
  /** Les auteurs de l'œuvre, dans l'ordre, au NOM DE FAMILLE seul (`nomCourt`). La référence sans style les écrit devant le
   *  titre : sans eux, « Proust » saisi à l'écran ne se retrouvait pas dans la copie. */
  auteurs: string[];
  source: string | null;
  /** Le livre, et ce qu'on en sait quand il est à nous : « Paris, Gallimard, 1949 ». `null`
   *  pour un livre de Zotero, dont le libellé porte déjà l'éditeur et l'année. */
  edition: string | null;
  publication: string | null;
  /** De quelle notice Zotero vient la source, quand elle en vient d'une. C'est par là
   *  qu'on retrouve sa forme CSL, et sans ces deux-là il faudrait une seconde requête
   *  par citation rendue. */
  bibliotheque: string | null;
  /** Personnelle (`users`) ou de groupe (`groups`) : le numéro seul ne le dit pas. */
  typeBibliotheque: "users" | "groups" | null;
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
  /** Qui a fait cette version — traduit, translittéré, modernisé —, dans l'ordre. Il
   *  voyage AVEC la citation, comme la marque « à vérifier », et pour la même raison :
   *  une traduction se cite avec son traducteur partout où elle se cite. */
  traducteurs: string[];
  /** La mise en forme qui vaut encore sur ce texte (`mise-en-forme.ts`). Celle qu'une
   *  correction a décalée n'y est pas : elle ne se rend nulle part. */
  marques: Marque[];
};

/** Les colonnes d'une citation prête à citer, écrites une seule fois.
 *
 *  Deux appelants les veulent : la recherche par les mots, et la lecture par
 *  identifiant. Recopier la liste ferait deux formes à tenir à la main, donc deux formes
 *  qui divergent — on l'a payé six fois cette semaine. */
const COLONNES = `
    SELECT v.id AS version, v.text_raw AS texte, v.language AS langue, v.locator AS locator,
           v.locator_kind AS type_locator, v.reading_locator AS lecture,
           v.reading_locator_kind AS type_lecture, v.typography_frozen AS figee,
           v.passage_id AS passage,
           (SELECT label FROM locus l WHERE l.passage_id = v.passage_id
             ORDER BY l.is_preferred DESC LIMIT 1) AS adresse,
           -- L'abréviation de l'œuvre, que l'adresse affichée porte devant le lieu.
           ${sqlAbreviation("v.passage_id")} AS abreviation,
           -- La CLÉ DE TRI du même locus, invariant 6. Sans elle, un index des passages
           -- cités ne peut pas être dans l'ordre du texte : « Rép. 10a » et « Rép. 514a »
           -- passeraient avant « Rép. 9a », puisque c'est l'ordre alphabétique de ce qui
           -- s'affiche. Mesuré contre l'index que Word assemble, qui fait exactement ça.
           (SELECT sort_start FROM locus l WHERE l.passage_id = v.passage_id
             ORDER BY l.is_preferred DESC LIMIT 1) AS tri,
           -- L'ŒUVRE, et non l'édition : un index des passages cités groupe par œuvre,
           -- puisqu'un passage est un lieu dans l'œuvre et non dans un tirage
           -- (invariant 2). Grouper par édition scinderait la même œuvre en deux entrées
           -- dès qu'on cite deux tirages.
           (SELECT w.title FROM passage p JOIN work w ON w.id = p.work_id
             WHERE p.id = v.passage_id) AS oeuvre,
           -- Le titre DE TRI, et pas le titre : l'usage français ignore l'article
           -- initial, donc « La République » se range sous R. Trier sur ce qui s'affiche
           -- la rangerait sous L — la même faute qu'au niveau des locus, un étage plus
           -- haut.
           (SELECT w.sort_title FROM passage p JOIN work w ON w.id = p.work_id
             WHERE p.id = v.passage_id) AS tri_oeuvre,
           (SELECT group_concat(nom, char(31)) FROM (
              SELECT pe.name || char(30) || pe.sort_name AS nom FROM passage p
                JOIN work_creator wc ON wc.work_id = p.work_id AND wc.role = 'author'
                JOIN person pe ON pe.id = wc.person_id
               WHERE p.id = v.passage_id ORDER BY wc.rank)) AS auteurs,
           e.label AS source, e.id AS edition, e.publisher_place AS lieu,
           e.publisher AS editeur, e.issued AS date, e.zotero_library_id AS bibliotheque,
           e.zotero_library_type AS type_bibliotheque,
           e.zotero_item_key AS cle_item,
           -- En sous-requêtes et non en jointure : le FROM de ces colonnes est écrit à
           -- chaque appel, et une jointure de plus serait une chose de plus à ne pas
           -- oublier au prochain appelant. Deux lectures par clé primaire ne coûtent rien.
           ${sqlAVerifier("v.id")} AS a_verifier,
           ${sqlMoteur("v.id")} AS moteur,
           -- Les noms en une colonne, dans l'ordre des rangs : la sous-requête interne
           -- ordonne, l'externe concatène. Un séparateur qu'aucun nom ne contient.
           (SELECT group_concat(nom, char(31)) FROM (
              SELECT pe.name AS nom FROM text_version_creator tc
                JOIN person pe ON pe.id = tc.person_id
               WHERE tc.version_id = v.id ORDER BY tc.rank)) AS traducteurs,
           ${sqlMarques("v.id")} AS marques`;

const enTrouvee = (l: Record<string, unknown>): Trouvee => ({
  version: String(l.version), texte: String(l.texte), langue: String(l.langue),
  locator: l.locator as string | null,
  typeLocator: l.type_locator as string | null,
  lecture: l.lecture ? { locator: String(l.lecture), type: String(l.type_lecture) } : null,
  passage: String(l.passage),
  adresse: abreger(l.adresse as string | null, l.abreviation as string | null),
  adresseNue: l.adresse as string | null,
  tri: l.tri as string | null,
  titreOeuvre: l.oeuvre as string | null,
  triOeuvre: l.tri_oeuvre as string | null,
  auteurs: l.auteurs ? String(l.auteurs).split("\u001f").map((a) => {
    const [nom, tri] = a.split("\u001e");
    return nomCourt(nom!, tri!);
  }) : [],
  source: l.source as string | null,
  edition: l.edition as string | null,
  publication: lignePublication(l as { lieu: string | null; editeur: string | null; date: string | null }),
  bibliotheque: l.bibliotheque as string | null,
  typeBibliotheque: l.type_bibliotheque as "users" | "groups" | null,
  cleItem: l.cle_item as string | null,
  figee: l.figee === 1,
  aVerifier: l.a_verifier === 1,
  moteur: l.moteur as string | null,
  traducteurs: l.traducteurs ? String(l.traducteurs).split("\u001f") : [],
  marques: trierMarques(String(l.texte), l.marques).posees,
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

/** L'avis sur une étiquette de langue, la PREMIÈRE FOIS qu'une base la voit.
 *
 *  Un avis qu'on lit à chaque citation est un avis qu'on apprend à ne plus lire, et il
 *  couvre alors la fois où il aurait servi. Un corpus d'hébreu biblique en aurait reçu un
 *  par citation, pour dire chaque fois la même chose de `hbo`.
 *
 *  Le compte se lit APRÈS l'écriture : une seule version dans cette langue, c'est celle
 *  qu'on vient d'entrer, donc la première. La fois suivante, la base la connaît — et une
 *  faute de frappe, elle, n'est jamais connue de la base, donc elle est dite. */
export function avisDeLangueNeuve(db: DatabaseSync, langue: string): string | null {
  const avis = avisDeLangue(langue);
  if (!avis) return null;
  const { n } = db.prepare("SELECT count(*) AS n FROM text_version WHERE language = ?")
    .get(langue.trim()) as { n: number };
  return Number(n) <= 1 ? avis : null;
}

// ─── ligne de commande ────────────────────────────────────────────────────────
// Provisoire et assumée comme telle : c'est une béquille jusqu'à ce qu'il y ait une
// coque. Elle existe pour qu'une citation réelle puisse entrer dès ce soir, parce
// qu'aucune n'est jamais entrée.
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { baseOuSortir, baseDemandee, lecteur, drapeau } = await import("./entree.ts");
  const { texteEntrant, EntreeIllisible } = await import("./entree.ts");

  const args = process.argv.slice(2);
  const arg = lecteur(args);

  // ─── Une option qu'on ne connaît pas est REFUSÉE ────────────────────────────
  //
  // Elle était ignorée sans un mot, et c'est comme ça que `--oeuvre "La République"`
  // — une option qui n'existait pas — a entré quatre passages sans œuvre, en annonçant
  // que tout allait bien. La donnée n'entre pas, la commande sort sur zéro, et rien ne
  // le dit : la famille de défauts que ce dépôt poursuit, dans la porte d'entrée
  // elle-même.
  //
  // Un mot mal tapé coûte donc une erreur, jamais une perte silencieuse.
  const { OPTIONS_DE_LA_PORTE } = await import("./entree.ts");
  const CONNUES = [
    ...OPTIONS_DE_LA_PORTE, "bibliotheque", "source", "texte", "fichier", "langue",
    "page", "systeme", "composantes", "jusqu-a", "libelle", "oeuvre", "oeuvre-tri",
    "auteur", "auteur-tri", "sans-source", "edition", "role", "autorite",
    "traducteur", "traducteur-tri", "help", "aide",
  ];
  const inconnues = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => !CONNUES.includes(n));
  if (inconnues.length) {
    console.error(
      `option inconnue : ${inconnues.map((n) => `--${n}`).join(", ")}\n` +
      "Ignorée, elle aurait fait entrer la citation SANS ce qu'elle porte, et la " +
      "commande aurait dit que tout allait bien.\n" +
      `Celles qui existent : ${CONNUES.map((n) => `--${n}`).join(" ")}`);
    process.exit(2);
  }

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

  // `--sans-source` est un DRAPEAU : le lire par le lecteur de valeurs le ferait refuser
  // dès qu'une option le suit, c'est-à-dire toujours.
  if (!texte || (!cleItem && !arg("edition") && !drapeau(args, "sans-source"))
      || drapeau(args, "help")) {
    console.error(
      // Pas de chevrons dans les exemples : sous `cmd`, « < » et « > » sont des
      // redirections, et un exemple copié tel quel va chercher un fichier.
      "usage : citer --bibliotheque ID --source CLE_ITEM [options]\n" +
      "        citer --sans-source [options]\n" +
      "        citer --edition \"Les Belles Lettres, 1932\" [options]\n\n" +
      "  Le texte vient de --texte, de --fichier <chemin>, ou de l'entrée standard.\n\n" +
      "  --edition LIBELLÉ        une édition que NOUS avons nommée, que Zotero ne\n" +
      "                           connaît pas — npm run editions les liste\n" +
      "  --langue <étiquette>     grc, fr, hbo, la…  (défaut : fr)\n" +
      `  --role <${ROLES.join("|")}>\n` +
      "                           ce que ce texte EST. Défaut : original — et c'est un\n" +
      "                           défaut, pas une constatation : une traduction saisie\n" +
      "                           seule était enregistrée comme l'original du passage\n" +
      `  --autorite <${AUTORITES.join("|")}>\n` +
      "                           défaut : published avec une édition, sinon\n" +
      "                           unpublished_other\n" +
      "  --page <libellé>         « 273 » — appartient à la version, jamais au passage\n" +
      "  --systeme <id>           stephanus, book-line, diels-kranz, masoretic…\n" +
      "  --composantes \"514 a\"    les rangs de l'adresse, dans l'ordre\n" +
      "  --jusqu-a \"517 a\"        la borne haute, quand la citation en couvre un\n" +
      "                           intervalle : « Il. I, 1–7 » s'écrit --composantes \"1 1\"\n" +
      "                           --jusqu-a \"1 7\", et JAMAIS --composantes \"1-7\", qui\n" +
      "                           se rangerait après tous les rangs numériques\n" +
      "  --libelle \"Rép. 514a\"    comment elle s'écrit\n" +
      "  --oeuvre \"La République\"  l'œuvre dont ce passage est un lieu, créée au besoin\n" +
      "  --oeuvre-tri \"République, La\"  la forme sous laquelle on la RANGE : l'usage\n" +
      "                           français ignore l'article initial. Sans elle, le titre\n" +
      "                           sert de forme à trier, et « La République » se range\n" +
      "                           sous L\n" +
      "  --auteur \"Platon\"        l'auteur de l'œuvre — demande --oeuvre\n" +
      "  --auteur-tri \"Bréan, Simon\"  la forme sous laquelle on le RANGE\n" +
      "  --traducteur \"Nom\"      qui a fait cette version — demande --role translation,\n" +
      "                           transliteration ou modernized : un original n'en a pas\n" +
      "  --traducteur-tri \"…\"    la forme sous laquelle on le RANGE\n" +
      "  --base FICHIER           défaut : ibid.db\n\n" +
      "  La clé d'un item se lit dans Zotero, ou avec : npm run reconnaitre.\n\n" +
      "  Exemple, en une seule ligne :\n" +
      "    npm run citer -- --sans-source --langue grc --systeme stephanus " +
      "--composantes \"514 a\" --libelle \"Rep. 514a\" --texte \"...\"");
    process.exit(2);
  }

  // ─── D'OÙ VIENT LA SOURCE : une réponse, et une seule ───────────────────────
  //
  // Les trois s'excluent, et les trois refus tombent AVANT d'ouvrir la base : une ligne
  // de commande qui se contredit ne doit pas laisser une base neuve derrière elle.
  //
  // `--source` rapatrie une notice Zotero ; `--edition` désigne une édition que nous
  // avons nommée ; `--sans-source` dit qu'il n'y en a pas. Donner deux réponses, c'est
  // en laisser une sans effet — et c'est toujours celle qu'on n'a pas relue.
  if (drapeau(args, "sans-source") && arg("edition") !== undefined) {
    console.error(
      "--sans-source et --edition se contredisent : une citation qui porte une édition A\n" +
      "une source. Elle n'est simplement pas dans Zotero.\n" +
      "  La garder : retirer --sans-source.\n" +
      "  L'entrer sans source du tout : retirer --edition.");
    process.exit(2);
  }
  if (cleItem && arg("edition") !== undefined) {
    console.error(
      "--source et --edition désignent deux fois la source : n'en donner qu'une.\n" +
      "  --source  la notice Zotero, rapatriée ; elle fait foi pour la bibliographie\n" +
      "  --edition une édition que nous avons nommée, que Zotero ne connaît pas");
    process.exit(2);
  }
  if (cleItem && drapeau(args, "sans-source")) {
    console.error(
      "--source et --sans-source se contredisent : l'un rapatrie une notice, l'autre dit\n" +
      "qu'il n'y en a pas. N'en donner qu'un.");
    process.exit(2);
  }

  const db = baseOuSortir(base);
  migrer(db);

  let edition: string | undefined;
  if (arg("edition") !== undefined) {
    const ed = await import("./editions.ts");
    try { edition = ed.designerEdition(db, arg("edition")!).id; }
    catch (e) {
      if (!(e instanceof ed.Introuvable) && !(e instanceof ed.Ambigue)) throw e;
      console.error((e as Error).message);
      db.close();
      process.exit(1);
    }
  }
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

  // L'ŒUVRE, SON AUTEUR ET LA CITATION, TOUT OU RIEN. Ils s'écrivent avant `saisir`,
  // parce que `Citation.oeuvre` attend un identifiant qui existe déjà — et jusqu'au
  // 22 septembre, une citation refusée après coup laissait l'œuvre et la personne
  // derrière elle. Mesuré : `--oeuvre "Œuvre fantôme" --auteur "Auteur fantôme"` avec une
  // langue mal écrite, et les deux restaient en base, sans aucun passage, invisibles
  // jusqu'à ce qu'on liste les œuvres.
  //
  // Le point de reprise rend ça réparable en trois lignes : il s'imbrique dans celui que
  // `saisir` ouvre, ce qu'un `BEGIN` ne savait pas faire.
  const transaction = commencer(db);
  let oeuvre: string | undefined;
  const titreOeuvre = arg("oeuvre") || undefined;
  if (titreOeuvre) {
    const tri = arg("oeuvre-tri") || undefined;
    oeuvre = oeuvreDeTitre(db, titreOeuvre, tri);
    // Dit plutôt que devine : l'article initial est LE cas où la forme à trier diffère
    // du titre, et le deviner pour le français casserait l'anglais et l'allemand. La
    // règle vit dans `collation.ts`, parce que `classer` la veut aussi.
    if (!tri) {
      const { avertirArticle } = await import("../typo/collation.ts");
      const plainte = avertirArticle(titreOeuvre, "--oeuvre-tri");
      if (plainte) console.error(`${plainte}\n`);
    }
  }
  const nomAuteur = arg("auteur") || undefined;
  if (nomAuteur && !oeuvre && edition) {
    // Un livre courant EST son œuvre : `saisir` la relira de l'édition.
    const { auteurDuLivre } = await import("./editions.ts");
    try { auteurDuLivre(db, edition, [{ nom: nomAuteur, ...(arg("auteur-tri") ? { tri: arg("auteur-tri")! } : {}) }]); }
    catch (e) {
      if (!(e instanceof Refusable)) throw e;
      console.error(e.message);
      transaction.annuler();
      db.close();
      process.exit(1);
    }
  } else if (nomAuteur && !oeuvre) {
    console.error("--auteur demande --oeuvre ou --edition : un auteur s'attache à une œuvre " +
                  "ou à un livre, pas à un passage.");
    transaction.annuler();
    db.close();
    process.exit(2);
  }
  if (nomAuteur && oeuvre) {
    const tri = arg("auteur-tri") || undefined;
    auteurDeNom(db, oeuvre, nomAuteur, tri);
    if (!tri && /\s/.test(nomAuteur) && !nomAuteur.includes(","))
      console.error(
        `« ${nomAuteur} » se rangera sous « ${nomAuteur[0]!.toUpperCase()} ».\n` +
        "  Pour le ranger sur son nom de famille :\n" +
        `    --auteur-tri "Nom, Prénom"\n`);
  }

  // La lecture d'une adresse vit dans `entree.ts`, et pas ici : `oceriser` la veut aussi,
  // et la seconde copie avait divergé le jour où elle a été écrite.
  const { adresseDemandee, AdresseIncomplete } = await import("./entree.ts");

  // Une adresse refusée est une manœuvre à corriger, pas une panne : son message nomme
  // déjà ce qu'il faut faire, et le noyer sous une pile d'appels le rendrait invisible.
  const pose = ((): Saisie => {
    try { return poser(); } catch (e) {
      // TOUT REFUS NOMMÉ, et non une liste de neuf classes : elle a été rallongée
      // quatre fois en deux jours, et chaque oubli sortait avec sa pile. `RangeError`
      // garde son cas à part, plus bas, parce qu'elle appelle un message de GESTE.
      if (e instanceof Refusable)
        { console.error(e.message); transaction.annuler(); db.close(); process.exit(1); }
      if (!(e instanceof RangeError)) throw e;
      // Le noyau dit la règle, la ligne de commande dit son geste : un message qui nomme
      // une fonction ne sert à rien devant un terminal.
      console.error(`${(e as Error).message}\n` +
                    '    --composantes "1 1" --jusqu-a "1 7"');
      transaction.annuler();
      db.close();
      process.exit(1);
    }
  })();

  function poser() { return saisir(db, {
    edition, oeuvre, texte, langue: arg("langue") ?? "fr",
    // CE QUE LE TEXTE EST, et par qui il fait autorité. Le rôle manquait à cette porte
    // alors que `versionner` l'a : toute citation entrée ici était donc « original »,
    // et une traduction saisie seule — le cas courant — devenait l'original du passage.
    ...(arg("role") ? { role: arg("role") as Citation["role"] } : {}),
    ...(arg("autorite") ? { autorite: arg("autorite") as Citation["autorite"] } : {}),
    ...(arg("traducteur") ? { traducteur: arg("traducteur"), traducteurTri: arg("traducteur-tri") } : {}),
    // `|| undefined` et non `arg("page")` : une option vide rend la chaîne vide, qui
    // n'est pas `undefined`. La version partait alors avec un locator vide et un type
    // absent, et la base refusait la ligne sur un CHECK — une erreur SQL brute pour une
    // option qu'on a laissée vide.
    ...adresseDemandee(arg),
  }); }

  transaction.valider();

  // Rendre compte de ce qui a été ÉCRIT, et non de ce qu'on croit avoir demandé : la
  // lecture vit dans `recu`, partagée avec la couture, et cette commande ne fait que la
  // mettre en forme pour un terminal.
  const ecrit = recu(db, pose);

  const lignes = [
    `texte    ${ecrit.texte.slice(0, 70)}${ecrit.texte.length > 70 ? "…" : ""}`,
    `langue   ${ecrit.langue}`,
    // LU DE LA BASE, et non de l'argument. Le premier jet de cette ligne affichait
    // `arg("role")` : c'est « rendre compte de ce qu'on croit avoir demandé », ce que
    // l'en-tête du reçu interdit deux lignes plus bas. Un rôle refusé plus loin dans la
    // chaîne se serait affiché quand même.
    ...(ecrit.role !== "original" ? [`rôle     ${ecrit.role}`] : []),
    ...(ecrit.oeuvre
      ? [`œuvre    ${ecrit.oeuvre}${ecrit.oeuvreTri !== ecrit.oeuvre
          ? `   [rangée sous « ${ecrit.oeuvreTri} »]` : ""}`]
      : []),
    ...(ecrit.auteurs.length ? [`auteur   ${ecrit.auteurs.join(", ")}`] : []),
    ...(ecrit.traducteurs.length ? [`trad.    ${ecrit.traducteurs.join(", ")}`] : []),
    ...(ecrit.source ? [`source   ${ecrit.source}`] : []),
    ...(ecrit.page ? [`page     ${ecrit.page}`] : []),
    ...(ecrit.adresse
      ? [`adresse  ${ecrit.adresse}   [${ecrit.systeme}]`,
         `         clé de tri ${ecrit.debut}${ecrit.fin !== ecrit.debut ? ` → ${ecrit.fin}` : ""}`]
      : ["adresse  aucune"]),
    "",
    `passage  ${ecrit.passage}`,
    `version  ${ecrit.version}`,
    "",
    ...(ecrit.repli === ""
      ? ["", AVIS_MUETTE]
      : [`retrouvable par : ${ecrit.repli.slice(0, 60)}${ecrit.repli.length > 60 ? "…" : ""}`]),
  ];
  console.log(lignes.join("\n"));
  // L'AVIS, APRÈS le reçu et non à la place : l'étiquette est bien formée, la citation
  // est entrée, et c'est justement pour ça qu'il faut le dire — `hbo` est juste, une
  // faute de frappe ne l'est pas, et rien d'autre ne les distingue.
  const avis = avisDeLangueNeuve(db, arg("langue") ?? "fr");
  if (avis) console.log(`\n${avis}`);
  db.close();
}
