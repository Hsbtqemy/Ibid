// IHM-1 — modifier une citation, version par version (spécification des écrans, §13).
//
// « Corriger sans jamais réécrire en silence. » Deux choses le tiennent ici.
//
// D'abord, CE QUE L'ÉCRAN CHARGE dit tout ce qu'une correction toucherait : pour chaque
// version, ce que Zotero ou la liseuse avait donné (si le texte en diffère, on le voit),
// et les cartes de révision dont le masque deviendrait faux. Une carte qui périt sans
// qu'on l'ait su est exactement la réécriture silencieuse.
//
// Ensuite, L'ENREGISTREMENT est UNE transaction : le texte grec, un tag et la note partent
// ensemble ou pas du tout. Chaque morceau passe par la fonction du noyau qui le tient déjà
// — `corriger` recalcule la clé de repli, `marquerAVerifier` ne touche pas à une lecture
// de machine, `figer` dit s'il a changé quelque chose. Ce module n'invente aucune règle ;
// il les assemble et dit ce qui a changé.
//
// Invariant 1 : `text_raw` ne change que par `corriger`, sur demande explicite, version
// par version. Rien ici ne retouche un texte pour le mettre en forme.
// Invariant 3 : la page est une propriété de la VERSION ; elle se modifie version par
// version, jamais au niveau du passage.

import type { DatabaseSync } from "node:sqlite";
import { marquesDe, poserMarques, rogner, type LigneDeMarque, type Marque } from "./mise-en-forme.ts";
import { commencer } from "./transaction.ts";
import { corriger, figer } from "./corriger.ts";
import { marquerAVerifier } from "./ocr.ts";
import { affecter, retirer, creer as creerConcept, conceptsDe } from "./concepts.ts";
import { ranger, sortir, dossiersDe } from "./dossiers.ts";
import { usagesDe, collection } from "./collections.ts";
import { parVersion, verifierVocabulaire, LocatorEtiquete } from "./saisie.ts";
import { lieuxDe, poserLesLieux, type LieuDeLecture } from "./lieux.ts";
import { versionsDe } from "./versionner.ts";
import { adressesDe, poserLesAdresses, type AdresseVoulue } from "./adresser.ts";
import { accorderLesTraducteurs, poserLesTraducteurs, traducteursDUnTrait } from "./oeuvres.ts";
import { plainteDeLangue, LangueMalformee } from "../typo/langue.ts";
import { plainteDuLocator } from "../rendu/formes.ts";
import { empreinte } from "../memo/cartes.ts";
import { Refusable } from "../refus.ts";
import { publicationDe, type Publication } from "./publication.ts";
import { auteursDuLivre, corrigerLeLivre, changerDeLivre, nommerEdition, editionDeLibelle, type CorrectionDeLivre } from "./editions.ts";

export class VersionInconnue extends Refusable {}
export class VersionEtrangere extends Refusable {}

export type VersionAModifier = {
  version: string;
  base: boolean;
  role: string;
  langue: string;
  texte: string;
  /** D'un trait : « Robin, Léon ; Moreau, Joseph ». */
  traducteur: string;
  /** Le livre de CETTE version, et sa page (invariant 3). */
  source: string | null;
  /** Faux pour une annotation Zotero : son livre est la notice où elle a été surlignée. */
  livreModifiable: boolean;
  page: string | null;
  /** L'endroit de la liseuse, à côté de la page ou à sa place. Seul un emplacement Kindle se
   *  corrige : une position EPUB ne se retape pas. */
  lecture: LieuDeLecture | null;
  /** Posée à la main (migration 027). */
  aVerifier: boolean;
  /** Une lecture de machine non relue : la case ne la lève pas. */
  lectureNonRelue: boolean;
  fige: boolean;
  /** Ce que Zotero ou la liseuse avait donné, s'il diffère du texte d'aujourd'hui. */
  importe: { de: "zotero" | "liseuse"; texte: string; marques: Marque[] } | null;
  /** La page et la langue que Zotero donne, quand on les a corrigées ici. */
  zotero: { page?: string | null; langue?: string } | null;
  /** Les cartes à trous dont le masque tient sur le texte d'aujourd'hui, et deviendrait
   *  faux si le texte change. */
  cartes: number;
  marques: Marque[];
  /** Ce qui ne tombe plus sur ses mots, parce que le texte a changé sans l'écran. */
  marquesPerdues: LigneDeMarque[];
};

export type LivreAModifier = { edition: string; libelle: string; deZotero: boolean; publication: Publication;
  /** Ses auteurs, d'un trait : « Deleuze, Gilles ; Guattari, Félix ». Vide pour Zotero. */
  auteurs: string;
  /** Combien de citations viennent de ce livre : le corriger les touche toutes. */
  citations: number };

export type CitationAModifier = {
  passage: string;
  version: string;
  oeuvre: string | null;
  auteurs: string[];
  adresses: ReturnType<typeof adressesDe>;
  versions: VersionAModifier[];
  /** Les livres de ces versions, chacun une fois. Ceux de Zotero se corrigent dans Zotero. */
  livres: LivreAModifier[];
  tags: Array<{ id: string; label: string }>;
  dossiers: Array<{ id: string; chemin: string[] }>;
  usages: Array<{ id: string; collection: string | null; claim: string | null }>;
  note: string | null;
};

const passageDe = (db: DatabaseSync, version: string): string => {
  const l = db.prepare("SELECT passage_id AS p FROM text_version WHERE id = ?").get(version) as
    { p?: unknown } | undefined;
  if (!l?.p) throw new VersionInconnue(`aucune citation ne porte l'identifiant ${version}`);
  return String(l.p);
};

const livresDe = (db: DatabaseSync, passage: string): LivreAModifier[] => (db.prepare(`
    SELECT e.id, e.label, e.zotero_item_key AS cle,
           (SELECT count(DISTINCT v.passage_id) FROM text_version v WHERE v.edition_id = e.id) AS n FROM edition e
     WHERE e.id IN (SELECT edition_id FROM text_version WHERE passage_id = ?) ORDER BY e.label`)
  .all(passage) as Array<{ id: string; label: string; cle: string | null; n: number }>)
  .map((e) => ({ edition: e.id, libelle: e.label, deZotero: e.cle !== null, publication: publicationDe(db, e.id),
    auteurs: e.cle !== null ? "" : auteursDuLivre(db, e.id), citations: Number(e.n) }));

/** Tout ce que l'écran « Modifier » montre, pour la citation dont `version` est une version. */
export function aModifier(db: DatabaseSync, version: string, langue = "fr"): CitationAModifier {
  const passage = passageDe(db, version);
  const p = db.prepare(`SELECT p.note, w.title AS oeuvre
                          FROM passage p LEFT JOIN work w ON w.id = p.work_id WHERE p.id = ?`)
    .get(passage) as { note: string | null; oeuvre: string | null };
  const auteurs = (db.prepare(`SELECT pe.name AS n FROM work_creator wc
                                 JOIN person pe ON pe.id = wc.person_id
                                 JOIN passage p ON p.work_id = wc.work_id
                                WHERE p.id = ? AND wc.role = 'author' ORDER BY wc.rank`).all(passage) as
    Array<{ n: string }>).map((x) => String(x.n));
  const versions = versionsDe(db, passage).map((v): VersionAModifier => {
    const t = parVersion(db, v.id)!;
    const l = db.prepare(`SELECT v.needs_review_at AS main, v.typography_frozen AS fige, v.origin,
                                 EXISTS (SELECT 1 FROM ocr_reading o WHERE o.version_id = v.id AND o.reviewed_at IS NULL) AS ocr,
                                 za.texte_importe AS zotero, za.imported_formats AS formats,
                                 za.imported_locator AS page, za.imported_language AS langue, rh.texte_importe AS liseuse
                            FROM text_version v
                            LEFT JOIN zotero_annotation za ON za.version_id = v.id
                            LEFT JOIN reader_highlight rh ON rh.version_id = v.id
                           WHERE v.id = ?`).get(v.id) as
      { main: string | null; fige: number; origin: string; ocr: number; zotero: string | null; formats: string | null; page: string | null; langue: string | null; liseuse: string | null };
    const importe = l.zotero !== null ? { de: "zotero" as const, texte: l.zotero, marques: JSON.parse(l.formats ?? "[]") as Marque[] }
      : l.liseuse !== null ? { de: "liseuse" as const, texte: l.liseuse, marques: [] } : null;
    const zotero = {
      ...(l.page !== null && l.page !== (t.locator ?? "") ? { page: l.page || null } : {}),
      ...(l.langue !== null && l.langue !== v.langue ? { langue: l.langue } : {}),
    };
    const actuelle = empreinte(v.texte);
    const cartes = (db.prepare(`SELECT c.text_fingerprint AS f FROM card_cloze c
                                  JOIN card k ON k.id = c.card_id
                                 WHERE c.version_id = ? AND k.suspended_at IS NULL`).all(v.id) as
      Array<{ f: string }>).filter((c) => c.f === actuelle).length;
    const { posees, perdues } = marquesDe(db, v.id);
    return {
      marques: posees, marquesPerdues: perdues,
      version: v.id, base: v.base, role: v.role, langue: v.langue, texte: v.texte,
      traducteur: traducteursDUnTrait(db, v.id), source: t.source, livreModifiable: l.origin !== "zotero_annotation",
      ...lieuxDe(db, v.id),
      aVerifier: l.main !== null, lectureNonRelue: l.ocr === 1, fige: l.fige === 1,
      importe: importe && importe.texte !== v.texte ? importe : null,
      zotero: Object.keys(zotero).length ? zotero : null,
      cartes,
    };
  });
  return {
    passage, version,
    oeuvre: p.oeuvre, auteurs,
    adresses: adressesDe(db, passage),
    versions,
    livres: livresDe(db, passage),
    tags: conceptsDe(db, passage, langue).map((c) => ({ id: c.id, label: c.label })),
    dossiers: dossiersDe(db, passage, langue).map((d) => ({ id: d.id, chemin: d.chemin })),
    usages: usagesDe(db, passage).map((u) => ({
      id: u.id, claim: u.claim, collection: u.collection ? collection(db, u.collection).label : null,
    })),
    note: p.note,
  };
}

export type ModifVersion = {
  version: string;
  texte?: string;
  /** TOUTE la mise en forme voulue, comptée sur `texte` — ou sur le texte enregistré quand
   *  il n'est pas donné. Absente, rien n'y touche. */
  marques?: readonly Marque[];
  langue?: string;
  role?: string;
  /** Tous les traducteurs, d'un trait. Vide : elle n'en a plus. */
  traducteur?: string;
  /** Vide : la page est retirée, et l'emplacement de la liseuse redevient le lieu cité. */
  page?: string;
  /** L'emplacement Kindle, sans « empl. ». Vide : il est retiré. */
  emplacement?: string;
  /** Le livre où la ranger : l'identifiant ou le libellé d'un livre de la base, ou un nom neuf. */
  livre?: string;
  aVerifier?: boolean;
  fige?: boolean;
};

export type Modification = {
  versions?: ModifVersion[];
  /** Ce qu'on sait des livres : vaut pour TOUTES les citations du livre. */
  livres?: Array<{ edition: string } & CorrectionDeLivre>;
  /** TOUS les repères dans l'œuvre voulus. Absent, rien n'y touche. */
  adresses?: readonly AdresseVoulue[];
  /** Des libellés : un tag qui n'existe pas naît. */
  tagsAjoutes?: string[];
  /** Des identifiants de tag. */
  tagsRetires?: string[];
  dossiersAjoutes?: string[];
  dossiersRetires?: string[];
  /** `null` ou vide : la note est retirée. */
  note?: string | null;
};

/** Un changement fait, pour que l'écran — et la commande — le disent. */
export type Changement =
  | { genre: "texte" | "mise-en-forme" | "langue" | "role" | "traducteur" | "livre-de" | "page" | "emplacement" | "a-verifier" | "fige"; version: string; langue: string }
  | { genre: "livre" | "repere" | "tag" | "dossier" | "note"; n: number };

/** Applique une modification, en UNE transaction : tout ou rien. Rend ce qui a vraiment
 *  changé — une valeur reposée à l'identique ne compte pas. */
export function modifier(db: DatabaseSync, version: string, m: Modification): { passage: string; changements: Changement[] } {
  const passage = passageDe(db, version);
  const t = commencer(db);
  try {
    const faits: Changement[] = [];
    // AVANT les versions : une citation qui change de livre n'est plus de celui qu'on corrige.
    let livres = 0;
    for (const l of m.livres ?? []) {
      if (!livresDe(db, passage).some((x) => x.edition === l.edition))
        throw new VersionEtrangere(`le livre ${l.edition} n'est pas celui de cette citation`);
      if (corrigerLeLivre(db, l.edition, l)) livres++;
    }
    if (livres) faits.push({ genre: "livre", n: livres });
    for (const mv of m.versions ?? []) {
      if (passageDe(db, mv.version) !== passage)
        throw new VersionEtrangere(`la version ${mv.version} n'appartient pas à cette citation`);
      const avant = db.prepare("SELECT language, role, text_raw FROM text_version WHERE id = ?")
        .get(mv.version) as { language: string; role: string; text_raw: string };
      const dire = (genre: "texte" | "mise-en-forme" | "langue" | "role" | "traducteur" | "livre-de" | "page" | "emplacement" | "a-verifier" | "fige") =>
        faits.push({ genre, version: mv.version, langue: mv.langue ?? avant.language });

      if (mv.langue !== undefined && mv.langue !== avant.language) {
        const plainte = plainteDeLangue(mv.langue);
        if (plainte) throw new LangueMalformee(plainte);
        db.prepare("UPDATE text_version SET language = ? WHERE id = ?").run(mv.langue, mv.version);
        dire("langue");
      }
      if (mv.role !== undefined && mv.role !== avant.role) {
        verifierVocabulaire(mv.role, undefined);
        db.prepare("UPDATE text_version SET role = ? WHERE id = ?").run(mv.role, mv.version);
        accorderLesTraducteurs(db, mv.version, mv.role);
        dire("role");
      }
      if (mv.traducteur !== undefined && poserLesTraducteurs(db, mv.version, mv.traducteur)) dire("traducteur");
      if (mv.texte !== undefined && mv.texte.trim() !== avant.text_raw) {
        corriger(db, mv.version, mv.texte);
        dire("texte");
      }
      // APRÈS la correction : les bornes valent sur le texte qu'elle vient d'écrire.
      if (mv.marques !== undefined &&
          poserMarques(db, mv.version, mv.texte === undefined ? mv.marques : rogner(mv.texte, mv.marques).marques))
        dire("mise-en-forme");
      if (mv.livre?.trim() && changerDeLivre(db, mv.version, editionDeLibelle(db, mv.livre.trim())?.id ?? nommerEdition(db, mv.livre)))
        dire("livre-de");
      const lieux = lieuxDe(db, mv.version);
      const page = mv.page?.trim() ?? lieux.page ?? "";
      const emplacement = mv.emplacement?.trim();
      const pageChange = page !== (lieux.page ?? "");
      const emplacementChange = emplacement !== undefined &&
        emplacement !== (lieux.lecture?.type === "kindle_location" ? lieux.lecture.valeur : "");
      if (pageChange || emplacementChange) {
        const plainte = (pageChange && page ? plainteDuLocator(page, "page") : null) ??
          (emplacementChange && emplacement ? plainteDuLocator(emplacement, "kindle_location") : null);
        if (plainte) throw new LocatorEtiquete(plainte);
        if (emplacementChange && lieux.lecture && lieux.lecture.type !== "kindle_location")
          throw new LocatorEtiquete("le lieu de lecture de cette version n'est pas un emplacement Kindle");
        if (emplacementChange && emplacement && !/^\d+(\s*[-–]\s*\d+)?$/.test(emplacement))
          throw new LocatorEtiquete(`un emplacement Kindle est un nombre, ou deux : « 4102 », « 4102-4104 » — pas « ${emplacement} »`);
        poserLesLieux(db, mv.version, { page: page || null,
          lecture: !emplacementChange ? lieux.lecture : emplacement ? { type: "kindle_location", valeur: emplacement } : null });
        if (pageChange) dire("page");
        if (emplacementChange) dire("emplacement");
      }
      if (mv.aVerifier !== undefined && marquerAVerifier(db, mv.version, mv.aVerifier)) dire("a-verifier");
      if (mv.fige !== undefined && figer(db, mv.version, mv.fige)) dire("fige");
    }

    if (m.adresses && poserLesAdresses(db, passage, m.adresses)) faits.push({ genre: "repere", n: 1 });

    let tags = 0;
    for (const label of m.tagsAjoutes ?? []) {
      if (!label.trim()) continue;
      const c = creerConcept(db, label.trim());
      if (!conceptsDe(db, passage).some((x) => x.id === c.id)) { affecter(db, passage, c.id); tags++; }
    }
    for (const id of m.tagsRetires ?? [])
      if (conceptsDe(db, passage).some((x) => x.id === id)) { retirer(db, passage, id); tags++; }
    if (tags) faits.push({ genre: "tag", n: tags });

    let dossiers = 0;
    for (const id of m.dossiersAjoutes ?? []) if (ranger(db, passage, id)) dossiers++;
    for (const id of m.dossiersRetires ?? []) if (sortir(db, passage, id)) dossiers++;
    if (dossiers) faits.push({ genre: "dossier", n: dossiers });

    if (m.note !== undefined) {
      const note = m.note?.trim() || null;
      const avant = (db.prepare("SELECT note FROM passage WHERE id = ?").get(passage) as { note: string | null }).note;
      if (note !== avant) {
        db.prepare("UPDATE passage SET note = ? WHERE id = ?").run(note, passage);
        faits.push({ genre: "note", n: 1 });
      }
    }
    t.valider();
    return { passage, changements: faits };
  } catch (e) {
    t.annuler();
    throw e;
  }
}
