// REN-1 — sortir une citation, en ligne de commande.
//
// Le geste unitaire du produit : insérer une citation dans le chapitre qu'on écrit.
// Le `## Contexte` de REN-1 le dit — il ne passe pas par un fichier, il passe par le
// presse-papier, et c'est l'essentiel de l'usage réel.
//
// Ce que ce module ne fait PAS, et qui n'est pas un oubli : appliquer un profil
// typographique. Les trois options d'espace avant les signes doubles, leur défaut et
// la forme des profils sont des arbitrages ouverts de REN-1. Le texte sort donc tel
// qu'il est entré — ce que l'invariant 1 exige de toute façon —, et la typographie
// viendra quand elle sera tranchée.

import { ouvrir, migrer } from "../modele/migrer.ts";
import { retrouver, type Trouvee } from "../modele/saisie.ts";
// Importée, pas recopiée : la mention que CPAL impose doit avoir un seul original.
import { ATTRIBUTION } from "./moteur.ts";

/** Comment s'annonce un locator, selon ce qu'il EST.
 *
 *  Écrire « p. » devant n'importe quoi faisait sortir une position EPUB en fausse page —
 *  une référence qu'aucun lecteur ne pourrait suivre, et qui ne se distingue pas d'une
 *  vraie à la lecture. Un type inconnu ou absent se rend nu : mieux vaut un locator sans
 *  étiquette qu'une étiquette qui ment. */
export function annoncerLocator(locator: string, type: string | null): string {
  switch (type) {
    case "page": return `p. ${locator}`;
    // « emplacement » est le mot que Kindle emploie en français, abrégé comme il l'est
    // dans l'usage savant.
    case "kindle_location": return `empl. ${locator}`;
    // Un CFI est une adresse de machine, illisible et non abrégeable : on le donne tel
    // quel, en disant seulement de quoi il s'agit.
    case "epub_cfi": return `EPUB ${locator}`;
    default: return locator;
  }
}

/** La référence, dans l'ordre où on la lit : la source, puis le lieu dans le texte,
 *  puis la page — qui appartient à la version et non au passage. */
export function reference(t: Trouvee): string {
  return [t.source, t.adresse, t.locator && annoncerLocator(t.locator, t.typeLocator)]
    .filter(Boolean).join(", ");
}

export function enTexte(t: Trouvee): string {
  const ref = reference(t);
  return ref ? `« ${t.texte} » (${ref})` : `« ${t.texte} »`;
}

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** La même chose en HTML : c'est la représentation que Word, LibreOffice et Google
 *  Docs consomment tous en préservant la mise en forme. */
export function enHtml(t: Trouvee): string {
  const ref = reference(t);
  return `<p lang="${echapper(t.langue)}">&#171;&#160;${echapper(t.texte)}&#160;&#187;` +
         (ref ? ` <span class="reference">(${echapper(ref)})</span>` : "") + "</p>";
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  let base = "sitacion.db";
  const mots: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--base") { base = args[++i] ?? base; continue; }
    if (args[i].startsWith("--")) continue;
    mots.push(args[i]);
  }
  const requete = mots.join(" ");

  if (!requete) {
    console.error(
      "usage : rendre MOTS [--html] [--brut] [--base FICHIER]\n\n" +
      "  Sort la citation prête à coller. Sous Windows, la mettre au presse-papier :\n" +
      "    npm run rendre -- mimesis | clip\n\n" +
      "  --html   la forme que Word et LibreOffice consomment en gardant la mise en forme\n" +
      "  --brut   le texte seul, sans guillemets ni référence\n\n" +
      "  Aucune règle typographique n'est appliquée : le profil est un arbitrage\n" +
      "  ouvert de REN-1, et le texte source ne se modifie jamais.\n\n" +
      `  ${ATTRIBUTION}`);
    process.exit(2);
  }

  const db = ouvrir(base);
  migrer(db);
  const trouvees = retrouver(db, requete);

  if (trouvees.length === 0) {
    console.error(`Rien pour « ${requete} » dans ${base}.`);
    process.exit(1);
  }
  // Plusieurs résultats : on les sort tous plutôt que d'en choisir un à la place de
  // qui écrit. Affiner la requête est son geste, pas le nôtre.
  const forme = args.includes("--html") ? enHtml : args.includes("--brut") ? ((t: Trouvee) => t.texte) : enTexte;
  console.log(trouvees.map(forme).join("\n\n"));
  db.close();
}
