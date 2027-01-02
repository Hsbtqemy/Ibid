// Les types de `vue.js`, déclarés à côté plutôt que dans le fichier.
//
// Le navigateur charge du JavaScript, le dépôt ne compile pas, et les essais veulent
// quand même être vérifiés : ce fichier est le pont. Il ne décrit que ce que `vue.js`
// exporte — en déclarer davantage donnerait à croire qu'on l'a vérifié.

import type { Marque } from "./marques.js";

export type Trouvaille = {
  source: string | null;
  adresse: string | null;
  /** Le locator DÉJÀ annoncé par le noyau : « p. 76 », « empl. 1234 », « EPUB … ». */
  annonce: string | null;
  versions: number;
  /** Une machine a lu ce texte et personne ne l'a relu. Absent quand la couture est plus
   *  ancienne que la marque — l'écran ne dit alors rien plutôt que « relu ». */
  aVerifier?: boolean;
};

export type Reponse = {
  total: number;
  tronquee: boolean;
  trouvailles: readonly unknown[];
};

export type Etat = { concepts: number; collections: number; perimees: number; muettes?: number; dossiers?: number };

export function phraseDuCompte(total: number, montrees: number): string;
export function suivante(reponse: Reponse, depuis?: number): number | null;
export function margeDe(t: Trouvaille): string;
export function presseCitation(rendu: { html: string; plat: string }): Record<string, string>;
export function phraseDeLEtat(etat: Pick<Etat, "concepts" | "collections" | "dossiers">): string;
export function alerteDIndex(etat: Pick<Etat, "perimees">): string | null;
export function phraseDesMuettes(etat: Pick<Etat, "muettes">): string | null;

export type EtatDesDues = {
  total: number;
  parMode?: ReadonlyArray<{ mode: string; libelle: string; dues: number }>;
};

export function phraseDesDues(etat: EtatDesDues): string;
export function libelleDeLaNote(note: number): string;


export type Recu = {
  passage: string;
  version: string;
  texte: string;
  langue: string;
  source: string | null;
  page: string | null;
  adresse: string | null;
  systeme: string | null;
  debut: string | null;
  fin: string | null;
  repli: string;
  /** Le sens d'écriture, décidé par le noyau d'après l'étiquette de langue. */
  sens: "rtl" | "ltr";
  /** Ce que ce texte EST — relu de la base, jamais de ce qu'on croit avoir demandé. */
  role?: string;
  /** L'œuvre et la forme sous laquelle elle se RANGE : leur écart ne se voit pas autrement. */
  oeuvre?: string | null;
  oeuvreTri?: string | null;
  auteurs?: string[];
  /** Qui a fait cette version — relu de la base, comme le rôle. */
  traducteurs?: string[];
  /** L'avis du noyau quand aucun mot ne retrouvera la citation. */
  avisMuette: string | null;
};

export function lignesDuRecu(recu: Recu): Array<[string, string]>;
export function phraseDeLaTrouvabilite(recu: Pick<Recu, "repli" | "avisMuette">):
  { grave: boolean; texte: string };

/** Ce que le noyau rend d'un retrait d'usage, annoncé ou fait. */
export type Retrait = {
  usage: string;
  claim: string | null;
  collection: string | null;
  versions: number;
  carte: boolean;
  ecrit: boolean;
};
export function phraseDuRetrait(r: Retrait): string;
export function ligneDUsage(u: { collection: string | null; claim: string | null; contexte: string | null }): string;

/** Le choix « aucune source » en tête d'une liste, et ce qu'il dit quand elle est vide. */
export function libelleSansSource(combien: number): string;

export type OuvrageDuRecueil = {
  ouvrage: string; surlignages: number; nouveaux: number; inchanges: number; majes: number;
  preserves: number; ecartes: number; laisses: number; notes: number; langue: string; aCompleter: string | null; pages?: number;
  source: { edition: string | null; libelle: string; auteurs: string; deZotero: boolean; nouvelle: boolean };
  suggestion: { edition: string; libelle: string } | null;
};

export type Recueil = {
  portee: string;
  langue: string;
  anciens: number;
  rapport: {
    surlignages: number; nouveaux: number; inchanges: number; majes: number; preserves: number;
    ecartes?: number; laisses?: number; completes?: number; pages?: number;
    notes: number; ouvrages: { total: number; nouveaux: string[] };
    connusDeZotero: Array<{ ouvrage: string; notice: string; edition: string }>;
    parOuvrage: OuvrageDuRecueil[];
    extraits: Array<{ cle: string; laisse: boolean; texte: string; note: string | null; lieu: string | null;
                      issue: "nouveau" | "inchange" | "maj" | "preserve" | "ecarte" }> | null;
    ecrit: boolean;
  };
  lecture:
    | { appareil: "kindle"; format: "carnet"; forme: "html" | "csv"; entrees: number; encodage: string;
        signets: number; notesSansSurlignage: number;
        nonReconnues: Array<{ rang: number; meta: string; pourquoi: string }>; ouvrages: string[];
        remplaces: number }
    | { appareil: "apple_books"; format: "apple_books"; lignes: number; sansTexte: number; supprimees: number;
        absentes: string[]; bibliotheque: boolean; livresInconnus: number; remplaces: number }
    | { appareil: "kindle"; format?: "clippings"; entrees: number; encodage: string; signets: number; limites: string[];
        remplaces: number; notesSansSurlignage: number;
        nonReconnues: Array<{ rang: number; meta: string; pourquoi: string }>; malformees: number }
    | { appareil: "kobo"; format?: "kobo"; lignes: number; sansTexte: number; caches: number; absentes: string[];
        remplaces: number };
};

export function lignesDuRecueil(r: Recueil): Array<[string, string]>;
export function avisDuRecueil(r: Recueil): string[];

export type NoeudDeDossier = { citations: number; avecSousDossiers: number };
export type SuppressionDeDossier = { label: string; citations: number; sousDossiers: number; ecrit: boolean };

export const SEPARATEUR: string;
export function compteDuDossier(n: NoeudDeDossier, avecSousDossiers: boolean): number;
export function precisionDuDossier(avecSousDossiers: boolean, aDesSousDossiers: boolean): string | null;
export function phraseDeLaSuppression(s: SuppressionDeDossier): string;
export function phraseDesDossiers(dossiers: readonly unknown[]): string;

export function libelleDeLaBase(ouverte: { nom: string }): [string, string];
type BaseDuMenu = { nom: string; chemin: string; existe?: boolean };
export function precisionDeBase(b: BaseDuMenu, toutes: BaseDuMenu[]): string;

export const SANS: { auteur: string; titre: string; tag: string };
export type Lieu =
  | { type: "tout" } | { type: "nonClassees" } | { type: "aVerifier"; libelle?: string }
  | { type: "sansAuteur" } | { type: "sansTitre" }
  | { type: "dossier"; id: string; chemin: string[] }
  | { type: "travail" | "tag" | "auteur" | "oeuvre" | "recherche"; id: string; libelle: string };
export function phraseDuCompteDuLieu(total: number, montrees: number, ordre?: string): string;
export function libelleDeLaSuite(total: number, montrees: number, page: number): string;
export function lesLangues(langues: readonly string[] | undefined): string;
export function sourceEnLigne(
  t: { champs?: Record<string, string | null>; adresse?: string | null; annonce?: string | null;
       precision?: string | null; langues?: readonly string[] },
  choisis: readonly string[], ou?: { dansLOeuvre?: boolean },
): { id: string; texte: string; suite: string }[];
export function tagsDeLaLigne(tags: readonly string[] | undefined, place?: number): { montres: string[]; reste: number };
export function nomDeLangue(etiquette: string): string;
export function enteteDeVersion(v: {
  langue: string; role: string; base: boolean; traducteurs?: string[]; source: string | null; publication?: string | null; annonce: string | null; lecture?: string | null;
}): { gauche: string; droite: string };
export function lignesVisibles<T extends { profondeur: number }>(items: readonly T[], ouvert: (item: T) => boolean):
  Array<{ item: T; enfants: boolean; ouvert: boolean }>;
export function arianeDuLieu(lieu: Lieu | null): string[];
export function phraseDuLieuVide(lieu: Lieu | null): string;
export function nomDOrigine(origine: string): string;
export function compteDuTexte(texte: string): string;
export function phraseDesDefauts(defauts: ReadonlyArray<{ genre: string; nombre: number }> | undefined): string;
export function ligneDuDoublon(d: {
  adresse: string | null; oeuvre: string | null; source: string | null; origine: string; creeeLe: string; raison: string;
}): string;
export function phraseDeLaSelection(n: number, total: number): string;
export function titreDuLot(n: number): string;
export function partDuLot(n: number, citations: number): string;
export function phraseDeLaSuppressionEnLot(r: {
  citations: number; versions: number; usages: number; cartes: number; bloquees: number; ecrit: boolean;
}): string;
export function phraseDuGesteEnLot(geste: "classer" | "declasser" | "ranger" | "sortir" | "marquer" | "lever", n: number): string;
export function difference(avant: string, apres: string): Array<{ genre: "meme" | "retire" | "ajoute"; texte: string }>;
export function phraseDesCartes(n: number): string;
export type Repere = { id?: string; systeme: string; de: string; a: string; libelle: string; preferee: boolean };
export function ecritureDuRepere(libelle: string, avant: string, apres: string): string;
export function phraseDeZoteroCorrige(z: { page?: string | null; langue?: string }): string;
export type EtatDeModif = {
  versions: Array<{ version: string; langue: string; texte: string; role: string; page: string | null; emplacement?: string | null; aVerifier: boolean; fige: boolean;
    marques?: readonly Marque[]; formeOubliee?: boolean; source?: string | null; livre?: string; traducteur?: string }>;
  tags: Array<{ id?: string; label: string }>;
  dossiers: string[];
  note: string | null;
  adresses?: Repere[];
  livres?: Array<{ edition: string; libelle?: string; titre?: string; auteurs?: string; publication: Record<string, string | null> }>;
};
export function livreChange(
  avant: { libelle?: string; auteurs?: string; publication: Record<string, string | null> },
  l: { titre?: string; auteurs?: string; publication: Record<string, string> },
): boolean;
export function formeChangee(avant: { marques?: readonly Marque[] }, courant: { marques?: readonly Marque[]; formeOubliee?: boolean }): boolean;
export function phraseDesMarquesPerdues(perdues: ReadonlyArray<{ kind: string; mots: string }>): string;
export function changementsDeLaModif(charge: EtatDeModif, courant: EtatDeModif): string[];
export function phraseDesChangements(dits: readonly string[]): string;
export function phraseDesPaires(n: number): string;
export function ligneDeLaPaire(p: { a: { label: string; citations: number }; b: { label: string; citations: number }; raison: string }): string;
export function phraseDesLibres(n: number): string;
export function tagCorrespond(label: string, requete: string): boolean;
export function phraseDuTag(t: { citations: number; directes: number }): string;
export function provenanceLisible(t: {
  auteurs?: readonly string[]; oeuvre?: string | null; source?: string | null;
  adresse?: string | null; annonce?: string | null;
}): { titre: string | null; place: string | null };
export function phraseDeLOeuvre(f: { citations: number; placees: number; travaux?: readonly unknown[] }): string;
export function phraseDeLaFrise(f: { divisions: readonly unknown[]; systeme: { libelle: string } | null; frise: { marques: readonly unknown[] } }): string;
export function etendueDuGroupe(g: { premiere: string | null; derniere: string | null }): string;
export function ongletDeLaPage(chemin: string): "bibliotheque" | "travaux" | "saisie" | "reviser" | "plus" | null;
export function pastilleDesDues(total: number): string;
export function libelleDeReviser(total: number): string;
export type LivreChoisi =
  | { genre: "base"; edition: string; libelle: string; citations?: number }
  | { genre: "zotero"; cle: string; bibliotheque: string; libelle: string }
  | { genre: "nomme"; libelle: string };
export function phraseDuLivre(choix: LivreChoisi | null, saisi?: string): string;
export function titreDuGroupeZotero(n: number): string;
export function precisionDeLaNotice(n: { auteurs: string; type: string; groupe?: string | null }): string;
export function quandLisible(iso: string, maintenant?: Date): string;
export function phraseDeLaSauvegarde(s: { derniere: { le: string } | null; nombre: number }, maintenant?: Date): string;
export function phraseDeLIndex(r: { versions: number; perimees: number; muettes: number }): string;
export function phraseDeLaBibliotheque(z: { bibliotheque: string | null; provenance: string | null }): string;
export type UsageAffiche = { id: string; ecarteLe: string | null; texte: string | null; source: string | null };
export function comptesDuTravail(usages: readonly UsageAffiche[]): { enJeu: number; ecartes: number; sansSource: number; sansTexte: number };
export function ciblesDuDeplacement(liste: readonly { id: string; libelle: string; chemin?: string[] }[], id: string): { id: string; nom: string }[];
export function caseDesSousTravaux(sous: readonly { enJeu?: number }[] | null | undefined): string | null;
export function avertissementDeLExport(c: { sansSource: number; sansTexte: number }): string;
export function ordreApresDeplacement(usages: readonly UsageAffiche[], id: string, vers: number): string[];
export function phraseDesGroupesMuets(noms: readonly string[] | undefined): string;

export function sousLeTag(tags: ReadonlyArray<{ id: string; parent: string | null }>, id: string): Set<string>;
export type LigneDeLArbre = { id: string; parent: string | null; enfants: boolean; ouvert: boolean };
export function toucheDansLArbre(lignes: readonly LigneDeLArbre[], id: string | null, touche: string):
  { focus: string } | { basculer: string } | null;
export function phraseDuTagPris(label: string): string;
export type RelectureRetenue = {
  citees: string[]; confirmees?: string[]; refusees?: string[];
  peutEtre: Array<{ usage: string; page: string | null; lieuxDuDocument: string[] }>;
};
export function partageDesUsages<U extends { id: string; ecarteLe: string | null }>(usages: readonly U[], relecture: RelectureRetenue | null):
  { jeu: U[]; citees: U[]; ecartes: U[]; peutEtre: RelectureRetenue["peutEtre"] };
export function phraseDuPeutEtre(p: { page: string | null; lieuxDuDocument: string[] }): string;
export function phraseDeLaRelecture(r: { champs: number; illisibles: number; signets: number }): string;
export function marqueDeCopie(copieeLe: string | null, relecture: { quand?: string } | null, citee: boolean, maintenant?: Date):
  { texte: string; absente: boolean } | null;
export function adresseDeSaisie(travail: string,
  absente: { titre?: string; uri?: { type: "users" | "groups"; bibliotheque: string; cle: string } } | null): string;
export function livreDeLAdresse(recherche: string):
  | { genre: "zotero"; cle: string; bibliotheque: string; type: "users" | "groups"; libelle: string }
  | { genre: "titre"; libelle: string }
  | null;

// ─── l'écran Importer ─────────────────────────────────────────────────────────
export function phraseDeZotero(z: { bibliotheque: string | null; derniere: string | null; annotations: number }, maintenant?: Date): string;
export function compteDeLAnnonce(rap: Recueil["rapport"]): string;
export function entreraientDeLOuvrage(o: OuvrageDuRecueil): string;
export function piedDeLAnnonce(rap: Recueil["rapport"]): string[];
export function sourceDeLOuvrage(o: OuvrageDuRecueil): string;
export function libelleDeLaRelecture(nouveaux: number): string;
export function libelleDeLEcriture(nouveaux: number, majes: number, completes?: number, pages?: number): string;
export type Laisse = true | ReadonlySet<string> | undefined;
type AChoisir = { cle: string; issue: string };
export function apresLesChoix(o: { nouveaux: number; majes: number }, laisse: Laisse, extraits?: readonly AChoisir[]):
  { nouveaux: number; majes: number; laisses: number };
export function seChoisit(x: AChoisir): boolean;
export function basculerUn(laisse: Laisse, extraits: readonly AChoisir[], cle: string, pris: boolean): true | Set<string> | undefined;
export function nomDeLOuvrage(o: Pick<OuvrageDuRecueil, "source" | "ouvrage">): string;
export function auteurDeLOuvrage(o: Pick<OuvrageDuRecueil, "source" | "aCompleter">): { texte: string; manque: boolean } | null;
export type LotACorriger = {
  livres: ReadonlyArray<{ libelle: string; cochees: number; citations: number; auteurs: string; publication: Record<string, string | null> }>;
  sansLivre: number; langues: ReadonlyArray<{ langue: string; n: number }>;
};
type ChampDuLot = { valeur: string; differe: boolean };
export function champsDuLot(etat: LotACorriger):
  { titre: ChampDuLot | null; auteurs: ChampDuLot; editeur: ChampDuLot; lieu: ChampDuLot; date: ChampDuLot; langue: ChampDuLot };
export function porteeDuLot(etat: LotACorriger): string;
export function phraseDeLaCorrection(r: { deplacees: number; livres: number; langue: number }): string;
export function issueDuSurlignage(issue: string): string;
export type RelectureZotero = {
  bibliotheque: string; source: string; anciennes?: string[];
  rapport: {
    annotations: number; ecrit: boolean; notes: number; commentaires: number; ecartees: number;
    aConfirmer: number; formesAConfirmer: string[]; orphelines: number; sources: number;
    couleurs: Record<string, number>; disparues: Array<{ citations: number }>; divergentes: string[];
    disparitionsNonComparees: string | null;
    citations: { total: number; creees: number; majes: number; preservees: number; dejaLa: number; laissees?: number };
  };
};
export function lignesDeZotero(r: RelectureZotero): Array<[string, string]>;
export function avisDeZotero(r: RelectureZotero): string[];
export type EtatVide = { titre: string; phrase: string; detail?: string | null; action: string };
export function etatDAppleBooksProtege(protege: { appli: string | null }): EtatVide;
export function etatDeZoteroFerme(inj: { constat: string; derniere: string | null }, maintenant?: Date): EtatVide;
export function etatDuFichierRefuse(nom: string | null | undefined, message: string): EtatVide;
// ─── l'écran Réviser ─────────────────────────────────────────────────────────
export type EtatDeSeance = { total: number; parMode: Array<{ mode: string; libelle: string; dues: number }> };
export function titreDeLaSeance(etat: EtatDeSeance): string;
export function detailDeLaSeance(etat: EtatDeSeance): string;
export function positionDeLaCarte(libelle: string, vues: number, restant: number): string;
export function quandTombe(iso: string, maintenant?: Date): string;
export function etatDeFinDeSeance(prochaine: { due: string; lieu: string | null } | null,
  filtre?: { mode?: string; travail?: string }, maintenant?: Date): { titre: string; phrase: string; action: string };
// ─── les états vides de la Bibliothèque (écran 8) ────────────────────────────
export type GesteDuVide = { libelle: string; href?: string; geste?: "graphie" | "partout" | "sans-filtres" | "supprimer-dossier" | "avec-sous-dossiers"; plein?: boolean };
export function etatDeLaListeVide(o: {
  lieu: Lieu | null; total: number; texte?: string | null; filtres?: boolean;
  suggestion?: { texte: string; total: number } | null;
  /** Les citations des sous-dossiers, quand la case les laisse de côté. */
  sousEcartes?: number;
}): null | { phrase: string; titre?: string; actions?: GesteDuVide[] };
export function libelleDuProfil(p: string): string;
export function libelleDeLAutorite(a: string): string;
export function libelleDuRole(r: string): string;
export function avertissementSansIndex(texte: string | null | undefined, indexAffiche: boolean): string | null;
export function etatDeLIndex(etat: Pick<Etat, "perimees">): null | { titre: string; phrase: string; action: string };


export type ExerciceVu = {
  cle: string; mode: string; cartes: readonly unknown[];
  usage?: { claim: string; travail: string | null }; enFace?: { langue: string; role: string };
};
export function phraseDeLExercice(e: ExerciceVu): string;
export function exercicePropose(exercices: readonly ExerciceVu[]): string | null;
export function boutonApprendre(n: number): string;
export function phraseDesCartesCreees(r: { creees: number; deja: number; refaites: number }): string;
export function phraseDuLotDeCartes(r: { aPoser: number; deja: number; horsSujet: number; ecrit: boolean }): string;
export function bandeauDeMiseAJour(e: { etape: string; numero: string; taille?: number; part?: number; message?: string }):
  { phrase: string; gestes: [string, string][] } | null;
