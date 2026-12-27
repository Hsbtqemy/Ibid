// ZOT-2 — faire entrer les annotations.
//
// Remonter d'une annotation à sa source demande deux sauts : l'annotation pend de la
// pièce jointe, la pièce jointe pend de la notice. Ni l'un ni l'autre n'est garanti —
// une annotation peut pendre d'une pièce jointe sans notice, et il faut alors le dire
// plutôt que de rattacher au hasard.
//
// Sur la mémoire : on garde un index de filiation pour TOUS les items — deux chaînes
// par ligne, quelques centaines de kilo-octets sur une grosse bibliothèque —, mais on
// ne garde le contenu d'aucune notice. Celles dont on a besoin se redemandent une à
// une, et elles sont aussi peu nombreuses que les ouvrages annotés. Le coût suit ce
// qu'on annote, pas ce qu'on possède.

import type { DatabaseSync } from "node:sqlite";
import type { LecteurZotero } from "./lecteur.ts";
import { rapatrierParCle, lirePortee, libelle } from "./cache.ts";
import { denuder, interpreter, type Interpretation } from "./annotations.ts";
import { marquesDe, poserMarques } from "../modele/mise-en-forme.ts";
import { ecartees } from "./ecarter.ts";
import { etat, noter, joursDepuisIntegral, type Etat } from "./etat.ts";
import { appliquer } from "./couleurs.ts";
import { comparer, marquer, LectureVide, type Disparition } from "./disparition.ts";
import { ulid } from "../modele/id.ts";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import { commencer } from "../modele/transaction.ts";
import { lienZotero, type Piece } from "./liens.ts";

export type Rapport = {
  annotations: number;
  /** `dejaLa` n'est compté qu'à l'annonce : les citations qui sont déjà dans la base. */
  citations: { total: number; creees: number; majes: number; preservees: number; dejaLa: number;
    /** Laissées de côté dans l'annonce : ni entrées, ni écartées. */
    laissees: number };
  /** Document par document, dans l'ordre de la lecture : ce que l'annonce met en table. */
  parOuvrage: OuvrageZotero[];
  /** Les annotations corrigées ici ET modifiées depuis côté Zotero. Signalées, jamais
   *  tranchées : choisir à la place de l'utilisateur, c'est perdre l'une des deux
   *  versions sans qu'il l'ait su. */
  divergentes: string[];
  commentaires: number;
  /** Les annotations dont on a décidé qu'elles ne sont pas des citations. Comptées et
   *  annoncées : une exclusion silencieuse ne se réexamine jamais. */
  ecartees: number;
  aConfirmer: number;
  formesAConfirmer: string[];
  sansObjet: number;
  orphelines: number;
  sources: number;
  /** Parmi les notices sollicitées, celles dont la forme CSL est en cache. Un écart
   *  se voit ici et nulle part ailleurs : sans elle, une référence manquerait au
   *  moment de rendre, c'est-à-dire trop tard. */
  csl: number;
  /** Les citations qui portent une note de lecture — le commentaire de leur annotation.
   *  Comptées à part des `commentaires`, qui sont les annotations faites ENTIÈREMENT de
   *  mots du lecteur et ne deviennent pas des citations. */
  notes: number;
  /** Les couleurs rencontrées, et combien de citations chacune. Comptées dans les deux
   *  modes : un import qui poserait des tags sans les annoncer d'abord écrirait dans le
   *  classement de l'utilisateur sans le lui dire. */
  couleurs: Record<string, number>;
  /** Les notices que la bibliothèque ne contient plus. Marquées, jamais supprimées —
   *  invariant 5. Leurs citations restent, et gardent de quoi dire d'où elles viennent. */
  disparues: Disparition[];
  /** Celles qui étaient marquées et qu'on vient de revoir : la corbeille de Zotero se
   *  vide et se restaure, et une marque qui ne se lève pas est un mensonge de plus. */
  revenues: string[];
  /** La comparaison n'a pas pu se faire — une lecture vide ne veut pas dire que tout a
   *  disparu. Dit, plutôt que tu dans un `catch`. */
  disparitionsNonComparees: string | null;
  ecrit: boolean;
};

/** Un document annoté. `cle` est la clé de sa notice, vide pour une pièce jointe sans notice. */
export type OuvrageZotero = {
  cle: string; libelle: string; auteurs: string;
  /** Le livre où ses citations sont entrées, une fois écrites. */
  edition: string | null;
  annotations: number; nouvelles: number; dejaLa: number; laissees: number;
  /** Les annotations qui entreraient, pour en laisser une à une. Celles déjà là n'y sont
   *  pas : il n'y a rien à en décider. */
  extraits: Array<{ cle: string; texte: string; page: string | null; note: string | null }>;
};

/** Ce qu'on n'importe pas, par notice (la clé vide pour ce qui n'en a pas) : tout le
 *  document, ou les clés de ses annotations. Ne vaut que pour ce qui n'est pas déjà là. */
export type ALaisser = Readonly<Record<string, true | readonly string[]>>;

/** De quoi reconnaître une notice dans l'annonce, avant qu'elle soit rapatriée. */
const auteursDeNotice = (d: Record<string, unknown>): string =>
  (Array.isArray(d.creators) ? d.creators as Array<Record<string, unknown>> : [])
    .filter((c) => c?.creatorType === "author")
    .map((c) => [c.lastName ?? c.name, c.firstName].map((x) => String(x ?? "").trim()).filter(Boolean).join(", "))
    .filter(Boolean).join(" ; ");

type Filiation = { type: string; parent: string | null; format: string | null };

/** Ce qu'il faut ajouter pour qu'« elles n'ont pas été comparées » soit actionnable.
 *
 *  Sans date, la phrase s'use : on la lit trois fois, on cesse de la voir, et la
 *  détection des disparitions a cessé de tourner sans que personne l'ait décidé. Avec
 *  elle, la perte se chiffre — et le geste qui la répare est nommé. */
function rappelIntegral(connu: Etat | null): string {
  const jours = joursDepuisIntegral(connu);
  const depuis = jours === null
    ? "Aucune lecture complète de cette bibliothèque n'a encore été menée à son terme"
    : jours === 0
      ? "La dernière lecture complète date d'aujourd'hui"
      : `La dernière lecture complète remonte à ${jours} jour(s)`;
  return `${depuis} : un import sans --rapide les compare.`;
}

/** Lit la bibliothèque et rend ce qu'on y trouverait, sans rien écrire par défaut :
 *  un import doit pouvoir annoncer sa répartition avant d'agir.
 *
 *  `bibliotheque` est une PORTÉE (voir `lirePortee`) : le numéro nu de la bibliothèque
 *  personnelle, ou `groups/<id>` pour un groupe. C'est sous ce nom que tout ce qui vient
 *  de la lecture se range ; le client, lui, doit viser la même bibliothèque. */
export async function importer(
  db: DatabaseSync, client: LecteurZotero, bibliotheque: string,
  options: { ecrire?: boolean; rapide?: boolean; laisser?: ALaisser } = {},
): Promise<Rapport> {
  const ecrire = options.ecrire ?? false;
  const lieu = lirePortee(bibliotheque);
  // Le compteur de la dernière lecture, qui fait toute la synchronisation incrémentale.
  // La source est DEMANDÉE au client et non devinée : les compteurs de l'API locale et de
  // l'API web n'ont aucun rapport, et les mélanger fait sauter des items en silence.
  const source = await client.source();
  const connu = etat(db, bibliotheque, source);
  // Le défaut est la lecture INTÉGRALE, et ce n'est pas une frilosité. Une lecture
  // incrémentale ne rapporte que ce qui a changé, donc elle ne peut rien conclure sur ce
  // qui a DISPARU de Zotero : prendre l'incrémental par défaut éteindrait cette détection
  // pour tout le monde, au profit d'une vitesse que personne n'a demandée. Le compteur
  // est là, éprouvé et noté ; c'est `--rapide` qui s'en sert.
  const depuis = options.rapide ? connu?.version : undefined;
  const filiation = new Map<string, Filiation>();
  let annotations: Array<Record<string, unknown>> = [];
  const noms = new Map<string, { libelle: string; auteurs: string }>();
  // Ce que la lecture permet de conclure sur ce qui MANQUE. Une lecture incrémentale ne
  // rapporte que ce qui a changé : comparer la base à ce qu'elle rapporte marquerait
  // disparue toute la bibliothèque inchangée. Le client le dit déjà, page par page ; il
  // suffit de le lire — et c'est ce qu'on ne faisait pas.
  let integrale = true;
  let pages = 0;
  // La version que cette lecture a établie. Notée à la toute fin, et seulement si l'on
  // écrit : une version notée avant que les items soient en base enregistre une lecture
  // qu'on n'a pas faite, et l'exécution suivante ne redemande jamais ce qui n'a jamais
  // été importé. Une reprise l'écrase, puisqu'elle porte sur un état plus récent.
  let atteinte: number | null = null;

  for await (const page of client.items(depuis)) {
    pages++;
    atteinte = page.version;
    if (!page.integral) integrale = false;
    // Une reprise repart de zéro : la passe abandonnée portait sur un état de la
    // bibliothèque qui n'existe plus.
    if (page.reprise > 0 && annotations.length && page.items.length) {
      const premier = (page.items[0] as { data?: { key?: string } }).data?.key;
      if (premier && filiation.has(premier)) { filiation.clear(); annotations = []; }
    }
    for (const brut of page.items) {
      const item = brut as { data?: Record<string, unknown> };
      const d = item.data ?? {};
      const cle = typeof d.key === "string" ? d.key : null;
      if (!cle) continue;
      filiation.set(cle, {
        type: String(d.itemType ?? ""),
        parent: typeof d.parentItem === "string" ? d.parentItem : null,
        format: typeof d.contentType === "string" ? d.contentType : null,
      });
      if (d.itemType === "annotation") annotations.push(d);
      else if (d.itemType !== "attachment" && d.itemType !== "note")
        noms.set(cle, { libelle: libelle(d), auteurs: auteursDeNotice(d) });
    }
  }

  const rapport: Rapport = {
    annotations: annotations.length,
    citations: { total: 0, creees: 0, majes: 0, preservees: 0, dejaLa: 0, laissees: 0 }, divergentes: [],
    parOuvrage: [],
    commentaires: 0, ecartees: 0, aConfirmer: 0,
    formesAConfirmer: [], sansObjet: 0, orphelines: 0, sources: 0, csl: 0, couleurs: {},
    notes: 0, disparues: [], revenues: [], disparitionsNonComparees: null, ecrit: ecrire,
  };
  const formes = new Set<string>();
  // Chargé une fois : une requête par annotation coûterait plus que la table entière.
  const refusees = ecartees(db, bibliotheque);
  const notices = new Set<string>();         // les notices qui SERAIENT sollicitées
  const sources = new Map<string, string>(); // clé de notice → identifiant d'édition

  const ouvrages = new Map<string, OuvrageZotero>();
  // Une lecture --rapide ne rapporte pas une notice qui n'a pas bougé : son nom est en base.
  const nomEnBase = db.prepare(`SELECT label FROM edition
    WHERE zotero_library_type = ? AND zotero_library_id = ? AND zotero_item_key = ?`);
  const ouvrageDe = (cle: string): OuvrageZotero => {
    let o = ouvrages.get(cle);
    if (!o) {
      const nom = noms.get(cle);
      o = { cle, edition: null, auteurs: nom?.auteurs ?? "", annotations: 0, nouvelles: 0, dejaLa: 0, laissees: 0, extraits: [],
            libelle: nom?.libelle ?? (nomEnBase.get(lieu.type, lieu.id, cle) as { label?: string } | undefined)?.label ?? cle };
      ouvrages.set(cle, o);
    }
    return o;
  };
  const enBase = db.prepare(`
    SELECT 1 FROM text_version
     WHERE origin = 'zotero_annotation' AND origin_key = ?
       AND (origin_scope = ? OR (origin_scope = '' AND ? = 'users'))`);

  for (const a of annotations) {
    // Avant toute interprétation : une annotation écartée n'a pas à être reclassée à
    // chaque passage, et le compte doit valoir dans les deux modes.
    if (refusees.has(String(a.key ?? ""))) { rapport.ecartees++; continue; }
    const i: Interpretation = interpreter(a);
    if (i.sorte === "commentaire") { rapport.commentaires++; continue; }
    if (i.sorte === "sans objet") { rapport.sansObjet++; continue; }
    if (i.sorte === "à confirmer") {
      rapport.aConfirmer++;
      formes.add(String(a.annotationType ?? ""));
      continue;
    }

    // Deux sauts jusqu'à la notice. Une pièce jointe sans notice — un PDF déposé seul
    // dans la bibliothèque — donne une citation orpheline de source, ce qui est un
    // état prévu par le modèle et non une erreur.
    const cle = String(a.key ?? "");
    const piece = typeof a.parentItem === "string" ? filiation.get(a.parentItem) : undefined;
    const cleNotice = piece?.parent ?? null;

    // L'annonce dit aussi ce qui est DÉJÀ là : un second recueil annonçait « 8
    // deviendraient des citations » pour huit citations déjà entrées (vu dans le greffon,
    // sur la machine de l'auteur). Même requête d'identité qu'`ecrireCitation`.
    const deja = Boolean(enBase.get(cle, bibliotheque, lieu.type));
    const ouvrage = ouvrageDe(cleNotice ?? "");
    ouvrage.annotations++;
    // Compté dans les deux modes. Ne l'incrémenter qu'à l'écriture faisait annoncer
    // zéro citation au mode qui existe précisément pour les annoncer.
    rapport.citations.total++;
    if (deja) ouvrage.dejaLa++;
    else {
      const laisser = options.laisser?.[cleNotice ?? ""];
      if (!ecrire) ouvrage.extraits.push({ cle, texte: i.texte, page: i.page ?? null, note: i.commentaire ?? null });
      if (laisser === true || laisser?.includes(cle)) { rapport.citations.laissees++; ouvrage.laissees++; continue; }
      ouvrage.nouvelles++;
    }
    if ("commentaire" in i && i.commentaire) rapport.notes++;
    if (i.couleur) {
      // En minuscules, comme la clé : deux casses de la même couleur donneraient deux
      // lignes dans l'annonce, sous le même libellé, avec le compte coupé en deux.
      const c = i.couleur.toLowerCase();
      rapport.couleurs[c] = (rapport.couleurs[c] ?? 0) + 1;
    }
    if (!cleNotice) rapport.orphelines++;
    else notices.add(cleNotice);

    if (!ecrire) {
      if (deja) rapport.citations.dejaLa++;
      continue;
    }

    let edition: string | undefined;
    if (cleNotice) {
      let deja = sources.get(cleNotice);
      if (!deja) {
        deja = (await rapatrierParCle(db, client, lieu.id, cleNotice, lieu.type)).edition;
        sources.set(cleNotice, deja);
      }
      edition = deja;
      ouvrage.edition = deja;
    }
    // Zotero ne dit pas la langue d'un surlignage, mais il dit souvent celle de
    // l'ouvrage. Un surlignage dans un texte grec est du grec ; s'en tenir à
    // « indéterminé » rendrait inutile, sur tout l'import, le filtre par langue que
    // RCH-1 exige.
    const issue = ecrireCitation(db, bibliotheque, cle, i, edition, langueDe(db, edition),
      typeof a.parentItem === "string"
        ? { cle: a.parentItem, format: piece?.format ?? null }
        : undefined);
    if (issue === "creee") rapport.citations.creees++;
    else if (issue === "maj") rapport.citations.majes++;
    else {
      rapport.citations.preservees++;
      if (issue === "divergente") rapport.divergentes.push(cle);
    }
  }

  // ─── ce que la bibliothèque ne contient plus ───
  // La lecture a rencontré TOUS les items : `filiation` les porte tous, et une reprise
  // la vide avant de la reconstruire. C'est donc ici, et seulement ici, que la
  // comparaison est juste.
  if (client.inchangee) {
    // L'API a répondu « rien n'a bougé » : le cas NOMINAL d'une seconde exécution. Zéro
    // page, mais pas une bibliothèque vide — et surtout pas une alerte.
    rapport.disparitionsNonComparees =
      "rien n'a changé depuis la dernière lecture : les disparitions n'ont pas été " +
      `comparées.\n${rappelIntegral(connu)}`;
  } else if (!integrale) {
    rapport.disparitionsNonComparees =
      "la lecture n'était pas intégrale — elle n'a rapporté que ce qui a changé.\n" +
      "Les disparitions ne se comparent que sur une lecture complète : sinon toute la\n" +
      `bibliothèque inchangée passerait pour disparue.\n${rappelIntegral(connu)}`;
  } else {
    try {
      const bilan = ecrire
        ? marquer(db, bibliotheque, new Set(filiation.keys()))
        : comparer(db, bibliotheque, new Set(filiation.keys()));
      rapport.disparues = bilan.disparus;
      rapport.revenues = bilan.revenus;
    } catch (e) {
      if (!(e instanceof LectureVide)) throw e;
      // Le refus se raconte au lieu de faire échouer tout l'import : ce qui a été lu
      // reste bon, c'est la comparaison qui ne l'est pas.
      rapport.disparitionsNonComparees = e.message;
    }
  }

  // Après tout le reste, et seulement si l'on écrit. Une annonce qui noterait la version
  // ferait sauter à l'import suivant tout ce qu'elle s'est contentée de décrire.
  // Quand on a laissé des annotations de côté, la lecture se date mais le compteur N'AVANCE
  // PAS : avancé, une lecture --rapide ne les redemanderait jamais, et « laissée »
  // deviendrait « perdue » sans un mot.
  if (ecrire && atteinte !== null)
    noter(db, bibliotheque, source, rapport.citations.laissees ? connu?.version ?? 0 : atteinte, { integral: integrale });

  rapport.parOuvrage = [...ouvrages.values()];
  rapport.formesAConfirmer = [...formes];
  // Le nombre de sources vaut dans les deux modes : l'annonce doit dire combien
  // d'ouvrages seraient sollicités, pas combien l'ont été.
  rapport.sources = notices.size;
  // Seulement en écriture : en annonce, aucune notice n'a été demandée, et compter
  // ce qui est déjà en cache ferait passer une base ancienne pour à jour.
  if (ecrire && sources.size) {
    const cles = [...sources.keys()];
    rapport.csl = Number((db.prepare(
      `SELECT count(*) AS n FROM zotero_item_cache
        WHERE zotero_library_type = ? AND zotero_library_id = ? AND csljson IS NOT NULL
          AND zotero_item_key IN (${cles.map(() => "?").join(", ")})`)
      .get(lieu.type, lieu.id, ...cles as never[]) as { n: number }).n);
  }
  return rapport;
}

/** Ce qu'une annotation est devenue en base. `preservee` et `divergente` disent toutes
 *  deux qu'on n'a pas réécrit le texte local ; `divergente` ajoute que Zotero, lui,
 *  a changé le sien depuis — c'est le seul cas qui demande une décision humaine. */
export type Issue = "creee" | "maj" | "preservee" | "divergente";

/** Une valeur que Zotero donne et que nous pouvons corriger : la nôtre, si elle n'est plus
 *  celle de l'import. Sans import connu — les lignes d'avant la migration 038 —, une valeur
 *  différente est gardée aussi : on ne peut pas savoir qui a changé, et « Modifier » montre
 *  celle de Zotero à côté. `vide` n'est jamais une correction dans ce cas-là. */
const retenir = (locale: string, importee: string | null, donnee: string, vide: string): string =>
  (importee === null ? locale === vide : locale === importee) ? donnee : locale;

/** Écrit, ou met à jour, la citation d'une annotation. L'idempotence tient à la clé de
 *  l'annotation : c'est elle qui porte l'identité, et non une reconnaissance de texte.
 *
 *  Le texte, la page et la langue ne se réécrivent que s'ils sont restés ceux de l'import.
 *  Le reste — l'édition, et ce que Zotero dit du geste — se rafraîchit toujours : il ne se
 *  corrige que dans Zotero. */
export function ecrireCitation(
  db: DatabaseSync, bibliotheque: string, cleAnnotation: string, i: Interpretation,
  edition?: string, langue = "und", piece?: Piece,
): Issue {
  if (i.sorte !== "citation" && i.sorte !== "à confirmer")
    throw new Error("seule une citation s'écrit comme telle");

  // La PORTÉE fait partie de l'identité : une clé Zotero n'est unique que dans sa
  // bibliothèque. Sans elle, importer une seconde bibliothèque dont une annotation
  // partage une clé avec la première écrasait la citation de la première — en silence.
  //
  // La portée vide reste acceptée : ce sont les lignes d'avant la migration 013 qui
  // n'avaient pas d'édition d'où tirer leur bibliothèque. Le premier import qui les revoit
  // les ADOPTE, et elles cessent d'être ambiguës. Seulement depuis la bibliothèque
  // personnelle : avant la 013, c'était la seule qu'on importait, et un groupe qui
  // adopterait ses lignes les volerait à leur bibliothèque.
  const existante = db.prepare(`
    SELECT v.id, v.passage_id, v.text_raw AS local, za.texte_importe AS base,
           za.couleur AS couleur_avant, za.imported_formats AS formats_avant,
           v.locator, v.locator_kind AS genre, v.language AS langue,
           za.imported_locator AS page_avant, za.imported_language AS langue_avant
      FROM text_version v
      LEFT JOIN zotero_annotation za ON za.version_id = v.id
     WHERE v.origin = 'zotero_annotation' AND v.origin_key = ?
       AND (v.origin_scope = ? OR (v.origin_scope = '' AND ? = 'users'))`)
    .get(cleAnnotation, bibliotheque, lirePortee(bibliotheque).type) as {
      id?: string; passage_id?: string; local?: string; base?: string | null;
      couleur_avant?: string | null; formats_avant?: string | null;
      locator?: string | null; genre?: string | null; langue?: string;
      page_avant?: string | null; langue_avant?: string | null;
    } | undefined;

  // L'ordre des trois questions compte, et c'est la première qui rend la divergence
  // résoluble : accepter le texte de Zotero, c'est le recopier dans le sien, et la
  // ligne se réaligne d'elle-même au tour suivant. Sans elle, une ligne signalée une
  // fois le resterait pour toujours.
  let issue: Issue = "creee";
  if (existante?.id) {
    // Une base d'avant la mise en forme porte les balises de Zotero dans son texte : la
    // comparer telle quelle signalerait une divergence que personne n'a faite.
    const base = existante.base == null ? null : denuder(existante.base).texte;   // NULL : ligne sans base connue, donc intouchée
    if (existante.local === i.texte || base === null || existante.local === base) issue = "maj";
    else if (existante.local === existante.base) issue = "maj";
    else issue = i.texte === base ? "preservee" : "divergente";
  }
  const preserve = issue === "preservee" || issue === "divergente";
  // La clé de repli suit le texte RETENU. La calculer sur celui de Zotero rendrait une
  // citation introuvable par ses propres mots — le défaut même que la clé existe pour
  // empêcher.
  const texte = preserve ? existante!.local! : i.texte;

  const transaction = commencer(db);
  try {
    let version: string, passage: string;
    if (existante?.id) {
      version = existante.id;
      passage = String(existante.passage_id);
      // Réimporter met à jour, sans toucher au passage ni à ce qui aura été ajouté
      // localement autour.
      // La langue se rafraîchit aussi, tant qu'on ne l'a pas corrigée : une règle
      // d'attribution améliorée doit pouvoir se propager par une simple réimportation.
      const page = retenir(existante.locator ?? "", existante.page_avant ?? null, i.page ?? "", "");
      const genre = page && page === existante.locator ? existante.genre! : page ? "page" : null;
      db.prepare(`UPDATE text_version SET text_raw = ?, locator = ?, locator_kind = ?,
                                          language = ?, edition_id = COALESCE(?, edition_id),
                                          origin_scope = ?
                   WHERE id = ?`)
        .run(texte, page || null, genre,
             retenir(existante.langue!, existante.langue_avant ?? null, langue, "und"), edition ?? null,
             // L'adoption d'une ligne d'avant la migration 013 : elle avait une portée
             // vide, elle prend celle de la bibliothèque qui vient de la relire.
             bibliotheque, version);
      // Le passage suit l'œuvre de l'édition. Sans ça, une notice rapatriée sous un
      // autre nom de bibliothèque — un numéro de compte corrigé — laissait le passage
      // accroché à l'œuvre de l'ancienne, pendant que sa version pointait la nouvelle :
      // deux œuvres pour un livre, et « mes citations de ce livre » en aurait manqué
      // la moitié sans qu'aucune erreur ne se produise.
      //
      // Inconditionnel parce que rien, aujourd'hui, ne permet de rattacher un passage
      // à la main. Le jour où MOD-2 le permettra, ça devra cesser de l'être.
      if (edition)
        db.prepare(`UPDATE passage SET work_id = (SELECT work_id FROM edition WHERE id = ?)
                     WHERE id = (SELECT passage_id FROM text_version WHERE id = ?)`)
          .run(edition, version);
    } else {
      passage = ulid();
      version = ulid();
      db.prepare("INSERT INTO passage (id, work_id) VALUES (?, (SELECT work_id FROM edition WHERE id = ?))")
        .run(passage, edition ?? null);
      db.prepare(`INSERT INTO text_version
                  (id, passage_id, role, language, text_raw, authority, origin, origin_key,
                   origin_scope, edition_id, locator, locator_kind, is_base)
                  VALUES (?,?,'original',?,?,?, 'zotero_annotation', ?, ?, ?, ?, ?, 1)`)
        .run(version, passage, langue, texte, edition ? "published" : "unpublished_other",
             cleAnnotation, bibliotheque, edition ?? null, i.page ?? null,
             i.page ? "page" : null);
    }

    db.prepare(`INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)
                ON CONFLICT (version_id) DO UPDATE SET fold_key = excluded.fold_key,
                  rule_version = excluded.rule_version,
                  computed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
      .run(version, plier(texte), REGLE_VERSION);

    // L'italique et le gras de Zotero, quand il les a changés — ou quand le texte sous eux a
    // changé. Le reste est à nous et n'y passe pas : un surlignage, un « je souligne », et
    // l'italique retiré à la main, qu'une simple réimportation ne doit pas remettre.
    const formats = i.marques?.length ? JSON.stringify(i.marques) : null;
    if (!preserve && (formats !== (existante?.formats_avant ?? null) || (formats && existante?.local !== texte)))
      poserMarques(db, version, [
        ...marquesDe(db, version).posees.filter((m) => m.kind !== "italic" && m.kind !== "bold"),
        ...(i.marques ?? [])]);

    // La base ne bouge pas tant que la divergence n'est pas tranchée : l'adopter
    // reviendrait à signaler le conflit une seule fois, puis à l'oublier.
    db.prepare(`INSERT INTO zotero_annotation
                (version_id, forme, provenance, couleur, position_json, ordre, texte_importe,
                 commentaire, piece, piece_format, imported_formats, imported_locator, imported_language)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT (version_id) DO UPDATE SET forme = excluded.forme,
                  provenance = excluded.provenance, couleur = excluded.couleur,
                  position_json = excluded.position_json, ordre = excluded.ordre,
                  texte_importe = excluded.texte_importe,
                  imported_formats = excluded.imported_formats,
                  imported_locator = excluded.imported_locator,
                  imported_language = excluded.imported_language,
                  commentaire = excluded.commentaire,
                  -- Une lecture --rapide ne revoit pas la pièce qui n'a pas bougé : elle
                  -- connaît sa clé, pas son format. Ne pas savoir n'est pas savoir que non.
                  piece = COALESCE(excluded.piece, piece),
                  piece_format = COALESCE(excluded.piece_format, piece_format)`)
      .run(version, i.forme, i.provenance, i.couleur, i.position, i.ordre,
           preserve ? denuder(existante!.base!).texte : i.texte,
           // Les mots du LECTEUR, gardés à part de ceux de l'auteur. Ils ne touchent
           // jamais `text_raw` : l'invariant 1 les en exclut dans son esprit même.
           "commentaire" in i ? i.commentaire : null,
           piece?.cle ?? null, piece?.format ?? null,
           preserve ? existante!.formats_avant ?? null : formats,
           i.page ?? "", langue);

    // Dans la même transaction que la ligne qui porte la couleur : un tag posé sans que
    // la couleur soit enregistrée serait rétracté au prochain import, et une couleur
    // enregistrée sans tag ne se rattraperait qu'en réimportant tout.
    //
    // La couleur PRÉCÉDENTE est celle que la base connaissait avant cette ligne ; c'est
    // elle qui dit quel tag n'a plus lieu d'être. Le retrait ne porte que sur ce que
    // l'import avait posé — un tag posé à la main sur le même concept reste.
    appliquer(db, { passage, couleur: i.couleur, ancienne: existante?.couleur_avant ?? null });

    transaction.valider();
  } catch (e) {
    transaction.annuler();
    throw e;
  }
  return issue;
}

/** Les bibliothèques déjà présentes en base et qui ne sont pas celle qu'on importe.
 *
 *  Un même Zotero s'adresse par deux noms — `0` en local, le numéro de compte sur le
 *  web — et l'outil traduit désormais. Mais une base remplie avant cette traduction
 *  porte l'ancien nom, et rien ne le dirait : les citations suivraient la nouvelle
 *  notice, l'ancienne resterait en place sans emploi, et le compte des sources
 *  deviendrait faux sans qu'aucune erreur ne se produise. */
export function autresBibliotheques(db: DatabaseSync, bibliotheque: string): string[] {
  // Un groupe ne se confond avec aucun numéro de compte : la question ne se pose que pour
  // la bibliothèque personnelle, la seule qui ait deux noms.
  if (lirePortee(bibliotheque).type === "groups") return [];
  return db.prepare(
    "SELECT DISTINCT zotero_library_id AS b FROM zotero_item_cache WHERE zotero_library_type = 'users' AND zotero_library_id <> ?")
    .all(bibliotheque).map((l) => String((l as { b: unknown }).b));
}

/** La langue déclarée par la notice, quand elle en déclare une. Zotero l'écrit telle
 *  que l'utilisateur l'a saisie — « fr », « French », « grc » — donc on ne garde que ce
 *  qui ressemble à une étiquette de langue, plutôt que de deviner. */
export function langueDe(db: DatabaseSync, edition?: string): string {
  if (!edition) return "und";
  const l = db.prepare(`
    SELECT c.fields_json AS champs FROM edition e
      JOIN zotero_item_cache c ON c.zotero_library_type = e.zotero_library_type
                              AND c.zotero_library_id = e.zotero_library_id
                              AND c.zotero_item_key = e.zotero_item_key
     WHERE e.id = ?`).get(edition) as { champs?: string } | undefined;
  if (!l?.champs) return "und";
  try {
    const brut = (JSON.parse(l.champs) as { language?: unknown }).language;
    if (typeof brut !== "string") return "und";
    const etiquette = brut.trim();
    return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(etiquette) ? etiquette.toLowerCase() : "und";
  } catch { return "und"; }
}

// Les liens vivent à part, pour que `voir` les dérive sans charger tout l'import.
export { lienZotero, lienSource, type Piece } from "./liens.ts";

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../modele/migrer.ts");
  const { ClientZotero, verifierBibliotheque, CleAbsente, cleZotero } = await import("./client.ts");

  const args = process.argv.slice(2);
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "bibliotheque", "groupe", "disparues", "seulement", "ecrire", "rapide"],
    "l'import aurait porté sur une autre bibliothèque, ou n'aurait rien écrit.");
  const arg = lecteur(args);
  const compte = arg("bibliotheque");
  const groupe = arg("groupe");
  if (compte && groupe) {
    // Deux bibliothèques en une commande, c'est une lecture par bibliothèque et deux
    // rapports mêlés : on en importe une, puis l'autre.
    console.error("--bibliotheque et --groupe s'excluent : une commande importe une bibliothèque.");
    process.exit(2);
  }
  const type = groupe ? "groups" as const : "users" as const;
  const numero = groupe ?? compte;
  const { nomDeLaPortee } = await import("./cache.ts");
  const bibliotheque = numero ? nomDeLaPortee({ type, id: numero }) : undefined;

  // Sans bibliothèque : on ne lit rien, on dit seulement ce qui est déjà marqué. Un
  // registre qu'on ne peut consulter qu'en relançant un import n'est pas consultable.
  if (drapeau(args, "disparues") && !bibliotheque) {
    const { ouvrir, migrer } = await import("../modele/migrer.ts");
    const { disparus } = await import("./disparition.ts");
    const db = baseOuSortirNommee(arg("base"));
    migrer(db);
    const d = disparus(db);
    if (!d.length) console.log("Aucune notice marquée disparue.");
    else {
      console.log(`${d.length} notice(s) ne sont plus dans leur bibliothèque :`);
      for (const x of d)
        console.log(`  ${x.cle}  ${x.libelle ?? "sans libellé"}  — ${x.citations} citation(s)`);
      console.log("\nLeurs citations sont intactes : rien ne se supprime en cascade depuis");
      console.log("une source externe. Une notice restaurée dans Zotero se démarque au");
      console.log("prochain import.");
    }
    db.close();
    process.exit(0);
  }

  if (!bibliotheque) {
    console.error(
      "usage : importer --bibliotheque ID [--ecrire] [--rapide] [--base FICHIER]\n" +
      "        importer --groupe ID [--ecrire] [--rapide] [--base FICHIER]\n" +
      "        importer --disparues      ce qui n'est plus dans sa bibliothèque\n\n" +
      "  --bibliotheque est le numéro du compte, la bibliothèque personnelle ;\n" +
      "  --groupe celui d'un groupe, lisible dans l'adresse zotero.org/groups/ID.\n" +
      "  Ce qui vient d'un groupe se range sous « groups/ID ».\n\n" +
      "  Sans --ecrire, rien n'est enregistré : la commande annonce seulement ce\n" +
      "  qu'elle ferait. C'est le mode par défaut, et c'est voulu — un import qui\n" +
      "  écrit avant d'avoir dit ce qu'il fait ne se relit pas.\n\n" +
      "  --seulement TITRE ne fait entrer que les documents dont le nom contient TITRE.\n" +
      "  Le reste n'est pas écarté : l'import suivant le propose de nouveau.\n\n" +
      "  --rapide reprend au compteur de la dernière lecture au lieu de relire la\n" +
      "  bibliothèque entière : la seconde exécution d'affilée ne coûte qu'un aller-\n" +
      "  retour. En échange, elle ne peut RIEN dire de ce qui a disparu de Zotero — une\n" +
      "  lecture qui ne rapporte que ce qui a changé ne sait pas ce qui manque.\n\n" +
      "  Aucune écriture n'est jamais faite dans Zotero.");
    process.exit(2);
  }
  const plainte = verifierBibliotheque(numero!, type);
  if (plainte) { console.error(plainte); process.exit(2); }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);

  const anciennes = autresBibliotheques(db, bibliotheque);
  if (anciennes.length) {
    // Nommer la commande ET le numéro : un avertissement qui laisse chercher la
    // manœuvre finit par se faire ignorer. Et surtout pas « repartir d'une base
    // neuve », qui était le conseil d'avant que `oublier` existe : il emporte les
    // citations saisies à la main, que rien ne réimportera.
    console.error([
      `Cette base porte déjà des notices sous ${anciennes.join(", ")}, et tu importes ` +
      `sous ${bibliotheque}.`,
      "Les citations suivront les nouvelles notices ; les anciennes resteront en place",
      "sans emploi. Si c'est la même bibliothèque sous un numéro fautif, la retirer une",
      "fois cet import fini :",
      ...anciennes.map((b) => `    npm run oublier -- --bibliotheque ${b}`),
      "",
    ].join("\n"));
  }
  const client = new ClientZotero({ bibliotheque: numero!, type, cle: cleZotero() });
  // Une clé absente n'est pas une panne : c'est une manœuvre à faire, et son message
  // le dit déjà. Le laisser sortir en trace d'exception noierait la manœuvre sous une
  // pile d'appels qui n'apprend rien.
  const mode = { ecrire: drapeau(args, "ecrire"), rapide: drapeau(args, "rapide") };
  const seulement = arg("seulement")?.trim().toLocaleLowerCase();
  // Les noms ne se savent qu'en lisant : une annonce d'abord, qui dit quoi laisser.
  const lire = async () => {
    if (!seulement) return importer(db, client, bibliotheque, mode);
    const { parOuvrage } = await importer(db, client, bibliotheque, { ...mode, ecrire: false });
    const laisses = parOuvrage.filter((o) => !o.libelle.toLocaleLowerCase().includes(seulement));
    if (laisses.length === parOuvrage.length) {
      console.error(`aucun document annoté ne contient « ${arg("seulement")} »` +
                    (mode.rapide ? " parmi ceux qui ont changé." : "."));
      db.close();
      process.exit(1);
    }
    return importer(db, client, bibliotheque, { ...mode, laisser: Object.fromEntries(laisses.map((o) => [o.cle, true as const])) });
  };
  const r = await lire()
    .catch((e: unknown) => {
      if (!(e instanceof CleAbsente)) throw e;
      console.error(e.message);
      db.close();
      process.exit(1);
    });

  console.log([
    `Source        ${await client.source()}${client.recul ? "  (compteur reculé : relecture intégrale)" : ""}`,
    `Annotations   ${r.annotations}`,
    "",
    `  citations     ${r.citations.total}` +
      (r.ecrit ? `   (${r.citations.creees} créée(s), ${r.citations.majes} mise(s) à jour` +
                 (r.citations.preservees ? `, ${r.citations.preservees} corrigée(s) ici, laissée(s) telle(s)` : "") + ")"
               : r.citations.dejaLa ? `   (${r.citations.dejaLa} déjà dans la base)` : ""),
    ...(r.citations.laissees ? [`  laissées      ${r.citations.laissees}   — l'import suivant les propose de nouveau`] : []),
    `  dont notées   ${r.notes}   — elles portent une note de lecture, gardée à côté`,
    `  commentaires  ${r.commentaires}   — les mots du lecteur, jamais du texte cité`,
    `  écartées      ${r.ecartees}` +
      (r.ecartees ? "   — décidées non citables ici ; les revoir : npm run supprimer -- --ecartees" : ""),
    `  sans objet    ${r.sansObjet}`,
    `  à confirmer   ${r.aConfirmer}` +
      (r.formesAConfirmer.length ? `   formes : ${r.formesAConfirmer.join(", ")}` : ""),
    "",
    `  sans source   ${r.orphelines}   — pièce jointe sans notice`,
    `  sources       ${r.sources}`,
    ...(r.ecrit ? [`  dont en CSL   ${r.csl}` +
      (r.csl < r.sources ? "   — les autres ne pourront pas être citées dans un style" : "")] : []),
    "",
    r.ecrit ? "Écrit." : "Rien n'a été écrit. Relancer avec --ecrire.",
  ].join("\n"));

  if (r.disparitionsNonComparees) console.error(`\n${r.disparitionsNonComparees}`);
  if (r.disparues.length) {
    const citations = r.disparues.reduce((n, d) => n + d.citations, 0);
    console.log([
      "",
      `${r.disparues.length} notice(s) ne sont plus dans la bibliothèque` +
        (r.ecrit ? ", et sont marquées disparues." : " — elles seraient marquées disparues."),
      "Rien n'est supprimé : leurs citations restent, et gardent de quoi dire d'où elles",
      `viennent (invariant 5). ${citations} citation(s) concernée(s).`,
      ...r.disparues.slice(0, 10).map(
        (d) => `  ${d.cle}  ${d.libelle ?? "sans libellé"}  — ${d.citations} citation(s)`),
      ...(r.disparues.length > 10 ? [`  … et ${r.disparues.length - 10} autre(s).`] : []),
    ].join("\n"));
  }
  if (r.revenues.length)
    console.log(`\n${r.revenues.length} notice(s) marquée(s) disparue(s) sont revenues.`);

  // Les couleurs, annoncées avant d'écrire comme le reste : elles entrent dans le
  // classement de l'utilisateur, ce qui est plus intime qu'une citation de plus.
  const couleurs = Object.entries(r.couleurs).sort((a, b) => b[1] - a[1]);
  if (couleurs.length) {
    const { libelle } = await import("./couleurs.ts");
    console.log([
      "",
      r.ecrit ? "Couleurs devenues des tags :" : "Couleurs, qui deviendraient des tags libres :",
      ...couleurs.map(([c, n]) => `  ${libelle(c).padEnd(18)} ${n} citation(s)   ${c}`),
      "",
      "Un tag libre se renomme et se promeut dans le thésaurus sans perdre ses",
      "affectations :  npm run classer -- --renommer \"zotero:jaune\" --en \"à citer\"",
    ].join("\n"));
  }

  // Le seul cas qu'on ne tranche pas : les deux textes ont bougé. On nomme les lignes,
  // avec de quoi rouvrir l'annotation — un décompte sans moyen d'aller voir ne
  // s'actionne pas.
  if (r.divergentes.length) {
    const montres = r.divergentes.slice(0, 10);
    console.log([
      "",
      `${r.divergentes.length} citation(s) ont changé côté Zotero mais ont été corrigées ici.`,
      "Le texte local est conservé ; à toi de trancher. Recopier le texte de Zotero dans",
      "le tien suffit à lever le signalement.",
      ...montres.map((c) => `  ${lienZotero(c)}`),
      ...(r.divergentes.length > montres.length ? [`  … et ${r.divergentes.length - montres.length} autre(s).`] : []),
    ].join("\n"));
  }
  db.close();
}
