// REN-1 — les localisations dont le moteur CSL a besoin.
//
// Un style CSL ne porte pas ses mots : il dit « mettre ici le terme "editor" », et
// c'est une localisation qui décide si ça s'écrit « éd. », « ed. » ou « Hrsg. ». Sans
// elle, une référence française sort en anglais — « in » pour « dans », « trans. by »
// pour « trad. par » —, ce qui est pire qu'une référence absente : elle a l'air juste.
//
// Elles sont VERSÉES ICI, et pas cherchées sur le disque. Mesuré sur une installation
// réelle : le dossier de données de Zotero n'en contient aucune, et rien ne répond dans
// le dossier d'installation — Zotero les empaquette dans une archive interne. Un chemin
// deviné changerait à la prochaine version ; ces fichiers-là changent une fois tous les
// cinq ans, et ils sont publics.
//
// `en-US` est là bien que personne ne la demande : `citeproc` s'en sert de repli, et
// s'arrête sans elle.
//
// Licence : CC-BY-SA 3.0. Elle voyage dans les fichiers eux-mêmes, qui portent leur
// `<rights>` — voir `TIERS.md`.

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { base, memeLangue } from "../typo/langue.ts";

const DOSSIER = join(dirname(fileURLToPath(import.meta.url)), "locales");

/** Le repli ultime. `citeproc` la réclame quoi qu'il arrive. */
export const REPLI = "en-US";

/** Les localisations versées, par étiquette. Lu du disque plutôt qu'écrit en dur :
 *  en ajouter une doit suffire à la rendre disponible. */
export function disponibles(dossier = DOSSIER): string[] {
  return readdirSync(dossier)
    .map((f) => /^locales-(.+)\.xml$/.exec(f)?.[1])
    .filter((x): x is string => Boolean(x))
    .sort();
}

const cache = new Map<string, string>();

/** Le XML d'une localisation, avec repli.
 *
 *  `citeproc` appelle cette fonction SYNCHRONEMENT, pendant qu'il rend : elle ne peut
 *  donc rien attendre. D'où la lecture de fichier directe, et le cache.
 *
 *  Le repli se fait en deux temps — `fr-CA` retombe sur `fr-FR` avant de retomber sur
 *  l'anglais. Servir de l'anglais à qui demande du français canadien serait perdre
 *  l'essentiel pour un détail. */
export function locale(etiquette: string, dossier = DOSSIER): string {
  const cle = `${dossier}::${etiquette}`;
  const deja = cache.get(cle);
  if (deja !== undefined) return deja;

  const offertes = disponibles(dossier);
  const primaire = base(etiquette);
  const choisie =
    offertes.find((o) => o.toLowerCase() === etiquette.toLowerCase()) ??
    (primaire ? offertes.find((o) => memeLangue(o, primaire)) : undefined) ??
    REPLI;

  const xml = readFileSync(join(dossier, `locales-${choisie}.xml`), "utf8");
  cache.set(cle, xml);
  return xml;
}
