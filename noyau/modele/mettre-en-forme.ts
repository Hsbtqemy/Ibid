// MOD-1 — mettre en forme les mots d'une citation, en ligne de commande.
//
// À part de `mise-en-forme.ts`, que `saisie.ts` importe : une ligne de commande porte un
// `await` de haut niveau, et les deux ensemble feraient un cycle d'imports.

import { migrer } from "./migrer.ts";
import { designer, Ambigue } from "./designer.ts";
import { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } from "./entree.ts";
import { marquesDe, poserMarques, MarqueInvalide } from "./mise-en-forme.ts";
import { Refusable } from "../refus.ts";

const args = process.argv.slice(2);
const GESTES = { italique: "italic", gras: "bold", "je-souligne": "emphasis_added", surligne: "highlight" } as const;
refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "trouve", "version", "rang", "effacer", ...Object.keys(GESTES)],
  "la mise en forme aurait porté sur autre chose que ce qu'on visait.");
const arg = lecteur(args);
if ((!arg("trouve") && !arg("version")) || drapeau(args, "help")) {
  console.error(
    "usage : mettre-en-forme --trouve \"mots\" [--italique \"mots\"] [--gras \"mots\"]\n" +
    "                        [--je-souligne \"mots\"] [--surligne \"mots\"]\n\n" +
    "  Met en forme des mots d'une citation, sans toucher à son texte. Sans geste, dit ce\n" +
    "  qui est déjà posé.\n\n" +
    "  --italique, --gras   la mise en forme de l'auteur\n" +
    "  --je-souligne        un italique ajouté par vous : la référence le dira\n" +
    "  --surligne           un repère pour vous : il ne sort jamais d'Ibid\n" +
    "  --rang N             la Ne fois où ces mots paraissent, quand ils reviennent\n" +
    "  --effacer            retire toute la mise en forme avant de poser le reste\n" +
    "  --version ID         désigne la citation sans ambiguïté\n" +
    "  --base FICHIER       défaut : ibid.db");
  process.exit(2);
}
const db = baseOuSortir(baseDemandee(arg("base")));
migrer(db);
try {
  const designee = designer(db, { ...(arg("version") ? { version: arg("version")! } : {}),
                                 ...(arg("trouve") ? { trouve: arg("trouve")! } : {}) }, (m) => console.error(`${m}\n`));
  const version = designee.version;
  const texte = designee.texte;
  const marques = drapeau(args, "effacer") ? [] : marquesDe(db, version).posees;
  let gestes = drapeau(args, "effacer") ? 1 : 0;
  for (const [option, kind] of Object.entries(GESTES)) {
    const mots = arg(option);
    if (!mots) continue;
    const places: number[] = [];
    for (let i = texte.indexOf(mots); i >= 0; i = texte.indexOf(mots, i + mots.length)) places.push(i);
    const rang = arg("rang") ? Number(arg("rang")) : places.length === 1 ? 1 : NaN;
    const place = places[rang - 1];
    if (place === undefined)
      throw new MarqueInvalide(places.length
        ? `« ${mots} » paraît ${places.length} fois : préciser --rang, de 1 à ${places.length}`
        : `« ${mots} » n'est pas dans cette citation`);
    const debut = [...texte.slice(0, place)].length;
    marques.push({ kind, debut, fin: debut + [...mots].length });
    gestes++;
  }
  if (gestes) poserMarques(db, version, marques);
  const { posees, perdues } = marquesDe(db, version);
  const nom = (k: string) => Object.entries(GESTES).find(([, v]) => v === k)?.[0] ?? k;
  for (const m of posees) console.log(`${nom(m.kind).padEnd(12)} ${[...texte].slice(m.debut, m.fin).join("")}`);
  for (const m of perdues) console.log(`${nom(m.kind).padEnd(12)} ${m.mots}   — le texte a changé : à refaire`);
  if (!posees.length && !perdues.length) console.log("aucune mise en forme");
} catch (e) {
  if (!(e instanceof Refusable)) throw e;
  console.error(e.message);
  if (e instanceof Ambigue) for (const c of e.candidates) console.error(`  ${c.version}  ${c.texte.slice(0, 70)}`);
  process.exit(1);
}
