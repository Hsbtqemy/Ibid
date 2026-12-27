// IHM-2 — le greffon Zotero.
//
// La seconde coque d'Ibid, et la première qui vit dans le logiciel d'un autre. Elle ne
// fait que trois choses dans cette première tranche : ouvrir la base, y faire entrer les
// annotations de la bibliothèque, et montrer sous chaque document ce qu'Ibid en tient.
// Tout ce qui se décide se décide dans le noyau, qui est chargé tel quel.
//
// Ce module est le point d'entrée du paquet. `bootstrap.js` le charge dans sa portée, et
// appelle les quatre fonctions du cycle de vie de Zotero : `demarrer`, `fenetre`,
// `quitterFenetre`, `arreter`. Rien ne s'exécute au chargement — Zotero peut charger le
// greffon avant d'avoir fini de démarrer.

import type { DatabaseSync } from "node:sqlite";
import { habiller, type ConnexionMoz } from "./base.ts";
import { LecteurInterne, compteZotero, bibliothequeVisee, type ZoteroLu, type ItemZotero } from "./lecteur-interne.ts";
import { resumer } from "./resume.ts";
import { migrer, type Migration } from "../../noyau/modele/migrer.ts";
import { importer, autresBibliotheques } from "../../noyau/zotero/importer.ts";
import { citationsDeLaNotice, type CitationDeNotice } from "../../noyau/zotero/notice.ts";
import { nomDeLaPortee } from "../../noyau/zotero/cache.ts";

// Posées par la construction du paquet : les migrations voyagent DANS le greffon, il n'y
// a pas de dossier à lire à côté.
declare const IBID_MIGRATIONS: Migration[];

// ─── ce que Zotero fournit, et dont on se sert ───────────────────────────────

type ItemAffiche = ItemZotero & {
  isRegularItem(): boolean;
  isAttachment(): boolean;
  isAnnotation(): boolean;
  isNote(): boolean;
  parentItem?: ItemAffiche | false | null;
};

/** Ce qu'on touche du DOM. Le contrôle de types du dépôt n'a pas la bibliothèque DOM —
 *  le noyau n'en a pas l'usage —, et cinq membres ne la justifient pas. */
export type Noeud = {
  ownerDocument: { createElementNS(ns: string, nom: string): Noeud };
  textContent: string | null;
  className: string;
  setAttribute(nom: string, valeur: string): void;
  append(...enfants: Noeud[]): void;
  replaceChildren(...enfants: Noeud[]): void;
};

type Fenetre = {
  document: { querySelector(s: string): { remove(): void } | null };
  MozXULElement?: { insertFTLIfNeeded(f: string): void };
};

declare const Zotero: ZoteroLu & {
  DataDirectory: { dir: string };
  File: { pathToFile(chemin: string): unknown };
  Prefs: { get(cle: string, global?: boolean): unknown };
  getMainWindow(): Fenetre | null;
  /** Le panneau principal, d'où se lit la bibliothèque sélectionnée. */
  getActiveZoteroPane?(): { getSelectedLibraryIDs?(): number[]; getSelectedLibraryID?(): number | false } | null;
  debug(m: string): void;
  logError(e: unknown): void;
  ItemPaneManager: {
    registerSection(s: Record<string, unknown>): string | false;
    unregisterSection(id: string): void;
  };
  MenuManager?: {
    registerMenu(m: Record<string, unknown>): string | false;
    unregisterMenu(id: string): void;
  };
};
declare const Services: {
  storage: { openDatabase(fichier: unknown): ConnexionMoz };
  prompt: {
    alert(f: unknown, titre: string, texte: string): void;
    confirmEx(f: unknown, titre: string, texte: string, drapeaux: number,
              b0: string | null, b1: string | null, b2: string | null,
              case_: string | null, etat: object): number;
    BUTTON_POS_0: number; BUTTON_POS_1: number; BUTTON_TITLE_IS_STRING: number;
    BUTTON_POS_1_DEFAULT: number;
  };
  appinfo: { processID: number };
};
declare const IOUtils: {
  exists(chemin: string): Promise<boolean>;
  readUTF8(chemin: string): Promise<string>;
  writeUTF8(chemin: string, texte: string, options?: { mode?: string }): Promise<number>;
  remove(chemin: string, options?: { ignoreAbsent?: boolean }): Promise<void>;
};
declare const PathUtils: { join(...morceaux: string[]): string };

const HTML = "http://www.w3.org/1999/xhtml";
const PREF_BASE = "extensions.ibid.base";

// ─── l'état du greffon ───────────────────────────────────────────────────────

type Contexte = { id: string; version: string; rootURI: string };
let ctx: Contexte | null = null;
let section: string | false = false;
let menu: string | false = false;
let verrou: string | null = null;
let file: Promise<unknown> = Promise.resolve();
let migree = false;
let ouvertes = 0;

/** Un refus qui se dit à l'utilisateur tel quel, sans trace d'exception. */
export class Refus extends Error {}

/** Le chemin de la base : celui que la préférence nomme, ou `ibid.db` dans le dossier de
 *  données de Zotero. Ce dossier-là est celui que l'utilisateur sauvegarde déjà avec sa
 *  bibliothèque, et c'est le seul qu'on soit sûr de pouvoir écrire. */
export function cheminDeLaBase(): string {
  const p = Zotero.Prefs.get(PREF_BASE, true);
  return typeof p === "string" && p.trim() ? p.trim() : cheminParDefaut();
}

const cheminParDefaut = (): string => PathUtils.join(Zotero.DataDirectory.dir, "ibid.db");

/** Le verrou de la coque web, que le greffon respecte et qu'il pose à son tour.
 *
 *  Un seul écrivain de longue durée par base : la règle d'IHM-1 vaut pour cette coque
 *  comme pour l'écran. Le format est le même — `{ pid, port, depuis }` —, avec un port
 *  nul pour dire « pas de service : c'est Zotero ». L'écran, s'il est lancé ensuite sur
 *  la même base, refuse donc en nommant Zotero.
 *
 *  Ce que le greffon NE sait pas faire : dire si le processus qui tient un verrou existe
 *  encore. Zotero n'expose rien pour ça. Un verrou trouvé en place est donc respecté et
 *  nommé, avec le fichier à effacer s'il est périmé. */
async function prendreLeVerrou(base: string): Promise<string> {
  const fichier = `${base}.verrou`;
  const contenu = JSON.stringify(
    { pid: Services.appinfo.processID, port: 0, depuis: new Date().toISOString() }, null, 1);
  try {
    // `create` échoue si le fichier existe : c'est l'opération atomique qui fait le
    // verrou, comme `wx` dans la coque web.
    await IOUtils.writeUTF8(fichier, contenu, { mode: "create" });
    return fichier;
  } catch {
    let qui = "";
    try {
      const o = JSON.parse(await IOUtils.readUTF8(fichier)) as { pid?: number; port?: number };
      if (o.pid === Services.appinfo.processID) {
        // Le nôtre — un greffon désactivé puis réactivé dans la même session.
        await IOUtils.writeUTF8(fichier, contenu);
        return fichier;
      }
      // Le verrou d'un AUTRE Zotero, sur la base du dossier de données : c'est celui d'une
      // session précédente, que Zotero a quittée sans que le greffon ait pu le rendre — un
      // plantage, un arrêt forcé. Deux Zotero ne tournent jamais sur le même dossier de
      // données ; un verrou de greffon posé là par un autre processus ne tient donc
      // personne. Sans cette reprise, le premier plantage rendait la base inouvrable
      // depuis Zotero jusqu'à ce qu'on efface un fichier à la main.
      //
      // Une base nommée par la préférence n'a pas cette garantie — deux profils peuvent
      // la viser —, et le verrou y reste respecté.
      if (o.port === 0 && base === cheminParDefaut()) {
        await IOUtils.writeUTF8(fichier, contenu);
        return fichier;
      }
      qui = o.port ? ` (l'écran d'Ibid, processus ${o.pid}, sur http://127.0.0.1:${o.port})`
                   : ` (processus ${o.pid})`;
    } catch { /* illisible : on le dit sans le nommer */ }
    throw new Refus(
      `La base d'Ibid est déjà ouverte ailleurs${qui}.\n\n` +
      "Un seul programme écrit dans une base à la fois. Fermer l'autre, puis réessayer.\n" +
      `Si rien d'autre ne l'a ouverte, le verrou est périmé et s'efface :\n${fichier}`);
  }
}

/** Le hasard des identifiants.
 *
 *  Le noyau tire ses identifiants avec `crypto.getRandomValues`, que Node et les
 *  navigateurs ont partout. La portée d'un greffon n'est ni l'un ni l'autre, et rien ne
 *  promet qu'elle l'ait : on le prend alors à la fenêtre de Zotero, qui l'a toujours.
 *  Appelé avant toute écriture, c'est-à-dire quand une fenêtre existe. */
function assurerLeHasard(): void {
  const g = globalThis as { crypto?: { getRandomValues?: unknown } };
  if (typeof g.crypto?.getRandomValues === "function") return;
  const f = Zotero.getMainWindow() as { crypto?: { getRandomValues?: unknown } } | null;
  if (!f?.crypto) throw new Error("ibid : aucune source de hasard dans cette portée ni dans la fenêtre");
  g.crypto = f.crypto;
}

/** La base, le temps d'un geste — et refermée aussitôt.
 *
 *  `Services.storage.openDatabase` ouvre par un VFS EXCLUSIF : tant que la connexion vit,
 *  aucun autre processus ne lit le fichier, et `PRAGMA locking_mode` n'y change rien.
 *  La première version gardait la connexion jusqu'à l'arrêt du greffon : sur la machine
 *  de l'auteur (Zotero 9.0.4), `trouver` et l'écran tombaient alors sur « database is
 *  locked » tant que Zotero restait ouvert. Une connexion par geste — afficher une
 *  section, annoncer, écrire — rend la base aux commandes entre deux gestes.
 *
 *  Le VERROU, lui, reste pris jusqu'à l'arrêt : il dit qu'un écrivain de longue durée
 *  tient la base, et c'est toujours vrai. Les gestes passent un par un, pour que deux
 *  connexions du greffon ne se disputent jamais le fichier. */
export function avecBase<T>(geste: (d: DatabaseSync) => T | Promise<T>): Promise<T> {
  const tour = file.then(async () => {
    assurerLeHasard();
    const chemin = cheminDeLaBase();
    verrou ??= await prendreLeVerrou(chemin);
    const d = habiller(Services.storage.openDatabase(Zotero.File.pathToFile(chemin)));
    try {
      // Les deux réglages d'`ouvrir` dans le noyau, et pour les mêmes raisons.
      d.exec("PRAGMA foreign_keys = ON");
      d.exec("PRAGMA busy_timeout = 5000");
      if (!migree) { migrer(d, IBID_MIGRATIONS); migree = true; }
      ouvertes++;
      return await geste(d);
    } finally {
      ouvertes--;
      d.close();
    }
  });
  // Un geste raté ne bloque pas les suivants : réessayer après avoir fermé l'écran doit
  // marcher sans redémarrer Zotero.
  file = tour.catch(() => {});
  return tour;
}

/** Le geste si la base existe déjà, `null` sinon. Regarder un document ne doit pas créer
 *  de base : c'est le recueil qui la fait naître, quand on l'a demandé. */
async function avecBaseSiElleExiste<T>(geste: (d: DatabaseSync) => T): Promise<T | null> {
  if (!verrou && !(await IOUtils.exists(cheminDeLaBase()))) return null;
  return avecBase(geste);
}

// ─── recueillir ──────────────────────────────────────────────────────────────

/** La bibliothèque sélectionnée à gauche, ou `null` si rien ne l'est.
 *
 *  Zotero 10 laisse sélectionner plusieurs lignes, et y déclare `getSelectedLibraryID`
 *  retirée : elle ne tient plus que sur une ligne seule, et lève une erreur sinon. On lit
 *  donc le pluriel quand il existe.
 *
 *  Deux sélections se refusent au lieu de se rabattre sur la bibliothèque personnelle :
 *  à cheval sur plusieurs bibliothèques, et le titre « Bibliothèques de groupe », que
 *  Zotero numérote -1. Dans les deux cas on ferait entrer la sienne en croyant faire
 *  entrer un groupe. */
export function bibliothequeSelectionnee(): number | null {
  const panneau = Zotero.getActiveZoteroPane?.();
  const seule = panneau?.getSelectedLibraryIDs ? null : panneau?.getSelectedLibraryID?.();
  const ids = panneau?.getSelectedLibraryIDs?.() ?? (typeof seule === "number" ? [seule] : []);
  if (ids.length > 1)
    throw new Refus("La sélection porte sur plusieurs bibliothèques.\n\n" +
      "Un recueil en lit une à la fois : n'en sélectionner qu'une à gauche, puis réessayer.");
  if (ids[0] === -1)
    throw new Refus("« Bibliothèques de groupe » n'est pas un groupe.\n\n" +
      "Sélectionner à gauche le groupe à recueillir, puis réessayer.");
  return ids[0] ?? null;
}

/** Le recueil, en deux temps comme toujours : annoncer, puis écrire si on le confirme.
 *
 *  `confirmer` reçoit l'annonce et rend la décision ; `dire` reçoit le compte rendu. Ils
 *  sont passés plutôt que pris à Zotero pour que l'essai puisse jouer les deux réponses. */
export async function recueillir(
  confirmer: (annonce: string) => boolean | Promise<boolean>,
  dire: (texte: string) => void,
  // La bibliothèque sélectionnée dans Zotero : passée par l'essai, lue au panneau sinon.
  libraryID: number | null = bibliothequeSelectionnee(),
): Promise<void> {
  const compte = compteZotero(Zotero);
  if (!compte)
    throw new Refus(
      "Ce Zotero n'est relié à aucun compte zotero.org.\n\n" +
      "Ibid range les citations sous le numéro de compte, pour qu'une même bibliothèque " +
      "porte le même nom ici et dans les commandes d'Ibid. Se connecter dans " +
      "Paramètres → Synchronisation, puis réessayer.");
  // La bibliothèque SÉLECTIONNÉE dans Zotero : un groupe se recueille comme la sienne, en
  // le sélectionnant d'abord. Ce qui en vient se range sous « groups/<id> », comme par
  // `npm run importer -- --groupe <id>`.
  const visee = bibliothequeVisee(Zotero, compte, libraryID);
  const portee = nomDeLaPortee(visee);
  const groupe = visee.type === "groups" ? visee.nom ?? "" : null;
  const lecteur = new LecteurInterne(Zotero, compte, visee);
  // Deux gestes, et la base rendue entre les deux : la question peut rester posée
  // longtemps, et les commandes doivent pouvoir lire pendant ce temps.
  const { annonce, anciennes } = await avecBase(async (d) => ({
    anciennes: autresBibliotheques(d, portee),
    annonce: await importer(d, lecteur, portee, { ecrire: false }),
  }));
  if (!annonce.citations.total && !annonce.disparues.length && !annonce.revenues.length) {
    dire(resumer(annonce, anciennes, groupe).replace(/\n\nRien n'a encore été écrit\.$/, "") +
      "\n\nRien à faire entrer.");
    return;
  }
  if (!(await confirmer(resumer(annonce, anciennes, groupe)))) return;
  dire(resumer(await avecBase((d) => importer(d, lecteur, portee, { ecrire: true })), anciennes, groupe));
}

async function recueillirDepuis(fenetre: unknown): Promise<void> {
  const p = Services.prompt;
  try {
    await recueillir(
      (annonce) => p.confirmEx(fenetre, "Ibid", annonce,
        p.BUTTON_POS_0 * p.BUTTON_TITLE_IS_STRING + p.BUTTON_POS_1 * p.BUTTON_TITLE_IS_STRING,
        "Faire entrer", "Annuler", null, null, {}) === 0,
      (texte) => p.alert(fenetre, "Ibid", texte));
  } catch (e) {
    if (!(e instanceof Refus)) Zotero.logError(e);
    p.alert(fenetre, "Ibid", e instanceof Refus ? e.message
      : `Le recueil a échoué : ${(e as Error).message}\n\nLe détail est dans Aide → Journal de débogage.`);
  }
}

// ─── la section du panneau ───────────────────────────────────────────────────

/** La notice dont un item relève. Une pièce jointe ou une annotation remontent à leur
 *  document : c'est lui qui porte l'édition, et c'est lui qu'on regarde. */
function noticeDe(item: ItemAffiche): ItemAffiche | null {
  let haut = item;
  // Deux sauts au plus — annotation, pièce jointe, notice —, et une borne pour qu'une
  // filiation bouclée, qui ne devrait pas exister, ne fige pas le panneau.
  for (let n = 0; haut.parentItem && n < 4; n++) haut = haut.parentItem;
  return haut.isRegularItem() ? haut : null;
}

export function dessiner(corps: Noeud, citations: CitationDeNotice[] | null): void {
  const doc = corps.ownerDocument;
  corps.replaceChildren();
  const el = (nom: string, texte?: string, classe?: string) => {
    const e = doc.createElementNS(HTML, nom);
    if (texte !== undefined) e.textContent = texte;
    if (classe) e.className = classe;
    return e;
  };
  if (!citations?.length) {
    corps.append(el("p", citations
      ? "Ibid ne tient aucune citation de ce document."
      : "Pas encore de base Ibid.", "ibid-vide"));
    corps.append(el("p", "Outils → Recueillir mes annotations dans Ibid.", "ibid-vide"));
    return;
  }
  // Zotero ne charge aucune feuille à nous dans ce panneau : la mise en forme se pose ici.
  // Sans elle, `blockquote` garde le retrait du navigateur et la page se lit plus à gauche
  // que la citation qu'elle situe, comme si elle appartenait à la suivante.
  const liste = el("ol", undefined, "ibid-citations");
  liste.setAttribute("style", "margin: 0; padding-inline-start: 2em");
  for (const c of citations) {
    const li = el("li");
    li.setAttribute("style", "margin-block-end: 1em");
    const texte = el("blockquote");
    // L'italique et le gras ; pas le surlignage, qui reste dans Ibid.
    const points = [...c.texte];
    const dans = (i: number, ...genres: string[]) =>
      c.marques.some((m) => genres.includes(m.kind) && m.debut <= i && i < m.fin);
    let ici: { gras: boolean; penche: boolean; mots: string } | null = null;
    const verser = () => {
      if (!ici) return;
      const s = el("span", ici.mots);
      s.setAttribute("style", `${ici.gras ? "font-weight: bold;" : ""}${ici.penche ? "font-style: italic;" : ""}`);
      texte.append(s);
    };
    points.forEach((p, i) => {
      const gras = dans(i, "bold"), penche = dans(i, "italic", "emphasis_added");
      if (ici && ici.gras === gras && ici.penche === penche) { ici.mots += p; return; }
      verser();
      ici = { gras, penche, mots: p };
    });
    verser();
    texte.setAttribute("style", "margin: 0 0 .25em");
    // La langue et le sens viennent de la version : de l'hébreu se lit de droite à
    // gauche, et le grec veut sa fonte. `auto` laisse le navigateur décider du sens
    // sur le premier caractère fort, ce qui vaut pour une citation mêlée.
    texte.setAttribute("lang", c.langue);
    texte.setAttribute("dir", "auto");
    li.append(texte);
    const bas = [c.page ? `p. ${c.page}` : "", c.corrigee ? "corrigée dans Ibid" : ""]
      .filter(Boolean).join(" · ");
    if (bas) li.append(el("div", bas, "ibid-lieu"));
    if (c.commentaire) li.append(el("div", c.commentaire, "ibid-note"));
    liste.append(li);
  }
  corps.append(liste);
}

function enregistrerSection(c: Contexte): void {
  section = Zotero.ItemPaneManager.registerSection({
    paneID: "ibid-citations",
    pluginID: c.id,
    header: { l10nID: "ibid-section-entete", icon: `${c.rootURI}icone.svg` },
    sidenav: { l10nID: "ibid-section-nav", icon: `${c.rootURI}icone.svg` },
    onItemChange: ({ item, setEnabled }: { item: ItemAffiche; setEnabled(b: boolean): void }) => {
      setEnabled(!!item && !item.isNote() && noticeDe(item) !== null);
    },
    onRender: () => {},
    onAsyncRender: async ({ body, item, setSectionSummary }: {
      body: Noeud; item: ItemAffiche; setSectionSummary(s: string): void;
    }) => {
      const notice = noticeDe(item);
      const compte = compteZotero(Zotero);
      try {
        // La notice d'un groupe se cherche sous le groupe : la même clé peut exister
        // dans la bibliothèque personnelle, et désigner un autre exemplaire.
        const cs = await avecBaseSiElleExiste((d) => {
          if (!notice || !compte) return [];
          const v = bibliothequeVisee(Zotero, compte, notice.libraryID);
          return citationsDeLaNotice(d, v.id, notice.key, v.type);
        });
        dessiner(body, cs);
        setSectionSummary(cs?.length ? String(cs.length) : "");
      } catch (e) {
        body.replaceChildren();
        const p = body.ownerDocument.createElementNS(HTML, "p");
        p.textContent = e instanceof Refus ? e.message : `Ibid : ${(e as Error).message}`;
        body.append(p);
      }
    },
  });
}

function enregistrerMenu(c: Contexte): void {
  if (!Zotero.MenuManager) {
    Zotero.debug("Ibid : pas de MenuManager — Zotero 8 ou suivant est requis pour le menu");
    return;
  }
  menu = Zotero.MenuManager.registerMenu({
    menuID: "ibid-recueillir",
    pluginID: c.id,
    target: "main/menubar/tools",
    menus: [{
      menuType: "menuitem",
      l10nID: "ibid-menu-recueillir",
      // `documentGlobal` depuis Zotero 11, `ownerGlobal` avant : la fenêtre d'où vient
      // le geste, pour que la boîte de dialogue s'ouvre devant elle et pas devant une
      // autre quand plusieurs fenêtres sont ouvertes.
      onCommand: (ev: { target?: { documentGlobal?: unknown; ownerGlobal?: unknown } }) =>
        void recueillirDepuis(ev?.target?.documentGlobal ?? ev?.target?.ownerGlobal ??
                              Zotero.getMainWindow()),
    }],
  });
}

// ─── cycle de vie ────────────────────────────────────────────────────────────

export function demarrer(c: Contexte): void {
  ctx = c;
  enregistrerSection(c);
  enregistrerMenu(c);
}

export function fenetre(f: Fenetre): void {
  f.MozXULElement?.insertFTLIfNeeded("ibid.ftl");
}

export function quitterFenetre(f: Fenetre): void {
  f.document.querySelector('[href="ibid.ftl"]')?.remove();
}

export async function arreter(): Promise<void> {
  if (section) Zotero.ItemPaneManager.unregisterSection(section);
  if (menu) Zotero.MenuManager?.unregisterMenu(menu);
  section = menu = false;
  // Un geste en cours finit avant que le verrou ne soit rendu.
  await file;
  migree = false;
  if (verrou) await IOUtils.remove(verrou, { ignoreAbsent: true });
  verrou = null;
  ctx = null;
}

/** Pour l'essai : ce que le greffon tient en ce moment. */
export function etat() {
  return { demarre: ctx !== null, section, menu, ouvertes, verrou };
}
