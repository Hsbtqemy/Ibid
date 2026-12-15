// MOD-1 — d'où vient le texte d'une commande.
//
// Trois chemins, et le même pour toutes les commandes qui prennent une citation :
// `--texte`, `--fichier`, ou l'entrée standard. Le troisième est le bon pour une
// longue phrase accentuée, que `cmd` rend pénible à passer en argument.
//
// Regroupé ici pour une raison précise : un fichier absent faisait remonter la pile
// de `node:fs` à l'écran. C'est le même défaut que la recherche sur une base neuve,
// qui rendait une erreur SQL brute — un outil qui jette ses entrailles n'apprend rien
// à qui s'en sert, et le corriger à un seul endroit vaut mieux qu'à deux.

import { readFileSync, existsSync, realpathSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, BaseIllisible } from "./migrer.ts";
import { Refusable } from "../refus.ts";

export class EntreeIllisible extends Refusable {}

// ─── la valeur d'une option, lue une seule fois ──────────────────────────────
//
// VINGT-DEUX COPIES DE LA MÊME LIGNE, et la ligne avait un trou. Chaque commande
// définissait son propre lecteur :
//
//     const arg = (n) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i+1] : undefined; };
//
// La valeur, c'est « le mot d'après », quel qu'il soit. Donc `citer --texte --langue fr`
// enregistrait une citation dont le TEXTE était « --langue », et annonçait que tout allait
// bien. Et `--langue` en dernière position ne rendait rien, donc retombait sur le défaut :
// une citation grecque entrait en français, sans un mot.
//
// C'est la famille que ce dépôt poursuit depuis le premier jour — une entrée fausse qui ne
// produit pas une erreur mais un SILENCE —, et c'est la porte par laquelle passent toutes
// les autres. Elle refuse désormais, et elle lit la forme collée, qui est à la fois ce que
// les gens tapent et l'issue pour une valeur qui commence vraiment par deux tirets.

export class ValeurManquante extends Refusable {}

const colle = (args: readonly string[], nom: string): string | undefined => {
  const p = `--${nom}=`;
  const vu = args.find((a) => a.startsWith(p));
  return vu === undefined ? undefined : vu.slice(p.length);
};

/** Refuse une option que la commande ne connaît pas, en nommant ce qu'elle aurait coûté.
 *
 *  SIX COMMANDES SUR VINGT-CINQ le faisaient, et c'est la moitié de l'histoire : les
 *  dix-neuf autres ne se contentaient pas d'ignorer l'option, elles en avalaient la
 *  VALEUR. `rendre --stlye chicago "Miserere"` cherchait « chicago Miserere » et
 *  répondait « rien » ; `chercher --lange la` cherchait « la ». La réponse est vide, elle
 *  est plausible, et rien ne distingue « votre citation n'y est pas » de « votre option
 *  est mal tapée ».
 *
 *  C'est l'invariant 7 pris à revers : ce qui est donné pour une liste de résultats l'est
 *  intégralement — mais une requête qui n'est pas celle qu'on a demandée rend une liste
 *  intègre de la mauvaise question.
 *
 *  `consequence` dit ce que l'option ignorée aurait fait ICI. Une phrase qui nomme
 *  l'effet vieillit mieux qu'une qui nomme la cause. */
export function refuserLesInconnues(
  args: readonly string[], connues: readonly string[], consequence: string,
): void {
  const permises = new Set([...connues, "help", "aide"]);
  const inconnues = args.filter((a) => a.startsWith("--"))
    .map((a) => a.replace(/^--/, "").split("=")[0]!)
    .filter((n) => n !== "" && !permises.has(n));
  if (!inconnues.length) return;
  console.error(
    `option inconnue : ${inconnues.map((n) => `--${n}`).join(", ")}\n` +
    `Ignorée, ${consequence}\n` +
    `Celles qui existent : ${[...permises].map((n) => `--${n}`).join(" ")}`);
  process.exit(2);
}

/** Un drapeau : présent ou absent, et jamais « présent avec une valeur ».
 *
 *  `--ecrire=oui` passait le contrôle des options — le nom est connu — puis n'était vu
 *  par personne, puisqu'un drapeau se lit par `includes("--ecrire")`. La commande
 *  annonçait donc ce qu'elle FERAIT, exactement comme si on n'avait rien demandé, à qui
 *  venait de demander qu'elle le fasse. Et `--ecrire=non` donnait le même résultat, ce
 *  qui est la pire des coïncidences : l'un des deux avait raison par accident.
 *
 *  Refusé, plutôt qu'interprété : « oui », « non », « true », « 0 » — aucune réponse
 *  n'est meilleure que de dire que la question ne se pose pas. */
export function drapeau(args: readonly string[], nom: string): boolean {
  const avecValeur = args.find((a) => a.startsWith(`--${nom}=`));
  if (avecValeur !== undefined) {
    console.error(
      `--${nom} ne prend pas de valeur : il est là ou il n'y est pas, et vous avez ` +
      `écrit ${avecValeur}.\n` +
      `Sans ce refus, l'option n'aurait été vue par personne — la commande aurait fait ` +
      `comme si --${nom} n'avait pas été donné, en disant que tout allait bien.\n` +
      `  Pour l'activer : --${nom}`);
    process.exit(2);
  }
  return args.includes(`--${nom}`);
}

/** Le lecteur d'options d'une commande. À poser une fois : `const arg = lecteur(args);`
 *
 *  Refuse, plutôt que de rendre une valeur qui n'en est pas une : une option donnée sans
 *  valeur est une faute de frappe, et l'avaler écrit quelque chose de faux dans la base. */
export function lecteur(args: readonly string[]): (nom: string) => string | undefined {
  return (nom) => {
    const collee = colle(args, nom);
    if (collee !== undefined) return collee;
    const i = args.indexOf(`--${nom}`);
    if (i < 0) return undefined;
    const valeur = args[i + 1];
    if (valeur === undefined) {
      console.error(
        `--${nom} attend une valeur, et il n'y a rien après.\n` +
        "Sans ce refus, l'option serait tenue pour absente et son défaut s'appliquerait " +
        "— en silence.");
      process.exit(2);
    }
    if (valeur.startsWith("--")) {
      console.error(
        `--${nom} attend une valeur, et la suivante est ${valeur}.\n` +
        `Sans ce refus, « ${valeur} » serait entré COMME valeur de --${nom}, et la ` +
        "commande aurait dit que tout allait bien.\n" +
        `  Pour une valeur qui commence vraiment par deux tirets : --${nom}=${valeur}`);
      process.exit(2);
    }
    return valeur;
  };
}

/** Ce qui reste quand on retire les options et leurs valeurs : les mots d'une requête.
 *
 *  Trois commandes en tenaient chacune leur version, et les trois sautaient une option
 *  inconnue en laissant sa VALEUR tomber dans les mots. Maintenant qu'une option inconnue
 *  est refusée en amont, il ne reste qu'à sauter ce qu'on connaît — mais le faire ici
 *  plutôt qu'à trois endroits est ce qui garantit qu'ils sautent la même chose.
 *
 *  `aValeur` énumère les options qui en prennent une : sans cette liste, la valeur d'une
 *  option devient un mot de la requête. C'est arrivé, et le résultat est une liste juste
 *  pour une question qu'on n'a pas posée. */
export function motsLibres(args: readonly string[], aValeur: readonly string[]): string[] {
  const prend = new Set(aValeur);
  const mots: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--")) {
      if (!a.includes("=") && prend.has(a.slice(2))) i++;
      continue;
    }
    mots.push(a);
  }
  return mots;
}

/** Les valeurs d'une option qui se RÉPÈTE : `--tag a --tag b` coche deux cases.
 *
 *  Les deux formes, et c'est tout l'objet. Trois commandes tenaient chacune leur petit
 *  lecteur de répétitions, et aucun ne voyait la forme collée : `chercher "e" --tag=X`
 *  rendait QUATRE citations au lieu d'une, sans le tag, et l'en-tête ne mentionnait même
 *  pas le tag — la liste était donc cohérente avec une question qui n'était pas celle
 *  qu'on avait posée. Rendre PLUS que ce qu'on demande, en silence, est ce que
 *  l'invariant 7 interdit, et le commentaire d'`AVEC_VALEUR` le disait déjà pour le cas
 *  inverse. */
export function valeurs(args: readonly string[], nom: string): string[] {
  const sortie: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith(`--${nom}=`)) { sortie.push(a.slice(nom.length + 3)); continue; }
    if (a !== `--${nom}`) continue;
    const valeur = args[i + 1];
    if (valeur === undefined || valeur.startsWith("--")) {
      console.error(
        `--${nom} attend une valeur` +
        (valeur === undefined ? ", et il n'y a rien après." : `, et la suivante est ${valeur}.`) +
        `\nSans ce refus, le critère aurait DISPARU : la liste serait plus longue que ` +
        "ce qu'on a demandé, et rien ne l'aurait dit.");
      process.exit(2);
    }
    sortie.push(valeur);
    i++;
  }
  return sortie;
}

/** La valeur d'une option qui peut n'en pas avoir — `--csl` seul, ou `--csl CLE`.
 *
 *  À part, et pas par défaut : rendre `undefined` quand la valeur manque est exactement
 *  ce qui rendait le lecteur d'avant dangereux. Une option ne devient facultative que
 *  parce que quelqu'un l'a décidé pour elle. */
export function valeurFacultative(
  args: readonly string[], nom: string,
): string | undefined {
  const collee = colle(args, nom);
  if (collee !== undefined) return collee;
  const i = args.indexOf(`--${nom}`);
  if (i < 0) return undefined;
  const valeur = args[i + 1];
  return valeur === undefined || valeur.startsWith("--") ? undefined : valeur;
}

/** Les options que `texteEntrant` lit, nommées une fois, pour la même raison. */
export const OPTIONS_DU_TEXTE = ["texte", "fichier"] as const;

/** Le texte passé à une commande, ou une erreur qui se lit. */
export function texteEntrant(
  arg: (nom: string) => string | undefined,
  estTerminal: boolean = Boolean(process.stdin.isTTY),
): string {
  const direct = arg("texte");
  if (direct) return direct.trim();

  const chemin = arg("fichier");
  if (chemin) {
    try {
      return readFileSync(chemin, "utf8").trim();
    } catch (e) {
      const raison = (e as NodeJS.ErrnoException).code === "ENOENT"
        ? "introuvable" : "illisible";
      throw new EntreeIllisible(`fichier ${raison} : ${chemin}`);
    }
  }

  // Sans redirection, `cmd` laisserait la commande suspendue sur une console ouverte,
  // sans rien afficher. Mieux vaut dire ce qui manque.
  if (estTerminal)
    throw new EntreeIllisible("aucun texte : le passer par --texte, par --fichier, ou sur l'entrée standard");

  try {
    return readFileSync(0, "utf8").trim();
  } catch {
    throw new EntreeIllisible("l'entrée standard n'a rien donné");
  }
}

/** La base d'une commande, ou un message et rien d'autre.
 *
 *  Seize commandes prennent `--base`, et un chemin mal tapé est la faute la plus banale
 *  de tout l'outil. `ouvrir` sait déjà le DIRE — il nomme le chemin et la cause probable
 *  — mais une erreur qui remonte jusqu'à Node sort sous une pile d'appels, et la phrase
 *  utile se perd au milieu.
 *
 *  Le `catch` est donc ici, une fois, plutôt que recopié seize fois : c'est la raison
 *  d'être de ce module, écrite en tête et appliquée d'abord au seul fichier d'entrée.
 *
 *  Elle SORT du processus, ce qu'aucune autre fonction du noyau ne fait. C'est assumé :
 *  cette fonction-ci n'appartient pas au noyau calculant, elle appartient aux lignes de
 *  commande, et c'est tout ce que ce module contient. Une coque qui voudrait décider
 *  elle-même appelle `ouvrir` et rattrape `BaseIllisible`. */
/** La manœuvre de renommage, dans la langue du système.
 *
 *  `mv` n'existe pas sous `cmd`, et c'est précisément là que le cas arrive : un message
 *  qui nomme une commande introuvable laisse son lecteur plus seul qu'un message muet. */
export const commandeDeRenommage = (de: string, vers: string) =>
  process.platform === "win32" ? `ren ${de} ${vers}` : `mv ${de} ${vers}`;

/** UNE BASE QUI N'EXISTAIT PAS SE DIT, et c'est tout ce que cette fonction ajoute à
 *  `ouvrir`.
 *
 *  SQLite crée le fichier qu'on lui nomme. Une base neuve est donc indiscernable d'un
 *  chemin mal tapé, d'un dossier où l'on n'est pas, d'une base restée sous son ancien
 *  nom — et la commande répond « aucune citation » sans erreur et sans perte. C'est la
 *  panne que le garde du renommage visait, mais il ne couvrait que le DÉFAUT : donner
 *  `--base` la contournait entièrement, et c'est le chemin qu'un utilisateur a pris.
 *
 *  Ici plutôt que dans chaque commande : la moitié d'entre elles passaient par une aide
 *  qui portait l'avertissement, l'autre moitié non, et personne ne pouvait dire laquelle
 *  sans lire les dix-sept. Une seule porte, donc une seule règle.
 *
 *  Sur `stderr`, et sans arrêter : créer une base est légitime — c'est ce que fait la
 *  première commande de toutes. Ce qui ne l'est pas, c'est de le faire en silence. */
// ─── la base dans un dossier synchronisé ─────────────────────────────────────
//
// Le geste que quelqu'un fera, parce qu'il est évident : mettre `ibid.db` dans Dropbox,
// iCloud ou OneDrive pour la retrouver sur l'autre machine. Et c'est celui qui détruit.
//
// Ces services synchronisent des FICHIERS ENTIERS et ne connaissent rien au journal de
// SQLite. Une base est un fichier plus son journal ; les copier séparément, ou copier
// l'un pendant que l'autre s'écrit, donne une base incohérente — ou une version qui
// écrase silencieusement le travail fait sur l'autre machine. Aucune erreur ne se
// produit : c'est la famille de défauts que ce dépôt poursuit, appliquée à vingt ans de
// lectures.
//
// Et le verrou de la coque n'y voit rien : il est DANS le dossier synchronisé, et le pid
// qu'il porte ne désigne rien sur l'autre machine.
//
// On REFUSE donc, comme `verrou.ts` refuse un second écrivain — et non « on avertit ».
// Un avertissement documente le risque, il ne l'empêche pas, et celui-ci se paie une
// seule fois pour toujours. Mais la reconnaissance est une HEURISTIQUE : un dossier peut
// s'appeler Dropbox sans l'être. D'où un mot pour passer outre, qui est un choix
// conscient et non un défaut.

export class BaseSynchronisee extends Refusable {}

/** Ce qu'on reconnaît, et comment. Les noms d'abord — ce sont ceux que les services
 *  posent eux-mêmes dans le chemin —, les marques ensuite, qui valent mieux : un nom
 *  peut être une coïncidence, un `.stfolder` est une preuve. */
const SERVICES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Dropbox( \(.+\))?$/i, "Dropbox"],
  [/^OneDrive([ -].*)?$/i, "OneDrive"],
  [/^(Google ?Drive|My Drive|GoogleDrive-.*)$/i, "Google Drive"],
  [/^Mobile Documents$/i, "iCloud"],
  [/^com~apple~CloudDocs$/i, "iCloud"],
  // macOS range depuis Ventura tous les services montés sous ce dossier.
  [/^CloudStorage$/i, "un service de synchronisation"],
  [/^(Nextcloud|ownCloud|pCloudDrive|MEGA|Seafile|Yandex\.Disk|Creative Cloud Files)$/i,
   "un service de synchronisation"],
];

/** Les marques qu'un service laisse à la RACINE du dossier qu'il synchronise. */
const MARQUES: ReadonlyArray<readonly [string, string]> = [
  [".dropbox", "Dropbox"],
  [".dropbox.cache", "Dropbox"],
  [".stfolder", "Syncthing"],
  [".stversions", "Syncthing"],
];

/** Le service qui synchronise ce chemin, ou `null`.
 *
 *  On remonte les dossiers parents : la base est rarement à la racine du dossier
 *  synchronisé, elle est dans un sous-dossier de travail. */
export function serviceDeSynchro(chemin: string): string | null {
  if (!chemin || chemin === ":memory:") return null;
  // LES LIENS SYMBOLIQUES SE SUIVENT, et c'est un trou trouvé en passe adverse :
  // `~/citations` qui pointe dans `~/Dropbox/Thèse` passait sans être vu. `resolve` rend
  // un chemin absolu, il ne traverse pas les liens ; seul `realpath` le fait. Et le
  // montage est plausible — quelqu'un qui veut un chemin court, ou qui croit sortir sa
  // base du dossier en la liant depuis ailleurs.
  //
  // Sur le DOSSIER et non sur le fichier : une base qui n'existe pas encore n'a pas de
  // chemin réel, et c'est justement le cas où on la crée au mauvais endroit.
  const contenant = dirname(resolve(chemin));
  let ici: string;
  try {
    ici = realpathSync(contenant);
  } catch {
    // Le dossier n'existe pas non plus : on juge alors le chemin tel qu'il est écrit.
    ici = contenant;
  }
  // Borné par la racine, que `dirname` finit par rendre identique à elle-même.
  for (let garde = 0; garde < 64; garde++) {
    const nom = basename(ici);
    for (const [motif, service] of SERVICES) if (motif.test(nom)) return service;
    for (const [marque, service] of MARQUES)
      if (existsSync(join(ici, marque))) return service;
    const dessus = dirname(ici);
    if (dessus === ici) return null;
    ici = dessus;
  }
  return null;
}

/** Le mot qui passe outre, lu sur la ligne de commande.
 *
 *  Lu ICI et non passé par chacun des appelants : `baseOuSortir` est LA porte — son
 *  propre commentaire dit pourquoi l'avertissement du renommage y est descendu, « une
 *  règle qui dépend de la porte empruntée n'est pas une règle ». Vingt-six commandes
 *  auraient eu à transmettre ce mot, et la première qui l'aurait oublié aurait perdu le
 *  garde-fou sans que rien le dise. */
export const MOT_DE_PASSAGE = "--malgre-la-synchro";

/** Les options que LA PORTE lit, sans les tirets — pour les commandes qui refusent une
 *  option inconnue.
 *
 *  Écrites ici parce que c'est ici qu'elles sont lues. `--malgre-la-synchro` a été refusé
 *  par les quatre commandes qui tiennent une liste de noms connus, le jour même de son
 *  arrivée : un garde-fou global refusé par un garde-fou local. Une liste par commande
 *  aurait redivergé au prochain mot. */
export const OPTIONS_DE_LA_PORTE = ["base", MOT_DE_PASSAGE.replace(/^--/, "")] as const;

export class BaseOccupee extends Refusable {}

/** Ouvrir une base, ou REFUSER en disant pourquoi — sans sortir du processus.
 *
 *  La porte des commandes, `baseOuSortir`, sort sur un refus : c'est ce qu'il faut à un
 *  terminal. Le service, lui, change de base depuis l'écran et ne peut pas mourir parce
 *  que la base demandée est dans un Dropbox. Les trois refus vivent donc ICI, une seule
 *  fois, et les deux portes les héritent : une règle qui dépend de la porte empruntée
 *  n'est pas une règle.
 *
 *  Rend aussi si la base vient d'être créée : c'est à l'appelant de le dire, dans sa
 *  langue — une phrase pour le terminal, une autre pour l'écran. */
export function ouvrirLaBase(
  chemin: string, o: { malgreLaSynchro?: boolean } = {},
): { db: DatabaseSync; neuve: boolean } {
  const service = o.malgreLaSynchro ? null : serviceDeSynchro(chemin);
  if (service)
    throw new BaseSynchronisee(
      `cette base est dans un dossier synchronisé par ${service}.\n` +
      `  ${resolve(chemin)}\n\n` +
      "Ces services copient des fichiers ENTIERS et ne connaissent pas le journal de\n" +
      "SQLite. Une base ouverte ici, ou ouverte sur deux machines à tour de rôle, se\n" +
      "corrompt ou perd en silence le travail de l'autre poste — sans erreur, sans\n" +
      "message, et sans retour. Le verrou n'y voit rien : il est dans le même dossier.");
  const neuve = chemin !== ":memory:" && chemin !== "" && !existsSync(chemin);
  const db = ouvrir(chemin);
  // Une base qu'un autre programme tient en verrouillage exclusif — le greffon Zotero,
  // dans sa première version, la gardait ainsi jusqu'à la fermeture de Zotero. Sans cette
  // sonde, la première requête jetait « database is locked » sous une pile d'appels.
  // Trouvé sur la machine de l'auteur.
  try {
    db.prepare("SELECT count(*) FROM sqlite_master").get();
  } catch (e) {
    const message = (e as Error).message;
    db.close();
    // UN FICHIER QUI N'EST PAS UNE BASE s'ouvre sans erreur : SQLite ne lit l'en-tête
    // qu'à la première requête. Il sortait donc ici en « file is not a database » sous
    // une pile d'appels — et depuis l'écran, en panne du service. Trouvé en ouvrant un
    // `notes.db` qui n'en était pas une.
    if (/file is not a database|SQLITE_NOTADB/i.test(message))
      throw new BaseIllisible(
        `${chemin} n'est pas une base SQLite : rien n'a été ouvert, et le fichier n'a pas été touché.`);
    if (!/database is locked|SQLITE_BUSY/i.test(message)) throw e;
    throw new BaseOccupee(baseTenue(chemin));
  }
  return { db, neuve };
}

export function baseOuSortir(
  chemin: string,
  o: { malgreLaSynchro?: boolean; pourRestaurer?: boolean } = {},
): DatabaseSync {
  let ouverte: { db: DatabaseSync; neuve: boolean };
  try {
    ouverte = ouvrirLaBase(chemin,
      { malgreLaSynchro: o.malgreLaSynchro || process.argv.includes(MOT_DE_PASSAGE) });
  } catch (e) {
    if (e instanceof BaseSynchronisee) {
      console.error(
        `${e.message}\n\n` +
        "Deux issues :\n" +
        "  · déplacer la base hors du dossier synchronisé. La sauvegarde fonctionne D'ICI,\n" +
        "    elle est la sortie :\n" +
        `      npm run sauvegarder -- --base ${chemin} --vers ailleurs.json\n` +
        "    puis, dans un dossier non synchronisé :\n" +
        "      npm run sauvegarder -- --depuis ailleurs.json\n" +
        `  · si ce dossier n'est PAS synchronisé, le dire :  ${MOT_DE_PASSAGE}`);
      process.exit(2);
    }
    if (e instanceof BaseIllisible || e instanceof BaseOccupee) {
      console.error((e as Error).message);
      process.exit(1);
    }
    throw e;
  }
  const { db, neuve } = ouverte;
  // Une restauration VEUT une base neuve : c'est même la seule qu'elle accepte. Lui dire
  // « si vous attendiez des citations, la vôtre est ailleurs » au moment où elle va en
  // recevoir décrivait le contraire de ce qui se passait.
  if (neuve && o.pourRestaurer)
    console.error(`— ${chemin} n'existait pas : elle est créée pour recevoir la sauvegarde.`);
  else if (neuve) {
    const ancien = join(dirname(resolve(chemin)), ANCIEN_DEFAUT);
    console.error(
      `— ${chemin} n'existait pas : une base VIDE vient d'être créée.\n` +
      "  Si vous attendiez des citations, la vôtre est ailleurs, ou porte un autre nom." +
      (existsSync(ancien) && resolve(chemin) !== ancien
        ? `\n  ${ANCIEN_DEFAUT} est dans ce dossier — le projet s'appelait Sitacion.\n` +
          `  La renommer :  ${commandeDeRenommage(ANCIEN_DEFAUT, BASE_PAR_DEFAUT)}`
        : ""));
  }
  return db;
}

/** Ce qu'on dit d'une base qu'un autre programme garde pour lui.
 *
 *  Le verrou de la coque est relu ici sans passer par `coques/web/verrou.ts` : le noyau
 *  n'importe pas les coques. Un port nul est la marque du greffon Zotero. */
export function baseTenue(chemin: string): string {
  let parZotero = false;
  try {
    const o = JSON.parse(readFileSync(`${chemin}.verrou`, "utf8")) as { port?: unknown };
    parZotero = o?.port === 0;
  } catch { /* pas de verrou lisible : un autre programme, sans plus */ }
  return parZotero
    ? `${chemin} est tenue par Zotero, avec le greffon Ibid, qui ne la laisse pas lire.\n` +
      "Fermer Zotero, puis relancer la commande. Si le greffon est d'avant le 14 décembre\n" +
      "2026, le réinstaller : les versions suivantes laissent lire la base Zotero ouvert."
    : `${chemin} est tenue par un autre programme, qui ne la laisse pas lire.\n` +
      "Le fermer, puis relancer la commande.";
}

// ─── le nom de la base, et l'ancien nom ──────────────────────────────────────

/** Le fichier qu'une commande ouvre quand on ne lui en nomme aucun. */
export const BASE_PAR_DEFAUT = "ibid.db";

/** L'ancien nom, gardé le temps que les bases existantes soient renommées. */
const ANCIEN_DEFAUT = "sitacion.db";

/** Le chemin de la base, avec un garde-fou pour le changement de nom du projet.
 *
 *  Le projet s'appelait Sitacion ; sa base par défaut s'appelait `ibid.db`. Renommer
 *  le défaut sans rien dire aurait produit la pire des pannes de cette famille : une
 *  commande qui ouvre `ibid.db`, ne le trouve pas, le CRÉE vide, et répond « aucune
 *  citation ne correspond » sur une base de dix ans qui dort juste à côté. Pas d'erreur,
 *  pas de perte — seulement un outil qui a l'air de mentir.
 *
 *  Le garde ne se déclenche que sur le DÉFAUT : celui qui nomme sa base la connaît. */
export function baseDemandee(donne: string | undefined): string {
  if (donne) return donne;
  if (existsSync(BASE_PAR_DEFAUT) || !existsSync(ANCIEN_DEFAUT)) return BASE_PAR_DEFAUT;
  console.error(
    `${ANCIEN_DEFAUT} est là, ${BASE_PAR_DEFAUT} ne l'est pas — et le projet s'appelle ` +
    "maintenant ibid.\n" +
    "Continuer sans rien dire créerait une base vide à côté de la vôtre, et toutes les\n" +
    "recherches répondraient « rien » sur dix ans de citations.\n\n" +
    `La renommer :  ${commandeDeRenommage(ANCIEN_DEFAUT, BASE_PAR_DEFAUT)}\n` +
    `Ou la nommer :  --base ${ANCIEN_DEFAUT}`);
  process.exit(2);
}

/** Le défaut, puis l'ouverture — la forme courte pour les commandes qui n'ont pas besoin
 *  du CHEMIN par ailleurs.
 *
 *  L'avertissement qui vivait ici est descendu dans `baseOuSortir` : il n'était porté que
 *  par les neuf commandes qui passaient par cette porte-ci, et les huit autres en étaient
 *  privées sans que rien ne le dise. Une règle qui dépend de la porte empruntée n'est pas
 *  une règle. */
export function baseOuSortirNommee(donne: string | undefined): DatabaseSync {
  return baseOuSortir(baseDemandee(donne));
}

// ─── l'adresse d'une citation, lue une seule fois ────────────────────────────

/** Les rangs d'une adresse, tels qu'on les tape.
 *
 *  Les deux bornes se lisent pareil. Une citation réelle est presque toujours un
 *  intervalle — « Il. I, 1–7 » est l'un des six cas du jeu d'essai —, et qui l'écrit en un
 *  seul morceau obtient une composante TEXTUELLE qui se range après tous les rangs
 *  numériques. D'où la conversion, et d'où la virgule acceptée autant que l'espace : les
 *  deux s'écrivent, et refuser l'une parce que l'autre marche serait une devinette de plus.
 *
 *  Cette règle vivait dans la commande `citer`. `oceriser`, écrite le même jour, s'en est
 *  refait une copie — qui ne coupait pas sur la virgule et exigeait un libellé. Deux
 *  copies d'une règle divergent, toujours, et celle-ci avait divergé avant même d'être
 *  poussée. */
export const rangs = (v: string | undefined): Array<string | number> =>
  (v ?? "").split(/[\s,]+/).filter(Boolean)
    .map((c) => (/^\d+$/.test(c) ? Number(c) : c));

export type Adresse = {
  systeme: string; libelle: string;
  debut: Array<string | number>; fin?: Array<string | number>;
};

export class AdresseIncomplete extends Refusable {}

/** Ce qu'une ligne de commande dit du LIEU d'une citation : sa page, et son adresse
 *  canonique. Rendu sous la forme que `saisir` attend.
 *
 *  UNE ADRESSE À MOITIÉ DONNÉE EST REFUSÉE, et c'est la dernière chose que cette
 *  fonction a appris à faire. Avant, il manquait un `--systeme` et l'adresse disparaissait
 *  sans un mot : `citer --composantes "514 a" --libelle "Rep. 514a"` rendait « adresse
 *  aucune » et sortait sur zéro. C'est la famille de défauts que cette semaine poursuit —
 *  une entrée incomplète qui ne produit pas une erreur mais un SILENCE —, et elle coûte
 *  ici l'invariant 6 : la citation entre sans clé de tri, donc « mes citations du livre VII
 *  dans l'ordre » l'oublie, et rien ne dira jamais laquelle il manque.
 *
 *  Trois morceaux, une seule adresse : le système et les rangs sont exigés ensemble, et le
 *  libellé seul comme la borne haute seule sont des adresses commencées qu'on refuse de
 *  jeter en silence. */
/** Les options que `adresseDemandee` lit, nommées une fois.
 *
 *  Écrites ICI et non chez ses appelants : le jour où l'adresse gagne une option, une
 *  liste tenue ailleurs la refuse comme inconnue, et le refus est d'autant plus déroutant
 *  que l'option EXISTE. La couture de la coque tenait déjà sa propre copie de ces cinq
 *  noms ; elle lit celle-ci. */
export const OPTIONS_DE_L_ADRESSE = [
  "systeme", "composantes", "jusqu-a", "libelle", "page",
] as const;

export function adresseDemandee(arg: (n: string) => string | undefined): {
  locator?: string; typeLocator?: "page"; adresse?: Adresse;
} {
  const debut = rangs(arg("composantes"));
  const fin = rangs(arg("jusqu-a"));
  // `||` et non `??` partout où une option peut être laissée vide : la chaîne vide n'est
  // pas `undefined`, et c'est le piège qui a mordu trois fois cette semaine.
  const systeme = arg("systeme") || undefined;
  const libelle = arg("libelle") || undefined;
  // Un système ET de quoi écrire l'adresse : ses rangs, ou à défaut son libellé. Le
  // libellé suffit parce qu'un système de forme OPAQUE n'a pas de rangs — une cote de
  // papyrus n'est pas un lieu du texte, et l'invariant 6 ne lui demande pas de clé.
  // Exiger les rangs ici fermait la porte à la moitié du cas : `--systeme
  // papyrus-inventory --libelle "P.Oxy. 1234"` sortait « une adresse demande ses
  // rangs », et les donner faisait échouer le CHECK de la base en erreur SQL brute.
  //
  // Lequel des deux manque, c'est `saisir` qui le dit : seul lui lit `locus_system`, et
  // la forme d'un système ne se devine pas de son nom.
  const entame = [systeme, debut.length, fin.length, libelle].filter(Boolean).length;
  if (entame && !(systeme && (debut.length || libelle)))
    throw new AdresseIncomplete(
      // CE MESSAGE EST LU DES DEUX CÔTÉS, et il nommait des options de ligne de commande
      // — « --systeme manque » — à qui regarde un formulaire où le champ s'appelle
      // « système ». Vu en pilotant l'écran dans un navigateur, le 22 septembre. Il nomme
      // désormais la CHOSE, qui porte le même nom à l'écran et au terminal, et l'écart
      // entre les deux portes disparaît avec.
      "adresse incomplète : une adresse demande un système ET de quoi l'écrire.\n" +
      (systeme ? "" : "  · le système manque — stephanus, book-line, diels-kranz…\n") +
      (debut.length || libelle
        ? ""
        : "  · les rangs manquent — dans l'ordre, « 514 a » —, ou le libellé, si le\n" +
          "    système est une cote sans ordre textuel\n") +
      "Sans cela, la citation entrerait sans adresse et sans clé de tri, et rien ne " +
      "le dirait.");
  return {
    // `||` et non `??` : une chaîne vide n'est pas `undefined`, et `--page ""` posait un
    // locator vide avec son type absent — que la base refusait sur un CHECK, en erreur
    // SQL brute pour une option qu'on avait laissée vide.
    ...(arg("page") || undefined ? { locator: arg("page")!, typeLocator: "page" as const } : {}),
    ...(systeme && (debut.length || libelle)
      ? { adresse: {
          systeme,
          // Le libellé se déduit quand on ne le donne pas : une adresse sans écriture est
          // une adresse qu'aucun rendu ne sait montrer.
          libelle: libelle
            ?? (fin.length ? `${debut.join(" ")}–${fin.join(" ")}` : debut.join(" ")),
          debut,
          ...(fin.length ? { fin } : {}),
        } }
      : {}),
  };
}

