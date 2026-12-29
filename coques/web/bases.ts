// IHM-1 — les bases récentes, et le changement de base depuis le bandeau.
//
// Tranché le 15 décembre (`docs/2026-12-14-ecrans.md`, §3.1) : le service change de base
// SUR PLACE. Même adresse, même jeton ; il prend le verrou de la nouvelle base, l'ouvre, la
// migre, et seulement alors ferme l'ancienne et rend son verrou. Un seul écrivain à la
// fois, comme avant, et aucun processus de plus.
//
// La liste des bases récentes n'appartient à AUCUNE base : elle dit lesquelles on ouvre,
// elle ne peut donc vivre dans aucune d'elles. C'est un petit fichier de réglages de
// l'utilisateur, hors du dépôt et hors des bases, qui ne contient que des chemins.
//
// Un navigateur ne donne pas le chemin d'un fichier qu'on choisit — c'est une protection,
// pas un oubli. Dans un navigateur, « Ouvrir une base… » prend donc un chemin écrit ou
// collé ; l'appli de bureau, elle, ouvre la fenêtre du système (`Contexte.bureau`).

import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { Refusable } from "../../noyau/refus.ts";

export type BaseRecente = {
  /** Absolu : c'est ce qui permet d'ouvrir une base ailleurs que dans le dossier courant. */
  chemin: string;
  /** Le nom qu'on lit dans le bandeau : celui du fichier, sans son extension. */
  nom: string;
  /** La dernière ouverture, en ISO. */
  ouverteLe: string;
};

/** Combien de bases la liste garde. Au-delà, ce n'est plus une liste qu'on lit d'un coup
 *  d'œil, et la plus ancienne est celle qu'on n'ouvre plus. */
export const RECENTES_MAX = 10;

export class CheminRefuse extends Refusable {}

/** Le nom d'une base, tiré de son fichier : « these.ibid.db » se lit « these ». */
export function nomDeBase(chemin: string): string {
  const fichier = basename(chemin);
  for (const ext of [".ibid.db", ".db", ".sqlite"])
    if (fichier.toLowerCase().endsWith(ext) && fichier.length > ext.length)
      return fichier.slice(0, -ext.length);
  return fichier;
}

/** Le fichier des réglages, là où chaque système les attend. */
export function registreParDefaut(): string {
  const xdg = process.env.XDG_CONFIG_HOME;
  const racine = process.platform === "win32"
    ? (process.env.APPDATA || join(homedir(), "AppData", "Roaming"))
    : (xdg && isAbsolute(xdg) ? xdg : join(homedir(), ".config"));
  return join(racine, "ibid", "bases-recentes.json");
}

/** Un registre : un fichier, ou rien. Sans fichier — les essais, une base en mémoire —
 *  la liste vit le temps du service et ne s'écrit nulle part. */
export function registre(fichier: string | null) {
  let enMemoire: BaseRecente[] = [];

  const lire = (): BaseRecente[] => {
    if (!fichier) return enMemoire;
    try {
      const brut: unknown = JSON.parse(readFileSync(fichier, "utf8"));
      if (!Array.isArray(brut)) return [];
      return brut.filter((x): x is BaseRecente =>
        !!x && typeof x === "object" && typeof (x as BaseRecente).chemin === "string"
        && typeof (x as BaseRecente).ouverteLe === "string")
        .map((x) => ({ chemin: x.chemin, nom: nomDeBase(x.chemin), ouverteLe: x.ouverteLe }));
    } catch {
      // Absent ou illisible : une liste vide. Ce fichier n'est qu'une commodité, et une
      // commodité cassée ne doit empêcher personne d'ouvrir sa base.
      return [];
    }
  };

  const ecrire = (liste: BaseRecente[]) => {
    if (!fichier) { enMemoire = liste; return; }
    try {
      mkdirSync(dirname(fichier), { recursive: true });
      // Écrit à côté puis renommé : une coupure au milieu laisse l'ancienne liste, pas
      // une liste à moitié écrite.
      const provisoire = `${fichier}.${process.pid}.tmp`;
      writeFileSync(provisoire, JSON.stringify(liste, null, 1));
      renameSync(provisoire, fichier);
    } catch (e) {
      // Même raison : un dossier de réglages en lecture seule ne doit pas faire échouer
      // l'ouverture d'une base. On le dit sur la console du service, et on continue.
      console.error(`la liste des bases récentes ne s'écrit pas : ${(e as Error).message}`);
    }
  };

  return {
    /** Les bases récentes, la plus récente d'abord, chacune avec son existence. */
    lister(): Array<BaseRecente & { existe: boolean }> {
      return lire().map((b) => ({ ...b, existe: existsSync(b.chemin) }));
    },
    /** Inscrit une base en tête, sans doublon, et borne la liste. */
    noter(chemin: string, quand = new Date()): void {
      if (chemin === ":memory:" || chemin === "") return;
      const absolu = resolve(chemin);
      const reste = lire().filter((b) => b.chemin !== absolu);
      ecrire([{ chemin: absolu, nom: nomDeBase(absolu), ouverteLe: quand.toISOString() }, ...reste]
        .slice(0, RECENTES_MAX));
    },
    /** Retire une base de la liste — sans toucher au fichier, qui n'est pas à nous. */
    oublier(chemin: string): void {
      const absolu = resolve(chemin);
      ecrire(lire().filter((b) => b.chemin !== absolu));
    },
  };
}

export type Registre = ReturnType<typeof registre>;

const NOM_MAX = 100;

/** Le fichier d'une base dont on ne donne que le NOM : `cheminDemande` le pose à côté de la
 *  base ouverte. Un nom n'est pas un chemin — « Cours 1/2 » chercherait un dossier
 *  « Cours 1 » — et ces signes sont ceux qu'un des trois systèmes refuse. */
export function fichierPourLeNom(tape: string): string {
  const ecrit = tape.trim();
  if (!ecrit) throw new CheminRefuse("Donner un nom à la base.");
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(ecrit))
    throw new CheminRefuse('Le nom d\'une base ne peut pas contenir / \\ : * ? " < > ou |.');
  // Après le contrôle : `nomDeBase` ne garderait que ce qui suit le dernier « / ».
  const nom = nomDeBase(ecrit);
  if (/^[.~]/.test(nom)) throw new CheminRefuse(`Le nom d'une base ne peut pas commencer par « ${nom[0]} ».`);
  if (nom.length > NOM_MAX) throw new CheminRefuse(`Ce nom est trop long : ${NOM_MAX} caractères au plus.`);
  return `${nom}.ibid.db`;
}

/** Le chemin qu'on ouvre, tel qu'on l'a tapé, relu et contrôlé AVANT tout geste.
 *
 *  `creer` : la base ne doit PAS exister — « nouvelle base » qui ouvrirait en silence une
 *  base déjà pleine serait la pire surprise. Un nom sans dossier se pose à côté de la base
 *  ouverte, et un nom sans extension reçoit `.ibid.db`.
 *
 *  Sans `creer` : la base DOIT exister. Ouvrir un chemin mal tapé ne doit pas créer une
 *  base vide qu'on prendrait pour la sienne, vidée — c'est la panne que le noyau refuse
 *  déjà au terminal, et elle est plus facile encore à commettre dans un champ. */
export function cheminDemande(tape: string, o: { creer: boolean; aCoteDe: string }): string {
  const propre = tape.trim().replace(/^["']|["']$/g, "");
  if (!propre) throw new CheminRefuse("aucun chemin n'est donné.");
  const deplie = propre === "~" || propre.startsWith("~/") ? join(homedir(), propre.slice(1)) : propre;
  const pres = o.aCoteDe && o.aCoteDe !== ":memory:" ? dirname(resolve(o.aCoteDe)) : process.cwd();
  let chemin = isAbsolute(deplie) ? deplie : resolve(pres, deplie);
  if (o.creer) {
    if (!extname(chemin)) chemin += ".ibid.db";
    if (existsSync(chemin))
      throw new CheminRefuse(
        `Une base « ${nomDeBase(chemin)} » existe déjà dans ${dirname(chemin)}.\n` +
        "Choisir un autre nom, ou l'ouvrir par « Ouvrir une base… ».");
    if (!existsSync(dirname(chemin)))
      throw new CheminRefuse(`le dossier ${dirname(chemin)} n'existe pas.`);
    return chemin;
  }
  if (!existsSync(chemin))
    throw new CheminRefuse(
      `aucune base à ${chemin}.\n` +
      "Vérifier le chemin : l'ouvrir ne crée rien, pour qu'une faute de frappe ne donne " +
      "pas une base vide qu'on prendrait pour la sienne. Pour en créer une : « Nouvelle base ».");
  return chemin;
}
