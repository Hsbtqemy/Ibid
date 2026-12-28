// IMP-1 — la commande qui fait entrer les surlignages d'une liseuse.
//
// Le nom n'est pas `importer`, qui est celui de Zotero et qui le restera : deux commandes
// au même nom avec des options différentes se confondent au premier oubli. « Recueillir »
// est ce qu'on fait des surlignages d'un appareil : on les prend tels qu'ils sont.
//
// Le geste est celui de l'import Zotero : sans `--ecrire`, la commande annonce ce qu'elle
// ferait et n'écrit rien. Le fichier lu n'est jamais modifié — un `My Clippings.txt` est
// lu en octets, une base Kobo est COPIÉE avant d'être ouverte.

import { lireClippings, lireKoboDuDisque, lireCarnet, lireAppleBooks, recueillir, type Lecture } from "./recueil.ts";
import { BaseKoboIllisible, SchemaKoboInattendu } from "./kobo.ts";
import { AppleBooksIntrouvable, SchemaAppleBooksInattendu } from "./apple-books.ts";

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { readFileSync } = await import("node:fs");
  const { migrer } = await import("../modele/migrer.ts");
  const { plainteDeLangue } = await import("../typo/langue.ts");
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } =
    await import("../modele/entree.ts");
  const args = process.argv.slice(2);
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "clippings", "kobo", "carnet", "apple-books", "appareil", "langue", "seulement", "ecrire"],
    "le recueil aurait porté sur un autre fichier, ou n'aurait rien écrit.");
  const arg = lecteur(args);
  const clippings = arg("clippings"), kobo = arg("kobo"), carnet = arg("carnet");
  // `--apple-books` seul lit le Mac où tourne la commande ; suivi d'un dossier, il lit
  // le dossier `Documents` d'Apple Books qu'on lui nomme — une copie, une sauvegarde.
  const iAB = args.indexOf("--apple-books");
  const apresAB = iAB >= 0 ? args[iAB + 1] : undefined;
  const colleAB = args.find((a) => a.startsWith("--apple-books="))?.slice("--apple-books=".length);
  const appleBooks = colleAB !== undefined ? colleAB
    : iAB < 0 ? null : apresAB && !apresAB.startsWith("--") ? apresAB : "";
  const sources = [clippings, kobo, carnet, appleBooks].filter((x) => x !== undefined && x !== null).length;

  if (sources !== 1 || drapeau(args, "help")) {
    console.error(
      "usage : recueillir --clippings \"My Clippings.txt\" [--appareil NOM] [--langue fr] [--ecrire]\n" +
      "        recueillir --kobo KoboReader.sqlite     [--appareil NOM] [--langue fr] [--ecrire]\n" +
      "        recueillir --carnet carnet.html         [--appareil NOM] [--langue fr] [--ecrire]\n" +
      "        recueillir --apple-books [DOSSIER]      [--appareil NOM] [--langue fr] [--ecrire]\n\n" +
      "  Fait entrer les surlignages d'une liseuse comme des citations. Sans --ecrire,\n" +
      "  rien n'est enregistré : la commande annonce ce qu'elle ferait.\n\n" +
      "  Le fichier n'est jamais modifié. La base Kobo est copiée avant d'être lue :\n" +
      "  même ouverte en lecture seule, elle peut écrire à côté d'elle.\n\n" +
      "  --appareil NOM   distingue deux appareils du même genre. Le même surlignage\n" +
      "                   recueilli sous deux noms donne deux citations. Défaut : kindle\n" +
      "                   (carnet compris), kobo ou apple_books\n" +
      "  --seulement TITRE  ne prend que les ouvrages dont le nom contient TITRE. Le reste\n" +
      "                   n'est pas écarté : un recueil suivant le proposera de nouveau\n" +
      "  --langue ÉTIQ.   la langue des textes quand le fichier ne la dit pas — un\n" +
      "                   Kindle ne la dit jamais. Défaut : und, « non déterminée »\n\n" +
      "  Un fichier se recueille autant de fois qu'on veut : rien n'est doublé, rien\n" +
      "  n'est retiré, et une citation corrigée ici depuis reste telle qu'on l'a corrigée.\n" +
      "  Sur un Kindle : « documents/My Clippings.txt ». Sur un Kobo :\n" +
      "  « .kobo/KoboReader.sqlite » à la racine du volume — un dossier caché.\n\n" +
      "  --carnet    le carnet de notes exporté par l'APPLI Kindle (HTML, ou CSV), un livre\n" +
      "              par fichier. Il entre sous l'appareil « kindle », comme le\n" +
      "              My Clippings.txt : un surlignage déjà recueilli n'est pas doublé.\n" +
      "  --apple-books  les surlignages d'Apple Books sur CE Mac. Avec un DOSSIER, celui\n" +
      "              qui contient AEAnnotation/ et BKLibrary/. Les bases sont copiées\n" +
      "              avant d'être lues ; Apple Books peut rester ouvert.");
    process.exit(2);
  }

  const langue = arg("langue") ?? "und";
  const plainte = plainteDeLangue(langue);
  if (plainte) { console.error(plainte); process.exit(2); }
  const ecrire = drapeau(args, "ecrire");

  let lu: Lecture;
  const avant: string[] = [];
  const apres: string[] = [];

  if (clippings || carnet) {
    const f = (clippings ?? carnet)!;
    let octets: Buffer;
    try { octets = readFileSync(f); }
    catch (e) { console.error(`${f} ne se lit pas.\n(${(e as Error).message})`); process.exit(1); }
    lu = clippings ? lireClippings(octets) : lireCarnet(octets);
  } else if (appleBooks !== null) {
    try { lu = await lireAppleBooks(appleBooks || undefined); }
    catch (e) {
      if (!(e instanceof AppleBooksIntrouvable) && !(e instanceof SchemaAppleBooksInattendu)) throw e;
      console.error((e as Error).message);
      process.exit(1);
    }
  } else {
    try { lu = await lireKoboDuDisque(kobo!); }
    catch (e) {
      if (!(e instanceof BaseKoboIllisible) && !(e instanceof SchemaKoboInattendu)) throw e;
      console.error((e as Error).message);
      process.exit(1);
    }
  }

  if (lu.format === "carnet") {
    avant.push(`${carnet} — carnet de l'appli Kindle (${lu.forme}), ${lu.entrees} entrée(s), lu en ${lu.encodage}`);
    apres.push(
      `  signets            ${lu.signets}   — pas des citations`,
      `  notes sans surlignage ${lu.notesSansSurlignage}` +
        (lu.notesSansSurlignage ? "   — gardées nulle part : une note n'est pas un texte cité" : ""),
      `  non reconnues      ${lu.nonReconnues.length}`);
    if (lu.nonReconnues.length) {
      apres.push("", "Entrées non reconnues — ni devinées, ni importées. Leur forme, pour l'ajouter :");
      for (const n of lu.nonReconnues.slice(0, 5)) apres.push(`  n° ${n.rang}  ${n.pourquoi} :  ${n.meta}`);
      if (lu.nonReconnues.length > 5) apres.push(`  … et ${lu.nonReconnues.length - 5} autre(s).`);
    }
  } else if (lu.format === "apple_books") {
    avant.push(`Apple Books — ${lu.lignes} annotation(s) dans la base, lue sur une copie`);
    apres.push(
      `  sans texte         ${lu.sansTexte}   — signets`,
      `  supprimées         ${lu.supprimees}   — qu'Apple Books garde marquées`);
    if (!lu.bibliotheque)
      apres.push("", "La bibliothèque d'Apple Books n'a pas été lue : les ouvrages sont nommés par leur identifiant.");
    else if (lu.livresInconnus)
      apres.push("", `${lu.livresInconnus} livre(s) absent(s) de la bibliothèque : nommés par leur identifiant.`);
    if (lu.absentes.length)
      apres.push("", `Colonnes absentes de cette version d'Apple Books, donc non gardées : ${lu.absentes.join(", ")}`);
  } else if (lu.format === "clippings") {
    avant.push(`${clippings} — ${lu.entrees} entrée(s), lu en ${lu.encodage}`);
    apres.push(
      `  signets            ${lu.signets}   — pas des citations`,
      `  limite de l'éditeur ${lu.limites.length}` +
        (lu.limites.length ? `   — Kindle a refusé d'extraire ; dans : ${lu.limites.slice(0, 3).join(" · ")}` : ""),
      `  remplacés          ${lu.remplaces.length}   — l'ancienne forme d'un surlignage étendu depuis`,
      `  notes sans surlignage ${lu.notesSansSurlignage}` +
        (lu.notesSansSurlignage ? "   — gardées nulle part : une note n'est pas un texte cité" : ""),
      `  non reconnues      ${lu.nonReconnues.length}` + (lu.malformees ? `   (${lu.malformees} malformée(s))` : ""));
    if (lu.nonReconnues.length) {
      apres.push("", "Entrées non reconnues — ni devinées, ni importées. Leur forme, pour l'ajouter :");
      for (const n of lu.nonReconnues.slice(0, 5)) apres.push(`  n° ${n.rang}  ${n.pourquoi} :  ${n.meta}`);
      if (lu.nonReconnues.length > 5) apres.push(`  … et ${lu.nonReconnues.length - 5} autre(s).`);
    }
  } else {
    avant.push(`${kobo} — ${lu.lignes} signet(s) dans la base, lue sur une copie`);
    apres.push(
      `  sans texte         ${lu.sansTexte}   — marque-pages`,
      `  effacés            ${lu.caches}   — que Kobo garde mais n'affiche plus`);
    if (lu.absentes.length)
      apres.push("", `Colonnes absentes de cette version de Kobo, donc non gardées : ${lu.absentes.join(", ")}`);
  }

  const seulement = arg("seulement")?.trim().toLocaleLowerCase();
  const nommes = [...new Set(lu.surlignages.map((s) => s.ouvrage))];
  const laisses = seulement ? nommes.filter((n) => !n.toLocaleLowerCase().includes(seulement)) : [];
  if (seulement && laisses.length === nommes.length) {
    console.error(`aucun ouvrage ne contient « ${arg("seulement")} ». Ceux de cette source :\n` + nommes.map((n) => `  ${n}`).join("\n"));
    process.exit(1);
  }

  const db = baseOuSortirNommee(arg("base"));
  migrer(db);
  const { portee: laPortee, rapport: r, anciens } =
    recueillir(db, lu, { nom: arg("appareil") ?? lu.appareil, langue, ecrire,
                          laisser: Object.fromEntries(laisses.map((n) => [n, true as const])) });
  db.close();

  console.log([
    ...avant,
    `Portée : ${laPortee}`,
    "",
    `  surlignages        ${r.surlignages}` +
      `   (${r.nouveaux} nouveau(x), ${r.inchanges} déjà là, ${r.majes} à jour` +
      (r.preserves ? `, ${r.preserves} corrigé(s) ici, laissé(s) tel(s)` : "") +
      (r.ecartes ? `, ${r.ecartes} supprimé(s) ici, écarté(s)` : "") +
      (r.laisses ? `, ${r.laisses} laissé(s) de côté` : "") + ")",
    `  dont notés         ${r.notes}   — la note du lecteur est gardée à côté, jamais dans le texte`,
    ...apres,
    "",
    `  ouvrages           ${r.ouvrages.total}   (${r.ouvrages.nouveaux.length} nouvelle(s) édition(s), nommée(s) par leur titre)`,
    ...(r.completes ? [`  auteurs            ${r.completes} livre(s) déjà là, sans auteur, reçoivent celui de l'appareil`] : []),
    ...(r.pages ? [`  pages              ${r.pages} citation(s) déjà là reçoivent la page que le fichier donne ; l'emplacement reste`] : []),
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
