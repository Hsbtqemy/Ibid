// IHM-1 — le service local.
//
// Il ne fait que du transport : il écoute, il vérifie qui parle, il passe à la couture,
// il rend. Aucune décision de domaine ne le traverse.
//
// ─── Un service local EST un service ─────────────────────────────────────────
//
// Quatre mesures, et aucune ne suffit seule. Les trois premières sont celles que le
// cadrage avait nommées ; la quatrième s'est imposée en écrivant, et le cadrage ne
// l'avait pas vue.
//
//   1. **N'écouter que sur la boucle locale.** Jamais `0.0.0.0`, qui exposerait la base
//      à tout le réseau local — donc, sur un campus, à des milliers de machines.
//
//   2. **Un jeton tiré au démarrage**, porté par l'adresse que la commande imprime. Une
//      page tierce peut atteindre le port ; elle ne peut pas deviner 256 bits. Il passe
//      ensuite par un COOKIE, posé à l'ouverture de la page : un navigateur n'ajoute pas
//      d'en-tête aux sous-ressources qu'il va chercher tout seul — la feuille de style et
//      les modules partaient donc sans jeton, et se faisaient refuser. Le défaut ne s'est
//      vu qu'en ouvrant un vrai navigateur : `curl` ne demande que ce qu'on lui nomme.
//
//      `SameSite=Strict` est ce qui rend le cookie sûr ici : un navigateur ne l'attache
//      jamais à une requête partie d'un autre site, donc la page tierce qui atteint le
//      port n'en profite pas. `HttpOnly` interdit à tout script de le lire.
//
//   3. **Refuser une origine qui n'est pas la nôtre.** Le jeton protège du devinement,
//      l'origine protège de la requête qu'un navigateur envoie tout seul.
//
//   4. **Refuser un `Host` qui n'est pas le nôtre.** Celle-ci manquait, et elle défait
//      les trois autres si on l'oublie : rien n'empêche un attaquant de faire pointer
//      `mechant.example` vers 127.0.0.1. Le navigateur envoie alors nos requêtes avec
//      `Host: mechant.example`, et considère la réponse comme venant de `mechant.example`
//      — donc sa page peut la LIRE, origine identique à la sienne. C'est le réattachement
//      de nom de domaine, et la seule parade est de refuser un `Host` qu'on ne reconnaît
//      pas.
//
// Ce qu'on protège est le fichier qui porte vingt ans de lectures. Aucune de ces mesures
// ne se rattrape après coup.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { traiter, Refus, type Contexte } from "./api.ts";
import { verrouiller, DejaOuverte } from "./verrou.ts";
import { registre as registreVide, cheminDemande, nomDeBase, type Registre } from "./bases.ts";
import { ouvrirLaBase } from "../../noyau/modele/entree.ts";
import { migrer } from "../../noyau/modele/migrer.ts";
import { creerAttente } from "../../noyau/modele/oceriser.ts";
import type { Executant } from "../../outils/ocr/contrat.ts";

const PUBLIC = join(fileURLToPath(new URL(".", import.meta.url)), "public");
/** Avec le séparateur : sans lui, `startsWith` laisserait passer un dossier VOISIN dont
 *  le nom commence pareil — `public-brouillon` à côté de `public`. Rien n'y mène
 *  aujourd'hui, l'analyse d'adresse repliant les `..` avant nous ; c'est une garde pour
 *  le jour où quelqu'un décodera un chemin avant de le joindre. */
const DANS_PUBLIC = PUBLIC + sep;

/** Les écrans devenus des modes de « Ajouter ». */
const ANCIENS_ECRANS = new Map([["/importer.html", "importer"], ["/oceriser.html", "scanner"]]);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

export type Service = {
  port: number;
  jeton: string;
  url: string;
  /** La base que le service tient MAINTENANT : elle change quand l'écran en change. */
  base: () => { chemin: string; db: DatabaseSync };
  arreter: () => Promise<void>;
};

/** Comparaison à temps constant. Un `===` sur un jeton fuit sa longueur commune, ce qui
 *  est peu — mais la parade coûte une ligne, et la règle « on ne compare pas un secret
 *  avec `===` » vaut mieux qu'un raisonnement au cas par cas. */
function memeJeton(donne: string, attendu: string): boolean {
  const a = Buffer.from(donne), b = Buffer.from(attendu);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Le nom du cookie porte le PORT, et il le faut.
 *
 *  Un cookie ignore le port : `127.0.0.1:4124` et `127.0.0.1:4125` partagent le même
 *  pot. Deux bases ouvertes en même temps — ce que le verrou autorise expressément,
 *  puisqu'il n'interdit que deux services sur LA MÊME base — se chassaient donc l'une
 *  l'autre : la seconde écrasait le cookie de la première, et revenir sur la première
 *  donnait un 403. Une thèse et un cours ouverts côte à côte, c'est-à-dire l'usage
 *  ordinaire.
 *
 *  Le nom distinct ne rend pas le cookie moins partagé — rien ne le peut en HTTP — mais
 *  il l'empêche d'être écrasé, et c'est ce qui manquait. */
const nomDuCookie = (port: number) => `ibid_${port}`;

/** Ce qu'un POST a le droit de porter. Une requête de l'écran tient en quelques
 *  centaines d'octets ; ce plafond n'est pas une optimisation, c'est la borne qui
 *  empêche qu'une page quelconque — ou un doigt sur une touche — fasse grossir la
 *  mémoire du service sans fin. */
const CORPS_MAX = 64 * 1024;
/** Le plafond d'une IMAGE, qui n'est pas celui d'un corps JSON. Une photo de page prise
 *  à la main fait trois à huit mégaoctets ; soixante-quatre kilooctets refuseraient le
 *  cas normal. Un plafond quand même : le service lit le corps en mémoire, et un plafond
 *  qu'on n'a pas posé est un plafond qu'on découvrira le jour où la mémoire manque. */
const IMAGE_MAX = 25 * 1024 * 1024;
/** Les chemins dont le corps est des OCTETS et non du JSON. Par le CHEMIN et non par
 *  l'en-tête `Content-Type` : un en-tête se choisit par l'appelant, et ce qui décide de
 *  la façon dont on lit un corps ne doit pas se décider dehors. */
/** Le plafond d'un FICHIER DE LISEUSE. Un « My Clippings.txt » fait quelques
 *  mégaoctets après des années ; une base Kobo en fait plusieurs dizaines, parce qu'elle
 *  tient tout le catalogue de l'appareil et pas seulement les surlignages. Deux cents
 *  mégaoctets laissent passer les deux, et gardent une borne. */
const LISEUSE_MAX = 200 * 1024 * 1024;
/** Le plafond d'un DOCUMENT de travail, relu pour ses références. Un chapitre avec ses
 *  images pèse quelques mégaoctets ; une thèse entière, illustrée, quelques dizaines. */
const DOCUMENT_MAX = 50 * 1024 * 1024;
const EN_OCTETS = new Map([["/api/ocr/lire", IMAGE_MAX], ["/api/recueillir", LISEUSE_MAX],
                           ["/api/travail/relire", DOCUMENT_MAX]]);

export class CorpsTropGros extends Error {}

/** Le corps d'un POST, en JSON, ou un refus lisible.
 *
 *  Le plafond se vérifie PENDANT la lecture et non après : compter les octets une fois
 *  qu'ils sont en mémoire ne protège de rien. Et `Content-Length` ne sert pas de garde —
 *  il est déclaré par celui qui envoie, donc il ment quand on lui demande de mentir. */
async function lireLeCorps(req: IncomingMessage, plafond = CORPS_MAX,
                           octets = false): Promise<unknown> {
  const morceaux: Buffer[] = [];
  let taille = 0;
  let deborde = false;
  for await (const m of req) {
    taille += (m as Buffer).length;
    // Au-delà du plafond, on cesse de GARDER mais on continue de LIRE, et c'est l'essai
    // qui l'a appris : couper la connexion avec des octets encore en route donne au
    // client un « ECONNRESET » là où il attendait un refus lisible — il n'aura jamais vu
    // le 413 qu'on venait pourtant de lui écrire. Vider le tuyau coûte le temps de le
    // vider, et rien en mémoire.
    if (taille > plafond) { deborde = true; morceaux.length = 0; continue; }
    morceaux.push(m as Buffer);
  }
  if (deborde)
    throw new CorpsTropGros(
      `corps de requête trop gros : le plafond est ${plafond} octets, ${taille} reçus`);
  if (octets) {
    const tout = Buffer.concat(morceaux);
    return tout.length ? new Uint8Array(tout) : undefined;
  }
  const texte = Buffer.concat(morceaux).toString("utf8");
  if (!texte.trim()) return undefined;
  try { return JSON.parse(texte); }
  catch { throw new CorpsTropGros("corps de requête illisible : attendu du JSON"); }
}

function cookie(req: IncomingMessage, port: number): string | null {
  const attendu = nomDuCookie(port);
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [nom, ...reste] = part.trim().split("=");
    if (nom === attendu) return reste.join("=");
  }
  return null;
}

/** Les hôtes que nous reconnaissons comme nous-mêmes. */
const NOTRE_HOTE = (hote: string | undefined, port: number): boolean => {
  if (!hote) return false;
  // `[::1]` porte des crochets : la dernière occurrence des deux-points sépare le port.
  const i = hote.lastIndexOf(":");
  const nom = i > 0 ? hote.slice(0, i) : hote;
  const p = i > 0 ? hote.slice(i + 1) : "";
  if (p && Number(p) !== port) return false;
  return nom === "127.0.0.1" || nom === "localhost" || nom === "[::1]";
};

export async function demarrer(
  db: DatabaseSync,
  o: { base: string; port?: number; executant?: Executant; registre?: Registre; appli?: boolean;
       miseAJour?: Contexte["miseAJour"]; bureau?: Contexte["bureau"] } = { base: ":memory:" },
): Promise<Service> {
  const jeton = randomBytes(32).toString("base64url");
  // L'exécutant se choisit au LANCEMENT, comme la base, et non dans un champ de l'écran :
  // c'est un programme qu'on invoque, et le désigner depuis une page servie serait donner
  // à cette page le droit de lancer ce qu'elle veut. Absent, l'écran d'océrisation le dit
  // et nomme la manœuvre.
  //
  // L'attente vit ici, pour la durée du service : une lecture retenue meurt avec lui, et
  // c'est correct — rien n'a été écrit, rien n'a fui, et la page est toujours chez celui
  // qui la regarde.
  const contexte: Parameters<typeof traiter>[2] & { attente: ReturnType<typeof creerAttente> } =
    { executant: o.executant ?? null, attente: creerAttente(), ...(o.appli ? { appli: true } : {}),
      ...(o.miseAJour ? { miseAJour: o.miseAJour } : {}), ...(o.bureau ? { bureau: o.bureau } : {}) };
  const recentes = o.registre ?? registreVide(null);

  const serveur = createServer((req, res) => { void repondre(req, res); });

  const ecoute = await new Promise<number>((ok, ko) => {
    serveur.once("error", ko);
    // 127.0.0.1 explicitement, et non l'écoute par défaut qui prend toutes les
    // interfaces. C'est la première des quatre mesures, et la seule qui se voit ici.
    serveur.listen(o.port ?? 0, "127.0.0.1", () => {
      const a = serveur.address();
      ok(typeof a === "object" && a ? a.port : 0);
    });
  });

  // Le verrou APRÈS l'écoute : il enregistre le port, donc il faut le connaître. Et s'il
  // refuse, le serveur qu'on vient d'ouvrir se referme — on ne laisse pas un port pris
  // par un service qui n'ouvrira jamais la base.
  let rendreVerrou: () => void;
  try {
    rendreVerrou = verrouiller(o.base, ecoute);
  } catch (e) {
    await new Promise<void>((ok) => serveur.close(() => ok()));
    throw e;
  }

  const origineAttendue = `http://127.0.0.1:${ecoute}`;

  // ─── la base tenue, et le changement sur place ───
  //
  // Mutable, et c'est le seul état du service qui le soit : l'écran peut changer de base.
  // Chaque requête lit la base au moment où elle arrive.
  let tenue = { chemin: o.base, db, rendreVerrou };
  recentes.noter(o.base);

  /** Changer de base : le verrou de la NOUVELLE d'abord, puis l'ouverture et la
   *  migration, et seulement alors l'ancienne se ferme. Si quoi que ce soit refuse en
   *  route, l'ancienne reste ouverte et rien n'a bougé — on ne se retrouve jamais sans
   *  base, ni avec deux. */
  function changer(tape: string, creer: boolean) {
    const chemin = cheminDemande(tape, { creer, aCoteDe: tenue.chemin });
    if (!creer && tenue.chemin !== ":memory:" && resolve(chemin) === resolve(tenue.chemin))
      return;
    let rendre: () => void;
    try { rendre = verrouiller(chemin, ecoute); }
    catch (e) {
      // Le refus nomme l'autre service et son adresse : c'est « aller à l'autre fenêtre ».
      if (e instanceof DejaOuverte) throw new Refus(e.message);
      throw e;
    }
    let nouvelle: DatabaseSync;
    try {
      nouvelle = ouvrirLaBase(chemin).db;
      migrer(nouvelle);
    } catch (e) {
      rendre();
      throw e;
    }
    const ancienne = tenue;
    tenue = { chemin, db: nouvelle, rendreVerrou: rendre };
    // Une lecture d'océrisation en attente appartenait à l'autre base : elle ne survit pas.
    contexte.attente = creerAttente();
    ancienne.rendreVerrou();
    ancienne.db.close();
    recentes.noter(chemin);
  }

  contexte.bases = {
    ouverte: () => ({
      chemin: tenue.chemin === ":memory:" ? tenue.chemin : resolve(tenue.chemin),
      nom: tenue.chemin === ":memory:" ? "en mémoire" : nomDeBase(tenue.chemin),
    }),
    recentes: () => recentes.lister(),
    changer,
    oublier: (chemin: string) => recentes.oublier(chemin),
  };

  function refuser(res: ServerResponse, statut: number, message: string) {
    res.writeHead(statut, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ erreur: message }));
  }

  async function repondre(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // Rien de cette application n'a sa place dans le cache d'un navigateur, et surtout
    // pas une adresse qui porte un jeton.
    res.setHeader("Cache-Control", "no-store");
    // Aucune page n'a à nous encadrer, et aucun script tiers à s'exécuter chez nous.
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");

    if (!NOTRE_HOTE(req.headers.host, ecoute))
      return refuser(res, 403, "hôte inattendu");

    const origine = req.headers.origin;
    if (origine !== undefined && origine !== origineAttendue)
      return refuser(res, 403, "origine inattendue");

    const url = new URL(req.url ?? "/", origineAttendue);

    // Trois chemins pour le même secret, et chacun a sa raison : l'ADRESSE à l'ouverture
    // de la page, seul moment où le navigateur n'a pas encore notre code ; le COOKIE
    // ensuite, parce qu'un navigateur ne met aucun en-tête sur les sous-ressources qu'il
    // va chercher lui-même ; l'EN-TÊTE pour ce qui appelle sans navigateur.
    const parAdresse = url.searchParams.get("jeton");
    // `||` et non `??`, et c'est l'écran qui l'a appris : une page ouverte par un LIEN
    // n'a plus le jeton dans son adresse, et le code qui lit `?jeton=` y trouve une
    // chaîne vide. Posée telle quelle dans l'en-tête, elle n'est pas `undefined` — donc
    // `??` s'arrêtait dessus et le cookie, qui portait pourtant le bon jeton, n'était
    // jamais regardé. Un 403 sur une page dont tout était en ordre. Troisième fois que
    // cette distinction mord dans ce dépôt.
    const donne = String(req.headers["ibid-jeton"] || parAdresse || cookie(req, ecoute) || "");
    if (!memeJeton(donne, jeton)) {
      const message = "jeton absent ou faux — rouvrir l'adresse que la commande a imprimée";
      // Un navigateur qui demande une PAGE reçoit une page : un objet JSON brut dans un
      // onglet se lit comme une panne, pas comme un refus. L'API, elle, garde son JSON.
      if (!url.pathname.startsWith("/api/") && /text\/html/.test(req.headers.accept ?? "")) {
        res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
        res.end("<!doctype html><html lang=\"fr\"><meta charset=\"utf-8\"><title>Ibid — accès refusé</title>" +
          "<body style=\"font-family:sans-serif;max-width:36em;margin:4em auto;line-height:1.5\">" +
          "<h1>Cette adresse n'ouvre pas Ibid</h1>" +
          "<p>Il lui manque le jeton de la session, ou il n'est plus le bon : le service a pu être relancé.</p>" +
          "<p>Rouvrir l'adresse complète que <code>npm run coque</code> a imprimée dans le terminal — " +
          "celle qui se termine par <code>?jeton=…</code>.</p></body></html>");
        return;
      }
      return refuser(res, 403, message);
    }

    // Posé dès que l'adresse l'a porté : la page qui suit ira chercher sa feuille de
    // style et ses modules toute seule, sans rien pouvoir y ajouter.
    if (parAdresse)
      res.setHeader("Set-Cookie",
        `${nomDuCookie(ecoute)}=${jeton}; Path=/; HttpOnly; SameSite=Strict`);

    if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "POST")
      return refuser(res, 405, `méthode ${req.method} non servie`);

    // Un POST ne sert QUE l'API. Les fichiers de l'écran se lisent ; leur poster quelque
    // chose n'a aucun sens, et laisser passer une méthode sur un chemin qui l'ignore est
    // une surface d'entrée de plus pour rien.
    if (req.method === "POST" && !url.pathname.startsWith("/api/"))
      return refuser(res, 405, "POST ne sert que l'API");

    if (url.pathname.startsWith("/api/")) {
      let corpsRecu: unknown;
      if (req.method === "POST") {
        const brut = EN_OCTETS.get(url.pathname);
        try { corpsRecu = await lireLeCorps(req, brut ?? CORPS_MAX, brut !== undefined); }
        catch (e) { return refuser(res, 413, (e as Error).message); }
      }
      try {
        const { statut, corps } = await traiter(tenue.db, {
          methode: req.method, chemin: url.pathname, parametres: url.searchParams,
          ...(corpsRecu === undefined ? {} : { corps: corpsRecu }),
        }, contexte);
        res.writeHead(statut, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(corps));
      } catch (e) {
        // Ce qui arrive ici n'était pas prévu : on le dit sans le déguiser, et on le
        // laisse sur la console du service, qui est celle de qui l'a lancé.
        console.error(e);
        refuser(res, 500, (e as Error).message);
      }
      return;
    }

    // ─── les fichiers de l'écran ───
    // Un signet d'avant l'écran « Ajouter » ouvre le bon mode, et garde le reste de sa
    // requête — le jeton compris.
    const mode = ANCIENS_ECRANS.get(url.pathname);
    if (mode) {
      const vers = new URLSearchParams(url.search);
      vers.set("mode", mode);
      res.writeHead(302, { Location: `/saisir.html?${vers}` });
      return void res.end();
    }
    const demande = url.pathname === "/" ? "/index.html" : url.pathname;
    // `normalize` puis vérification du préfixe : sans elle, `/../../ibid.db` sort du
    // dossier public et sert la base elle-même.
    const fichier = normalize(join(PUBLIC, demande));
    if (!fichier.startsWith(DANS_PUBLIC)) return refuser(res, 403, "hors du dossier public");
    try {
      const contenu = await readFile(fichier);
      const ext = fichier.slice(fichier.lastIndexOf("."));
      res.writeHead(200, { "Content-Type": TYPES[ext] ?? "application/octet-stream" });
      res.end(req.method === "HEAD" ? undefined : contenu);
    } catch {
      refuser(res, 404, `rien à cette adresse : ${url.pathname}`);
    }
  }

  return {
    port: ecoute,
    jeton,
    url: `${origineAttendue}/?jeton=${jeton}`,
    base: () => ({ chemin: tenue.chemin, db: tenue.db }),
    arreter: async () => {
      tenue.rendreVerrou();
      serveur.closeAllConnections();
      await new Promise<void>((ok) => serveur.close(() => ok()));
    },
  };
}

// ─── ligne de commande ────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../../noyau/modele/migrer.ts");
  const { DejaOuverte } = await import("./verrou.ts");

  const args = process.argv.slice(2);
  const { baseOuSortir, baseDemandee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../../noyau/modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "executant", "port"],
    "l'écran se serait ouvert sur une autre base, un autre port, ou sans exécutant.");
  const arg = lecteur(args);

  if (drapeau(args, "help")) {
    console.error(
      "usage : coque [--base FICHIER] [--port N]\n\n" +
      "  Ouvre la base et sert un écran sur la boucle locale. L'adresse imprimée porte\n" +
      "  un jeton tiré au démarrage : c'est elle qu'il faut ouvrir, et elle seule.\n\n" +
      "  Le service n'écoute que sur 127.0.0.1, refuse une origine ou un hôte qui ne\n" +
      "  sont pas les siens, et ne s'ouvre pas deux fois sur la même base — un seul\n" +
      "  écrivain, c'est ce qui fait tenir les garanties du noyau.\n\n" +
      "  --base FICHIER      défaut : ibid.db\n" +
      "  --port N            défaut : un port libre, tiré par le système\n" +
      "  --executant CHEMIN  le programme qui océrise, décrit en JSON. Sans lui,\n" +
      "                      l'écran de saisie marche et celui d'océrisation le dit.");
    process.exit(2);
  }

  const base = baseDemandee(arg("base"));
  const db = baseOuSortir(base);
  migrer(db);

  // `Number("abc")` rend NaN, et `listen(NaN)` sort en ERR_SOCKET_BAD_PORT sous une pile
  // d'appels. Un port se tape à la main : la faute de frappe est le cas normal.
  const portDemande = arg("port");
  let port: number | undefined;
  if (portDemande !== undefined) {
    port = Number(portDemande);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      console.error(`« ${portDemande} » n'est pas un port : un entier de 0 à 65535, ` +
                    "et 0 pour en laisser choisir un.");
      db.close();
      process.exit(2);
    }
  }

  // L'exécutant est lu ICI, au lancement, et un fichier de travers arrête la commande
  // plutôt que de se découvrir à la première page — devant une image et une salle de
  // lecture qu'on va quitter.
  let executant: Executant | undefined;
  if (arg("executant")) {
    const { executant: lireExecutant, ExecutantIllisible } =
      await import("../../outils/ocr/contrat.ts");
    try { executant = lireExecutant(arg("executant")!); }
    catch (e) {
      if (!(e instanceof ExecutantIllisible)) throw e;
      console.error((e as Error).message);
      db.close();
      process.exit(2);
    }
  }

  let service;
  try {
    const { registre, registreParDefaut } = await import("./bases.ts");
    service = await demarrer(db, { base, port, registre: registre(registreParDefaut()),
                                   ...(executant ? { executant } : {}) });
  } catch (e) {
    if (!(e instanceof DejaOuverte)) throw e;
    console.error(e.message);
    db.close();
    process.exit(1);
  }

  console.log([
    `ibid sert ${base} :`,
    "",
    `  ${service!.url}`,
    "",
    "Cette adresse porte le jeton de cette session — elle ne vaut que pour elle, et",
    "elle s'éteint avec le service. Ctrl+C pour arrêter.",
  ].join("\n"));

  const fermer = () => {
    // La base tenue MAINTENANT, qui n'est plus forcément celle du lancement.
    const tenueAlaFin = service!.base().db;
    void service!.arreter().then(() => { tenueAlaFin.close(); process.exit(0); });
  };
  process.on("SIGINT", fermer);
  process.on("SIGTERM", fermer);
}
