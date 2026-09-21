// MOD-1 — retrouver ce qu'on a saisi, en ligne de commande.
//
// La contrepartie de la saisie : une citation qu'on ne peut pas ressortir n'a pas
// été enregistrée, du point de vue de qui l'a écrite.

import { plainteRequeteMuette } from "../typo/regles.ts";
import { migrer } from "./migrer.ts";
import { baseOuSortir, baseDemandee } from "./entree.ts";
import { retrouver } from "./saisie.ts";
import { avertirIndex } from "./indexer.ts";
import { annoncerLocator } from "../rendu/formes.ts";

const args = process.argv.slice(2);
let base: string | undefined;
const mots: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--base") { base = args[++i] ?? base; continue; }
  if (args[i]!.startsWith("--")) continue;
  mots.push(args[i]!);
}
const requete = mots.join(" ");

if (!requete) {
  console.error("usage : trouver <mots> [--base <fichier>]\n\n" +
                "  La requête passe par la même règle de pliage que le texte : accents,\n" +
                "  esprits, sigma final et points-voyelles sont indifférents.");
  process.exit(2);
}

const db = baseOuSortir(baseDemandee(base));
// Migrer ici aussi : sans ça, chercher avant d'avoir jamais rien saisi créait une
// base vide puis rendait une erreur SQL brute — un message qui n'apprend rien à qui
// vient d'ouvrir l'outil.
migrer(db);

// Avant tout résultat : une liste incomplète donnée pour entière est ce que
// l'invariant 7 interdit.
const alerte = avertirIndex(db);
if (alerte) console.error(`${alerte}\n`);

const total = db.prepare("SELECT count(*) AS n FROM text_version").get()!.n as number;
const trouvees = retrouver(db, requete);

if (total === 0) {
  console.log(`Aucune citation dans ${base}. En saisir une : npm run citer -- --help`);
} else if (trouvees.length === 0) {
  console.log(plainteRequeteMuette(requete)
    ?? `Rien pour « ${requete} » parmi ${total} citation(s).`);
} else {
  for (const t of trouvees) {
    // Par `annoncerLocator`, et non par le locator nu : une position EPUB ou un
    // emplacement Kindle sortaient ici sans dire ce qu'ils étaient, et une page sans son
    // « p. ». La règle vit dans le rendu, qui seul sait qu'un CFI ne s'abrège pas.
    const situation = [t.adresse, t.locator ? annoncerLocator(t.locator, t.typeLocator) : null]
      .filter(Boolean).join(", ");
    console.log(`\n${t.texte}`);
    // La marque se voit PARTOUT où le texte s'affiche. Sur la même ligne que la source,
    // parce qu'elle est de même nature : elle dit d'où vient ce qu'on lit.
    const marque = t.aVerifier ? ` · à vérifier${t.moteur ? ` (${t.moteur})` : ""}` : "";
    console.log(
      `  — ${t.source ?? "source non identifiée"}${situation ? ` · ${situation}` : ""}` +
      `${marque} [${t.langue}]`);
  }
  console.log(`\n${trouvees.length} sur ${total}.`);
}
db.close();
