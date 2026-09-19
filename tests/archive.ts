// Lire une archive ZIP avec un outil qui n'est PAS le nôtre.
//
// C'est le seul contrôle qui vaille pour un format : une archive que seul son auteur
// sait ouvrir n'est pas une archive. Le vérifier avec notre propre code ne prouverait
// que notre cohérence avec nous-mêmes.
//
// Deux lecteurs, parce qu'aucun n'est partout. `unzip` sur Linux et macOS ; sur
// Windows, .NET par PowerShell, qui est présent sur toute machine. Le choix se fait par
// la PLATEFORME et non en essayant les outils l'un après l'autre : le `tar` de GNU,
// présent sur Linux, refuse le ZIP — l'essayer à l'aveugle ferait échouer le contrôle
// pour une raison qui n'a rien à voir avec l'archive.

import { execFileSync } from "node:child_process";

const aOutil = (nom: string, args: string[]): boolean => {
  try { execFileSync(nom, args, { stdio: "pipe" }); return true; } catch { return false; }
};

const AVEC_UNZIP = aOutil("unzip", ["-v"]);
const AVEC_POWERSHELL = process.platform === "win32" &&
  aOutil("powershell", ["-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"]);

/** Vrai si un lecteur indépendant existe ici. Sinon les cases se sautent en le disant,
 *  plutôt que de faire croire qu'elles sont passées. */
export const lisible = AVEC_UNZIP || AVEC_POWERSHELL;

const ps = (script: string): string =>
  execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script],
               { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

// PowerShell : les apostrophes d'un chemin se doublent, comme partout en PowerShell.
const chemin = (f: string) => f.replace(/'/g, "''");

/** Les entrées de l'archive, et une lecture complète de chacune — ce qui exerce la
 *  décompression, et pas seulement le catalogue. Lève si l'archive est mauvaise. */
export function listerArchive(f: string): string[] {
  if (AVEC_UNZIP) {
    execFileSync("unzip", ["-t", f], { stdio: "pipe" });
    return execFileSync("unzip", ["-Z", "-1", f], { encoding: "utf8" })
      .split(/\r?\n/).filter(Boolean);
  }
  return ps(
    "Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
    `$z = [IO.Compression.ZipFile]::OpenRead('${chemin(f)}'); ` +
    "try { foreach ($e in $z.Entries) { " +
    "  $s = New-Object IO.StreamReader($e.Open()); $null = $s.ReadToEnd(); $s.Dispose(); " +
    "  Write-Output $e.FullName } } finally { $z.Dispose() }")
    .split(/\r?\n/).filter(Boolean);
}

/** Le contenu d'une entrée, en UTF-8. */
export function lireEntree(f: string, nom: string): string {
  if (AVEC_UNZIP) return execFileSync("unzip", ["-p", f, nom], { encoding: "utf8" });
  return ps(
    "Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
    `$z = [IO.Compression.ZipFile]::OpenRead('${chemin(f)}'); ` +
    `try { $e = $z.GetEntry('${chemin(nom)}'); ` +
    "  $s = New-Object IO.StreamReader($e.Open(), [Text.Encoding]::UTF8); " +
    "  [Console]::Out.Write($s.ReadToEnd()); $s.Dispose() } finally { $z.Dispose() }");
}
