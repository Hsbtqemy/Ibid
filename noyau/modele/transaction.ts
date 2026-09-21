// MOD — une transaction qui se compose.
//
// LE CONSTAT. Seize fonctions du noyau ouvraient `BEGIN` à plat. SQLite refuse une
// transaction dans une transaction — « cannot start a transaction within a transaction »,
// mesuré — donc AUCUNE de ces seize ne pouvait être appelée depuis une autre. Chacune
// marchait seule et elles ne marchaient jamais ensemble.
//
// Ça se voit d'abord sur le jeu d'essai, qui veut charger six cas tout ou rien en passant
// par les portes ; mais c'est la même chose pour un import par lot, pour une restauration,
// et pour une coque qui veut faire deux écritures d'un coup. Un geste composé qui échoue
// à mi-chemin laisse une base à moitié écrite — ce que chacune de ces seize fonctions
// refusait pour elle-même et rendait impossible à qui les assemble.
//
// LE REMÈDE EST DANS SQLITE, et il n'a rien d'astucieux : un point de reprise s'imbrique.
// Le plus extérieur ouvre la transaction et la valide en se refermant ; les autres ne font
// que marquer un endroit où revenir. Le comportement d'une fonction appelée seule ne
// change donc pas d'un iota — c'est ce qui rend la substitution sûre.
//
// Une seule subtilité, et elle se paie cher quand on l'ignore : revenir à un point de
// reprise ne le retire PAS de la pile. Sans le `RELEASE` qui suit, la transaction reste
// ouverte après un échec rattrapé, et tout ce qui vient ensuite s'écrit dedans.

import type { DatabaseSync } from "node:sqlite";

let compteur = 0;

export type Transaction = {
  /** Valide. Sur le point de reprise le plus extérieur, c'est le vrai COMMIT. */
  valider(): void;
  /** Défait tout ce qui a été fait depuis, et retire le point de reprise. */
  annuler(): void;
};

/** Ouvre un point de reprise. À utiliser exactement comme `BEGIN` l'était :
 *
 *      const t = commencer(db);
 *      try { …; t.valider(); } catch (e) { t.annuler(); throw e; }
 *
 *  La différence ne se voit que quand l'appelant a déjà une transaction ouverte : là où
 *  `BEGIN` levait, celui-ci s'imbrique. */
export function commencer(db: DatabaseSync): Transaction {
  const nom = `reprise_${++compteur}`;
  db.exec(`SAVEPOINT ${nom}`);
  let fini = false;
  return {
    valider() {
      if (fini) return;
      fini = true;
      db.exec(`RELEASE ${nom}`);
    },
    annuler() {
      if (fini) return;
      fini = true;
      // LES DEUX, ET DANS CET ORDRE. `ROLLBACK TO` défait les écritures et laisse le
      // point de reprise en place : sans le `RELEASE`, la transaction reste ouverte.
      db.exec(`ROLLBACK TO ${nom}`);
      db.exec(`RELEASE ${nom}`);
    },
  };
}
