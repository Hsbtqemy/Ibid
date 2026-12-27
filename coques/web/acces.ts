// IMP-1 — « Accès complet au disque » : qui autoriser, et comment y mener.
//
// macOS donne l'accès à l'appli RESPONSABLE du processus : Ibid quand il est installé, et
// sinon le terminal d'où `npm run coque` est parti — jamais Node, que personne ne connaît.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Refusable } from "../../noyau/refus.ts";

/** Les terminaux courants, par la variable qu'ils posent, sous le nom que la liste de
 *  macOS affiche. Un inconnu reste sans nom : mieux vaut ne pas nommer que nommer faux. */
const TERMINAUX: Record<string, string> = {
  Apple_Terminal: "Terminal",
  "iTerm.app": "iTerm",
  vscode: "Visual Studio Code",
  WarpTerminal: "Warp",
  ghostty: "Ghostty",
};

export const quiLit = (appli: boolean, env: NodeJS.ProcessEnv = process.env): string | null =>
  appli ? "Ibid" : TERMINAUX[env.TERM_PROGRAM ?? ""] ?? null;

// Jusqu'à macOS 27.2, cette adresse ouvre la liste elle-même ; depuis 27.3, seulement
// « Confidentialité et sécurité » (developer.apple.com/forums/thread/858112). L'écran donne
// donc toujours le chemin entier.
const REGLAGE = "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles";

export async function ouvrirLeReglage(): Promise<void> {
  if (process.platform !== "darwin") throw new Refusable("ce réglage n'existe que sur un Mac.");
  try {
    await promisify(execFile)("/usr/bin/open", [REGLAGE]);
  } catch {
    throw new Refusable("Les réglages ne s'ouvrent pas d'ici. Le chemin : Réglages Système › " +
      "Confidentialité et sécurité › Accès complet au disque.");
  }
}
