// IHM-1 — un seul écrivain.
//
// La règle vient de MOD-1 et la note de runtime la répète : le stockage est SQLite, avec
// un seul écrivain, qui est le noyau. SQLite, lui, sait très bien gérer deux écrivains —
// c'est justement le piège. Deux services sur la même base écriraient chacun des lignes
// valides au regard du schéma et fausses au regard du domaine, sans qu'aucune erreur ne
// se produise : nos invariants vivent dans le noyau, pas dans le fichier.
//
// Le port ne suffit pas comme verrou. Il attrape « le même service relancé deux fois »,
// et laisse passer « le même service lancé deux fois sur des ports différents », qui est
// exactement ce que fait quelqu'un qui a oublié la première fenêtre.
//
// D'où un fichier de verrou à côté de la base. Il porte le pid et le port, pour que le
// refus soit actionnable : « c'est déjà ouvert, va voir là » vaut mieux que « c'est déjà
// ouvert ».

import { openSync, closeSync, writeSync, readFileSync, unlinkSync } from "node:fs";
import { uptime } from "node:os";

export type Occupant = { pid: number; port: number; depuis: string };

export class DejaOuverte extends Error {
  occupant: Occupant;
  constructor(message: string, occupant: Occupant) {
    super(message);
    this.occupant = occupant;
  }
}

const chemin = (base: string) => `${base}.verrou`;

/** Le processus existe-t-il encore ?
 *
 *  `kill(pid, 0)` ne tue rien : il demande si le signal POURRAIT être envoyé. C'est la
 *  seule façon portable de distinguer un verrou tenu d'un verrou abandonné par un
 *  processus mort — et cette distinction compte, sinon une coupure de courant rend la
 *  base inouvrable jusqu'à ce que quelqu'un comprenne qu'il faut effacer un fichier. */
function vivant(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM : le processus existe, il appartient à quelqu'un d'autre. Il est vivant.
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Le verrou est-il antérieur au démarrage de la machine ?
 *
 *  C'est la garde qui manquait, et le cas se produit tout seul : une coupure de courant
 *  laisse le fichier de verrou en place ; au redémarrage, les pid repartent bas ; celui
 *  qui est écrit dedans appartient alors à un processus du système, bien vivant. La base
 *  devenait inouvrable POUR TOUJOURS, avec un refus qui nomme `init` et renvoie vers un
 *  port où personne n'écoute.
 *
 *  Un verrou posé avant ce démarrage-ci ne tient donc personne, quoi qu'en dise son pid :
 *  le processus qui l'a posé n'a pas survécu à l'extinction.
 *
 *  Le prix, et il est assumé : si l'horloge recule de plus que l'uptime — une correction
 *  brutale, pas une dérive — un verrou vivant passerait pour ancien et serait repris. On
 *  échange un refus définitif contre une reprise indue et rarissime, dans ce sens-là et
 *  pas dans l'autre. Une marge de deux secondes couvre l'imprécision de la mesure.
 *
 *  Sans date — un verrou d'avant ce champ — on s'en remet au pid seul, comme avant. */
function posePendantCeDemarrage(depuis: string): boolean {
  if (!depuis) return true;
  const pose = Date.parse(depuis);
  if (Number.isNaN(pose)) return true;
  return pose >= Date.now() - uptime() * 1000 - 2000;
}

/** Quelqu'un tient-il vraiment ce verrou ? Les deux questions, et dans cet ordre : le
 *  fichier date-t-il de ce démarrage, et le processus qu'il nomme existe-t-il encore. */
function tenu(o: Occupant): boolean {
  return posePendantCeDemarrage(o.depuis) && vivant(o.pid);
}

function lire(fichier: string): Occupant | null {
  try {
    const o: unknown = JSON.parse(readFileSync(fichier, "utf8"));
    if (!o || typeof o !== "object") return null;
    const { pid, port, depuis } = o as Record<string, unknown>;
    if (typeof pid !== "number" || typeof port !== "number") return null;
    return { pid, port, depuis: typeof depuis === "string" ? depuis : "" };
  } catch {
    // Illisible, tronqué, vide : un verrou qu'on ne comprend pas ne tient personne.
    return null;
  }
}

/** Prend le verrou de cette base, ou refuse en disant qui la tient.
 *
 *  Rend la fonction qui le rend. Une base en mémoire n'a pas de fichier, donc pas de
 *  verrou : deux essais qui tournent en parallèle ne se gênent pas. */
/** Qui tient la base, en une phrase qui finit par un saut de ligne. */
export function quiTient(occupant: Occupant): string {
  // Un port nul est la marque du greffon Zotero (IHM-2) : il tient la base sans servir
  // aucune page, et « sur http://127.0.0.1:0 » enverrait chercher un écran qui n'existe
  // pas.
  return occupant.port
    ? `Cette base est déjà ouverte par le processus ${occupant.pid}, ` +
      `sur http://127.0.0.1:${occupant.port}.\n`
    : `Cette base est déjà ouverte par Zotero, avec le greffon Ibid ` +
      `(processus ${occupant.pid}).\n`;
}

export function verrouiller(base: string, port: number): () => void {
  if (base === ":memory:" || base === "") return () => {};
  const fichier = chemin(base);

  for (;;) {
    let fd: number;
    try {
      // `wx` : créer, et échouer si le fichier existe. C'est l'opération atomique qui
      // fait le verrou — tester puis écrire laisserait la fenêtre où deux services
      // passent tous les deux.
      fd = openSync(fichier, "wx");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      const occupant = lire(fichier);
      if (occupant && tenu(occupant))
        throw new DejaOuverte(
          quiTient(occupant) +
          "Un seul service écrit dans une base à la fois : c'est ce qui fait tenir les\n" +
          "garanties du noyau, que le fichier ne porte pas tout seul.\n" +
          // Sans ce chemin, un refus qu'on juge injustifié n'a aucune issue : personne ne
          // devine qu'un fichier tient la base, ni lequel.
          `Si ce n'est pas le cas, le verrou est à effacer : ${fichier}`,
          occupant);
      // Verrou abandonné — le processus est mort, le fichier est d'avant le démarrage, ou
      // il est illisible. On le reprend.
      //
      // Le `catch` n'est pas de la prudence en trop : deux services qui démarrent ensemble
      // reprennent le même verrou mort, et le second trouve le fichier déjà parti. Sans
      // lui, celui-là échouait sur une erreur brute au lieu de reprendre sa boucle.
      try { unlinkSync(fichier); } catch { /* un autre l'a repris avant nous */ }
      continue;
    }

    writeSync(fd, JSON.stringify(
      { pid: process.pid, port, depuis: new Date().toISOString() }, null, 1));
    closeSync(fd);

    let rendu = false;
    const rendre = () => {
      if (rendu) return;
      rendu = true;
      try { unlinkSync(fichier); } catch { /* déjà parti : rien à défaire */ }
    };
    return rendre;
  }
}

/** Qui tient cette base, s'il y a quelqu'un. Sert à le dire avant d'échouer. */
export function occupant(base: string): Occupant | null {
  if (base === ":memory:" || base === "") return null;
  const o = lire(chemin(base));
  return o && tenu(o) ? o : null;
}
