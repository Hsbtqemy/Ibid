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
//
// PowerShell rend du BASE64, et c'est une correction payée par un échec réel. Il
// n'écrit pas en UTF-8 sur la console : sa page de code dépend de la machine, et
// « é à ù » revenait en caractères de remplacement. Passer par du base64 supprime la
// question au lieu de la régler — l'encodage de console cesse d'exister dans le trajet,
// et c'est Node qui décode les octets.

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

// PowerShell : les apostrophes d'un chemin se doublent, comme partout en PowerShell.
const chemin = (f: string) => f.replace(/'/g, "''");

/** Exécute un script PowerShell qui écrit du base64, et rend les octets.
 *
 *  `[Console]::Out.Write` et non le pipeline : la sortie formatée de PowerShell se
 *  replie sur la largeur de console, ce qui couperait une longue chaîne base64 en
 *  morceaux. */
function ps(script: string): Buffer {
  const sortie = execFileSync(
    "powershell", ["-NoProfile", "-NonInteractive", "-Command",
                   "$ErrorActionPreference='Stop';" +
                   "Add-Type -AssemblyName System.IO.Compression.FileSystem;" + script],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return Buffer.from(sortie.trim(), "base64");
}

/** Les entrées de l'archive, et une lecture complète de chacune — ce qui exerce la
 *  décompression, et pas seulement le catalogue. Lève si l'archive est mauvaise. */
export function listerArchive(f: string): string[] {
  if (AVEC_UNZIP) {
    execFileSync("unzip", ["-t", f], { stdio: "pipe" });
    return execFileSync("unzip", ["-Z", "-1", f], { encoding: "utf8" })
      .split(/\r?\n/).filter(Boolean);
  }
  const texte = ps(
    `$z=[IO.Compression.ZipFile]::OpenRead('${chemin(f)}');` +
    "try{" +
    "  $n=New-Object Collections.Generic.List[string];" +
    "  foreach($e in $z.Entries){" +
    "    $s=$e.Open();$m=New-Object IO.MemoryStream;$s.CopyTo($m);$s.Dispose();$m.Dispose();" +
    "    $n.Add($e.FullName)}" +
    "  [Console]::Out.Write([Convert]::ToBase64String(" +
    "    [Text.Encoding]::UTF8.GetBytes(($n -join \"`n\"))))" +
    "}finally{$z.Dispose()}").toString("utf8");
  return texte.split(/\r?\n/).filter(Boolean);
}

/** Le contenu d'une entrée, en UTF-8. */
export function lireEntree(f: string, nom: string): string {
  if (AVEC_UNZIP) return execFileSync("unzip", ["-p", f, nom], { encoding: "utf8" });
  return ps(
    `$z=[IO.Compression.ZipFile]::OpenRead('${chemin(f)}');` +
    `try{$e=$z.GetEntry('${chemin(nom)}');` +
    "  $s=$e.Open();$m=New-Object IO.MemoryStream;$s.CopyTo($m);$s.Dispose();" +
    "  [Console]::Out.Write([Convert]::ToBase64String($m.ToArray()));$m.Dispose()" +
    "}finally{$z.Dispose()}").toString("utf8");
}
