// MEM-1 — monter un recto et un verso.
//
// Le module ne décide pas de l'affichage : il rend des BLOCS typés, et c'est la coque qui
// sait qu'un bloc de citation se met en gros et une référence en petit. Un `Face` est une
// liste de blocs parce que les cinq modes n'ont pas la même anatomie — un texte à trous
// montre une citation ET sa référence au recto, une carte « citation → source » ne montre
// surtout pas la référence au recto, et une confrontation ne montre que du texte.
//
// TROIS CHOSES À SAVOIR, et la première est un piège qu'on ne voit qu'une fois :
//
// 1. LE MASQUE S'APPLIQUE AVANT LA TYPOGRAPHIE, jamais après. Les bornes des trous
//    indexent `text_raw`, qui est le seul texte stable — l'invariant 1 le garantit,
//    aucun profil ne le garantit. La règle de l'Imprimerie nationale insère des espaces
//    fines avant « ? », « ! », « ; », « : » et dans les guillemets ; appliquée d'abord,
//    elle décalerait chaque trou d'autant de caractères invisibles qu'elle en a insérés
//    avant lui. Le trou tomberait à côté, et la carte interrogerait le mauvais mot sans
//    que rien ne le dise. C'est la même famille de défaut que le masque périmé, par
//    l'autre bout.
//
// 2. LA RÉFÉRENCE EST LA MINIMALE, pas celle de CSL. Ce qu'un chercheur doit savoir
//    restituer, c'est l'œuvre, le lieu et la page — « Platon, République, 514a » —, pas
//    la ponctuation qu'un style impose entre les deux. Le rendu par style appartient à
//    REN, il est asynchrone, il charge `citeproc` et il dépend d'un cache Zotero ; une
//    séance de révision n'a besoin d'aucun des trois.
//
// 3. UNE CARTE SUSPENDUE NE SE PRÉSENTE PAS. C'est la conséquence utile de l'arbitrage
//    sur le masque : plutôt que d'afficher un texte à trous dont on sait qu'il est faux,
//    on refuse, et on dit pourquoi.

import type { DatabaseSync } from "node:sqlite";
import { parVersion, type Trouvee } from "../modele/saisie.ts";
import { reference } from "../rendu/formes.ts";
import { surLeRendu } from "../rendu/mise-en-forme.ts";
import type { Marque } from "../modele/mise-en-forme.ts";
import { espacer, isoler, enBloc } from "../rendu/typographie.ts";
import type { Profil } from "../rendu/profils.ts";
import {
  lire, dues, masque, prochaineEcheance, passageDeLaCarte, Introuvable, CarteSansAncrage,
  type Mode, type Filtre,
} from "./cartes.ts";
import { Refusable } from "../refus.ts";

export class Perimee extends Refusable {}

/** Comment les cinq modes se NOMMENT, et dans quel ordre on les propose.
 *
 *  Dans le noyau parce que c'est du vocabulaire du domaine, et pas une décoration
 *  d'écran : la commande et la coque doivent dire la même chose, et deux listes de
 *  libellés divergent comme tout le reste. */
export const MODES = {
  cloze: "texte à trous",
  claim_to_quote: "thème → citation",
  quote_to_source: "citation → source",
  source_to_quote: "source → citation",
  version_confrontation: "version contre version",
} as const satisfies Record<Mode, string>;

export const TOUS_LES_MODES = Object.keys(MODES) as Mode[];

/** Ce qui remplit un trou. Ni la longueur du mot ni le nombre de mots ne transparaissent :
 *  un indice qu'on n'a pas choisi de donner est un indice donné quand même. */
export const TROU = "[…]";

export type Bloc =
  | { quoi: "citation"; texte: string; langue: string; bloc: boolean; reponses?: string[];
      /** La mise en forme, comptée sur `texte`. Absente du texte à trous : elle donnerait
       *  un indice sur le mot masqué. */
      marques?: Marque[];
      /** Une machine a lu ce texte et personne ne l'a relu. Une carte qui interroge un
       *  texte non vérifié fait apprendre une faute possible : la marque doit se voir
       *  là autant qu'ailleurs. */
      aVerifier?: boolean }
  | { quoi: "reference"; texte: string }
  | { quoi: "theme"; texte: string };

export type Face = Bloc[];
export type Presentation = { carte: string; mode: Mode; recto: Face; verso: Face };

/** La typographie du rendu, et pas une forme à nous. Une version déclarée figée traverse
 *  telle quelle — son espacement EST son texte —, exactement comme à la sortie. */
function typographier(t: Trouvee, profil: Profil, texte = t.texte): string {
  const espace = t.figee ? texte : espacer(texte, profil, t.langue);
  return isoler(espace, t.langue, profil);
}

const citation = (t: Trouvee, profil: Profil, texte = t.texte, reponses?: string[]): Bloc => {
  const rendu = typographier(t, profil, texte);
  return {
    quoi: "citation",
    texte: rendu,
    ...(texte === t.texte && t.marques.length ? { marques: surLeRendu(t.texte, rendu, t.marques) } : {}),
    langue: t.langue,
    // Le seuil se mesure sur le texte SOURCE, comme au rendu : une règle d'espacement ne
    // doit pas pouvoir faire basculer une citation en bloc en ajoutant trois caractères
    // invisibles.
    bloc: enBloc(texte, profil),
    ...(reponses ? { reponses } : {}),
    ...(t.aVerifier ? { aVerifier: true } : {}),
  };
};

const laVersion = (db: DatabaseSync, id: string): Trouvee => {
  const t = parVersion(db, id);
  if (!t) throw new Introuvable(`aucune citation ne porte l'identifiant ${id}`);
  return t;
};

/** Le texte troué, et ce que les trous cachaient. Tout se compte en POINTS DE CODE :
 *  `text_raw` est découpé en tableau avant d'être tranché, parce que les bornes du masque
 *  sont posées ainsi et qu'un index JavaScript s'en écarterait hors du plan de base. */
export function trouer(texte: string, trous: readonly { debut: number; fin: number }[]):
    { troue: string; reponses: string[] } {
  const points = [...texte];
  const morceaux: string[] = [];
  const reponses: string[] = [];
  let curseur = 0;
  for (const t of trous) {
    morceaux.push(points.slice(curseur, t.debut).join(""), TROU);
    reponses.push(points.slice(t.debut, t.fin).join(""));
    curseur = t.fin;
  }
  morceaux.push(points.slice(curseur).join(""));
  return { troue: morceaux.join(""), reponses };
}

/** Monter la carte. Rien n'est écrit : présenter une carte n'est pas y répondre. */
export function presenter(db: DatabaseSync, carte: string, profil: Profil): Presentation {
  const fiche = lire(db, carte);
  if (fiche.suspendue)
    throw new Perimee(
      fiche.suspendue.raison === "mask_stale"
        ? `la carte ${carte} porte un masque posé sur un texte qui a changé depuis : ` +
          "elle ne se présente pas tant que le masque n'a pas été revu"
        : `la carte ${carte} est en attente : elle ne se présente pas`);

  const fait = (recto: Face, verso: Face): Presentation =>
    ({ carte, mode: fiche.mode, recto, verso });

  switch (fiche.mode) {
    case "cloze": {
      const m = masque(db, carte);
      // L'empreinte, ENFIN branchée là où elle sert. Elle était calculée et laissée de
      // côté : le module annonçait une seconde ligne de défense qui ne défendait rien, et
      // la seule chose qui empêchait vraiment de présenter un masque périmé était le
      // déclencheur — donc rien, dès qu'on le contournait. C'est le contrôle qui
      // attrape tout : la carte se présente si et seulement si son masque pointe encore
      // sur le texte qu'on a masqué.
      if (m.perime)
        throw new Perimee(
          `la carte ${carte} porte un masque posé sur un texte qui a changé depuis : ` +
          "elle ne se présente pas tant que le masque n'a pas été revu");
      const t = laVersion(db, m.version);
      const { troue, reponses } = trouer(m.texte, m.trous);
      // La référence est AU RECTO : elle situe sans rien donner de ce qu'on demande, et
      // sans elle on restituerait un texte sans savoir de quoi il est tiré.
      return fait([citation(t, profil, troue), ...ref(t)],
                  [citation(t, profil, m.texte, reponses), ...ref(t)]);
    }
    case "claim_to_quote": {
      const l = db.prepare(`SELECT u.claim, u.passage_id FROM card_claim c
                              JOIN passage_use u ON u.id = c.use_id
                             WHERE c.card_id = ?`).get(carte) as
        { claim?: string; passage_id?: string } | undefined;
      if (!l?.claim || !l.passage_id)
        throw new CarteSansAncrage(`la carte ${carte} n'a plus de thème à demander`);
      // Les versions rendues de l'usage, ou à défaut le texte de base du passage : c'est
      // exactement la règle du rendu, et une carte qui en aurait une autre montrerait
      // autre chose que ce que la citation cite.
      const versions = db.prepare(
        `SELECT version_id FROM passage_use_version
          WHERE use_id = (SELECT use_id FROM card_claim WHERE card_id = ?) ORDER BY rank`)
        .all(carte).map((x) => String((x as { version_id: unknown }).version_id));
      const ids = versions.length ? versions : basesDu(db, l.passage_id);
      const verso: Face = [];
      for (const id of ids) {
        const t = laVersion(db, id);
        verso.push(citation(t, profil), ...ref(t));
      }
      return fait([{ quoi: "theme", texte: l.claim }], verso);
    }
    case "quote_to_source":
    case "source_to_quote": {
      const t = laVersion(db, versionDe(db, carte, "card_source"));
      const dit = ref(t);
      if (!dit.length)
        throw new CarteSansAncrage(
          `la citation de la carte ${carte} n'a plus de source à demander`);
      return fiche.mode === "quote_to_source"
        ? fait([citation(t, profil)], dit)
        : fait(dit, [citation(t, profil)]);
    }
    case "version_confrontation": {
      const l = db.prepare(
        "SELECT version_a_id, version_b_id FROM card_confrontation WHERE card_id = ?")
        .get(carte) as { version_a_id?: string; version_b_id?: string } | undefined;
      if (!l?.version_a_id || !l.version_b_id)
        throw new CarteSansAncrage(`la carte ${carte} n'a plus de versions à confronter`);
      const a = laVersion(db, l.version_a_id), b = laVersion(db, l.version_b_id);
      // Aucun `claim` n'est formulé, et c'est le propre de ce mode : l'helléniste qui
      // révise l'original contre sa traduction n'a rien à énoncer, il a deux textes.
      return fait([citation(a, profil), ...ref(a)], [citation(b, profil), ...ref(b)]);
    }
  }
}

const ref = (t: Trouvee): Bloc[] => {
  const r = reference(t);
  return r ? [{ quoi: "reference", texte: r }] : [];
};

const basesDu = (db: DatabaseSync, passage: string): string[] =>
  db.prepare(`SELECT id FROM text_version WHERE passage_id = ?
               ORDER BY is_base DESC, created_at LIMIT 1`)
    .all(passage).map((l) => String((l as { id: unknown }).id));

function versionDe(db: DatabaseSync, carte: string, table: string): string {
  const l = db.prepare(`SELECT version_id FROM ${table} WHERE card_id = ?`).get(carte) as
    { version_id?: string } | undefined;
  if (!l?.version_id) throw new CarteSansAncrage(`la carte ${carte} n'a plus d'ancrage`);
  return l.version_id;
}

/** Les modes qui ont un sens pour cette citation — et seulement ceux-là.
 *
 *  « Un mode qui ne s'applique pas à une citation ne lui est jamais proposé » : la règle
 *  vit ici plutôt que dans chaque coque, parce qu'une coque qui l'oublie ne produit pas
 *  une erreur, elle produit une carte dont le verso est vide. Une citation sans source ne
 *  peut pas demander sa source ; un passage qui n'a qu'une version n'a rien à confronter ;
 *  un passage qu'aucun usage ne cite avec un thème n'a pas de thème à demander. */
export function modesPossibles(db: DatabaseSync, version: string): Mode[] {
  const t = parVersion(db, version);
  if (!t) throw new Introuvable(`aucune citation ne porte l'identifiant ${version}`);
  const passage = db.prepare("SELECT passage_id FROM text_version WHERE id = ?")
    .get(version) as { passage_id: string };
  const compte = (sql: string, ...p: unknown[]) =>
    Number((db.prepare(sql).get(...p as never[]) as { n: number }).n);

  const modes: Mode[] = [];
  // Un texte à trous demande du texte, et rien d'autre.
  if (t.texte.trim()) modes.push("cloze");
  if (reference(t)) modes.push("quote_to_source", "source_to_quote");
  if (compte("SELECT count(*) AS n FROM text_version WHERE passage_id = ?",
             passage.passage_id) >= 2)
    modes.push("version_confrontation");
  if (compte(`SELECT count(*) AS n FROM passage_use
               WHERE passage_id = ? AND claim IS NOT NULL AND trim(claim) <> ''`,
             passage.passage_id) > 0)
    modes.push("claim_to_quote");
  return modes;
}

/** Une carte qu'on a dû mettre de côté pour continuer, et pourquoi. */
export type Ecartee = { carte: string; mode: Mode; pourquoi: string };

/** La première carte due qui se PRÉSENTE, et celles qu'il a fallu enjamber.
 *
 *  Trouvé en tapant la commande : une carte de thème dont l'usage avait perdu son `claim`
 *  refusait de se présenter — correctement — et la séance s'arrêtait là. À chaque appel,
 *  la même carte revenait la première, et les cartes saines derrière elle étaient
 *  inatteignables. Une citation corrigée pouvait donc éteindre toute la révision, sans
 *  qu'aucune erreur ne dise que c'était UNE carte et non la base.
 *
 *  Rien n'est écrit au passage : on ne met pas une carte de côté à la place de
 *  l'utilisateur. On la nomme, avec ce qui lui manque, et on continue. */
export function prochaine(db: DatabaseSync, maintenant: Date, profil: Profil,
                          options: { mode?: Mode; travail?: string; fenetre?: number } = {}):
    { presentation: Presentation | null; ecartees: Ecartee[] } {
  const ecartees: Ecartee[] = [];
  const filtre: Filtre = {
    ...(options.mode ? { mode: options.mode } : {}), ...(options.travail ? { travail: options.travail } : {}),
  };
  for (const fiche of dues(db, maintenant, options.fenetre ?? 50, filtre)) {
    try {
      return { presentation: presenter(db, fiche.id, profil), ecartees };
    } catch (e) {
      // Seuls les refus qui portent sur CETTE carte sont enjambés. Un profil illisible ou
      // une base cassée doivent arrêter la séance, pas la faire boiter en silence.
      if (!(e instanceof Perimee || e instanceof CarteSansAncrage)) throw e;
      ecartees.push({ carte: fiche.id, mode: fiche.mode, pourquoi: (e as Error).message });
    }
  }
  return { presentation: null, ecartees };
}

/** Ce que la fin de séance annonce : quand tombe la prochaine carte, et où elle est.
 *
 *  Le lieu se dit comme la carte le dit : l'adresse dans l'œuvre quand le passage en a
 *  une (« Il. I, 1–2 »), sinon la référence entière, sinon le début du texte — jamais un
 *  identifiant. */
export function echeanceSuivante(db: DatabaseSync, maintenant: Date, filtre: Filtre = {}):
    { due: string; mode: Mode; lieu: string | null } | null {
  const fiche = prochaineEcheance(db, maintenant, filtre);
  if (!fiche) return null;
  const passage = passageDeLaCarte(db, fiche.id);
  const base = passage ? basesDu(db, passage)[0] : undefined;
  const t = base ? parVersion(db, base) : null;
  const debut = t ? (t.texte.length > 40 ? `${t.texte.slice(0, 40).trimEnd()}…` : t.texte) : null;
  return { due: fiche.etat.due_at.toISOString(), mode: fiche.mode,
           lieu: t ? (t.adresse || reference(t) || debut) : null };
}

