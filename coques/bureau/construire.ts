// IHM-3 — assembler l'appli de bureau : `npm run appli`.
//
//   npm run appli                                  # pour cette machine
//   npm run appli -- --systeme darwin --puce x64   # pour une autre
//
// Le noyau et la coque partent TELS QUELS, sans compilation : le Node d'Electron retire
// les types comme le nôtre. Ne voyagent que ce que l'appli charge, `citeproc`, et les
// licences.
//
// ─── Pas de signature Apple, mais une signature quand même ───────────────────
//
// Hugo a tranché le 25 décembre : 99 $ par an ne se justifient pas pour un projet
// personnel. L'appli porte donc une signature « ad hoc », qui n'atteste personne. Elle
// n'est pas facultative : l'assemblage renomme Electron et change son contenu, ce qui casse
// la signature d'origine, et macOS dit alors l'appli « endommagée », sans offrir « Ouvrir
// quand même ». `codesign` la pose sur un Mac ; ailleurs, `RCODESIGN` nomme l'outil libre
// `rcodesign`, et sans lui la commande refuse de rendre une appli Mac inouvrable.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";
import { lecteur, refuserLesInconnues } from "../../noyau/modele/entree.ts";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..", "..");

/** Ce qui part dans l'appli. Une liste de ce qui entre, et non de ce qui sort : un dossier
 *  neuf du dépôt ne doit pas voyager par oubli. */
export const EMBARQUE = [
  "noyau", "coques/web", "coques/bureau/principal.ts", "outils/ocr/atelier.ts",
  "outils/ocr/contrat.ts", "outils/ocr/invoquer.ts", "node_modules/citeproc", "LICENSE", "TIERS.md",
];

const lireJson = (chemin: string) => JSON.parse(readFileSync(chemin, "utf8")) as Record<string, string>;

/** Rassemble dans `vers` ce que l'appli embarque. */
export function rassembler(vers: string): void {
  for (const chemin of EMBARQUE) cpSync(join(RACINE, chemin), join(vers, chemin), { recursive: true });
  const { version, license } = lireJson(join(RACINE, "package.json"));
  writeFileSync(join(vers, "package.json"), JSON.stringify(
    { name: "ibid", productName: "Ibid", version, license, type: "module", main: "coques/bureau/principal.ts" }, null, 2));
}

function signer(appli: string): void {
  const outil = process.env.RCODESIGN;
  if (process.platform === "darwin")
    execFileSync("codesign", ["--force", "--deep", "--sign", "-", appli], { stdio: "inherit" });
  else if (outil) execFileSync(outil, ["sign", appli], { stdio: "inherit" });
  else throw new Error("une appli Mac se signe sur un Mac, ou avec `rcodesign` nommé par la variable RCODESIGN : " +
                       "sans signature, macOS la dirait endommagée.");
}

export async function construire(systeme: string, puce: string): Promise<string> {
  const sources = mkdtempSync(join(tmpdir(), "ibid-appli-"));
  try {
    rassembler(sources);
    const [dossier] = await packager({
      dir: sources, name: "Ibid", platform: systeme as "darwin", arch: puce as "arm64",
      electronVersion: lireJson(join(RACINE, "node_modules", "electron", "package.json")).version!,
      out: join(RACINE, "construit"), overwrite: true, asar: true, prune: false,
      icon: join(ICI, "icone.icns"), appBundleId: "io.github.hsbtqemy.ibid",
      appCategoryType: "public.app-category.education", quiet: true,
    });
    if (!dossier) throw new Error("rien n'a été assemblé");
    if (systeme === "darwin") {
      // Les licences d'Electron et de Chromium entrent DANS l'appli : c'est elle qu'on
      // glisse dans Applications, et le dossier autour se jette. Avant la signature.
      const appli = join(dossier, "Ibid.app");
      const licences = join(appli, "Contents", "Resources", "licences");
      mkdirSync(licences, { recursive: true });
      for (const f of ["LICENSE", "LICENSES.chromium.html"])
        if (existsSync(join(dossier, f))) renameSync(join(dossier, f), join(licences, f));
      signer(appli);
    }
    return dossier;
  } finally {
    rmSync(sources, { recursive: true, force: true });
  }
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  refuserLesInconnues(args, ["systeme", "puce"], "l'appli aurait été faite pour une autre machine.");
  const arg = lecteur(args);
  const dossier = await construire(arg("systeme") ?? process.platform, arg("puce") ?? process.arch);
  console.log(`L'appli est dans ${relative(process.cwd(), dossier)}`);
}
