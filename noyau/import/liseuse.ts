// IMP-1 — écrire des surlignages de liseuse comme des citations.
//
// Un seul chemin d'écriture pour Kindle et Kobo : ce qui diffère entre eux est la LECTURE
// du fichier, qui vit dans `kindle.ts` et `kobo.ts`. Ce qui suit est commun, et c'est là
// que se tiennent les garanties de la fiche :
//
//   · rien n'est écrit sans `ecrire` — le défaut annonce, comme l'import Zotero ;
//   · aucun fichier source n'est touché : ce module ne reçoit que des valeurs ;
//   · l'identité est `(file_import, portée, clé)`, et la portée nomme l'APPAREIL : deux
//     appareils dont les clés se rencontreraient donnent deux citations, jamais une
//     écrasée ;
//   · une réimportation ne crée aucun doublon, et ne retire rien — un surlignage effacé
//     de l'appareil laisse sa citation en place (invariant 5) ;
//   · une citation corrigée ICI depuis le dernier import est gardée telle quelle : le
//     texte de l'appareil ne la remplace que si elle n'a pas bougé. La mécanique de ZOT-2 ;
//   · la note du lecteur reste à côté, dans `reader_highlight`, jamais dans `text_raw` ;
//   · un ouvrage donne UNE édition, nommée par son titre, reprise si elle existe déjà ;
//   · l'auteur que l'appareil donne devient l'AUTEUR du livre. Il restait collé au titre —
//     « La République (Platon) » —, et la Bibliothèque montrait des livres sans auteur ;
//   · ce qu'on laisse dans l'annonce n'entre pas, et n'est pas écarté pour autant : le
//     recueil suivant le propose de nouveau. Écarter est le geste de la suppression.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "../modele/id.ts";
import { plier, REGLE_VERSION } from "../typo/regles.ts";
import { commencer } from "../modele/transaction.ts";
import { lieuxDe, poserLesLieux } from "../modele/lieux.ts";
import { auteursDuLivre, corrigerLeLivre, editionDeLibelle, nommerEdition } from "../modele/editions.ts";
import { annoncerLocator } from "../rendu/formes.ts";
import { Refusable } from "../refus.ts";
import { plainteDeLangue } from "../typo/langue.ts";

export class LivreDejaLa extends Refusable {}

export type Appareil = "kindle" | "kobo" | "apple_books";

/** Un surlignage, tel que la lecture d'un fichier le rend — quel que soit l'appareil. */
export type Surlignage = {
  cle: string;
  /** Le nom de l'ouvrage, auteur compris : l'identité qu'un recueil suivant reconnaît. */
  ouvrage: string;
  /** L'auteur, quand l'appareil le donne à part ; `null` s'il n'en donne pas. Absent : il est
   *  dans le titre, entre parenthèses, comme l'écrit le « My Clippings.txt ». */
  auteur?: string | null;
  texte: string;
  note: string | null;
  langue: string | null;
  page: string | null;
  emplacement: string | null;
  position: string | null;
  ajouteLe: string | null;
};

export type RapportLiseuse = {
  surlignages: number;
  nouveaux: number;
  inchanges: number;
  majes: number;
  /** Corrigés ici depuis le dernier import : le texte local est gardé. */
  preserves: number;
  /** Supprimés ici depuis : écartés, ils ne reviennent pas. */
  ecartes: number;
  /** Laissés de côté dans l'annonce : ni entrés, ni mis à jour, ni écartés. */
  laisses: number;
  /** Les livres déjà là, sans auteur, qui reçoivent celui que l'appareil donne. */
  completes: number;
  /** Les citations déjà là, sans page, qui reçoivent celle que le fichier donne. */
  pages: number;
  notes: number;
  ouvrages: { total: number; nouveaux: string[] };
  /** Les ouvrages dont le titre ressemble à une notice venue de Zotero. Signalés, jamais
   *  rapprochés : le rapprochement est un geste, et la fiche le dit. */
  connusDeZotero: Array<{ ouvrage: string; notice: string; edition: string }>;
  /** Ouvrage par ouvrage, dans l'ordre du fichier : ce que l'annonce de l'écran met en
   *  table. La somme de chaque colonne retombe sur le total du même nom. */
  parOuvrage: OuvrageDuRecueil[];
  /** Les surlignages d'UN ouvrage, quand on les a demandés : pour vérifier avant
   *  d'écrire. Jamais tous — un fichier de plusieurs milliers d'entrées ferait une
   *  réponse du poids du fichier. */
  extraits: ExtraitDuRecueil[] | null;
  ecrit: boolean;
};

export type OuvrageDuRecueil = {
  ouvrage: string;
  surlignages: number;
  nouveaux: number;
  inchanges: number;
  majes: number;
  preserves: number;
  ecartes: number;
  laisses: number;
  notes: number;
  /** La langue que recevraient les citations NOUVELLES de cet ouvrage : celle qu'on a
   *  choisie pour lui, sinon celle que le fichier donne le plus souvent, sinon le défaut.
   *  Une citation déjà en base garde la sienne. */
  langue: string;
  /** L'édition où entreraient ses nouvelles citations. `nouvelle` : elle n'existe pas
   *  encore, et naîtrait du titre de l'ouvrage. */
  source: { edition: string | null; libelle: string; auteurs: string; deZotero: boolean; nouvelle: boolean };
  /** L'auteur que recevrait un livre déjà là qui n'en a pas. */
  aCompleter: string | null;
  /** Ses citations déjà là qui reçoivent une page. */
  pages: number;
  /** Une notice venue de Zotero dont le libellé contient le titre : APPROCHANT, jamais
   *  appliqué seul (invariant 7). `rattacher` le fait, sur demande. */
  suggestion: { edition: string; libelle: string } | null;
};

export type ExtraitDuRecueil = {
  cle: string;
  texte: string;
  note: string | null;
  lieu: string | null;
  /** Ce qu'il en adviendrait si on le prend. */
  issue: "nouveau" | "inchange" | "maj" | "preserve" | "ecarte";
  laisse: boolean;
};

/** Le titre sans l'auteur que Kindle met entre parenthèses à la fin. */
const titreNu = (ouvrage: string) => ouvrage.replace(/\s*\([^()]*\)\s*$/, "").trim();

const SANS_NOM = /^(unknown( author)?|(auteur )?inconnu)$/i;

/** Les auteurs tels qu'une liseuse les écrit, ramenés à notre forme : « A ; B ».
 *
 *  Une virgule sépare tantôt un nom de son prénom — « Proust, Marcel » —, tantôt deux
 *  personnes — « Gilles Deleuze, Félix Guattari ». Deux personnes, quand chaque morceau porte
 *  déjà un nom et un prénom ; un seul nom sinon. L'annonce montre le résultat avant d'écrire. */
export function auteursDeLiseuse(brut: string): string {
  return brut.split(/\s*;\s*|\s+&\s+/).flatMap((x) => {
    const bouts = x.split(",").map((b) => b.trim()).filter(Boolean);
    return bouts.length > 2 || (bouts.length === 2 && bouts.every((b) => /\s/.test(b))) ? bouts : [bouts.join(", ")];
  }).filter((x) => x && !SANS_NOM.test(x)).join(" ; ");
}

/** Le titre et les auteurs d'un ouvrage, séparés. */
export function titreEtAuteurs(s: Pick<Surlignage, "ouvrage" | "auteur">): { titre: string; auteurs: string } {
  const auteur = s.auteur === undefined ? /\(([^()]*)\)\s*$/.exec(s.ouvrage)?.[1] ?? null : s.auteur;
  if (!auteur) return { titre: s.ouvrage, auteurs: "" };
  const fin = `(${auteur})`, nom = s.ouvrage.trimEnd();
  const titre = nom.endsWith(fin) ? nom.slice(0, -fin.length).trim() : s.ouvrage;
  return { titre: titre || s.ouvrage, auteurs: auteursDeLiseuse(auteur) };
}

/** Le livre à nous qui est celui-là : même titre, mêmes auteurs. Un autre « Poésies » n'est
 *  pas le même livre, et rien ici ne les rapproche. */
function livreConnu(db: DatabaseSync, titre: string, auteurs: string): string | null {
  const e = editionDeLibelle(db, titre);
  return e && (!auteurs || (!e.deZotero && plier(auteursDuLivre(db, e.id)) === plier(auteurs))) ? e.id : null;
}
const libelleLibre = (db: DatabaseSync, titre: string, auteurs: string): string =>
  auteurs && editionDeLibelle(db, titre) ? `${titre} (${auteurs})` : titre;

export type ChoixDuRecueil = {
  /** Ce qu'on n'importe pas, par ouvrage : tout l'ouvrage, ou les clés de ses surlignages. */
  laisser?: Readonly<Record<string, true | readonly string[]>>;
  /** Le titre et les auteurs d'un livre NEUF, corrigés avant qu'il entre. */
  corriger?: Readonly<Record<string, { titre?: string; auteurs?: string }>>;
};

export function portee(appareil: Appareil, nom: string): string {
  return `${appareil}:${nom.trim() || appareil}`;
}

export function ecrireSurlignages(
  db: DatabaseSync, appareil: Appareil, laPortee: string, liste: readonly Surlignage[],
  o: {
    ecrire: boolean; langueParDefaut: string;
    /** Une langue par ouvrage, qui l'emporte sur celle du fichier : c'est un choix. */
    langues?: Readonly<Record<string, string>>;
    /** Une édition par ouvrage, où entrent ses nouvelles citations au lieu de celle que
     *  son titre nommerait. Le geste « Rattacher » de l'écran. */
    rattacher?: Readonly<Record<string, string>>;
    /** L'ouvrage dont on veut voir les surlignages. */
    extraits?: string;
  } & ChoixDuRecueil,
): RapportLiseuse {
  const r: RapportLiseuse = {
    surlignages: liste.length, nouveaux: 0, inchanges: 0, majes: 0, preserves: 0, ecartes: 0,
    laisses: 0, completes: 0, pages: 0, notes: 0,
    ouvrages: { total: 0, nouveaux: [] }, connusDeZotero: [], parOuvrage: [],
    extraits: o.extraits === undefined ? null : [], ecrit: o.ecrire,
  };
  const langueDe = (s: Surlignage) =>
    o.langues?.[s.ouvrage] ?? (s.langue && !plainteDeLangue(s.langue) ? s.langue : o.langueParDefaut);

  const existante = db.prepare(`
    SELECT v.id, v.text_raw AS local, rh.texte_importe AS base
      FROM text_version v LEFT JOIN reader_highlight rh ON rh.version_id = v.id
     WHERE v.origin = 'file_import' AND v.origin_scope = ? AND v.origin_key = ?`);
  const zotero = db.prepare(
    "SELECT id, label FROM edition WHERE zotero_item_key IS NOT NULL").all()
    .map((l) => ({ id: String((l as { id: unknown }).id), label: String((l as { label: unknown }).label) }));
  const libelleDEdition = db.prepare("SELECT label, zotero_item_key FROM edition WHERE id = ?");
  // L'édition où sont déjà entrés les surlignages de cet ouvrage, sur cet appareil. Elle
  // l'emporte sur celle que le titre nommerait : un ouvrage rattaché une fois à sa notice
  // de Zotero — à l'import ou depuis « Modifier » — ne se redédouble pas au suivant. Celle
  // qui en porte le PLUS : une citation déplacée à part n'entraîne pas les suivantes.
  const dejaRangee = db.prepare(`
    SELECT v.edition_id AS e FROM reader_highlight rh JOIN text_version v ON v.id = rh.version_id
     WHERE v.origin = 'file_import' AND v.origin_scope = ? AND rh.ouvrage = ? AND v.edition_id IS NOT NULL
     GROUP BY v.edition_id ORDER BY count(*) DESC, max(v.created_at) DESC LIMIT 1`);

  const ecartes = surlignagesEcartes(db, laPortee);
  // Tous les ouvrages du fichier, dans son ordre — même ceux dont tout est écarté : la
  // table doit dire pourquoi ils n'apportent rien.
  const tousLesOuvrages = [...new Set(liste.map((s) => s.ouvrage))];
  const ouvrages = [...new Set(liste.filter((s) => !ecartes.has(s.cle)).map((s) => s.ouvrage))];
  r.ouvrages.total = ouvrages.length;
  const choisie = new Map<string, string | null>();
  const ligne = new Map<string, OuvrageDuRecueil>();
  const nomme = new Map<string, { titre: string; auteurs: string }>();
  for (const s of liste) if (!nomme.has(s.ouvrage)) nomme.set(s.ouvrage, titreEtAuteurs(s));
  const laisses = new Map(Object.entries(o.laisser ?? {}).map(([ouv, l]) => [ouv, l === true ? true : new Set(l)] as const));
  const estLaisse = (s: Surlignage) => { const l = laisses.get(s.ouvrage); return l === true || (l?.has(s.cle) ?? false); };
  for (const ouv of tousLesOuvrages) {
    const nu = plier(titreNu(ouv));
    // Un titre trop court ressemble à tout : « Odes » est dans trop de notices pour dire
    // quoi que ce soit. Huit caractères pliés, et on se tait en deçà.
    const notice = nu.length >= 8 ? zotero.find((z) => plier(z.label).includes(nu)) : undefined;
    const connue = o.rattacher?.[ouv]
      ?? ((dejaRangee.get(laPortee, ouv) as { e?: string } | undefined)?.e)
      ?? editionDeLibelle(db, ouv)?.id ?? null;
    const dit = o.corriger?.[ouv];
    if (dit && connue) throw new LivreDejaLa(
      `« ${ouv} » a déjà son livre dans la base : le corriger depuis la Bibliothèque, pas dans l'import.`);
    const { titre, auteurs } = { ...nomme.get(ouv)!, ...(dit?.titre?.trim() ? { titre: dit.titre.trim() } : {}),
                                 ...(dit?.auteurs !== undefined ? { auteurs: dit.auteurs.trim() } : {}) };
    nomme.set(ouv, { titre, auteurs });
    const edition = connue ?? livreConnu(db, titre, auteurs);
    choisie.set(ouv, edition);
    const vue = edition ? libelleDEdition.get(edition) as { label: string; zotero_item_key: string | null } | undefined : undefined;
    const enCompte = ouvrages.includes(ouv);
    const auteursConnus = vue ? auteursDuLivre(db, edition!) : "";
    if (enCompte && !vue && laisses.get(ouv) !== true) r.ouvrages.nouveaux.push(ouv);
    if (enCompte && notice && notice.id !== edition)
      r.connusDeZotero.push({ ouvrage: ouv, notice: notice.label, edition: notice.id });
    ligne.set(ouv, {
      ouvrage: ouv, surlignages: 0, nouveaux: 0, inchanges: 0, majes: 0, preserves: 0, ecartes: 0, laisses: 0, pages: 0, notes: 0,
      langue: o.langueParDefaut,
      source: vue
        ? { edition, libelle: String(vue.label), auteurs: auteursConnus, deZotero: vue.zotero_item_key !== null, nouvelle: false }
        : { edition: null, libelle: libelleLibre(db, titre, auteurs), auteurs, deZotero: false, nouvelle: true },
      aCompleter: vue && vue.zotero_item_key === null && !auteursConnus && auteurs && enCompte && laisses.get(ouv) !== true
        ? auteurs : null,
      suggestion: notice && notice.id !== edition ? { edition: notice.id, libelle: notice.label } : null,
    });
  }
  // La langue d'un ouvrage : la plus fréquente parmi ce qu'il recevrait.
  const langues = new Map<string, Map<string, number>>();
  for (const s of liste) {
    if (ecartes.has(s.cle)) continue;
    const m = langues.get(s.ouvrage) ?? new Map<string, number>();
    m.set(langueDe(s), (m.get(langueDe(s)) ?? 0) + 1);
    langues.set(s.ouvrage, m);
  }
  for (const [ouv, m] of langues)
    ligne.get(ouv)!.langue = [...m].sort((a, b) => b[1] - a[1])[0]![0];
  r.parOuvrage = [...ligne.values()];

  const transaction = o.ecrire ? commencer(db) : null;
  try {
    const editions = new Map<string, string>();
    r.completes = r.parOuvrage.filter((l) => l.aCompleter).length;
    if (o.ecrire) for (const l of r.parOuvrage) {
      if (!l.aCompleter) continue;
      const { titre } = nomme.get(l.ouvrage)!;
      // Le titre perd l'auteur qu'il portait entre parenthèses, sauf si on l'a renommé
      // depuis, ou si un autre livre a déjà ce titre.
      corrigerLeLivre(db, l.source.edition!, { auteurs: l.aCompleter,
        ...(l.source.libelle === l.ouvrage && !editionDeLibelle(db, titre) ? { titre } : {}) });
      editions.set(l.ouvrage, l.source.edition!);
    }
    for (const s of liste) {
      const l = ligne.get(s.ouvrage)!;
      l.surlignages++;
      const extrait = o.extraits === s.ouvrage
        ? (issue: ExtraitDuRecueil["issue"]) => r.extraits!.push({
            cle: s.cle, texte: s.texte, note: s.note, laisse: estLaisse(s),
            lieu: [s.page ? annoncerLocator(s.page, "page") : null,
                   s.emplacement ? annoncerLocator(s.emplacement, "kindle_location") : null].filter(Boolean).join(" · ") || null, issue })
        : () => {};
      // Supprimé ici exprès : on ne le recrée pas. Compté, pour que l'annonce dise
      // pourquoi le fichier porte plus de surlignages que la base n'en reçoit.
      if (ecartes.has(s.cle)) { r.ecartes++; l.ecartes++; extrait("ecarte"); continue; }
      const vue = existante.get(laPortee, s.cle) as { id?: string; local?: string; base?: string | null } | undefined;
      let issue: "nouveau" | "inchange" | "maj" | "preserve";
      if (!vue?.id) issue = "nouveau";
      else if (vue.local === s.texte) issue = "inchange";
      else if (vue.base === null || vue.base === undefined || vue.local === vue.base) issue = "maj";
      else issue = "preserve";
      // Ce qui est déjà là ne se laisse pas : il n'y a rien à en décider.
      const laisse = (issue === "nouveau" || issue === "maj") && estLaisse(s);
      if (s.note && !laisse) { r.notes++; l.notes++; }
      const champ = laisse ? "laisses" : issue === "nouveau" ? "nouveaux" : issue === "inchange" ? "inchanges" : issue === "maj" ? "majes" : "preserves";
      r[champ]++;
      l[champ]++;
      extrait(issue);
      // Le livre laissé de côté reste comme il est : ses citations ne reçoivent pas de page.
      const pageLue = vue?.id && laisses.get(s.ouvrage) === true ? null : s.page;
      if (vue?.id && !laisse && pageLue && lieuxDe(db, vue.id).page === null && importesDe(db, vue.id).page === null) {
        r.pages++;
        l.pages++;
      }
      if (!o.ecrire || laisse) continue;

      let edition = editions.get(s.ouvrage);
      if (!edition) {
        edition = choisie.get(s.ouvrage) ?? undefined;
        if (!edition) {
          const { titre, auteurs } = nomme.get(s.ouvrage)!;
          edition = livreConnu(db, titre, auteurs) ?? nommerEdition(db, libelleLibre(db, titre, auteurs));
          // Avant la première citation : elle prend l'œuvre du livre, donc son auteur.
          if (auteurs && !auteursDuLivre(db, edition)) corrigerLeLivre(db, edition, { auteurs });
        }
        editions.set(s.ouvrage, edition);
      }
      const texte = issue === "preserve" ? vue!.local! : s.texte;

      let version: string;
      let importes: LieuxDuFichier = { page: pageLue, emplacement: s.emplacement };
      if (vue?.id) {
        version = vue.id;
        // Une lecture qui ne dit pas la position ne l'efface pas : le carnet de l'appli
        // Kindle et le `My Clippings.txt` décrivent le même surlignage, et l'un peut ne
        // porter que ce que l'autre tait.
        db.prepare("UPDATE text_version SET text_raw = ? WHERE id = ?").run(texte, version);
        importes = relireLesLieux(db, version, importes);
      } else {
        version = ulid();
        const passage = ulid();
        db.prepare("INSERT INTO passage (id, work_id) VALUES (?, (SELECT work_id FROM edition WHERE id = ?))")
          .run(passage, edition);
        db.prepare(`INSERT INTO text_version
                    (id, passage_id, role, language, text_raw, authority, origin, origin_key,
                     origin_scope, edition_id, is_base)
                    VALUES (?,?,'original',?,?,'published','file_import',?,?,?,1)`)
          .run(version, passage, langueDe(s),
               texte, s.cle, laPortee,
               edition);
        // La page se cite, l'emplacement reste à côté : `lieux.ts` range l'une et l'autre.
        poserLesLieux(db, version, { page: s.page,
          lecture: s.emplacement ? { type: "kindle_location", valeur: s.emplacement } : null });
      }
      db.prepare(`INSERT INTO text_version_fold (version_id, fold_key, rule_version) VALUES (?,?,?)
                  ON CONFLICT (version_id) DO UPDATE SET fold_key = excluded.fold_key,
                    rule_version = excluded.rule_version,
                    computed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
        .run(version, plier(texte), REGLE_VERSION);
      // La base ne bouge pas tant qu'une correction locale est gardée : l'adopter ferait
      // passer la correction pour le texte de l'appareil, et le prochain import l'écraserait.
      //
      // La note, la position et la date ne s'effacent pas sur une lecture qui ne les porte
      // pas. Le carnet de l'appli Kindle a les notes mais pas les dates ; le
      // `My Clippings.txt` a les dates, et pas toujours les notes. Recueillir l'un puis
      // l'autre effaçait ce que le premier avait apporté — rien ne se retire par un import.
      db.prepare(`INSERT INTO reader_highlight
                  (version_id, device, ouvrage, texte_importe, note, position_json, ajoute_le, imported_locator, imported_page)
                  VALUES (?,?,?,?,?,?,?,?,?)
                  ON CONFLICT (version_id) DO UPDATE SET ouvrage = excluded.ouvrage,
                    texte_importe = excluded.texte_importe,
                    note = COALESCE(excluded.note, note),
                    position_json = COALESCE(excluded.position_json, position_json),
                    ajoute_le = COALESCE(excluded.ajoute_le, ajoute_le),
                    imported_locator = COALESCE(excluded.imported_locator, imported_locator),
                    imported_page = COALESCE(excluded.imported_page, imported_page)`)
        .run(version, appareil, s.ouvrage, issue === "preserve" ? vue!.base! : s.texte,
             s.note, s.position, s.ajouteLe, importes.emplacement, importes.page);
    }
    // Ce que l'écriture a fait naître : la table relue après coup ne doit plus dire
    // « nouvelle » d'une édition qui existe.
    for (const [ouv, edition] of editions) {
      const vue = libelleDEdition.get(edition) as { label: string; zotero_item_key: string | null } | undefined;
      if (vue) ligne.get(ouv)!.source = { edition, libelle: String(vue.label), auteurs: auteursDuLivre(db, edition), deZotero: vue.zotero_item_key !== null, nouvelle: false };
    }
    transaction?.valider();
  } catch (e) {
    transaction?.annuler();
    throw e;
  }
  return r;
}

/** Le lieu d'un surlignage déjà là, relu : la page et l'emplacement suivent chacun le fichier
 *  tant qu'on ne les a pas corrigés ici. Rend ce qui est à retenir comme importé. */
function relireLesLieux(db: DatabaseSync, version: string, lu: LieuxDuFichier): LieuxDuFichier {
  const lieux = lieuxDe(db, version);
  const avant = importesDe(db, version);
  const suit = (ici: string | null, base: string | null) => (base === null ? ici === null : ici === base);
  // Le carnet de l'appli Kindle ne donne que le début, « 4102 » ; le `My Clippings.txt` va
  // jusqu'à la fin. Le plus court ne remplace pas l'autre.
  const emplacement = lu.emplacement && avant.emplacement?.startsWith(`${lu.emplacement}-`) ? avant.emplacement : lu.emplacement;
  poserLesLieux(db, version, {
    page: lu.page && suit(lieux.page, avant.page) ? lu.page : lieux.page,
    lecture: emplacement && suit(lieux.lecture?.valeur ?? null, avant.emplacement)
      ? { type: "kindle_location", valeur: emplacement } : lieux.lecture,
  });
  return { page: lu.page, emplacement };
}

type LieuxDuFichier = { page: string | null; emplacement: string | null };

/** La page et l'emplacement qu'un import a déjà donnés à cette citation. */
function importesDe(db: DatabaseSync, version: string): LieuxDuFichier {
  const l = db.prepare(`SELECT imported_locator AS lieu, imported_page AS page FROM reader_highlight WHERE version_id = ?`)
    .get(version) as { lieu: string | null; page: string | null } | undefined;
  return { page: l?.page ?? null, emplacement: l?.lieu ?? null };
}

/** Les citations déjà en base sous une clé que ce fichier dit remplacée. */
export function dejaEnBase(db: DatabaseSync, laPortee: string, cles: readonly string[]): number {
  if (!cles.length) return 0;
  const q = db.prepare(
    "SELECT 1 FROM text_version WHERE origin = 'file_import' AND origin_scope = ? AND origin_key = ?");
  return cles.filter((c) => q.get(laPortee, c)).length;
}

// ─── le registre des surlignages écartés ─────────────────────────────────────

export type SurlignageEcarte = {
  origin_scope: string; origin_key: string; ouvrage: string | null; extrait: string | null;
  raison: string | null; ecarte_at: string;
};

/** Idempotent, comme pour Zotero : écarter deux fois garde la première raison. */
export function ecarterSurlignage(
  db: DatabaseSync, laPortee: string, cle: string,
  o: { ouvrage?: string | null; texte?: string | null; raison?: string | null } = {},
): void {
  const extrait = o.texte ? (o.texte.length > 80 ? `${o.texte.slice(0, 80)}…` : o.texte) : null;
  db.prepare(`INSERT INTO reader_highlight_ecarte (origin_scope, origin_key, ouvrage, extrait, raison)
              VALUES (?, ?, ?, ?, ?) ON CONFLICT (origin_scope, origin_key) DO NOTHING`)
    .run(laPortee, cle, o.ouvrage ?? null, extrait, o.raison ?? null);
}

export function surlignagesEcartes(db: DatabaseSync, laPortee: string): Set<string> {
  return new Set(db.prepare("SELECT origin_key FROM reader_highlight_ecarte WHERE origin_scope = ?")
    .all(laPortee).map((l) => String((l as { origin_key: unknown }).origin_key)));
}

/** Par la CLÉ, tous appareils confondus — comme `reprendre` pour Zotero : on désigne ce
 *  qu'on a sous les yeux dans la liste. */
export function reprendreSurlignage(db: DatabaseSync, cle: string): boolean {
  return Number(db.prepare("DELETE FROM reader_highlight_ecarte WHERE origin_key = ?").run(cle).changes) > 0;
}

export function listerSurlignagesEcartes(db: DatabaseSync): SurlignageEcarte[] {
  return db.prepare(`SELECT origin_scope, origin_key, ouvrage, extrait, raison, ecarte_at
                       FROM reader_highlight_ecarte ORDER BY ecarte_at`).all()
    .map((l) => {
      const r = l as Record<string, unknown>;
      const ou = (k: string) => (r[k] === null ? null : String(r[k]));
      return { origin_scope: String(r.origin_scope), origin_key: String(r.origin_key),
               ouvrage: ou("ouvrage"), extrait: ou("extrait"), raison: ou("raison"),
               ecarte_at: String(r.ecarte_at) };
    });
}
