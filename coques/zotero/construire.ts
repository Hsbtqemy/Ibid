// IHM-2 — assembler le greffon : `npm run greffon`.
//
// Zotero charge un seul fichier JavaScript, sans `import`, dans une portée qui n'a pas
// Node. Le noyau, lui, est fait de modules TypeScript dont certains importent `node:fs`.
// Ce script fait le pont, en trois gestes, et chacun échoue BRUYAMMENT plutôt que de
// laisser partir un paquet qui tomberait chez l'utilisateur :
//
//   1. Il assemble la coque et le noyau en un fichier, avec esbuild.
//   2. Il retire les blocs « ligne de commande » des modules du noyau. Chaque commande
//      s'y lance par `if (process.argv[1] && … === …(process.argv[1])) {` ; dans Zotero ce
//      bloc ne s'exécuterait pas, mais il contient des `await` de haut niveau qu'un
//      script chargé par Zotero ne peut pas porter. Un bloc écrit autrement ne serait pas
//      retiré, et l'assemblage refuserait le `await` : on le saurait ici.
//   3. Il remplace chaque module `node:*` par un module vide qui LÈVE dès qu'on s'en sert.
//      Le greffon n'emprunte aucun chemin qui y mène ; si un jour il le fait, le message
//      nomme le module au lieu de dire « undefined is not a function ».
//
// Les migrations voyagent dans le paquet, sous forme de texte : il n'y a pas de dossier
// à lire à côté du greffon.
//
// esbuild est la seule dépendance ajoutée pour ça, et en développement seulement : rien
// de lui ne voyage dans le paquet. Voir `TIERS.md`.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build, type Plugin } from "esbuild";
import { lireMigrations } from "../../noyau/modele/migrer.ts";
import { zipper, type Entree } from "../../noyau/rendu/zip.ts";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..", "..");
const PAQUET = join(ICI, "paquet");

export const IDENTIFIANT = "ibid@hsbtqemy.github.io";
/** Où Zotero va chercher une version plus récente du greffon.
 *
 *  EXIGÉ : sans lui, Zotero refuse l'installation (« applications.zotero.update_url not
 *  provided », dans `Extension.sys.mjs`) et ne dit à l'utilisateur que « peut-être
 *  incompatible ». Les essais, qui chargent le greffon dans un faux Zotero, ne pouvaient
 *  pas le voir ; Zotero 9.0.4 l'a refusé sur la machine de l'auteur. Le fichier est dans
 *  le dépôt ; tant que celui-ci est privé, la vérification échoue sans bruit. */
export const MISES_A_JOUR =
  "https://raw.githubusercontent.com/Hsbtqemy/Ibid/dev/coques/zotero/mises-a-jour.json";
/** Les versions de Zotero où le greffon a été éprouvé, ou doit l'être.
 *
 *  Zotero sort une version majeure toutes les huit semaines environ depuis Zotero 8, et
 *  demande aux auteurs de greffons de les éprouver chacune. Le plafond n'est donc pas
 *  une étoile : le relever est un geste, après avoir rejoué la passe `greffon`. */
export const ZOTERO_MIN = "8.0";
export const ZOTERO_MAX = "11.*";

/** Le motif d'un bloc « ligne de commande » du noyau. Ancré en début de ligne : ces blocs
 *  sont tous au niveau du module. */
const BLOC_CLI = /^if \(process\.argv\[1\] && .*\) \{$/gm;

const sansLigneDeCommande: Plugin = {
  name: "sans-ligne-de-commande",
  setup(b) {
    b.onLoad({ filter: /[\\/]noyau[\\/].*\.ts$/ }, (args) => {
      const source = readFileSync(args.path, "utf8");
      // `if (false)` plutôt qu'une coupe : le bloc reste syntaxiquement entier, et
      // esbuild l'élimine comme du code mort, `await` compris.
      return { contents: source.replace(BLOC_CLI, "if (false) {"), loader: "ts" };
    });
  },
};

const sansNode: Plugin = {
  name: "sans-node",
  setup(b) {
    b.onResolve({ filter: /^node:/ }, (args) => ({ path: args.path, namespace: "absent" }));
    b.onLoad({ filter: /.*/, namespace: "absent" }, (args) => ({
      // CommonJS et non ESM : esbuild vérifie les noms importés d'un module ESM, et
      // refuserait `readFileSync` d'un module qui n'exporte rien. Un mandataire répond
      // à tous les noms.
      contents: `module.exports = new Proxy({}, { get: (_, nom) => {
        if (nom === "__esModule") return false;
        return () => { throw new Error(${JSON.stringify(args.path)} + "." + String(nom) +
          " n'existe pas dans Zotero : le greffon a pris un chemin réservé à la ligne de commande"); };
      } });`,
      loader: "js",
    }));
  },
};

/** Le script du greffon, assemblé. */
export async function assembler(): Promise<string> {
  const r = await build({
    entryPoints: [join(ICI, "greffon.ts")],
    bundle: true,
    format: "iife",
    globalName: "Ibid",
    platform: "neutral",
    // Le moteur de Zotero 8, qui est celui de Firefox 140 ESR.
    target: "firefox140",
    write: false,
    charset: "utf8",
    // La syntaxe seulement : les `if (false)` disparaissent, les noms restent lisibles
    // dans une trace d'erreur de Zotero.
    minifySyntax: true,
    legalComments: "inline",
    define: { IBID_MIGRATIONS: JSON.stringify(lireMigrations()) },
    plugins: [sansLigneDeCommande, sansNode],
    logLevel: "silent",
  });
  const sortie = r.outputFiles[0];
  if (!sortie) throw new Error("esbuild n'a rien produit");
  return `// Ibid — greffon Zotero. Assemblé par \`npm run greffon\` ; ne pas modifier à la main.\n` +
    `// AGPL-3.0-or-later. Source : le dépôt Ibid, dossiers noyau/ et coques/zotero/.\n${sortie.text}`;
}

export function manifeste(version: string): string {
  return JSON.stringify({
    manifest_version: 2,
    name: "Ibid",
    version,
    description: "Les citations de vos lectures, rangées et prêtes à citer.",
    author: "Ibid",
    icons: { "48": "icone.svg", "96": "icone.svg" },
    applications: {
      zotero: {
        id: IDENTIFIANT,
        strict_min_version: ZOTERO_MIN,
        strict_max_version: ZOTERO_MAX,
        update_url: MISES_A_JOUR,
      },
    },
  }, null, 2);
}

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((n) => {
    const p = join(dossier, n);
    return statSync(p).isDirectory() ? fichiers(p) : [p];
  });
}

/** Le paquet `.xpi` entier : un zip, comme un `.docx`, et écrit par le même code. */
export async function construire(): Promise<{ version: string; xpi: Uint8Array; js: string }> {
  const version = (JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8")) as { version: string }).version;
  const js = await assembler();
  const entrees: Entree[] = [
    { chemin: "manifest.json", contenu: manifeste(version) },
    { chemin: "ibid.js", contenu: js },
    { chemin: "LICENSE", contenu: readFileSync(join(RACINE, "LICENSE")) },
    ...fichiers(PAQUET).map((p) => ({
      // Un zip veut des barres obliques, même construit sous Windows.
      chemin: relative(PAQUET, p).split(sep).join("/"),
      contenu: readFileSync(p),
    })),
  ];
  return { version, xpi: zipper(entrees), js };
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { version, xpi } = await construire();
  const dossier = join(RACINE, "construit");
  mkdirSync(dossier, { recursive: true });
  const sortie = join(dossier, `ibid-${version}.xpi`);
  writeFileSync(sortie, xpi);
  console.log(`${relative(process.cwd(), sortie)}  (${Math.round(xpi.length / 1024)} Kio)`);
  console.log("À installer dans Zotero : Outils → Greffons → roue dentée → Installer depuis un fichier.");
}
