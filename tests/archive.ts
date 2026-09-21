// Lire une archive ZIP avec un outil qui n'est PAS le nôtre.
//
// C'est le seul contrôle qui vaille pour un format : une archive que seul son auteur
// sait ouvrir n'est pas une archive. Le vérifier avec notre propre code ne prouverait
// que notre cohérence avec nous-mêmes.
//
// Le lecteur se PROUVE au lieu d'être supposé. On fabrique une archive minuscule dont
// on connaît le contenu, on demande à chaque outil de la relire, et on retient celui
// qui y arrive. Plus de supposition sur ce que telle plateforme embarque, ni sur ce que
// tel `tar` sait faire.
//
// Deux tentatives ont échoué avant celle-ci, et elles valent d'être écrites parce
// qu'elles disent pourquoi ce détour :
//
//   · le `tar` de GNU refuse le ZIP, celui de Windows l'accepte — deviner d'après la
//     plateforme marchait d'un côté et pas de l'autre ;
//   · PowerShell n'écrit pas en UTF-8 sur la console, et le base64 censé contourner la
//     question a fait bloquer le script par l'antivirus : `Add-Type`, des flux et du
//     base64 en une ligne, c'est la signature d'un dropper. Une commande ordinaire ne
//     déclenche rien ; un script astucieux, si.
//
// Si aucun lecteur ne se prouve, les cases se sautent en le disant. Mieux vaut un
// contrôle absent et annoncé qu'un contrôle qui échoue pour ce qu'il n'éprouve pas.

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { zipper } from "../noyau/rendu/zip.ts";

type Lecteur = {
  nom: string;
  lister: (f: string) => string[];
  lire: (f: string, entree: string) => string;
};

const sortie = (cmd: string, args: string[]): string =>
  execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const CANDIDATS: Lecteur[] = [
  {
    nom: "unzip",
    lister: (f) => {
      execFileSync("unzip", ["-t", f], { stdio: "pipe" });
      return sortie("unzip", ["-Z", "-1", f]).split(/\r?\n/).filter(Boolean);
    },
    // Le nom d'entrée est un MOTIF pour unzip : `[Content_Types].xml` s'y lit comme une
    // classe de caractères, et le fichier le plus important d'un docx ne se trouve
    // jamais. L'échappement par contre-oblique est ce que sa page de manuel prescrit.
    lire: (f, e) => sortie("unzip", ["-p", f, e.replace(/[[\]*?]/g, (c) => `\\${c}`)]),
  },
  {
    // Sur Windows, `tar` est bsdtar et lit le ZIP. Sur Linux, c'est celui de GNU et il
    // ne le lit pas — c'est l'épreuve ci-dessous qui tranche, pas le nom du système.
    nom: "tar",
    lister: (f) => sortie("tar", ["-tf", f]).split(/\r?\n/).filter(Boolean),
    lire: (f, e) => sortie("tar", ["-xOf", f, e]),
  },
];

/** Une archive dont on connaît le contenu, pour éprouver les candidats. Les accents en
 *  font partie : c'est là que le premier lecteur retenu s'était trompé. */
const TEMOIN = { entree: "temoin.txt", contenu: "é à ù — insécable\u00A0: oui" };

const choisi: Lecteur | null = (() => {
  const d = mkdtempSync(join(tmpdir(), "ibid-lecteur-"));
  try {
    const f = join(d, "temoin.zip");
    writeFileSync(f, zipper([{ chemin: TEMOIN.entree, contenu: TEMOIN.contenu }]));
    for (const c of CANDIDATS) {
      try {
        if (!c.lister(f).includes(TEMOIN.entree)) continue;
        if (c.lire(f, TEMOIN.entree) !== TEMOIN.contenu) continue;
        return c;
      } catch { /* candidat suivant */ }
    }
    return null;
  } finally {
    try { rmSync(d, { recursive: true, force: true }); } catch { /* sans conséquence */ }
  }
})();

/** Vrai si un lecteur indépendant s'est prouvé ici. */
export const lisible = choisi !== null;

/** Le nom du lecteur retenu, pour que le message de saut dise lequel a servi. */
export const lecteur = choisi?.nom ?? "aucun";

export function listerArchive(f: string): string[] {
  if (!choisi) throw new Error("aucun lecteur ZIP independant ne s'est prouve ici");
  return choisi.lister(f);
}

export function lireEntree(f: string, nom: string): string {
  if (!choisi) throw new Error("aucun lecteur ZIP independant ne s'est prouve ici");
  return choisi.lire(f, nom);
}
