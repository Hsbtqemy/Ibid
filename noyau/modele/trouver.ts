// MOD-1 — retrouver ce qu'on a saisi, en ligne de commande.
//
// La contrepartie de la saisie : une citation qu'on ne peut pas ressortir n'a pas
// été enregistrée, du point de vue de qui l'a écrite.

import { ouvrir } from "./migrer.ts";
import { retrouver } from "./saisie.ts";

const args = process.argv.slice(2);
const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };
const requete = args.filter((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--base").join(" ");

if (!requete) {
  console.error("usage : trouver <mots> [--base <fichier>]\n\n" +
                "  La requête passe par la même règle de pliage que le texte : accents,\n" +
                "  esprits, sigma final et points-voyelles sont indifférents.");
  process.exit(2);
}

const db = ouvrir(arg("base") ?? "sitacion.db");
const trouvees = retrouver(db, requete);
if (trouvees.length === 0) console.log("rien");
for (const t of trouvees) {
  const situation = [t.adresse, t.locator].filter(Boolean).join(", ");
  console.log(`\n${t.texte}`);
  console.log(`  — ${t.source ?? "source non identifiée"}${situation ? ` · ${situation}` : ""} [${t.langue}]`);
}
db.close();
