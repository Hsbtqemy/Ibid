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

import { deflateRawSync, inflateRawSync } from "node:zlib";
import { Refusable } from "../refus.ts";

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

// ─── Relire une archive ──────────────────────────────────────────────────────
//
// L'autre moitié du plan de cadrage du greffon : « apprendre à écrire un champ, ET à le
// relire ». Un `.docx` qu'on relit est un document dont on peut extraire les citations —
// dix ans de chapitres deviennent une base.
//
// La lecture passe par le RÉPERTOIRE CENTRAL, jamais par les en-têtes locaux. Ceux-ci
// peuvent porter des tailles nulles quand l'écrivain s'est servi d'un descripteur de
// données — c'est licite, et un écrivain qui diffuse son archive au fil de l'eau le fait.
// Le répertoire central, lui, est l'index que le format donne pour autorité.

export class ArchiveIllisible extends Refusable {}

const FIN_CENTRAL = 0x06054b50;
const FICHE_CENTRAL = 0x02014b50;
const ENTETE_LOCALE = 0x04034b50;

/** La fin du répertoire central : cherchée à reculons, parce que le format la met à la
 *  fin et autorise un commentaire de 65 535 octets derrière elle. */
function finDuCentral(v: DataView): number {
  const plancher = Math.max(0, v.byteLength - 22 - 0xffff);
  for (let i = v.byteLength - 22; i >= plancher; i--)
    if (v.getUint32(i, true) === FIN_CENTRAL) return i;
  throw new ArchiveIllisible(
    "ce fichier n'est pas une archive ZIP : sa fin de répertoire central est introuvable.\n" +
    "Un .docx en est une ; un .doc ancien, un .rtf ou un .odt ne le sont pas de la même façon.");
}

/** Les entrées d'une archive, décomprimées, par chemin.
 *
 *  Tout est vérifié plutôt que supposé : le CRC de chaque entrée, la signature de chaque
 *  en-tête, et les cas que ce lecteur NE SAIT PAS traiter — ZIP64, chiffrement — qui se
 *  disent au lieu de rendre des octets faux. Un lecteur qui rend du n'importe quoi pour
 *  un fichier qu'il ne comprend pas est pire qu'un lecteur qui refuse. */
export function lireZip(octets: Uint8Array): Map<string, Uint8Array> {
  // Toute lecture hors des bornes devient un refus NOMMÉ. Un décalage faux dans le
  // répertoire central fait lire `DataView` à côté, et ce qui sortait était un
  // `RangeError` avec sa pile — donc une archive abîmée qui ressemblait à une panne de
  // l'outil. Le filet est ici parce qu'il doit être total : vérifier chaque borne à la
  // main laisserait celle qu'on n'a pas prévue.
  try {
    return lire(octets);
  } catch (e) {
    if (e instanceof ArchiveIllisible) throw e;
    if (e instanceof RangeError)
      throw new ArchiveIllisible(
        "archive abîmée : elle renvoie à des octets qu'elle ne contient pas.\n" +
        `(${e.message})`);
    // `inflateRawSync` sur un flux qui n'en est pas un : c'est l'archive qui est en
    // cause, pas nous.
    throw new ArchiveIllisible(`archive illisible — ${(e as Error).message}`);
  }
}

function lire(octets: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const fin = finDuCentral(v);
  const nombre = v.getUint16(fin + 10, true);
  const debutCentral = v.getUint32(fin + 16, true);
  const tailleCentral = v.getUint32(fin + 12, true);
  // Dit avant de lire, parce que le message vaut mieux que celui du filet : on sait
  // POURQUOI l'archive est abîmée.
  if (debutCentral + tailleCentral > octets.length)
    throw new ArchiveIllisible(
      `archive abîmée : son répertoire central est annoncé à l'octet ${debutCentral} ` +
      `sur ${tailleCentral}, dans un fichier de ${octets.length}.`);
  if (nombre === 0xffff || debutCentral === 0xffffffff)
    throw new ArchiveIllisible(
      "archive au format ZIP64 : ce lecteur ne sait pas la lire.\n" +
      "Un .docx y arrive au-delà de quatre gigaoctets ou de 65 535 parties, ce qu'aucun\n" +
      "document de citations n'atteint — si celui-ci y arrive, c'est autre chose.");

  const decodeur = new TextDecoder("utf-8");
  const sortie = new Map<string, Uint8Array>();
  let p = debutCentral;
  for (let i = 0; i < nombre; i++) {
    if (v.getUint32(p, true) !== FICHE_CENTRAL)
      throw new ArchiveIllisible(`répertoire central abîmé à la partie ${i + 1}`);
    const drapeaux = v.getUint16(p + 8, true);
    const methode = v.getUint16(p + 10, true);
    const somme = v.getUint32(p + 16, true);
    const comprimee = v.getUint32(p + 20, true);
    const brute = v.getUint32(p + 24, true);
    const tailleNom = v.getUint16(p + 28, true);
    const tailleExtra = v.getUint16(p + 30, true);
    const tailleNote = v.getUint16(p + 32, true);
    const debutLocal = v.getUint32(p + 42, true);
    const nom = decodeur.decode(octets.subarray(p + 46, p + 46 + tailleNom));
    p += 46 + tailleNom + tailleExtra + tailleNote;

    // Un dossier est une entrée de taille nulle dont le nom finit par une barre : il n'y
    // a rien à en tirer, et le sauter n'est pas une perte.
    if (nom.endsWith("/")) continue;
    if (drapeaux & 1)
      throw new ArchiveIllisible(`la partie « ${nom} » est chiffrée : rien à en lire.`);
    if (methode !== 0 && methode !== 8)
      throw new ArchiveIllisible(
        `la partie « ${nom} » emploie la compression ${methode}, que ce lecteur ne connaît pas.`);

    // Le nom et l'extra de l'EN-TÊTE LOCALE, dont les longueurs peuvent différer de
    // celles de la fiche centrale : c'est le champ extra qui diffère en pratique, et le
    // lire dans la fiche placerait la lecture quelques octets à côté.
    if (v.getUint32(debutLocal, true) !== ENTETE_LOCALE)
      throw new ArchiveIllisible(`en-tête locale absente pour « ${nom} »`);
    const debutCharge = debutLocal + 30 + v.getUint16(debutLocal + 26, true)
                                       + v.getUint16(debutLocal + 28, true);
    const charge = octets.subarray(debutCharge, debutCharge + comprimee);
    const contenu = methode === 8
      ? new Uint8Array(inflateRawSync(charge))
      : new Uint8Array(charge);

    if (contenu.length !== brute)
      throw new ArchiveIllisible(
        `la partie « ${nom} » fait ${contenu.length} octets là où l'archive en annonce ${brute}.`);
    // Le CRC est la seule chose qui distingue une archive intacte d'une archive abîmée
    // dont le contenu s'inflate quand même.
    if (crc32(contenu) !== somme)
      throw new ArchiveIllisible(`la partie « ${nom} » ne correspond pas à sa somme de contrôle.`);
    sortie.set(nom, contenu);
  }
  return sortie;
}
