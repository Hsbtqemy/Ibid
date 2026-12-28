// IHM-3 — assembler l'appli de bureau : `npm run appli`.
//
//   npm run appli                                  # pour cette machine
//   npm run appli -- --installeur                  # et le fichier qu'on donne à installer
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
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { packager } from "@electron/packager";
import { drapeau, lecteur, refuserLesInconnues } from "../../noyau/modele/entree.ts";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..", "..");

/** Ce qui part dans l'appli. Une liste de ce qui entre, et non de ce qui sort : un dossier
 *  neuf du dépôt ne doit pas voyager par oubli. */
export const EMBARQUE = [
  "noyau", "coques/web", "coques/bureau/principal.ts", "coques/bureau/mise-a-jour.ts", "outils/ocr/atelier.ts",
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
      icon: join(ICI, systeme === "win32" ? "icone.ico" : "icone.icns"), appBundleId: "io.github.hsbtqemy.ibid",
      appCategoryType: "public.app-category.education", quiet: true,
    });
    if (!dossier) throw new Error("rien n'a été assemblé");
    // Né d'un dossier temporaire, il n'est lisible que de nous : un `.deb` installerait
    // `/opt/Ibid` fermé à tous sauf à l'administrateur.
    chmodSync(dossier, 0o755);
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

/** Le fichier qu'on télécharge et qu'on ouvre : un disque à glisser dans Applications sur
 *  Mac, un installeur sous Windows, un paquet `.deb` sous Linux. Se fabrique sur le système
 *  visé. L'appli assemblée n'y change pas : electron-builder ne fait que l'emballer, sans
 *  signer, ce que `signer` a déjà réglé pour le Mac. */
export async function installeur(dossier: string, systeme: string, puce: string): Promise<string[]> {
  const { version } = lireJson(join(RACINE, "package.json"));
  const vers = join(RACINE, "construit");
  if (systeme === "darwin") {
    const pile = mkdtempSync(join(tmpdir(), "ibid-disque-"));
    try {
      // `ditto` garde les liens et les droits dont la signature dépend.
      execFileSync("ditto", [join(dossier, "Ibid.app"), join(pile, "Ibid.app")]);
      symlinkSync("/Applications", join(pile, "Applications"));
      const disque = join(vers, `Ibid-${version}-mac-${puce}.dmg`);
      execFileSync("hdiutil", ["create", "-volname", "Ibid", "-srcfolder", pile, "-ov", "-format", "UDZO", disque], { stdio: "inherit" });
      return [disque];
    } finally { rmSync(pile, { recursive: true, force: true }); }
  }
  const { build, Platform, Arch } = await import("electron-builder");
  const windows = systeme === "win32";
  return await build({
    targets: (windows ? Platform.WINDOWS : Platform.LINUX).createTarget(windows ? "nsis" : "deb", puce === "arm64" ? Arch.arm64 : Arch.x64),
    prepackaged: dossier,
    publish: "never",
    config: {
      appId: "io.github.hsbtqemy.ibid", productName: "Ibid", directories: { output: vers },
      extraMetadata: { name: "ibid", version, description: "Une base de citations pour les humanités",
                       author: "Ibid", homepage: "https://github.com/Hsbtqemy/Ibid" },
      win: { icon: join(ICI, "icone.ico"), signAndEditExecutable: false },
      // Pour soi seul, sans droits d'administrateur ; désinstaller laisse les citations.
      nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false,
              artifactName: "Ibid-${version}-windows-${arch}.${ext}", language: "1036" },
      linux: { icon: join(ICI, "icone.png"), category: "Education", executableName: "Ibid",
               maintainer: "Ibid <ibid@users.noreply.github.com>", synopsis: "Une base de citations pour les humanités" },
      deb: { artifactName: "Ibid-${version}-linux-${arch}.${ext}" },
    },
  });
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  refuserLesInconnues(args, ["systeme", "puce", "installeur"], "l'appli aurait été faite pour une autre machine.");
  const arg = lecteur(args);
  const systeme = arg("systeme") ?? process.platform, puce = arg("puce") ?? process.arch;
  const dossier = await construire(systeme, puce);
  console.log(`L'appli est dans ${relative(process.cwd(), dossier)}`);
  if (drapeau(args, "installeur"))
    for (const f of await installeur(dossier, systeme, puce)) console.log(`À installer : ${relative(process.cwd(), f)}`);
}
