// IHM-3 — trouver une version plus récente, la prendre, et la poser à la place de l'autre.
//
// `electron-updater` ne sert pas ici : sur Mac il exige une appli signée par un compte
// développeur Apple, et Hugo a tranché le 25 décembre de ne pas en payer un. On fait donc
// le même travail à la main, sur la page des versions du dépôt.
//
// Ce qui tient lieu de signature : l'adresse du fichier est celle de CE dépôt, par https,
// et son empreinte est celle que GitHub a calculée au dépôt du fichier. Un fichier tronqué
// ou changé en route se refuse. Cela n'atteste pas qui a publié la version : quiconque
// publie sur le dépôt publie l'appli.
//
// Rien ici ne connaît Electron, pour que tout s'essaie sans écran.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { open } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

const DEPOT = "Hsbtqemy/Ibid";
const DERNIERE = `https://api.github.com/repos/${DEPOT}/releases/latest`;
const FICHIERS = `https://github.com/${DEPOT}/releases/download/`;
/** Où l'on envoie qui doit faire le geste à la main. */
export const PAGE = `https://github.com/${DEPOT}/releases/latest`;

export type Fichier = { nom: string; adresse: string; empreinte: string; taille: number };
/** `fichier` manque quand la version n'a pas d'installeur pour cette machine. */
export type Version = { numero: string; fichier: Fichier | null };

/** Une raison qu'on peut montrer telle quelle ; les autres pannes viennent du réseau. */
export class MiseAJourRefusee extends Error {}

/** « v1.2.3 » → [1, 2, 3]. Un numéro d'essai (« 1.2.3-rc1 ») n'est jamais proposé. */
function lireNumero(texte: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(texte);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function plusRecente(proposee: string, actuelle: string): boolean {
  const a = lireNumero(proposee), b = lireNumero(actuelle);
  if (!a || !b) return false;
  for (const i of [0, 1, 2] as const) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Le nom que `construire.ts` donne à l'installeur, sans quoi rien ne se trouverait. */
export function nomInstalleur(numero: string, systeme: string, puce: string): string | null {
  if (systeme === "darwin") return `Ibid-${numero}-mac-${puce}.dmg`;
  if (systeme === "win32") return `Ibid-${numero}-windows-${puce}.exe`;
  // electron-builder nomme les puces à la façon de Debian.
  if (systeme === "linux") return `Ibid-${numero}-linux-${puce === "x64" ? "amd64" : puce}.deb`;
  return null;
}

/** La dernière version publiée, si elle dépasse la nôtre ; sinon `null`. */
export async function chercher(actuelle: string, systeme: string, puce: string): Promise<Version | null> {
  const r = await fetch(DERNIERE, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "Ibid" }, signal: AbortSignal.timeout(15_000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub a répondu ${r.status}.`);
  const lue = await r.json() as {
    tag_name?: string; assets?: { name: string; browser_download_url: string; digest?: string | null; size: number }[];
  };
  const tag = lue.tag_name ?? "";
  if (!plusRecente(tag, actuelle)) return null;
  const numero = tag.replace(/^v/, "");
  const nom = nomInstalleur(numero, systeme, puce);
  const f = lue.assets?.find((a) => a.name === nom);
  const empreinte = /^sha256:([0-9a-f]{64})$/.exec(f?.digest ?? "")?.[1];
  return {
    numero,
    fichier: f && empreinte && f.browser_download_url.startsWith(FICHIERS)
      ? { nom: f.name, adresse: f.browser_download_url, empreinte, taille: f.size } : null,
  };
}

/** Prend l'installeur dans `dossier` et rend son chemin, une fois l'empreinte vérifiée. */
export async function telecharger(f: Fichier, dossier: string, avance: (part: number) => void): Promise<string> {
  mkdirSync(dossier, { recursive: true });
  const vers = join(dossier, basename(f.nom));
  const r = await fetch(f.adresse);
  if (!r.ok || !r.body) throw new MiseAJourRefusee(`GitHub a répondu ${r.status}.`);
  const somme = createHash("sha256");
  const sortie = await open(vers, "w");
  let recu = 0;
  try {
    for await (const morceau of r.body) {
      const octets = morceau as Uint8Array;
      somme.update(octets);
      await sortie.writeFile(octets);
      avance(Math.min(1, (recu += octets.length) / f.taille));
    }
  } catch (e) {
    await sortie.close();
    rmSync(vers, { force: true });
    throw e;
  }
  await sortie.close();
  if (somme.digest("hex") !== f.empreinte) {
    rmSync(vers, { force: true });
    throw new MiseAJourRefusee("Le fichier reçu n'est pas celui qui a été publié. Il a été effacé.");
  }
  return vers;
}

// ─── remplacer l'appli, sur Mac ──────────────────────────────────────────────

const ATELIER = ".Ibid-mise-a-jour-";

/** L'appli où vit cet exécutable, si elle peut être remplacée. Ouverte depuis le disque
 *  d'installation, ou déplacée par macOS dans un dossier à lui, elle ne le peut pas. */
export function appliInstallee(executable: string): string | null {
  const m = /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(executable);
  return m && !/^\/Volumes\/|\/AppTranslocation\//.test(m[1]!) ? m[1]! : null;
}

/** Pose l'appli du disque à la place de l'ancienne. Tout se prépare et se vérifie à côté,
 *  sur le même volume : l'échange n'est plus que deux renommages, et l'ancienne revient si
 *  le second échoue. L'ancienne tourne encore : c'est `nettoyer`, au lancement suivant, qui
 *  l'efface. */
export function remplacer(appli: string, disque: string, numero: string): void {
  const atelier = mkdtempSync(join(dirname(appli), ATELIER));
  const monte = join(atelier, "disque"), neuve = join(atelier, "neuve.app"), ancienne = join(atelier, "ancienne.app");
  let echangee = false;
  try {
    mkdirSync(monte);
    execFileSync("hdiutil", ["attach", disque, "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", monte], { stdio: "pipe" });
    try { execFileSync("ditto", [join(monte, "Ibid.app"), neuve], { stdio: "pipe" }); }
    finally { execFileSync("hdiutil", ["detach", monte, "-force"], { stdio: "pipe" }); }
    execFileSync("codesign", ["--verify", "--deep", "--strict", neuve], { stdio: "pipe" });
    const lu = execFileSync("plutil", ["-extract", "CFBundleShortVersionString", "raw", join(neuve, "Contents", "Info.plist")], { encoding: "utf8" }).trim();
    if (lu !== numero) throw new Error(`Le disque contient la version ${lu}, et non la ${numero}.`);
    renameSync(appli, ancienne);
    try { renameSync(neuve, appli); }
    catch (e) { renameSync(ancienne, appli); throw e; }
    echangee = true;
  } finally {
    // Un ménage impossible ne doit pas faire passer un échange réussi pour un échec. Et
    // l'ancienne appli, si elle est encore là-dedans sans avoir été remplacée, se garde.
    if (!echangee && !existsSync(ancienne)) try { rmSync(atelier, { recursive: true, force: true }); } catch { /* au prochain lancement */ }
  }
}

/** Efface ce qu'une mise à jour précédente a laissé à côté de l'appli. */
export function nettoyer(appli: string): void {
  try {
    if (!existsSync(appli)) return;
    for (const nom of readdirSync(dirname(appli)))
      if (nom.startsWith(ATELIER)) rmSync(join(dirname(appli), nom), { recursive: true, force: true });
  } catch { /* le ménage attendra */ }
}
