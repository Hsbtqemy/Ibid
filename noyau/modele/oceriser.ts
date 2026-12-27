// OCR-1 — le geste d'un seul tenant.
//
// « Photographier, océriser, prendre la citation et l'enregistrer se fait sans quitter
// l'écran. » La note de runtime décrivait « un traitement par lots, sur un fichier, qui
// rend un fichier » : c'est exact pour l'INVOCATION, et faux pour le produit. Ce qui est
// décrit ici est un seul mouvement — la page sous les yeux, le texte proposé à côté, le
// passage qu'on choisit, la correction qu'on y fait, l'enregistrement.
//
// ─── Pourquoi une commande, alors que le geste appelle un écran ──────────────
//
// Parce que « tout dans le noyau s'exerce en ligne de commande », et parce qu'une coque
// écrite sans cette commande découvrirait les manques. Mais surtout : le geste EXISTE en
// ligne de commande, et il n'y est pas dégradé. `git commit` ouvre un éditeur depuis
// vingt ans ; ici le texte proposé s'ouvre de la même façon, on y coupe le passage, on y
// corrige ce que la machine a mal lu, on enregistre en quittant. C'est un seul mouvement,
// et la correction qu'on y fait EST la relecture.
//
// ─── Ce que la commande REFUSE d'écrire ──────────────────────────────────────
//
// La page entière. « Ce qu'on garde est le passage choisi » n'est pas une préférence : une
// page océrisée porte son en-tête, sa pagination, ses appels de note et souvent la fin du
// paragraphe précédent. Enregistrée telle quelle, elle devient une citation qu'on ne peut
// pas citer. Écrire exige donc un choix — des lignes, ou le passage rédigé — et `--tout`
// existe pour le cas où la page EST le passage, en le disant.
//
// ─── Ce que le geste laisse derrière lui ─────────────────────────────────────
//
// Rien. L'atelier tient la promesse dans les quatre cas, y compris celui-ci : l'éditeur
// qu'on quitte sans rien enregistrer, ou qu'on ferme en laissant le texte vide, est un
// renoncement — pas une citation vide de plus dans la base.

import { rogner, type Marque } from "./mise-en-forme.ts";
import type { DatabaseSync } from "node:sqlite";
import { saisir, SystemeInconnu, EditionInconnue, LocusSansOrdre, type Citation, type Saisie }
  from "./saisie.ts";
import { dansUnAtelier, type Atelier } from "../../outils/ocr/atelier.ts";
import { parLot, type Demande, type Options } from "../../outils/ocr/invoquer.ts";
import type { Executant, Resultat } from "../../outils/ocr/contrat.ts";
import { ulid } from "./id.ts";
import { Refusable } from "../refus.ts";
import { commencer } from "./transaction.ts";
import { oeuvreDeTitre, auteurDeNom } from "./oeuvres.ts";

export class RienAEnregistrer extends Refusable {}
export class ChoixInvalide extends Refusable {}

/** Ce que le moteur a proposé, prêt à être choisi. */
export type Proposition = {
  moteur: string;
  versionMoteur: string;
  /** Le texte des pages lues, dans l'ordre, séparées par une ligne vide. */
  texte: string;
  /** Les lignes, numérotées à partir de 1 — c'est par là qu'on choisit. */
  lignes: string[];
  /** Ce que le moteur n'a pas su lire, page par page. Dit, jamais tu : une page manquante
   *  au milieu d'un passage en change le sens. */
  echecs: Array<{ page: string; pourquoi: string }>;
  /** La plus basse des confiances rendues, quand il y en a. C'est celle qui compte : une
   *  moyenne cacherait la page douteuse derrière trois pages sûres. */
  confiance: number | null;
};

/** Ce qui sépare deux pages dans le texte proposé. Une ligne vide, comme un blanc de
 *  paragraphe : c'est ce qu'un œil attend, et ça ne prétend rien sur la continuité du
 *  texte entre deux pages. */
const ENTRE_PAGES = "\n\n";

export function proposition(r: Resultat): Proposition {
  const morceaux: string[] = [];
  const echecs: Proposition["echecs"] = [];
  let confiance: number | null = null;
  for (const p of r.pages) {
    if ("echec" in p) { echecs.push({ page: p.id, pourquoi: p.echec }); continue; }
    morceaux.push(p.texte);
    if (p.confiance !== undefined)
      confiance = confiance === null ? p.confiance : Math.min(confiance, p.confiance);
  }
  const texte = morceaux.join(ENTRE_PAGES);
  return {
    moteur: r.moteur.nom, versionMoteur: r.moteur.version,
    texte, lignes: texte.split("\n"), echecs, confiance,
  };
}

// ─── Le geste en DEUX temps, pour un écran ───────────────────────────────────
//
// `geste` fait tout d'un coup parce qu'un terminal le peut : il ouvre l'atelier, océrise,
// appelle `choisir`, écrit, et referme. `choisir` y bloque le temps qu'un éditeur s'ouvre
// et se ferme. Un écran ne peut pas : entre « voici ce que la machine a lu » et « voici le
// passage que je garde », il y a un humain qui lit, et une requête HTTP ne l'attend pas.
//
// Le geste se coupe donc en deux, et la coupure est l'endroit où l'on pourrait perdre la
// PROVENANCE. C'est ce que tout OCR-1 existe pour empêcher : « le moteur et sa version
// s'enregistrent à côté du texte qu'ils ont rendu », parce que sans l'image on n'a plus
// que ce nom-là pour retrouver ce qu'un moteur fautif a produit.
//
// Si le second appel apportait le nom du moteur, l'écran deviendrait la source de cette
// vérité — et une faute d'écran écrirait une provenance fausse sans que rien ne le dise.
// D'où cette attente : la lecture est RETENUE ici, le second appel ne la désigne que par
// un jeton, et le moteur qu'on enregistre est celui qui a vraiment lu.
//
// Rien de l'image n'y entre. L'atelier se ferme à la fin du premier temps, et c'est plus
// tenu que la ligne de commande, où la page vit jusqu'à la fermeture de l'éditeur : ici,
// la page reste sous les yeux parce qu'elle est chez celui qui regarde, pas chez nous.

export class LectureOubliee extends Refusable {}

/** Une lecture retenue entre les deux temps du geste. */
export type Retenue = {
  jeton: string;
  proposition: Proposition;
  /** La langue DEMANDÉE au moteur, qui n'est pas forcément celle de la version. */
  langue: string;
};

/** Au-delà, une lecture qu'on n'a pas reprise est oubliée. Deux heures : le temps de
 *  relire une page de grec en se levant pour un café, et pas le temps d'un oubli. */
export const OUBLI_MS = 2 * 60 * 60 * 1000;
/** Au-delà, la plus ancienne s'en va. Une borne, parce qu'un écran qu'on laisse ouvert
 *  et qui lit page après page sans jamais enregistrer ferait enfler la mémoire sans fin. */
export const RETENUES_MAX = 32;

/** Un carnet de lectures en attente.
 *
 *  Créé par l'appelant plutôt que posé à la racine du module : un état de module rend les
 *  essais dépendants de leur ordre, et deux services dans le même processus se
 *  marcheraient dessus. */
export function creerAttente(maintenant: () => number = Date.now) {
  const par = new Map<string, Retenue & { pose: number }>();

  const oublier = () => {
    const limite = maintenant() - OUBLI_MS;
    for (const [j, r] of par) if (r.pose < limite) par.delete(j);
    // `Map` garde l'ordre d'insertion : la première est la plus ancienne.
    while (par.size > RETENUES_MAX) par.delete(par.keys().next().value!);
  };

  return {
    retenir(proposition: Proposition, langue: string): Retenue {
      oublier();
      const jeton = ulid();
      const r = { jeton, proposition, langue, pose: maintenant() };
      par.set(jeton, r);
      return r;
    },
    /** La lecture, ou un refus qui dit quoi faire — jamais `undefined` : un appelant qui
     *  reçoit « rien » écrirait une citation sans provenance en croyant bien faire. */
    reprendre(jeton: string): Retenue {
      oublier();
      const r = par.get(jeton);
      if (!r)
        throw new LectureOubliee(
          "cette lecture n'est plus en attente : elle a expiré, ou le service a redémarré.\n" +
          "Rien n'est perdu de la page — la relancer depuis l'image.");
      return r;
    },
    /** Ce qui est enregistré l'est une fois : reprendre deux fois la même lecture écrirait
     *  deux citations que rien ne distingue. */
    rendre(jeton: string): void { par.delete(jeton); },
    get taille() { return par.size; },
  };
}

export type Attente = ReturnType<typeof creerAttente>;

/** Le second temps : ce que l'humain a retenu, avec la provenance de la lecture — celle
 *  qu'on a gardée, pas celle qu'on nous dit.
 *
 *  Rien ne s'écrit ici : l'appelant pose ces champs dans SA citation, avec le livre, les
 *  tags et la note, en une transaction, puis rend le jeton (`attente.rendre`) une fois
 *  l'écriture validée. Un refus laisse donc la lecture en attente. */
export function passageRetenu(
  attente: Attente,
  jeton: string,
  retenu: string,
  marquesPosees: readonly Marque[] = [],
  tout = false,
): Pick<Citation, "texte" | "langue"> & { marques: Marque[]; ocr: NonNullable<Citation["ocr"]> } {
  const r = attente.reprendre(jeton);
  const { texte, marques } = rogner(retenu, marquesPosees);
  if (!texte)
    throw new RienAEnregistrer(
      "aucun passage retenu : rien n'est enregistré.\n" +
      "Une citation vide vaudrait moins que pas de citation du tout.");
  const p = r.proposition;
  // ÉCRIRE EXIGE DE CHOISIR, et ça vaut à l'écran comme au terminal. Une page océrisée
  // porte son en-tête courant, sa pagination, ses appels de note et souvent la fin du
  // paragraphe précédent : enregistrée telle quelle, elle devient une citation qu'on ne
  // peut pas citer.
  //
  // Ce que le terminal ne pouvait pas départager — « je n'ai rien coupé » et « mon
  // éditeur ne s'est pas ouvert » —, un écran le départage tout seul : le texte est sous
  // les yeux, il n'y a pas d'éditeur qui puisse ne pas s'ouvrir. Le refus devient donc une
  // simple demande de le DIRE, et `tout` est le geste qui le dit.
  if (!tout && pageEntiere(p).includes(texte))
    throw new RienAEnregistrer(
      "le texte proposé n'a pas été touché : c'est la page entière qui entrerait.\n" +
      "Une page porte son en-tête, sa pagination et souvent la fin du paragraphe d'avant.\n" +
      "Couper le passage, ou dire que la page EST le passage.");
  return {
    texte, marques, langue: r.langue,
    ocr: {
      moteur: p.moteur, versionMoteur: p.versionMoteur, langue: r.langue,
      ...(p.confiance !== null ? { confiance: p.confiance } : {}),
    },
  };
}

/** Un intervalle de lignes, bornes comprises, numérotées à partir de 1 — comme un éditeur
 *  les affiche, et comme on les lit à voix haute. */
export type Intervalle = { de: number; a: number };

/** « 4-9,12 » — des lignes, à la façon d'une impression. Refusé plutôt qu'interprété :
 *  une borne de travers enregistre un autre passage que celui qu'on voulait, et ça ne se
 *  voit qu'en relisant la citation six mois plus tard. */
export function lireLignes(brut: string): Intervalle[] {
  const morceaux = brut.split(",").map((x) => x.trim()).filter(Boolean);
  if (!morceaux.length) throw new ChoixInvalide("aucune ligne choisie");
  const lus = morceaux.map((x) => {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(x);
    if (!m) throw new ChoixInvalide(
      `« ${x} » n'est pas un choix de lignes : elles s'écrivent « 4-9 », « 12 », ou\n` +
      "« 4-9,12 », numérotées à partir de 1 comme la commande les affiche");
    const de = Number(m[1]), a = m[2] === undefined ? de : Number(m[2]);
    if (a < de) throw new ChoixInvalide(`« ${x} » va à l'envers`);
    return { de, a };
  });
  // Ordonnés et disjoints, et refusés sinon. « 1-5,3-4 » recopiait deux lignes en
  // silence, « 5,1 » rendait le passage à l'envers : deux citations d'allure normale, et
  // fausses. Un texte ne se lit pas dans le désordre, et personne n'écrit « 5,1 » en
  // voulant « 1,5 » — c'est une faute de frappe, pas une intention.
  for (let i = 1; i < lus.length; i++) {
    const avant = lus[i - 1]!, ici = lus[i]!;
    if (ici.de <= avant.a)
      throw new ChoixInvalide(
        `« ${brut} » : les lignes ${ici.de}-${ici.a} reviennent sur les ${avant.de}-${avant.a}.\n` +
        "Les intervalles se lisent dans l'ordre du texte et ne se chevauchent pas.");
  }
  return lus;
}

/** Le passage choisi dans ce que le moteur a proposé. */
/** Les lignes d'une page, jointes en PROSE.
 *
 *  Une page océrisée porte les coupures de la COMPOSITION, pas celles du texte : la ligne
 *  s'arrête où la colonne s'arrête. Tant que le rendu mangeait les sauts, ça ne se voyait
 *  pas ; depuis qu'il les respecte — décision du 20 septembre —, les garder ferait sortir
 *  un paragraphe de prose en colonne, dans Word et à l'écran.
 *
 *  DEUX RÈGLES, ET LA SECONDE EST LA SEULE INTÉRESSANTE.
 *
 *  Une ligne vide sépare toujours : c'est un blanc de paragraphe, pas une coupure de
 *  colonne, et le joindre collerait deux paragraphes.
 *
 *  Une ligne qui finit par un TIRET se joint sans espace, et **le tiret reste**. C'est le
 *  seul choix qui ne détruit rien : « porte-\nparole » redevient « porte-parole », ce qui
 *  est juste et irrattrapable autrement ; « Ἀχι-\nλῆος » devient « Ἀχι-λῆος », ce qui est
 *  faux mais VISIBLE — dans le texte qu'on a sous les yeux au moment de le corriger, et
 *  la correction qu'on y fait EST la relecture. Retirer le tiret ferait l'inverse : juste
 *  pour la césure, destructeur pour le mot composé, et sans trace.
 *
 *  La recherche ne s'en émeut ni dans un cas ni dans l'autre : `plier` retire tous les
 *  tirets, donc les deux formes se retrouvent par les mêmes mots. */
export function joindre(lignes: readonly string[]): string {
  let sorti = lignes[0] ?? "";
  for (let i = 1; i < lignes.length; i++) {
    const avant = lignes[i - 1] ?? "", ligne = lignes[i] ?? "";
    // La décision se lit sur les deux lignes BRUTES, et non sur ce qui est déjà sorti :
    // une première version regardait la fin de `sorti`, qui porte encore la ligne vide
    // précédente — et le blanc de paragraphe se faisait manger.
    if (!avant.trim() || !ligne.trim()) { sorti += `\n${ligne}`; continue; }
    sorti = /[-\u00AD\u2010\u2011]$/.test(avant.trimEnd())
      ? sorti.trimEnd() + ligne.trimStart()
      : `${sorti.trimEnd()} ${ligne.trimStart()}`;
  }
  return sorti;
}

/** TOUTES les formes de la page entière que le noyau sait présenter.
 *
 *  Le garde d'« écrire exige de choisir » comparait le passage retenu au seul `p.texte`.
 *  Puis, le même jour, l'écran a cessé de présenter `p.texte` : il présente la PROSE,
 *  décision de l'après-midi. Le garde du matin regardait donc une forme que plus personne
 *  ne voyait, et la page entière est entrée en base — en-tête courant, appel de note et
 *  pagination comprises — sans un mot. Vérifié en conduisant l'écran.
 *
 *  Deux changements justes dont la JOINTURE était fausse, à quelques heures d'écart et de
 *  la même main. D'où cette liste : ce qui compte n'est pas une forme, c'est « l'humain
 *  n'a rien choisi », et toute forme que le noyau propose en fait partie. Elle dérive de
 *  `joindre`, la même fonction que la couture appelle — les deux ne peuvent donc pas se
 *  contredire sur la règle de jointure, seulement sur le nombre de formes, et un essai
 *  attache la liste à ce que la couture rend vraiment. */
export const pageEntiere = (p: Proposition): string[] =>
  [p.texte, joindre(p.lignes)].map((f) => f.trim());

/** Le passage choisi, par ses lignes.
 *
 *  `vers` garde les lignes telles que la page les portait. Sans lui, elles se joignent en
 *  prose : c'est le cas courant, et c'est le seul qui ne demande rien à personne. */
export function passage(p: Proposition, choix: Intervalle[], vers = false): string {
  const pris: string[] = [];
  for (const { de, a } of choix) {
    if (de < 1 || a > p.lignes.length)
      throw new ChoixInvalide(
        `les lignes ${de}-${a} sortent du texte proposé, qui en a ${p.lignes.length}`);
    const lignes = p.lignes.slice(de - 1, a);
    pris.push(vers ? lignes.join("\n") : joindre(lignes));
  }
  return pris.join("\n").trim();
}

export type Geste = {
  proposition: Proposition;
  /** Le texte retenu, tel qu'il est entré — ou entrerait — en base. */
  retenu: string;
  /** Ce qui a été écrit, quand on a écrit. */
  saisie: Saisie | null;
};

/** Océriser, et rien d'autre : ce que le moteur propose, prêt à être choisi.
 *
 *  Sans `dans`, l'atelier s'ouvre et se referme ici — l'image ne survit donc pas à
 *  l'appel. C'est ce dont un écran a besoin : la page reste sous les yeux parce qu'elle
 *  est chez celui qui regarde, et nous n'en gardons rien.
 *
 *  Une page dont rien ne se lit est un refus et non une proposition vide : une citation
 *  vide vaut moins que pas de citation, et le dire ici évite que chaque appelant le
 *  redécouvre à sa façon. */
export function lire(
  exe: Executant, langue: string, pages: readonly Demande[], options: Options = {},
): Proposition {
  const p = proposition(parLot(exe, langue, pages, options));
  if (!p.texte.trim())
    throw new RienAEnregistrer(
      "le moteur n'a rien lu sur " +
      (p.echecs.length === 1 ? "cette page" : `ces ${p.echecs.length} pages`) +
      (p.echecs.length ? ` : ${p.echecs.map((e) => e.pourquoi).join(" · ")}` : "") +
      ".\nRien n'est enregistré, et l'image ne reste pas.");
  return p;
}

/** Le geste entier, dans un seul atelier.
 *
 *  `choisir` reçoit ce que le moteur a proposé et rend le passage à garder. C'est là que
 *  vit la relecture — une sélection de lignes, un éditeur, un écran — et c'est pour ça
 *  qu'elle est un paramètre : le noyau ne sait pas comment on choisit, il sait seulement
 *  qu'on ne peut pas ne pas choisir.
 *
 *  Rendre une chaîne vide est un RENONCEMENT, pas une erreur : on ferme l'éditeur sans
 *  rien garder, et il ne reste ni citation vide ni image. */
/** L'œuvre demandée par son TITRE, et résolue au moment d'écrire.
 *
 *  PAS AVANT, et c'est tout l'objet. Le premier jet la créait avant l'océrisation, sous
 *  un point de reprise qui couvrait donc l'appel au moteur : quelques secondes à quelques
 *  minutes pendant lesquelles la base garde son verrou d'écriture, alors que le dépôt
 *  promet que « les commandes restent libres pendant que l'écran est ouvert ».
 *
 *  Résolue ici, l'œuvre, son auteur et la citation sont trois écritures solidaires et
 *  brèves : un refus n'en laisse aucune, et rien n'attend le moteur. */
export type OeuvreDemandee = {
  titre: string;
  tri?: string;
  auteur?: string;
  auteurTri?: string;
};

export class AuteurSansOeuvre extends Refusable {}

/** Résout l'œuvre et écrit, tout ou rien. */
function enEcrivant<T>(
  db: DatabaseSync, oeuvre: OeuvreDemandee | undefined,
  ecrire: (id: string | undefined) => T,
): T {
  const transaction = commencer(db);
  try {
    const id = oeuvre ? oeuvreDeTitre(db, oeuvre.titre, oeuvre.tri) : undefined;
    if (id && oeuvre?.auteur) auteurDeNom(db, id, oeuvre.auteur, oeuvre.auteurTri);
    const fait = ecrire(id);
    transaction.valider();
    return fait;
  } catch (e) {
    transaction.annuler();
    throw e;
  }
}

export function geste(
  db: DatabaseSync,
  exe: Executant,
  demande: { langue: string; pages: readonly Demande[];
              citation?: Partial<Omit<Citation, "texte" | "ocr">>;
              oeuvre?: OeuvreDemandee },
  choisir: (p: Proposition, atelier: Atelier) => string,
  options: Options & { ecrire?: boolean } = {},
): Geste {
  return dansUnAtelier((atelier) => {
    // `dans` et non `racine` : l'image doit rester sous les yeux pendant qu'on corrige le
    // texte proposé. Une océrisation qui ouvrirait et refermerait son propre atelier
    // aurait emporté la page avant qu'on ait choisi le passage.
    // `parLot` et non l'invocation nue : un moteur qui meurt sur une page — un JPEG
    // tronqué, une image trop grande pour sa mémoire — ne doit pas emporter les
    // trente-neuf autres. Ce qui se lit se lit, ce qui tue le moteur devient un échec
    // nommé sur sa page.
    const p = lire(exe, demande.langue, demande.pages, { ...options, dans: atelier });

    const retenu = choisir(p, atelier).trim();
    if (!options.ecrire) return { proposition: p, retenu, saisie: null };
    if (!retenu)
      throw new RienAEnregistrer(
        "aucun passage retenu : rien n'est enregistré.\n" +
        "Une citation vide vaudrait moins que pas de citation du tout.");

    const saisie = enEcrivant(db, demande.oeuvre, (oeuvre) => saisir(db, {
      ...demande.citation,
      ...(oeuvre ? { oeuvre } : {}),
      texte: retenu,
      langue: demande.citation?.langue ?? demande.langue,
      ocr: {
        moteur: p.moteur, versionMoteur: p.versionMoteur, langue: demande.langue,
        ...(p.confiance !== null ? { confiance: p.confiance } : {}),
      },
    }));
    return { proposition: p, retenu, saisie };
  }, options.racine);
}

/** Le texte proposé, numéroté comme on le lit. C'est par ces numéros qu'on choisit. */
export function numeroter(p: Proposition): string {
  const large = String(p.lignes.length).length;
  return p.lignes.map((l, i) => `${String(i + 1).padStart(large)} │ ${l}`).join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("./migrer.ts");
  const { executant, ExecutantIllisible, ContratRompu } = await import("../../outils/ocr/contrat.ts");
  const {
    ExecutantAbsent, LangueNonPrise, SortieNonConsentie, ExecutantEnPanne,
  } = await import("../../outils/ocr/invoquer.ts");
  const { existsSync, readFileSync, writeFileSync } = await import("node:fs");
  const { execFileSync } = await import("node:child_process");

  const args = process.argv.slice(2);
  const { baseOuSortirNommee, adresseDemandee, AdresseIncomplete, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE, OPTIONS_DE_L_ADRESSE, valeurs } = await import("./entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, ...OPTIONS_DE_L_ADRESSE, "ecrire", "edition", "executant", "image",
     "je-accepte-que-ca-sorte", "langue", "lignes", "oeuvre", "oeuvre-tri", "auteur",
     "auteur-tri", "role", "rediger", "tout", "vers"],
    "la page serait lue par un autre exécutant, dans une autre langue, ou enregistrée entière.");
  const arg = lecteur(args);
  // Par `valeurs` : la forme collée `--image=page.jpg` était invisible d'ici, donc
  // une page du lot disparaissait sans que le compte le dise.
  const tous = (n: string) => valeurs(args, n);

  const images = tous("image");
  // La langue est OBLIGATOIRE, et c'est la seule option sans défaut de toute la commande.
  // Le contrat dit qu'aucun moteur ne la devine ; un défaut la devinerait à sa place, et
  // une page de grec lue en croyant lire du français ne rend pas d'erreur — elle rend du
  // latin plausible, et la faute se découvre au moment de citer.
  if (!images.length || !arg("executant") || !arg("langue") || drapeau(args, "help")) {
    console.error(
      "usage : oceriser --executant CHEMIN.json --langue grc --image page.jpg\n" +
      "        oceriser … --lignes 4-9 --ecrire\n" +
      "        oceriser … --rediger --ecrire\n\n" +
      "  Un seul mouvement : la page est lue, le texte proposé s'affiche numéroté, on\n" +
      "  choisit le passage, on le corrige, on l'enregistre. L'image ne reste pas — ni\n" +
      "  quand ça réussit, ni quand ça échoue, ni quand on renonce.\n\n" +
      "  --executant F     le fichier JSON qui dit comment invoquer un moteur\n" +
      "  --langue TAG      la langue ATTENDUE, en étiquette BCP 47 : grc, la, fr, he…\n" +
      "                    Aucun moteur ne la devine, et celui qui suppose l'anglais rend\n" +
      "                    du latin approximatif\n" +
      "  --image F         la page. Répétable, dans l'ordre de lecture\n" +
      "  --lignes 4-9      le passage à garder, par les numéros affichés ; « 4-9,12 » aussi\n" +
      "  --rediger         ouvre le texte proposé dans $VISUAL ou $EDITOR : on y coupe le\n" +
      "                    passage et on y corrige ce que la machine a mal lu. Ce qu'on\n" +
      "                    enregistre en quittant est ce qui entre en base, et cette\n" +
      "                    correction EST la relecture\n" +
      "  --tout            garde la page entière. À dire, parce qu'une page porte son\n" +
      "                    en-tête, sa pagination et souvent la fin du paragraphe d'avant\n" +
      "  --vers            garde les lignes de la page. Sans lui, elles se joignent en\n" +
      "                    prose : une page porte les coupures de la COLONNE, pas celles\n" +
      "                    du texte, et le rendu respecte les sauts qu'on lui donne\n" +
      "  --ecrire          enregistre. Sans lui, rien n'est touché\n" +
      "  --je-accepte-que-ca-sorte   pour un exécutant qui fait sortir les pages de cette\n" +
      "                    machine. Jamais un repli automatique\n\n" +
      "  La citation, comme pour `citer` :\n" +
      "  --page 76         la page citée, NUE — « 76 », jamais « p. 76 »\n" +
      "  --systeme ID      stephanus, book-line, diels-kranz…\n" +
      "  --composantes \"514 a\"   les rangs de l'adresse   --jusqu-a \"517 a\"\n" +
      "  --libelle \"Rép. 514a\"   comment elle s'écrit\n" +
      "  --edition LIBELLÉ l'édition d'où vient la page — npm run editions les liste,\n" +
      "                    et en nomme une que Zotero ne connaît pas\n" +
      "  --oeuvre TITRE    l'œuvre dont cette page est un lieu, créée au besoin. C'est\n" +
      "                    elle qui donne ses niveaux à un index locorum\n" +
      "  --oeuvre-tri FORME  la forme sous laquelle on la RANGE\n" +
      "  --auteur NOM      l'auteur de l'œuvre — demande --oeuvre\n" +
      "  --auteur-tri FORME  la forme sous laquelle on le range\n" +
      "  --role <original|translation|transliteration|modernized>\n" +
      "                    ce que ce texte EST.  défaut : original\n" +
      "  --base FICHIER    défaut : ibid.db\n\n" +
      "  Ce qui en revient entre marqué « à vérifier » : un texte océrisé est fidèle à ce\n" +
      "  qu'une machine a cru lire, pas à la source. La marque se lève en corrigeant le\n" +
      "  texte, ou par `corriger --relu` pour ce qu'on accepte tel quel.");
    process.exit(2);
  }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);
  const dire = (s: string) => { console.log(s); db.close(); process.exit(0); };
  const plaindre = (s: string) => { console.error(s); db.close(); process.exit(1); };

  const ecrire = drapeau(args, "ecrire");
  const rediger = drapeau(args, "rediger");
  const lignes = arg("lignes");
  const tout = drapeau(args, "tout");
  const vers = drapeau(args, "vers");
  // Trois façons de choisir, et une seule à la fois. Données ensemble, l'une l'emportait
  // en silence — trois instructions contradictoires, une retenue sans un mot, et le
  // passage enregistré n'était pas celui qu'on croyait avoir demandé.
  const chemins = [lignes !== undefined && "--lignes", rediger && "--rediger", tout && "--tout"]
    .filter(Boolean) as string[];
  if (chemins.length > 1)
    plaindre(
      `${chemins.join(" et ")} disent chacun quel passage garder, et pas le même.\n` +
      "N'en donner qu'un.");

  // Rédiger sans écrire ferait perdre ce qu'on vient de couper : l'atelier s'en va avec
  // le fichier édité, et il faudrait tout recommencer. Ce n'est pas une annonce, c'est
  // un travail jeté.
  if (rediger && !ecrire)
    plaindre(
      "--rediger sans --ecrire jetterait ce que vous venez de couper : le texte édité vit\n" +
      "dans l'atelier, qui s'en va avec l'image. Pour VOIR sans écrire, lancer la commande\n" +
      "sans --rediger : elle affiche le texte numéroté.");

  if (ecrire && !chemins.length)
    plaindre(
      "écrire demande de choisir le passage : --lignes 4-9, --rediger, ou --tout.\n" +
      "Une page entière enregistrée telle quelle porte son en-tête, sa pagination et\n" +
      "souvent la fin du paragraphe d'avant : c'est une citation qu'on ne peut pas citer.");

  /** Le passage choisi. Trois chemins, et le deuxième est le geste tel qu'il est décrit. */
  const choisir = (p: Proposition, atelier: Atelier): string => {
    if (lignes) return passage(p, lireLignes(lignes), vers);
    if (rediger) {
      const editeur = process.env.VISUAL ?? process.env.EDITOR;
      if (!editeur)
        throw new ChoixInvalide(
          "ni VISUAL ni EDITOR ne sont posés : impossible d'ouvrir le texte proposé.\n" +
          "En poser un, ou choisir par --lignes 4-9.");
      // Le fichier vit DANS l'atelier : il s'en va avec lui, comme l'image.
      const ou = atelier.fichier("passage.txt");
      // LES LIGNES DE LA PAGE, et non la prose — c'est un essai qui l'a repris, et il
      // avait raison contre moi. Pour COUPER, on veut les lignes : l'en-tête courant,
      // l'appel de note et la pagination se reconnaissent à ce qu'ils occupent une ligne
      // à eux. Joints en prose, ils se fondent dans le texte et deviennent difficiles à
      // trouver — l'inverse de ce qu'on demande à qui coupe.
      //
      // D'où la règle, qui vaut aussi pour l'écran : LÀ OÙ LE TEXTE PASSE SOUS LES YEUX,
      // c'est lui qui fait foi ; là où il ne passe pas — `--lignes`, `--tout` —, les
      // lignes de la colonne se joignent, puisque personne ne les aura vues.
      const propose = `${p.texte}\n`;
      writeFileSync(ou, propose, "utf8");
      try {
        // PAR LE SHELL, et sur les deux systèmes. Deux raisons, et l'intégration continue
        // a trouvé la première :
        //
        //   · sous Windows, `code` EST `code.cmd`, et Node refuse depuis 2024 de lancer
        //     un `.cmd` sans shell — l'éditeur le plus répandu du monde aurait donc rendu
        //     « s'est terminé sur un refus » à tout utilisateur de Windows ;
        //   · `EDITOR` est une LIGNE DE COMMANDE, pas un chemin : « code --wait »,
        //     « emacsclient -nw » sont ce que les gens y écrivent. Sans shell, on cherche
        //     un exécutable nommé « code --wait ». C'est ce que fait git depuis toujours.
        //
        // Seul le FICHIER est cité, jamais la commande : citer la commande casserait
        // « code --wait », et le fichier est un chemin que nous avons fabriqué — il ne
        // contient ni guillemet ni rien d'autre à échapper.
        const cite = process.platform === "win32" ? `"${ou}"` : `'${ou}'`;
        execFileSync(editeur, [cite], { stdio: "inherit", shell: true });
      } catch (e) {
        const x = e as NodeJS.ErrnoException & { status?: number };
        // Un code de sortie non nul est un RENONCEMENT — `:cq` sous vim, et son
        // équivalent ailleurs. Une panne de LANCEMENT n'en est pas une, et les confondre
        // fait dire « vous avez renoncé » à quelqu'un dont l'éditeur n'existe pas.
        //
        // Le code de sortie ne le dit PAS. C'est la deuxième fois que l'intégration
        // continue reprend ce passage : sous POSIX le shell rend 127 pour une commande
        // introuvable, et sous Windows `cmd` rend 1 — exactement ce que rend `:cq`. Lire
        // la panne dans le code de sortie marche donc sur un système et ment sur l'autre.
        //
        // On demande plutôt au système ce qu'on veut savoir : cette commande existe-t-elle ?
        // Et on ne le demande QU'APRÈS l'échec — une commande qui s'est lancée n'a pas à
        // subir notre avis sur son nom, et une erreur de lecture du nom ne peut alors que
        // mal nommer une panne déjà survenue.
        const introuvable = new Set([126, 127, 9009]);
        const lancable = (ligne: string): boolean => {
          // Le premier mot de la ligne de commande — « code » dans « code --wait », et
          // ce qui est entre guillemets quand le chemin porte une espace.
          const m = ligne.trim().match(/^"([^"]*)"|^'([^']*)'|^(\S+)/);
          const mot = m ? (m[1] ?? m[2] ?? m[3] ?? "") : "";
          if (!mot) return false;
          // Un chemin donné tel quel se vérifie sans déranger le système.
          if (/[\\/]/.test(mot))
            return existsSync(mot)
              || (process.platform === "win32"
                  && [".exe", ".cmd", ".bat", ".com"].some((e) => existsSync(mot + e)));
          try {
            if (process.platform === "win32")
              execFileSync("where", [mot], { stdio: "ignore" });
            else
              // Le mot passe en ARGUMENT, jamais dans le texte de la commande : il vient
              // de l'environnement, et `EDITOR="vim; rm -rf ~"` ne doit rien effacer.
              execFileSync("/bin/sh", ["-c", 'command -v -- "$1"', "sh", mot], { stdio: "ignore" });
            return true;
          } catch { return false; }
        };
        // La question passe AVANT les codes : posée d'abord, elle est éprouvée sur les
        // deux systèmes, et non sur celui où les codes ne suffisaient pas.
        if (!lancable(editeur) || x.code === "ENOENT" || introuvable.has(Number(x.status)))
          throw new ChoixInvalide(
            `${editeur} ne s'est pas lancé${x.code ? ` (${x.code})` : ""}.\n` +
            "VISUAL et EDITOR reçoivent une LIGNE DE COMMANDE — « code --wait », « vim ».\n" +
            "Vérifier qu'elle s'exécute telle quelle, ou choisir par --lignes 4-9.");
        throw new RienAEnregistrer(
          `${editeur} s'est terminé sur un refus : rien n'est enregistré, et l'image ne reste pas.`);
      }
      const rendu = readFileSync(ou, "utf8");
      // LE piège de tous les outils qui ouvrent un éditeur, et le plus discret : un
      // éditeur qui NE BLOQUE PAS rend la main aussitôt, le fichier est intact, et la
      // page entière — en-tête, note, pagination — entre en base comme si on l'avait
      // choisie. `code` sans `--wait` fait exactement ça, et git s'y est cassé les dents
      // pendant des années. On ne peut pas distinguer ce cas de « j'ai tout gardé
      // exprès » ; on refuse donc les deux, en nommant les deux.
      if (rendu === propose)
        throw new RienAEnregistrer(
          "le texte proposé n'a pas été touché. Deux causes, et il faut les départager :\n" +
          `  · vous n'avez rien coupé — alors c'est --tout qu'il faut dire, en le disant ;\n` +
          `  · ${editeur} n'a pas attendu que vous fermiez. Certains éditeurs rendent la\n` +
          "    main aussitôt et demandent une option pour attendre (« --wait » chez\n" +
          "    plusieurs). Sans elle, la page entière serait entrée en base.");
      return rendu;
    }
    // `--tout` suit la même règle : la page entière est de la prose sauf si on dit que
    // c'en est des vers.
    return tout ? (vers ? p.texte : joindre(p.lignes)) : "";
  };

  // L'ÉDITION SE DÉSIGNE AVANT LE MOTEUR, parce que c'est une LECTURE et qu'un libellé
  // inconnu doit se dire tout de suite plutôt qu'après une minute d'océrisation.
  // L'œuvre, elle, ne se crée qu'au moment d'écrire : voir `enEcrivant`.
  let edition: string | undefined;
  try {
    if (arg("edition") !== undefined) {
      const ed = await import("./editions.ts");
      edition = ed.designerEdition(db, arg("edition")!).id;
    }
    if (arg("auteur") && !arg("oeuvre"))
      throw new AuteurSansOeuvre(
        "--auteur demande --oeuvre : un auteur s'attache à une œuvre, pas à un passage.");
  } catch (e) {
    if (e instanceof Refusable) plaindre((e as Error).message);
    throw e;
  }
  const oeuvreDemandee: OeuvreDemandee | undefined = arg("oeuvre")
    ? {
        titre: arg("oeuvre")!,
        ...(arg("oeuvre-tri") ? { tri: arg("oeuvre-tri")! } : {}),
        ...(arg("auteur") ? { auteur: arg("auteur")! } : {}),
        ...(arg("auteur-tri") ? { auteurTri: arg("auteur-tri")! } : {}),
      }
    : undefined;

  try {
    const fait = geste(db, executant(arg("executant")!), {
      langue: arg("langue")!,
      pages: images.map((chemin: string, i: number) => ({ id: `p${i + 1}`, chemin })),
      citation: {
        // La même lecture d'adresse que `citer`, et pas une seconde copie : celle-ci
        // avait divergé le jour même — elle ne coupait pas sur la virgule et exigeait un
        // libellé que l'autre savait déduire.
        ...adresseDemandee(arg),
        // L'édition par son LIBELLÉ, comme aux deux autres portes. Celle-ci n'en prenait
        // que l'identifiant : un ULID, qu'on ne tape pas, en salle de lecture moins
        // qu'ailleurs.
        ...(edition ? { edition } : {}),
        // CE QUE LE TEXTE EST, ET DE QUELLE ŒUVRE. Le geste d'océrisation est celui d'un
        // ouvrage qu'on a sous les yeux et qui ne sort pas : c'est la porte où l'œuvre
        // est le plus évidente, et c'était la seule des trois à ne pas la demander.
        ...(arg("role") ? { role: arg("role") as Citation["role"] } : {}),
      },
      ...(oeuvreDemandee ? { oeuvre: oeuvreDemandee } : {}),
    }, choisir, {
      ecrire,
      ...(drapeau(args, "je-accepte-que-ca-sorte") ? { jAccepteQueCaSorte: true } : {}),
    });

    const p = fait.proposition;
    const entete = [
      `Lu par ${p.moteur} ${p.versionMoteur}` +
        (p.confiance !== null ? ` · confiance ${p.confiance}` : "") +
        ` · ${p.lignes.length} ligne(s)`,
      ...p.echecs.map((e) => `  page ${e.page} non lue : ${e.pourquoi}`),
    ].join("\n");

    if (!fait.saisie)
      dire([entete, "", numeroter(p), "",
            fait.retenu
              ? `Passage retenu, ${fait.retenu.length} caractère(s). Enregistrer : ajouter --ecrire`
              : "Choisir le passage : --lignes 4-9, --rediger, ou --tout ; puis --ecrire"].join("\n"));

    dire([entete, "",
          `Enregistrée, marquée à vérifier.\n\n${fait.retenu}`, "",
          `passage  ${fait.saisie!.passage}`,
          `version  ${fait.saisie!.version}`, "",
          "La relecture est faite si vous avez corrigé le texte ; sinon :",
          `  npm run corriger -- --version ${fait.saisie!.version} --relu`].join("\n"));
  } catch (e) {
    // TOUT REFUS NOMMÉ, et non une liste de douze classes. Celle-ci en oubliait une :
    // `ImageIllisible`, écrite le 22 septembre pour qu'un chemin d'image mal tapé cesse
    // de jeter l'ENOENT de `node:fs` — elle sortait quand même, avec sa pile, parce que
    // la liste ne la connaissait pas. C'est la faute que la couture a corrigée le matin
    // même, du côté des commandes.
    if (e instanceof Refusable) plaindre((e as Error).message);
    throw e;
  }
}
