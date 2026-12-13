// IMP-1 — la commande qui fait entrer les surlignages d'une liseuse.
//
// Le nom n'est pas `importer`, qui est celui de Zotero et qui le restera : deux commandes
// au même nom avec des options différentes se confondent au premier oubli. « Recueillir »
// est ce qu'on fait des surlignages d'un appareil : on les prend tels qu'ils sont.
//
// Le geste est celui de l'import Zotero : sans `--ecrire`, la commande annonce ce qu'elle
// ferait et n'écrit rien. Le fichier lu n'est jamais modifié — un `My Clippings.txt` est
// lu en octets, une base Kobo est COPIÉE avant d'être ouverte.

import { lireKindle } from "./kindle.ts";
import { ouvrirCopieKobo, lireSurlignagesKobo, BaseKoboIllisible, SchemaKoboInattendu } from "./kobo.ts";
import { ecrireSurlignages, dejaEnBase, portee, type Surlignage, type Appareil } from "./liseuse.ts";

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { readFileSync } = await import("node:fs");
  const { migrer } = await import("../modele/migrer.ts");
  const { plainteDeLangue } = await import("../typo/langue.ts");
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } =
    await import("../modele/entree.ts");
  const args = process.argv.slice(2);
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "clippings", "kobo", "appareil", "langue", "ecrire"],
    "le recueil aurait porté sur un autre fichier, ou n'aurait rien écrit.");
  const arg = lecteur(args);
  const clippings = arg("clippings"), kobo = arg("kobo");

  if ((!clippings === !kobo) || drapeau(args, "help")) {
    console.error(
      "usage : recueillir --clippings \"My Clippings.txt\" [--appareil NOM] [--langue fr] [--ecrire]\n" +
      "        recueillir --kobo KoboReader.sqlite     [--appareil NOM] [--langue fr] [--ecrire]\n\n" +
      "  Fait entrer les surlignages d'une liseuse comme des citations. Sans --ecrire,\n" +
      "  rien n'est enregistré : la commande annonce ce qu'elle ferait.\n\n" +
      "  Le fichier n'est jamais modifié. La base Kobo est copiée avant d'être lue :\n" +
      "  même ouverte en lecture seule, elle peut écrire à côté d'elle.\n\n" +
      "  --appareil NOM   distingue deux appareils du même genre. Le même surlignage\n" +
      "                   recueilli sous deux noms donne deux citations. Défaut : kindle,\n" +
      "                   ou kobo\n" +
      "  --langue ÉTIQ.   la langue des textes quand le fichier ne la dit pas — un\n" +
      "                   Kindle ne la dit jamais. Défaut : und, « non déterminée »\n\n" +
      "  Un fichier se recueille autant de fois qu'on veut : rien n'est doublé, rien\n" +
      "  n'est retiré, et une citation corrigée ici depuis reste telle qu'on l'a corrigée.\n" +
      "  Sur un Kindle : « documents/My Clippings.txt ». Sur un Kobo :\n" +
      "  « .kobo/KoboReader.sqlite » à la racine du volume — un dossier caché.");
    process.exit(2);
  }

  const langue = arg("langue") ?? "und";
  const plainte = plainteDeLangue(langue);
  if (plainte) { console.error(plainte); process.exit(2); }
  const appareil: Appareil = clippings ? "kindle" : "kobo";
  const laPortee = portee(appareil, arg("appareil") ?? appareil);
  const ecrire = drapeau(args, "ecrire");

  let surlignages: Surlignage[] = [];
  const avant: string[] = [];
  const apres: string[] = [];
  let remplaces: string[] = [];

  if (clippings) {
    let octets: Buffer;
    try { octets = readFileSync(clippings); }
    catch (e) { console.error(`${clippings} ne se lit pas.\n(${(e as Error).message})`); process.exit(1); }
    const k = lireKindle(octets);
    surlignages = k.surlignages.map((s) => ({
      cle: s.cle, ouvrage: s.ouvrage, texte: s.texte, note: s.note, langue: null,
      page: s.page, emplacement: s.emplacement, position: null, ajouteLe: s.ajouteLe,
    }));
    remplaces = k.remplaces.map((r) => r.cle);
    avant.push(`${clippings} — ${k.entrees} entrée(s), lu en ${k.encodage}`);
    apres.push(
      `  signets            ${k.signets}   — pas des citations`,
      `  limite de l'éditeur ${k.limites.length}` +
        (k.limites.length ? `   — Kindle a refusé d'extraire ; dans : ${[...new Set(k.limites.map((l) => l.ouvrage))].slice(0, 3).join(" · ")}` : ""),
      `  remplacés          ${k.remplaces.length}   — l'ancienne forme d'un surlignage étendu depuis`,
      `  notes sans surlignage ${k.notesSansSurlignage.length}` +
        (k.notesSansSurlignage.length ? "   — gardées nulle part : une note n'est pas un texte cité" : ""),
      `  non reconnues      ${k.nonReconnues.length}` + (k.malformees ? `   (${k.malformees} malformée(s))` : ""));
    if (k.nonReconnues.length) {
      apres.push("", "Entrées non reconnues — ni devinées, ni importées. Leur forme, pour l'ajouter :");
      for (const n of k.nonReconnues.slice(0, 5)) apres.push(`  n° ${n.rang}  ${n.pourquoi} :  ${n.meta}`);
      if (k.nonReconnues.length > 5) apres.push(`  … et ${k.nonReconnues.length - 5} autre(s).`);
    }
  } else {
    let lu;
    try {
      const { db: kdb, fermer } = await ouvrirCopieKobo(kobo!);
      try { lu = lireSurlignagesKobo(kdb); } finally { fermer(); }
    } catch (e) {
      if (!(e instanceof BaseKoboIllisible) && !(e instanceof SchemaKoboInattendu)) throw e;
      console.error((e as Error).message);
      process.exit(1);
    }
    surlignages = lu.surlignages;
    avant.push(`${kobo} — ${lu.lignes} signet(s) dans la base, lue sur une copie`);
    apres.push(
      `  sans texte         ${lu.sansTexte}   — marque-pages`,
      `  effacés            ${lu.caches}   — que Kobo garde mais n'affiche plus`);
    if (lu.absentes.length)
      apres.push("", `Colonnes absentes de cette version de Kobo, donc non gardées : ${lu.absentes.join(", ")}`);
  }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);
  const r = ecrireSurlignages(db, appareil, laPortee, surlignages, { ecrire, langueParDefaut: langue });
  const anciens = dejaEnBase(db, laPortee, remplaces);
  db.close();

  console.log([
    ...avant,
    `Portée : ${laPortee}`,
    "",
    `  surlignages        ${r.surlignages}` +
      `   (${r.nouveaux} nouveau(x), ${r.inchanges} déjà là, ${r.majes} à jour` +
      (r.preserves ? `, ${r.preserves} corrigé(s) ici, laissé(s) tel(s)` : "") + ")",
    `  dont notés         ${r.notes}   — la note du lecteur est gardée à côté, jamais dans le texte`,
    ...apres,
    "",
    `  ouvrages           ${r.ouvrages.total}   (${r.ouvrages.nouveaux.length} nouvelle(s) édition(s), nommée(s) par leur titre)`,
    ...(r.connusDeZotero.length ? [
      "",
      "Ouvrages qui ressemblent à une notice de Zotero — signalés, jamais rapprochés :",
      ...r.connusDeZotero.slice(0, 10).map((z) => `  ${z.ouvrage}  ≈  ${z.notice}`),
    ] : []),
    ...(anciens ? [
      "",
      `${anciens} citation(s) déjà en base sont l'ancienne forme d'un surlignage étendu depuis.`,
      "Elles restent ; les retirer est un geste :  npm run supprimer",
    ] : []),
    ...(langue === "und" && r.surlignages ? [
      "",
      "Langue : « und », non déterminée — le fichier ne la dit pas. Préciser avec --langue.",
    ] : []),
    "",
    r.ecrit ? "Écrit." : "Rien n'a été écrit. Relancer avec --ecrire.",
  ].join("\n"));
}
