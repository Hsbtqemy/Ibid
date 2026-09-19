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

import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { ouvrir, BaseIllisible } from "./migrer.ts";

export class EntreeIllisible extends Error {}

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
export function baseOuSortir(chemin: string): DatabaseSync {
  try {
    return ouvrir(chemin);
  } catch (e) {
    if (!(e instanceof BaseIllisible)) throw e;
    console.error((e as Error).message);
    process.exit(1);
  }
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
    `La renommer :  mv ${ANCIEN_DEFAUT} ${BASE_PAR_DEFAUT}\n` +
    `Ou la nommer :  --base ${ANCIEN_DEFAUT}`);
  process.exit(2);
}

/** Le même garde, pour une base nommée dans un dossier quelconque — celui qui écrit
 *  `--base ~/travail/ibid.db` mérite la même phrase que celui qui n'écrit rien. */
export function baseOuSortirNommee(donne: string | undefined): DatabaseSync {
  const chemin = baseDemandee(donne);
  if (donne && !existsSync(chemin)) {
    const ancien = join(dirname(resolve(chemin)), ANCIEN_DEFAUT);
    if (existsSync(ancien))
      console.error(
        `— ${chemin} n'existe pas encore, et ${ANCIEN_DEFAUT} est dans le même dossier.\n` +
        "  Le projet s'appelait Sitacion ; si c'est votre base, la renommer plutôt que\n" +
        "  d'en créer une vide.");
  }
  return baseOuSortir(chemin);
}
