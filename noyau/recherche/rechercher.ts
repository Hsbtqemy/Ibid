// RCH-1 — la ligne de commande de la recherche.
//
// Elle est l'endroit où l'invariant 7 se voit ou ne se voit pas. Un total juste caché
// sous une page de cinquante lignes ne sert à rien si l'écran ne dit pas qu'il y en a
// trois cents : c'est l'affichage qui ment, pas la requête.

import { migrer } from "../modele/migrer.ts";
import { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, valeurs, rangs }
  from "../modele/entree.ts";
import { parLibelle as tagParLibelle } from "../modele/concepts.ts";
import { designerCollection } from "../modele/collections.ts";
import { oeuvreDeLibelle, personneDeLibelle } from "../modele/oeuvres.ts";
import { RoleInconnue, AutoriteInconnue } from "../modele/saisie.ts";
import { chercher, RechercheVide, AdresseIndicible, ORDRES, type Reponse, type Sens } from "./chercher.ts";
import { COLONNES_TRIABLES } from "./colonnes.ts";
import { ManqueInconnu, TexteIndicible, type Predicat } from "./predicat.ts";
import { auteurDeLibelle } from "./auteurs.ts";
import { annoncerLocator } from "../rendu/formes.ts";
import {
  enregistrer, recherches, parLibelle as rechercheParLibelle, rejouer, supprimerRecherche,
} from "./sauvegardees.ts";

const args = process.argv.slice(2);
const arg = lecteur(args);
/** Un axe se répète : `--tag a --tag b` coche deux cases de la même liste. Par
 *  `valeurs`, qui lit AUSSI la forme collée — celui d'ici ne la voyait pas, et le
 *  critère disparaissait sans un mot. */
const tous = (n: string) => valeurs(args, n);

/** Les options qui prennent une valeur, énumérées plutôt que devinées.
 *
 *  Sans cette liste, ce qui suit une option était compté comme du texte à chercher — ou,
 *  pire et c'est ce qui est arrivé, le texte placé après une option n'était plus vu du
 *  tout : `chercher --base x "copie"` cherchait sans le mot, et rendait donc PLUS que
 *  ce qu'on demandait, en silence. Un critère qui s'évapore est le défaut qu'on redoute
 *  le plus ici : la liste reste plausible. */
const AVEC_VALEUR = new Set([
  "tag", "dans", "langue", "page", "depuis", "sauver", "note", "rejouer", "oublier",
  "base", "texte", "oeuvre", "auteur", "traducteur",
  "systeme", "composantes", "jusqu-a", "libelle", "moteur", "claim", "role", "autorite",
  "trier", "sens", "sans",
]);

// UNE OPTION MAL TAPÉE ENTRAIT DANS LA REQUÊTE. `chercher --lange fr "Chante"` cherchait
// « fr Chante » : le nom inconnu était sauté, sa valeur comptée comme un mot. La réponse
// « rien » était alors indiscernable de « votre citation n'y est pas ». C'est l'invariant 7
// pris à revers — la liste est intègre, mais d'une question qu'on n'a pas posée. Et le
// commentaire d'`AVEC_VALEUR` juste au-dessus décrit la moitié du problème depuis le début.
refuserLesInconnues(args, [...AVEC_VALEUR, "recherches", "strict", "a-verifier", "accents", "malgre-la-synchro"],
  "sa valeur serait devenue un mot de la requête, et « rien » aurait voulu dire\n" +
  "« rien pour une question que vous n'avez pas posée ».");

/** Ce qui n'est ni une option ni la valeur d'une option. */
function positionnels(): string[] {
  const libres: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--")) { if (AVEC_VALEUR.has(a.slice(2))) i++; continue; }
    libres.push(a);
  }
  return libres;
}

if (drapeau(args, "help") || args.length === 0) {
  console.error(
    "usage : chercher \"des mots\" [--tag LIBELLÉ] [--dans COLLECTION] [--langue fr]\n" +
    "                 [--oeuvre TITRE] [--auteur NOM] [--traducteur NOM]\n" +
    "                 [--systeme ID --composantes \"7\" [--jusqu-a \"7 541\"]]\n" +
    "                 [--sans auteur|titre|tag] [--a-verifier] [--moteur NOM] [--claim \"mots\"]\n" +
    "                 [--role translation] [--autorite own]\n" +
    "        chercher --sauver \"mes citations sur la mimèsis\"\n" +
    "        chercher --recherches               |  --rejouer LIBELLÉ\n\n" +
    "  Le texte se cherche sans accents ni casse, et une expression entière cherche\n" +
    "  la locution exacte. --accents garde les accents et les esprits. L'unité de résultat est la CITATION, jamais la version :\n" +
    "  un passage qui existe en grec et en traduction ne sort pas deux fois.\n\n" +
    "  --accents               le texte cherché garde ses accents et ses esprits :\n" +
    "                          ἤ ne rend plus ἥ. La casse reste indifférente\n" +
    "  --tag LIBELLÉ           répétable ; l'héritage du thésaurus est compris\n" +
    "  --strict                sans l'héritage : ce qui est affecté à ce nœud\n" +
    "  --dans LIBELLÉ          une collection ; répétable\n" +
    "  --langue ÉTIQUETTE      fr, grc, hbo… ; répétable, comparée sur sa base\n" +
    "  --oeuvre TITRE          les citations de cette œuvre ; répétable\n" +
    "  --auteur NOM            celles des œuvres de cet auteur ; répétable. L'auteur,\n" +
    "                          pas le traducteur — npm run oeuvres les liste\n" +
    "  --traducteur NOM        les versions qu'il a faites ; répétable. Ce qui sort est\n" +
    "                          SA traduction, pas le texte de base du passage\n" +
    "  --systeme ID            un lieu dans l'œuvre, avec --composantes \"514 a\" et\n" +
    "                          --jusqu-a \"517 a\" — les mêmes rangs qu'à la saisie. La\n" +
    "                          liste sort alors DANS L'ORDRE DU TEXTE. Une cote (papyrus)\n" +
    "                          se cherche par --libelle, à l'identique\n" +
    "  --sans CHAMP            auteur, titre ou tag : les citations où rien n'est noté ;\n" +
    "                          répétable, et alors tous manquent à la fois\n" +
    "  --a-verifier            ce qu'une machine a lu et que personne n'a relu\n" +
    "  --moteur NOM            ce que ce moteur a lu, relu ou non — tesseract, …\n" +
    "  --claim \"mots\"          dans ce que les usages servent à établir ; casse\n" +
    "                          indifférente, accents tels quels\n" +
    "  --role MOT              original, translation, transliteration, modernized ;\n" +
    "                          répétable. Ce qui sort est LA version de ce rôle\n" +
    "  --autorite MOT          published, own, unpublished_other ; répétable.\n" +
    "                          « Mes traductions personnelles » : --role translation\n" +
    "                          --autorite own\n" +
    "  --page N                combien de lignes (défaut 20). Le total, lui, est exact\n" +
    "  --depuis N              la suite\n" +
    "  --trier COLONNE         texte (l'ordre du livre), recent, ou une colonne :\n" +
    `                          ${COLONNES_TRIABLES.join(", ")}\n` +
    "  --sens desc             la même liste, à l'envers\n\n" +
    "  --sauver LIBELLÉ        enregistre CETTE recherche sous ce nom\n" +
    "  --recherches            les recherches enregistrées\n" +
    "  --rejouer LIBELLÉ       rejoue l'une d'elles, sur la base d'aujourd'hui\n" +
    "  --oublier LIBELLÉ       la jette ; aucune citation ne disparaît\n" +
    "  --base FICHIER          défaut : ibid.db");
  process.exit(2);
}

/** Une borne tapée à la main. `Number("abc")` descendait jusqu'à SQLite, qui répondait
 *  « datatype mismatch » — un message de moteur de base de données pour une faute de
 *  frappe. */
const borne = (nom: string, defaut: number): number => {
  const brut = arg(nom);
  if (brut === undefined) return defaut;
  const n = Number(brut);
  if (!Number.isFinite(n) || n < 0) {
    console.error(`--${nom} attend un nombre, et « ${brut} » n'en est pas un.`);
    process.exit(2);
  }
  return Math.trunc(n);
};

/** Le tri, vérifié avant d'ouvrir la base : une faute de frappe se dit sans la lire. */
const tri: { ordre?: string; sens?: Sens } = (() => {
  const ordre = arg("trier"), sens = arg("sens");
  const refuser = (m: string): never => { console.error(m); process.exit(2); };
  if (ordre !== undefined && !ORDRES.includes(ordre))
    refuser(`--trier ne connaît pas « ${ordre} ». Les colonnes : ${ORDRES.join(", ")}.`);
  if (sens !== undefined && sens !== "asc" && sens !== "desc")
    refuser(`--sens attend asc ou desc, et « ${sens} » n'en est pas un.`);
  if (sens !== undefined && (ordre === undefined || ordre === "recent"))
    refuser("--sens va avec --trier et une colonne.");
  return { ...(ordre ? { ordre } : {}), ...(sens ? { sens: sens as Sens } : {}) };
})();

const db = baseOuSortirNommee(arg("base"));
migrer(db);
const fin = (code = 0) => { db.close(); process.exit(code); };
const court = (t: string, n = 110) => `${t.slice(0, n)}${t.length > n ? "…" : ""}`;

/** Un libellé tapé à la main devient un identifiant, ou la commande s'arrête. Deviner
 *  ferait chercher autre chose que ce qui a été demandé, et sans le dire. */
const idsDe = (libelles: string[], quoi: "tag" | "collection" | "oeuvre" | "auteur" | "traducteur") => {
  const ids: string[] = [];
  for (const l of libelles) {
    // La collection se DÉSIGNE — libellé, identifiant ou fragment —, comme aux trois
    // autres portes. Les autres axes restent au libellé exact : les rapprocher est un
    // geste à part, noté plutôt que fait en passant.
    const trouve = quoi === "tag" ? tagParLibelle(db, l)
      : quoi === "collection" ? (() => {
          try { return designerCollection(db, l); } catch { return null; }
        })()
      : quoi === "oeuvre" ? oeuvreDeLibelle(db, l)
      : (quoi === "auteur" ? auteurDeLibelle(db, l) : null) ?? personneDeLibelle(db, l);
    if (!trouve) {
      console.error({ tag: `Aucun tag « ${l} ».`, collection: `Aucune collection « ${l} ».`,
                      oeuvre: `Aucune œuvre « ${l} ». Les lister : npm run oeuvres`,
                      auteur: `Aucune personne « ${l} ». Les lister : npm run oeuvres`,
                      traducteur: `Aucune personne « ${l} ». Les lister : npm run oeuvres` }[quoi]);
      fin(1);
    }
    ids.push(trouve!.id);
  }
  return ids;
};

function afficher(r: Reponse, quoi: string, depuis: number) {
  if (r.avertissement) console.error(`${r.avertissement}\n`);
  if (r.total === 0) { console.log(`Rien pour ${quoi}.`); return; }
  if (!r.trouvailles.length) {
    // Le total sans les lignes, c'est l'écran qui ment alors que la requête disait
    // vrai : on a dépassé la fin, et rien ne le disait.
    console.log(`${r.total} citation(s) pour ${quoi}, mais aucune au-delà de la ${depuis}e.`);
    return;
  }

  for (const t of r.trouvailles) {
    console.log(court(t.texte));
    const marges = [
      t.source ?? "source non identifiée",
      t.adresse,
      // Une COPIE de la règle vivait ici, et elle n'en tenait que la moitié : la page
      // s'annonçait, l'emplacement Kindle et le CFI d'EPUB sortaient nus. C'est la faute
      // que ce dépôt répare partout ailleurs — une règle en deux exemplaires diverge.
      t.locator ? annoncerLocator(t.locator, t.typeLocator) : null,
      t.langue,
      // Le dire plutôt que de le taire : la citation est là dans deux langues, et une
      // seule ligne pourrait faire croire qu'on a perdu l'autre.
      t.versions > 1 ? `${t.versions} versions répondent` : null,
      // L'invariant 7 sur la même ligne que le reste : ce qui est approchant s'annonce.
      t.aVerifier ? "à vérifier" : null,
    ].filter(Boolean);
    console.log(`  — ${marges.join(" · ")}`);
    // Les deux versions : ce qui a répondu est une traduction, et la citation est le
    // passage. Le texte de base vient dessous, avec sa langue, pour qu'on lise les mots
    // de Chambry ET le grec qu'ils traduisent.
    if (t.base) console.log(`  = ${court(t.base.texte)}  [${t.base.langue}]`);
  }

  // Le compte porte sur les CITATIONS, et il est exact même quand la page ne l'est pas.
  console.log(`\n${r.total} citation(s) pour ${quoi}.`);
  if (r.tronquee)
    // `depuis + montrées`, et non `montrées` : à la deuxième page, la commande
    // proposait de repartir de là où elle venait de commencer. On tournait en rond.
    console.log(`Cette page en montre ${r.trouvailles.length}, à partir de la ${depuis + 1}e.` +
                `  La suite : --depuis ${depuis + r.trouvailles.length}`);
}

const libelle = (p: Predicat, texte?: string) => [
  texte ? `« ${texte} »${p.accentsExacts ? ", accents exacts" : ""}` : null,
  tous("tag").length ? `tag ${tous("tag").join(" ou ")}` : null,
  tous("dans").length ? `collection ${tous("dans").join(" ou ")}` : null,
  tous("oeuvre").length ? `œuvre ${tous("oeuvre").join(" ou ")}` : null,
  tous("auteur").length ? `auteur ${tous("auteur").join(" ou ")}` : null,
  tous("traducteur").length ? `traduction de ${tous("traducteur").join(" ou ")}` : null,
  p.sans?.length ? p.sans.map((m) => `sans ${m}`).join(" et ") : null,
  p.adresse ? `en ${p.adresse.systeme} ${p.adresse.libelle ?? (p.adresse.debut ?? []).join(" ")}` +
              `${p.adresse.fin ? `–${p.adresse.fin.join(" ")}` : ""}` : null,
  p.aVerifier ? "à vérifier" : null,
  p.moteur ? `lu par ${p.moteur}` : null,
  p.claim ? `claim « ${p.claim} »` : null,
  p.roles?.length ? `rôle ${p.roles.join(" ou ")}` : null,
  p.autorites?.length ? `autorité ${p.autorites.join(" ou ")}` : null,
  p.langues?.length ? `en ${p.langues.join(" ou ")}` : null,
].filter(Boolean).join(", ") || "cette recherche";

// ─── les recherches enregistrées ──────────────────────────────────────────────

if (drapeau(args, "recherches")) {
  const liste = recherches(db);
  if (!liste.length) console.log("Aucune recherche enregistrée. En sauver une : --sauver \"…\"");
  for (const r of liste) {
    const p = r.predicat;
    console.log(`  ${r.label}${r.note ? `  — ${r.note}` : ""}`);
    console.log(`      ${[
      p.texte ? `« ${p.texte} »${p.accentsExacts ? ", accents exacts" : ""}` : null,
      p.concepts?.length ? `${p.concepts.length} tag(s)${p.conceptsStricts ? ", sans l'héritage" : ""}` : null,
      p.collections?.length ? `${p.collections.length} collection(s)` : null,
      p.oeuvres?.length ? `${p.oeuvres.length} œuvre(s)` : null,
      p.auteurs?.length ? `${p.auteurs.length} auteur(s)` : null,
      p.traducteurs?.length ? `${p.traducteurs.length} traducteur(s)` : null,
      p.sans?.length ? p.sans.map((m) => `sans ${m}`).join(", ") : null,
      p.adresse ? `en ${p.adresse.systeme}` : null,
      p.aVerifier ? "à vérifier" : null,
      p.moteur ? `lu par ${p.moteur}` : null,
      p.claim ? `claim « ${p.claim} »` : null,
      p.roles?.length ? p.roles.join(", ") : null,
      p.autorites?.length ? p.autorites.join(", ") : null,
      p.langues?.length ? p.langues.join(", ") : null,
    ].filter(Boolean).join(" · ")}`);
  }
  fin();
}

const oublie = arg("oublier");
if (oublie) {
  const r = rechercheParLibelle(db, oublie);
  if (!r) { console.error(`Aucune recherche « ${oublie} ».`); fin(1); }
  supprimerRecherche(db, r!.id);
  console.log(`« ${r!.label} » oubliée. Aucune citation n'a bougé : une question qu'on jette`);
  console.log("n'emporte pas ses réponses.");
  fin();
}

const rejoue = arg("rejouer");
if (rejoue) {
  const r = rechercheParLibelle(db, rejoue);
  if (!r) { console.error(`Aucune recherche « ${rejoue} ».`); fin(1); }
  // Refaite, jamais relue : c'est ce qui fait qu'elle intègre les citations ajoutées
  // depuis qu'on l'a écrite.
  const depuis = borne("depuis", 0);
  afficher(rejouer(db, r!.id, { page: borne("page", 20), depuis, ...tri }), `« ${r!.label} »`, depuis);
  fin();
}

// ─── une recherche neuve ──────────────────────────────────────────────────────

// L'argument libre est le texte cherché : c'est le geste le plus fréquent, et l'obliger
// à porter un drapeau le rendrait moins immédiat.
const libres = positionnels();
if (libres.length > 1) {
  // Deux mots non guillemetés sont presque toujours une locution qu'on a oublié de
  // guillemeter. En prendre un et taire l'autre chercherait autre chose que ce qui a
  // été demandé — et rendrait plus de résultats, pas moins.
  console.error(`${libres.length} textes donnés : ${libres.map((l) => `« ${l} »`).join(", ")}.`);
  console.error("Une recherche porte sur un texte ; mettre la locution entre guillemets.");
  fin(2);
}
const texte = libres[0] ?? arg("texte");

if (drapeau(args, "accents") && !texte?.trim()) {
  // Sans texte, l'option ne qualifierait rien, et la recherche rendrait le reste des
  // critères comme si on n'avait rien demandé de plus. Le dire plutôt que de l'ignorer.
  console.error("--accents qualifie un texte cherché, et il n'y en a pas.");
  fin(2);
}

const predicat: Predicat = {
  texte,
  ...(drapeau(args, "accents") ? { accentsExacts: true } : {}),
  concepts: idsDe(tous("tag"), "tag"),
  conceptsStricts: drapeau(args, "strict"),
  collections: idsDe(tous("dans"), "collection"),
  langues: tous("langue"),
  oeuvres: idsDe(tous("oeuvre"), "oeuvre"),
  auteurs: idsDe(tous("auteur"), "auteur"),
  traducteurs: idsDe(tous("traducteur"), "traducteur"),
  sans: tous("sans"),
  ...(drapeau(args, "a-verifier") ? { aVerifier: true } : {}),
  ...(arg("moteur") ? { moteur: arg("moteur") } : {}),
  ...(arg("claim") ? { claim: arg("claim") } : {}),
  roles: tous("role"),
  autorites: tous("autorite"),
  // Les mêmes mots qu'à la saisie — `rangs` lit « 514 a » comme `citer` —, et pas
  // `--page`, qui est ici la taille de la page de résultats.
  ...(arg("systeme") || rangs(arg("composantes")).length || rangs(arg("jusqu-a")).length || arg("libelle")
    ? { adresse: {
        systeme: arg("systeme") ?? "",
        ...(rangs(arg("composantes")).length ? { debut: rangs(arg("composantes")) } : {}),
        ...(rangs(arg("jusqu-a")).length ? { fin: rangs(arg("jusqu-a")) } : {}),
        ...(arg("libelle") ? { libelle: arg("libelle") } : {}),
      } }
    : {}),
};
if (predicat.adresse && !predicat.adresse.systeme) {
  // LE MÊME MOT QUE LES AUTRES PORTES, et sans nommer d'option : ce refus vivait ici en
  // copie, avec la formule « --systeme manque » que la saisie et la coque ont quittée le
  // 22 septembre — une option de ligne de commande dans un message que l'écran affiche
  // aussi. La chose porte le même nom des deux côtés ; l'option, non.
  console.error("adresse incomplète : un lieu du texte demande son système.\n" +
                "  · le système manque — stephanus, book-line, diels-kranz…");
  fin(2);
}

const depuis = borne("depuis", 0);
let reponse: Reponse;
try {
  reponse = chercher(db, predicat, { page: borne("page", 20), depuis, ...tri });
} catch (e) {
  if (e instanceof TexteIndicible || e instanceof AdresseIndicible || e instanceof ManqueInconnu
      || e instanceof RoleInconnue || e instanceof AutoriteInconnue) { console.error(e.message); fin(2); }
  if (!(e instanceof RechercheVide)) throw e;
  console.error("Une recherche sans aucun critère n'en est pas une : donner des mots,");
  console.error("un --tag, une --dans, une --langue, une --oeuvre, un --auteur, un --traducteur,");
  console.error("une adresse, un --sans, --a-verifier, un --moteur, un --claim, un --role ou une --autorite.");
  fin(2);
}

afficher(reponse!, libelle(predicat, texte), depuis);

const sauve = arg("sauver");
if (sauve) {
  const r = enregistrer(db, sauve, predicat, { note: arg("note") });
  console.log(`\nEnregistrée sous « ${r.label} ». La rejouer : --rejouer "${r.label}"`);
  console.log("Elle intégrera les citations ajoutées d'ici là, et survivra au renommage");
  console.log("des tags qu'elle utilise — c'est un prédicat, pas une liste.");
}

db.close();
