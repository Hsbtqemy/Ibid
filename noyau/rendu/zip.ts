// REN-1 — écrire une archive ZIP, parce qu'un .docx en est une.
//
// Écrit ici plutôt que pris ailleurs : un .docx est du XML dans un zip, et le zip est
// la seule partie qui ne soit pas du texte. Une dépendance pour ça coûterait plus cher
// que les quatre-vingts lignes qu'elle remplace — et le dépôt vient d'en accepter une
// (`citeproc`) dont il a vraiment besoin, ce qui est une raison de plus de ne pas en
// prendre une dont il n'a pas besoin.
//
// La date des entrées est FIXE, et c'est délibéré. Un document dont les octets changent
// à chaque exécution ne se compare pas, ne se met pas en cache, et ne permet pas de
// dire si une modification du code a changé la sortie. La reproductibilité vaut mieux
// qu'une date de modification que personne ne lit.

import { deflateRawSync } from "node:zlib";

export type Entree = { chemin: string; contenu: string | Uint8Array };

// CRC-32, celui du ZIP. Table calculée une fois.
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(octets: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < octets.length; i++) c = TABLE[(c ^ octets[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// 1980-01-01 00:00:00 au format MS-DOS : la plus ancienne date que le format sache
// écrire, donc celle qui ne prétend rien.
const DATE_FIXE = 0x0021;
const HEURE_FIXE = 0x0000;

/** Une archive, en mémoire. Les .docx que ce projet écrit tiennent en quelques
 *  centaines de kilo-octets ; le jour où ce ne serait plus vrai, c'est le format de
 *  sortie qu'il faudrait revoir, pas cette fonction. */
export function zipper(entrees: readonly Entree[]): Uint8Array {
  const encodeur = new TextEncoder();
  const morceaux: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let position = 0;

  for (const e of entrees) {
    const nom = encodeur.encode(e.chemin);
    const brut = typeof e.contenu === "string" ? encodeur.encode(e.contenu) : e.contenu;
    const comprime = deflateRawSync(brut);
    // Un contenu que la compression fait grossir se range tel quel : c'est le cas des
    // fichiers minuscules, dont un .docx est plein.
    const comprimer = comprime.length < brut.length;
    const charge = comprimer ? comprime : brut;
    const somme = crc32(brut);

    const entete = new DataView(new ArrayBuffer(30));
    entete.setUint32(0, 0x04034b50, true);
    entete.setUint16(4, 20, true);        // version minimale
    entete.setUint16(6, 0x0800, true);    // noms en UTF-8
    entete.setUint16(8, comprimer ? 8 : 0, true);
    entete.setUint16(10, HEURE_FIXE, true);
    entete.setUint16(12, DATE_FIXE, true);
    entete.setUint32(14, somme, true);
    entete.setUint32(18, charge.length, true);
    entete.setUint32(22, brut.length, true);
    entete.setUint16(26, nom.length, true);
    entete.setUint16(28, 0, true);

    morceaux.push(new Uint8Array(entete.buffer), nom, charge);

    const fiche = new DataView(new ArrayBuffer(46));
    fiche.setUint32(0, 0x02014b50, true);
    fiche.setUint16(4, 20, true);
    fiche.setUint16(6, 20, true);
    fiche.setUint16(8, 0x0800, true);
    fiche.setUint16(10, comprimer ? 8 : 0, true);
    fiche.setUint16(12, HEURE_FIXE, true);
    fiche.setUint16(14, DATE_FIXE, true);
    fiche.setUint32(16, somme, true);
    fiche.setUint32(20, charge.length, true);
    fiche.setUint32(24, brut.length, true);
    fiche.setUint16(28, nom.length, true);
    fiche.setUint32(42, position, true);
    central.push(new Uint8Array(fiche.buffer), nom);

    position += 30 + nom.length + charge.length;
  }

  const tailleCentral = central.reduce((n, m) => n + m.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, entrees.length, true);
  fin.setUint16(10, entrees.length, true);
  fin.setUint32(12, tailleCentral, true);
  fin.setUint32(16, position, true);
  central.push(new Uint8Array(fin.buffer));

  const tout = [...morceaux, ...central];
  const total = tout.reduce((n, m) => n + m.length, 0);
  const sortie = new Uint8Array(total);
  let i = 0;
  for (const m of tout) { sortie.set(m, i); i += m.length; }
  return sortie;
}
