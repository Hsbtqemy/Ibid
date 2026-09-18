// REN-1 — le moteur CSL, chargé et rien de plus.
//
// `citeproc-js` est l'implémentation de référence de CSL : celle qui passe la suite de
// tests du projet, et celle que Zotero embarque. Les raisons du choix et le prix de sa
// licence sont dans `TIERS.md` et dans les décisions de REN-1 ; ici on ne fait que le
// charger, en un seul endroit.
//
// Un seul endroit, parce que c'est là que se règlent deux frictions qu'on ne veut pas
// voir se répandre : le paquet est en CommonJS quand ce dépôt est en ESM, et il est
// lourd — près d'un méga-octet — donc il ne se charge qu'au moment où l'on rend
// vraiment quelque chose, jamais à l'import d'un module.

/** La mention que CPAL-1.0 impose d'afficher. Elle vit dans le code qui s'exécute, et
 *  non dans un commentaire : une attribution qui ne s'affiche jamais ne satisfait pas
 *  l'obligation qui la demande. `rendre --help` la porte, et toute coque devra faire
 *  de même. */
export const ATTRIBUTION =
  "Références produites par citeproc-js, © 2009-2019 Frank Bennett, licence CPAL-1.0.";

type Csl = { Engine: new (...a: never[]) => unknown; PROCESSOR_VERSION: string };

let charge: Promise<Csl> | null = null;

/** Le module, chargé une fois. Paresseux à dessein : une commande qui ne rend rien —
 *  `citer`, `trouver`, `importer` — ne doit pas payer un méga-octet d'analyse. */
export function moteurCsl(): Promise<Csl> {
  charge ??= import("citeproc").then((m) => (m as { default?: Csl }).default ?? (m as unknown as Csl));
  return charge;
}
