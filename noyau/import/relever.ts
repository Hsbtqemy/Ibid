// IMP-1 — la commande de relevé.
//
// « Ce qu'il faut relever sur des fichiers réels avant d'écrire » est une zone entière de
// la fiche, et cette commande est son instrument. Elle ne touche à aucune base du dépôt :
// il n'y a pas de `--base`, parce qu'il n'y a rien à écrire.
//
// Le dépôt a déjà fait ça une fois, pour Zotero, et ça a rapporté ce qu'aucun essai
// n'aurait donné. On recommence, avec la même règle : compter ce qu'on ne reconnaît pas,
// et ne faire sortir aucun contenu.

import { relever as releverClippings, type Releve } from "./clippings.ts";
import { relever as releverKobo, candidatsIdentite, ouvrirKobo, BaseKoboIllisible,
         type ReleveKobo } from "./kobo.ts";

const BARRE = "─".repeat(72);

function rendreClippings(r: Releve): string {
  const l: string[] = [
    `${r.fichier} — ${(r.octets / 1024).toFixed(0)} Kio`,
    BARRE,
    `  ${r.entrees} entrée(s), ${r.ouvrages.distincts} ouvrage(s)`,
    // L'encodage EMPLOYÉ, et non celui qu'on aurait souhaité : tout ce qui suit en
    // dépend, et un fichier lu de travers rend des comptes justes sur du texte faux.
    `  lu en ${r.encodage.lu}` +
      `  ·  fins de ligne : ${r.encodage.crlf} CRLF, ${r.encodage.lf} LF` +
      (r.encodage.bom ? " · BOM en tête" : ""),
  ];
  if (r.encodage.lu.includes("deviné"))
    l.push("  ⚠ aucun BOM : l'encodage a été DEVINÉ sur un octet nul sur deux. " +
           "Le fichier n'est pas de l'UTF-8,\n" +
           "    et le séparateur d'entrées ne s'y reconnaîtrait pas si on le lisait ainsi.");
  const autres = Object.keys(r.separateurs).filter((n) => n !== "10");
  if (autres.length)
    l.push(`  ⚠ séparateurs de longueur inattendue : ${autres.map((n) => `${n} signes × ${r.separateurs[n]}`).join(", ")}\n` +
           "    — une ligne de texte a peut-être été prise pour un séparateur.");
  if (r.sansDate)
    l.push(`  ${r.sansDate} entrée(s) dont aucun champ ne porte d'horloge : leur date n'a pas\n` +
           "    été reconnue, donc ses chiffres ont pu passer pour une position.");
  // Le décodage manqué se dit fort : c'est la seule chose de ce relevé qui invalide tout
  // le reste. Un fichier lu dans le mauvais encodage rend des comptes justes sur du texte
  // faux.
  if (r.encodage.remplacements)
    l.push(`  ⚠ ${r.encodage.remplacements} caractère(s) de remplacement U+FFFD : ` +
           "le fichier n'est pas de l'UTF-8, et tout ce qui suit porte sur du texte abîmé");
  if (r.malformees.length) {
    l.push("", `  ${r.malformees.length} entrée(s) qui n'ont pas la forme attendue :`);
    for (const m of r.malformees.slice(0, 5))
      l.push(`    entrée ${m.rang} (${m.lignes} ligne(s)) — ${m.pourquoi}`);
    if (r.malformees.length > 5) l.push(`    … et ${r.malformees.length - 5} autre(s)`);
  }

  l.push("", "  FORMES DE LA LIGNE DE MÉTADONNÉES", BARRE);
  l.push("  Les chiffres sont retirés ; ce qui reste est la tournure de l'appareil.");
  l.push("  À VOUS de dire laquelle est un surlignage, une note, un signet.", "");
  for (const f of r.formes) {
    l.push(`  ${String(f.combien).padStart(6)} × [${f.champs} champ(s)]  ${f.forme}`);
    l.push(`           ex. ${f.exemple}`);
  }

  l.push("", "  LES OUVRAGES", BARRE);
  l.push(`  ${r.ouvrages.avecParenthese} titre(s) distinct(s) sur ${r.ouvrages.distincts} ` +
         "portent un auteur entre parenthèses");
  for (const o of r.ouvrages.plusFournis)
    l.push(`  ${String(o.entrees).padStart(6)} × ${o.titre}`);

  l.push("", "  LE TEXTE — des longueurs, jamais un passage", BARRE);
  l.push(`  ${r.texte.vides} entrée(s) sans texte` +
         `  ·  longueurs ${r.texte.longueurMin} / ${r.texte.longueurMediane} / ` +
         `${r.texte.longueurMax} (min / médiane / max)`);
  if (r.texte.avecControle)
    l.push(`  ${r.texte.avecControle} entrée(s) portent un caractère de contrôle — ` +
           "ce qui a déjà rendu un export docx illisible");

  l.push("", "  L'IDENTITÉ, QUI EST L'ARBITRAGE", BARRE);
  l.push("  Un surlignage Kindle n'en porte aucune : elle est à fabriquer, et voici ce",
         "  qu'elle doit affronter dans CE fichier.", "");
  l.push(`  ${r.identite.identiques} entrée(s) rigoureusement identiques` +
         " — réimportation, ou fichier concaténé deux fois");
  l.push(`  ${r.identite.memePositionTextesDifferents} entrée(s) à la même position avec un ` +
         "texte différent");
  l.push(`  ${r.identite.debutCommun} paire(s) qui COMMENCENT pareil sur 20 caractères ou plus` +
         " — le surlignage étendu depuis la dernière lecture");
  l.push(`  ${r.identite.sansPosition} entrée(s) sans aucun nombre : ni page, ni emplacement`);
  const n = r.identite.memePositionTextesDifferents;
  if (n)
    l.push("", `  → une identité fabriquée sur (ouvrage, position) confondrait ` +
           (n === 1 ? "cette entrée." : `ces ${n} entrées.`));
  return l.join("\n");
}

function rendreKobo(r: ReleveKobo): string {
  const l: string[] = [`${r.fichier} — SQLite ${r.version}`, BARRE,
    `  ${r.tables.length} table(s). Le relevé ne devine pas laquelle porte les signets.`, ""];
  for (const t of r.tables) {
    if (!t.lignes && !t.colonnes.length) continue;
    l.push(`  ${t.nom} — ${t.lignes} ligne(s)`);
    const cand = candidatsIdentite(t);
    if (cand.length)
      l.push(`    candidat(s) à l'identité — remplis partout et tous distincts : ${cand.join(", ")}`);
    for (const c of t.colonnes) {
      const taux = t.lignes ? `${Math.round((c.remplies / t.lignes) * 100)}%` : "—";
      let queue = `${c.distinctes} distinctes`;
      if (c.valeurs) queue += ` : ${c.valeurs.join(" · ")}`;
      else if (c.longueurs) queue += `, long. ${c.longueurs.min}–${c.longueurs.max}`;
      l.push(`      ${c.nom.padEnd(26)} ${c.type.padEnd(8)} ${taux.padStart(4)} rempli · ${queue}`);
      for (const f of c.formes ?? [])
        l.push(`        ${String(f.combien).padStart(5)} × ${f.forme}`);
    }
    l.push("");
  }
  return l.join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { readFileSync } = await import("node:fs");
  const args = process.argv.slice(2);
  const { lecteur, drapeau, refuserLesInconnues } = await import("../modele/entree.ts");
  refuserLesInconnues(args, ["clippings", "kobo", "json"],
    "le relevé aurait porté sur un autre fichier, ou sur aucun.");
  const arg = lecteur(args);

  const clippings = arg("clippings");
  const kobo = arg("kobo");
  if ((!clippings && !kobo) || drapeau(args, "help")) {
    console.error(
      "usage : relever --clippings \"My Clippings.txt\"\n" +
      "        relever --kobo KoboReader.sqlite\n\n" +
      "  Lit un fichier de liseuse et rend compte de ce qu'il porte. N'ÉCRIT RIEN :\n" +
      "  ni dans une base du dépôt — il n'y a pas de --base —, ni dans le fichier lu,\n" +
      "  ni dans l'appareil. La base Kobo s'ouvre en lecture seule.\n\n" +
      "  Aucun texte surligné ne sort du relevé : des comptes, des longueurs et des\n" +
      "  formes. Le relevé d'une liseuse est le relevé d'une lecture.\n\n" +
      "  Sur un Kobo branché, la base est dans « .kobo/KoboReader.sqlite » à la racine\n" +
      "  du volume — un dossier caché. Sur un Kindle, « documents/My Clippings.txt ».\n\n" +
      "  --json          la même chose en JSON, pour la joindre à une fiche");
    process.exit(2);
  }

  const json = drapeau(args, "json");
  const morceaux: string[] = [];
  const rendus: unknown[] = [];

  if (clippings) {
    // LES OCTETS, et non une chaîne : l'encodage se lit dans les octets. Lire en UTF-8
    // d'abord ferait passer un fichier UTF-16 tout en ASCII pour une seule entrée, sans
    // un mot — c'est ce que l'instrument faisait avant d'être conduit sur un tel fichier.
    let contenu = Buffer.alloc(0);
    try { contenu = readFileSync(clippings); }
    catch (e) {
      console.error(`${clippings} ne se lit pas.\n(${(e as Error).message})`);
      process.exit(1);
    }
    const r = releverClippings(contenu, clippings);
    rendus.push(r);
    morceaux.push(rendreClippings(r));
  }

  if (kobo) {
    try {
      const db = await ouvrirKobo(kobo);
      const r = releverKobo(db, kobo);
      db.close();
      rendus.push(r);
      morceaux.push(rendreKobo(r));
    } catch (e) {
      if (!(e instanceof BaseKoboIllisible)) throw e;
      console.error((e as Error).message);
      process.exit(1);
    }
  }

  console.log(json ? JSON.stringify(rendus.length === 1 ? rendus[0] : rendus, null, 2)
                   : morceaux.join(`\n\n${BARRE}\n\n`));
}
