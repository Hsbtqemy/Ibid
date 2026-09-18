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

import { readFileSync } from "node:fs";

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
