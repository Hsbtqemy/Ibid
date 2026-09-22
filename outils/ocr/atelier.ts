// OCR-1 — où vit l'image le temps du geste, et qui la retire.
//
// L'ARBITRAGE : un dossier de travail que le noyau crée, dont il est SEUL propriétaire,
// et qu'il retire dans tous les cas. « Retirer l'image est une promesse, donc elle se
// tient partout » — le chemin heureux est facile, ce sont les autres qui comptent.
//
// ─── Ce que l'atelier possède, et ce qu'il ne possède pas ────────────────────
//
// La distinction commande tout le reste, et elle a failli être manquée. « L'image est
// retirée une fois la citation enregistrée » ne peut pas vouloir dire la même chose dans
// les deux cas d'usage :
//
//   · sur un téléphone, la photo est prise POUR le geste : elle naît dans l'atelier et
//     meurt avec lui, ce qui est exactement la décision du cadrage ;
//   · sur un poste, on désigne un fichier qu'on avait déjà. Le supprimer serait détruire
//     le bien de quelqu'un pour honorer une promesse qui ne le concernait pas.
//
// D'où deux gestes et non un : `deposer` crée, donc retire ; `emprunter` désigne, donc ne
// touche à rien. La promesse porte sur ce que l'atelier a créé, et elle est alors
// entière — y compris quand l'océrisation échoue, quand on renonce, et quand le processus
// meurt.
//
// ─── Le processus qui meurt ──────────────────────────────────────────────────
//
// `fermer()` couvre le retour normal et l'exception. Restent le `kill -9` et la panne de
// courant, qui ne laissent exécuter aucune ligne : d'où le BALAYAGE, fait à l'ouverture
// de chaque atelier, qui retire ceux d'avant.
//
// Par l'ÂGE et non par le pid du dossier, et c'est la leçon du verrou de la coque, payée
// en septembre : un pid n'est pas un signal de vie fiable — après un redémarrage, le
// système redistribue les numéros, et un dossier abandonné se serait fait passer pour
// vivant à cause d'un processus qui n'a rien à voir. L'âge ne ment pas. Un atelier vit le
// temps d'un geste, quelques minutes au plus ; six heures est large, et un atelier vivant
// n'est jamais si vieux.

import {
  mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, statSync, copyFileSync,
  existsSync,
} from "node:fs";
import { join, resolve, basename } from "node:path";
import { tmpdir } from "node:os";
import { Refusable } from "../../noyau/refus.ts";

const PREFIXE = "ibid-ocr-";
// Le projet s'appelait Sitacion. Un atelier abandonné sous l'ancien préfixe ne serait
// jamais ramassé si le balayage ne connaissait que le nouveau : une promesse de ménage
// qui s'arrête au changement de nom n'en est pas une.
const PREFIXES = [PREFIXE, "sitacion-ocr-"];
/** Au-delà, un atelier est forcément abandonné. */
export const PEREMPTION_MS = 6 * 60 * 60 * 1000;

export class AtelierFerme extends Refusable {}
/** Une image qu'on ne peut pas lire — un chemin mal tapé, une carte débranchée. */
export class ImageIllisible extends Refusable {}
export class NomHorsAtelier extends Refusable {}
export class NomDejaPris extends Refusable {}

export type Atelier = {
  /** Le dossier, absolu. */
  chemin: string;
  /** Écrit une image DANS l'atelier : il la possède, donc il la retirera. */
  deposer(nom: string, contenu: Uint8Array): string;
  /** Recopie un fichier existant dans l'atelier, sans toucher à l'original. C'est le
   *  chemin du poste : on travaille sur la copie, on retire la copie.
   *
   *  Le nom de la copie est RENDU UNIQUE, et ce n'est pas une coquetterie : deux pages
   *  prises dans deux dossiers différents s'appellent très souvent pareil — `page.png` —
   *  et la première version les écrasait l'une l'autre. Les deux entrées du travail
   *  pointaient alors le même fichier, et une page recevait le texte de l'autre. Une
   *  citation attribuée à la mauvaise page, par la porte que le recollement par
   *  identifiant était censé fermer. */
  copier(chemin: string): string;
  /** Désigne un fichier qui n'appartient pas à l'atelier. Rendu tel quel, jamais retiré. */
  emprunter(chemin: string): string;
  /** Un chemin de travail dans l'atelier, pour un fichier que le noyau va écrire. */
  fichier(nom: string): string;
  /** Retire tout ce que l'atelier possède. Rejouable : fermer deux fois n'est pas une
   *  erreur, c'est ce qui rend le `finally` sûr. */
  fermer(): void;
};

/** Retire les ateliers abandonnés par un processus qui n'a pas pu faire son ménage.
 *
 *  Rend le nombre retiré. Ne lève jamais : un balayage qui échouerait — un dossier d'un
 *  autre utilisateur, un montage en lecture seule — ne doit pas empêcher d'océriser. */
export function balayer(racine = tmpdir(), maintenant = Date.now()): number {
  let retires = 0;
  let entrees: string[];
  try { entrees = readdirSync(racine); } catch { return 0; }
  for (const nom of entrees) {
    if (!PREFIXES.some((p) => nom.startsWith(p))) continue;
    const chemin = join(racine, nom);
    try {
      if (maintenant - statSync(chemin).mtimeMs < PEREMPTION_MS) continue;
      rmSync(chemin, { recursive: true, force: true });
      retires++;
    } catch { /* pas le nôtre, ou déjà parti : ce n'est pas notre affaire */ }
  }
  return retires;
}

export function ouvrirAtelier(racine = tmpdir()): Atelier {
  balayer(racine);
  mkdirSync(racine, { recursive: true });
  const chemin = mkdtempSync(join(racine, PREFIXE));
  let ouvert = true;

  const vivant = () => {
    if (!ouvert) throw new AtelierFerme(`l'atelier ${chemin} est fermé : ses fichiers n'existent plus`);
  };
  // Le nom est repris tel quel dans un chemin : on n'y laisse passer ni séparateur ni
  // remontée. Un fichier écrit hors de l'atelier ne serait pas retiré par le ménage, et
  // la promesse tomberait sans bruit.
  //
  // REFUSÉ, et non nettoyé : `basename("../dehors.png")` rend « dehors.png », donc un
  // nettoyage silencieux écrirait un fichier que l'appelant n'a pas demandé, sous un nom
  // qu'il ne connaît pas. La première version faisait ça, et c'est l'essai qui l'a dit.
  // Un appelant qui passe un chemin se trompe ; le lui dire vaut mieux que le corriger.
  const sain = (nom: string) => {
    if (!nom || nom !== basename(nom) || nom === "." || nom === "..")
      throw new NomHorsAtelier(
        `« ${nom} » n'est pas un nom de fichier : un atelier ne prend qu'un nom simple,
` +
        "sans séparateur ni remontée. Ce qui s'écrirait ailleurs ne serait pas retiré.");
    return join(chemin, nom);
  };

  // Ce que l'atelier a déjà écrit. Deux fichiers ne partagent pas un nom : celui qu'on
  // nomme est refusé s'il est pris, celui qu'on dérive d'un chemin est numéroté.
  const pris = new Set<string>();
  let rang = 0;

  return {
    chemin,
    fichier(nom) { vivant(); return sain(nom); },
    deposer(nom, contenu) {
      vivant();
      const cible = sain(nom);
      if (pris.has(nom))
        throw new NomDejaPris(
          `« ${nom} » est déjà dans cet atelier. Deux pages ne peuvent pas porter le même\n` +
          "nom : la seconde effacerait la première, et une page recevrait le texte de l'autre.");
      pris.add(nom);
      writeFileSync(cible, contenu);
      return cible;
    },
    copier(source) {
      vivant();
      // L'IMAGE AVANT DE LA COPIER. `copyFileSync` sur un chemin qui n'existe pas jette
      // l'ENOENT de `node:fs`, avec sa pile et le chemin de l'atelier temporaire dedans.
      // Mesuré : `oceriser --image /photo.jpg` sur un nom mal tapé rendait neuf lignes de
      // pile à quelqu'un qui vient de photographier une page en salle de lecture.
      //
      // Le refus nomme le fichier, parce que c'est ce qu'il faut corriger, et qu'un lot
      // en porte plusieurs.
      if (!existsSync(resolve(source)))
        throw new ImageIllisible(`aucune image à cet endroit : ${source}`);
      // Le rang d'abord, le nom d'origine ensuite : unique par construction, et lisible
      // dans le travail comme dans un message d'erreur.
      const nom = `${String(++rang).padStart(3, "0")}-${basename(source)}`;
      const cible = sain(nom);
      pris.add(nom);
      copyFileSync(resolve(source), cible);
      return cible;
    },
    emprunter(source) { vivant(); return resolve(source); },
    fermer() {
      if (!ouvert) return;
      ouvert = false;
      rmSync(chemin, { recursive: true, force: true });
    },
  };
}

/** Ouvre un atelier, fait le geste, et le referme — quoi qu'il arrive.
 *
 *  La forme compte : un appelant qui ouvrirait et fermerait à la main oublierait le
 *  `finally` une fois sur trois, et l'oubli ne se verrait pas — il laisserait seulement
 *  une image de plus sur le disque, ce qui est précisément ce qu'on a promis de ne pas
 *  faire. */
export function dansUnAtelier<T>(f: (a: Atelier) => T, racine = tmpdir()): T {
  const a = ouvrirAtelier(racine);
  try { return f(a); } finally { a.fermer(); }
}
