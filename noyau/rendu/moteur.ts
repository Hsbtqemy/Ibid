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

export type Csl = { Engine: new (...a: never[]) => unknown; PROCESSOR_VERSION: string };

let charge: Promise<Csl> | null = null;

/** Le module, chargé une fois. Paresseux à dessein : une commande qui ne rend rien —
 *  `citer`, `trouver`, `importer` — ne doit pas payer un méga-octet d'analyse. */
export function moteurCsl(): Promise<Csl> {
  charge ??= import("citeproc").then((m) => (m as { default?: Csl }).default ?? (m as unknown as Csl));
  return charge;
}

/** La surface du moteur qu'on emploie, décrite UNE fois.
 *
 *  Elle vivait en trois exemplaires — un par endroit qui construit un moteur — et ils
 *  avaient divergé sur le point qui compte : `makeBibliography` rend `false` quand le
 *  style n'a pas de `<bibliography>`, ce que deux des trois ignoraient. Le typecheck
 *  validait donc `makeBibliography()[1].join(…)` sur un booléen, et toute commande
 *  `rendre --style` employant un style à notes sans bibliographie mourait sur une pile
 *  d'appels.
 *
 *  Une déclaration écrite à la main n'est pas vérifiée par le compilateur : elle est
 *  CRUE. La recopier, c'est multiplier les endroits où elle peut mentir. */
export type Moteur = {
  updateItems: (ids: readonly string[]) => void;
  setOutputFormat: (format: string) => void;
  makeCitationCluster: (grappe: readonly unknown[]) => string;
  /** `false` quand le style ne prévoit pas de bibliographie. */
  makeBibliography: () => [unknown, string[]] | false;
  processCitationCluster: (
    grappe: unknown, avant: readonly unknown[], apres: readonly unknown[],
  ) => [unknown, Array<[number, string, string]>];
};

/** Un moteur, ou `StyleIllisible` — parce qu'un style cassé est une donnée de
 *  l'utilisateur, pas une panne de l'outil. */
export function monterLeMoteur(CSL: Csl, sys: unknown, styleXml: string): Moteur {
  try {
    return new (CSL.Engine as unknown as new (s: unknown, x: string) => Moteur)(sys, styleXml);
  } catch (e) {
    throw new StyleIllisible(`style CSL illisible — ${(e as Error).message}`);
  }
}

/** Levée quand le style ne s'analyse pas. Définie ici, avec le moteur qui la lève :
 *  elle vivait dans `reference.ts`, que `document.ts` importait pour elle seule. */
import { Refusable } from "../refus.ts";

export class StyleIllisible extends Refusable {}
