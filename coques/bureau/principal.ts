// IHM-3 — l'appli de bureau : le service de la coque web, dans sa propre fenêtre.
//
// Rien de l'écran ni du noyau n'est refait ici. Electron porte son Node, donc le service
// tourne dans le processus principal tel que `npm run coque` le lance, avec ses quatre
// gardes et son verrou ; la fenêtre ouvre l'adresse qu'il rend. Ce fichier n'ajoute que
// ce qu'un terminal donnait : choisir la base, la rouvrir, et quitter proprement.
//
// La page affichée n'a AUCUN accès à Node : pas de script de préchargement, pas
// d'intégration. Elle parle au service comme dans un navigateur, jeton compris. Ce que les
// menus font à la base passe donc lui aussi par la couture (`/api/bases/…`).

import { app, BrowserWindow, clipboard, dialog, globalShortcut, Menu, session, shell } from "electron";
import type { MenuItemConstructorOptions } from "electron";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { demarrer, type Service } from "../web/service.ts";
import { registre } from "../web/bases.ts";
import type { GesteDeMiseAJour, MiseAJour } from "../web/api.ts";
import { messageSansTerminal } from "../web/gestes.ts";
import { ouvrirLaBase } from "../../noyau/modele/entree.ts";
import { migrer } from "../../noyau/modele/migrer.ts";
import { appliInstallee, chercher, MiseAJourRefusee, nettoyer, PAGE, remplacer, telecharger, type Version } from "./mise-a-jour.ts";

const EXTENSIONS = [{ name: "Bases Ibid", extensions: ["db", "sqlite"] }];

let service: Service | null = null;
let fenetre: BrowserWindow | null = null;
let rapide: BrowserWindow | null = null;

/** Les bases récentes de l'APPLI, à part de celles de `npm run coque` : la première
 *  ouverture ne doit pas s'emparer d'une base de travail sans qu'on l'ait choisie. */
const recentes = () => registre(join(app.getPath("userData"), "bases-recentes.json"));

/** Où naît une base neuve. Pas dans « Documents » : macOS peut le synchroniser avec
 *  iCloud sans que le chemin le montre, et une base synchronisée se corrompt. */
const parDefaut = () => join(app.getPath("userData"), "Mes citations.ibid.db");

/** `--base=FICHIER`, pour les essais et pour qui lance l'appli d'un terminal. */
const demandee = () =>
  process.argv.find((a) => a.startsWith("--base="))?.slice("--base=".length) || null;

async function servir(chemin: string): Promise<Service> {
  mkdirSync(dirname(chemin), { recursive: true });
  const { db } = ouvrirLaBase(chemin);
  try {
    migrer(db);
    return await demarrer(db, { base: chemin, registre: recentes(), appli: true,
      miseAJour: { etat: () => etatMaj, faire: faireLaMiseAJour },
      bureau: { choisirUneBase, montrerLaBase } });
  } catch (e) {
    db.close();
    throw e;
  }
}

let choix: Promise<string | null> | null = null;

/** La fenêtre « Ouvrir » du système, posée sur la nôtre. Une seule à la fois : l'écran et
 *  le menu la demandent tous les deux, et un second clic n'en empile pas une autre. */
async function choisirUneBase(): Promise<string | null> {
  if (choix) return null;
  const options: Electron.OpenDialogOptions = {
    title: "Ouvrir une base", buttonLabel: "Ouvrir", properties: ["openFile"], filters: EXTENSIONS,
  };
  choix = (fenetre ? dialog.showOpenDialog(fenetre, options) : dialog.showOpenDialog(options))
    .then(({ canceled, filePaths }) => canceled ? null : filePaths[0] ?? null);
  try { return await choix; } finally { choix = null; }
}

const montrerLaBase = (): void => { if (service) shell.showItemInFolder(service.base().chemin); };

/** La base du lancement : celle qu'on nomme, sinon la dernière, sinon on demande. */
async function premiereBase(): Promise<string | null> {
  const derniere = recentes().lister().find((b) => b.existe);
  return demandee() ?? derniere?.chemin ?? await demander("Bienvenue dans Ibid",
    "Ibid range vos citations dans une base, un fichier qui reste sur cet ordinateur.");
}

async function demander(message: string, detail: string): Promise<string | null> {
  for (;;) {
    const neuve = !existsSync(parDefaut());
    const { response } = await dialog.showMessageBox({
      type: "info", message, detail, cancelId: 2, defaultId: 0, noLink: true,
      buttons: [neuve ? "Créer ma base" : "Ouvrir « Mes citations »", "Ouvrir une autre base…", "Quitter"],
    });
    if (response === 0) return parDefaut();
    if (response === 2) return null;
    const choisie = await choisirUneBase();
    if (choisie) return choisie;
  }
}

/** Un changement de base demandé au menu, par le chemin que l'écran emprunte. */
async function changer(geste: "ouvrir" | "creer", chemin: string): Promise<void> {
  if (!service || !fenetre) return;
  const r = await fetch(`http://127.0.0.1:${service.port}/api/bases/${geste}`, {
    method: "POST",
    headers: { "Ibid-Jeton": service.jeton, "Content-Type": "application/json" },
    body: JSON.stringify({ chemin }),
  });
  if (!r.ok) {
    const { erreur } = await r.json() as { erreur?: string };
    dialog.showErrorBox("Cette base ne s'ouvre pas", erreur ?? `erreur ${r.status}`);
    return;
  }
  // Elle tenait le livre de l'autre base.
  rapide?.close();
  await fenetre.loadURL(service.url);
}

// ─── la saisie rapide ─────────────────────────────────────────────────────────
//
// On copie un passage dans n'importe quel logiciel, on presse le raccourci, et une petite
// fenêtre s'ouvre par-dessus, le texte dedans. Le presse-papier se lit À CE MOMENT-LÀ et
// jamais avant : une appli qui le surveillerait lirait aussi les mots de passe.
//
// « Y » n'est pris ni par Word, ni par Zotero, ni par les navigateurs les plus courants. La
// touche Alt est évitée : Ctrl+Alt est AltGr sur un clavier français, et taperait un signe.

const RACCOURCI = "CommandOrControl+Shift+Y";
/** Au-delà, ce qu'on a copié n'est pas une citation : on ouvre une fenêtre vide. */
const COPIE_MAX = 10_000;

const fichierDeReglages = () => join(app.getPath("userData"), "reglages.json");
type Reglages = { raccourci?: boolean; verifier?: boolean; verifieLe?: number };
function reglages(): Reglages {
  try { return JSON.parse(readFileSync(fichierDeReglages(), "utf8")) as Reglages; } catch { return {}; }
}
function regler(change: Reglages): void {
  try { writeFileSync(fichierDeReglages(), JSON.stringify({ ...reglages(), ...change })); } catch { /* le choix vaut pour cette fois */ }
}

/** Prend ou rend le raccourci. Rend faux si un autre logiciel le tient déjà. */
function poserLeRaccourci(oui: boolean): boolean {
  globalShortcut.unregister(RACCOURCI);
  return !oui || globalShortcut.register(RACCOURCI, () => { void saisieRapide(); });
}

function changerLeRaccourci(oui: boolean): void {
  const pris = poserLeRaccourci(oui);
  if (!pris) dialog.showErrorBox("Ce raccourci est déjà pris",
    "Un autre logiciel se sert de cette combinaison. « Saisie rapide » reste dans le menu Fichier.");
  regler({ raccourci: oui && pris });
  Menu.setApplicationMenu(menus());
}

async function saisieRapide(): Promise<void> {
  if (!service) return;
  const copie = await clipboard.readText();
  const texte = copie.length <= COPIE_MAX ? copie : "";
  if (!service) return;
  if (!rapide) {
    const f = new BrowserWindow({
      width: 560, height: 600, minWidth: 420, minHeight: 420, title: "Saisie rapide",
      alwaysOnTop: true, fullscreenable: false, minimizable: false, autoHideMenuBar: true, show: false,
      // Sur Mac, un panneau s'ouvre par-dessus le logiciel où l'on lit sans l'en faire
      // sortir : le fermer rend la main là où l'on était.
      ...(process.platform === "darwin" ? { type: "panel" } : {}),
    });
    rapide = f;
    f.on("closed", () => { if (rapide === f) rapide = null; });
    await f.loadURL(`http://127.0.0.1:${service.port}/rapide.html?jeton=${service.jeton}`);
    if (f.isDestroyed()) return;
  }
  rapide.show();
  rapide.focus();
  // `loadURL` rend la main une fois la page et ses modules chargés : elle écoute déjà.
  await rapide.webContents.executeJavaScript(
    `window.dispatchEvent(new CustomEvent("ibid:texte", { detail: ${JSON.stringify(texte)} }))`);
}

// ─── les mises à jour ─────────────────────────────────────────────────────────
//
// Une question à GitHub par jour au plus, au lancement, et rien d'autre n'y part que la
// question. Sans réseau, elle se tait. Rien ne se télécharge ni ne s'installe sans un oui.
//
// Une version trouvée se dit dans un bandeau de la fenêtre, qui n'arrête personne (Hugo,
// 29 décembre). La page n'a pas accès à Node : elle lit l'état et demande un geste par le
// service. Seules les réponses au MENU qui n'ouvrent sur rien restent des boîtes.

const UN_JOUR = 24 * 60 * 60 * 1000;
let verifie = false;
let trouvee: Version | null = null;
let etatMaj: MiseAJour | null = null;
let installeur: string | null = null;
/** Chez soi et non dans le dossier temporaire, que d'autres comptes partagent sous Linux. */
const telecharges = () => join(app.getPath("userData"), "mise-a-jour");

const dire = (options: Electron.MessageBoxOptions) => {
  const o = { noLink: true, ...options };
  return fenetre ? dialog.showMessageBox(fenetre, o) : dialog.showMessageBox(o);
};

/** Change l'état et le dit à la page ouverte. La suivante le lira en se chargeant. */
async function annoncer(etat: MiseAJour | null): Promise<void> {
  etatMaj = etat;
  fenetre?.setProgressBar(etat?.etape === "telechargement" ? etat.part ?? 0 : -1);
  await fenetre?.webContents.executeJavaScript(
    `window.dispatchEvent(new CustomEvent("ibid:mise-a-jour", { detail: ${JSON.stringify(etat)} })); 0`).catch(() => {});
}

async function verifierLesMisesAJour(demandee: boolean): Promise<void> {
  // Déjà dans le bandeau : revérifier effacerait un téléchargement en cours.
  if (etatMaj) { fenetre?.show(); return; }
  if (verifie) return;
  verifie = true;
  try {
    const actuelle = app.getVersion();
    try {
      trouvee = await chercher(actuelle, process.platform, process.arch);
      regler({ verifieLe: Date.now() });
    } catch {
      if (demandee) await dire({ type: "warning", message: "Impossible de vérifier les mises à jour",
        detail: "GitHub ne répond pas. Vérifiez la connexion à Internet, puis recommencez." });
      return;
    }
    if (!trouvee) {
      if (demandee) await dire({ type: "info", message: "Ibid est à jour",
        detail: `Vous avez la version ${actuelle}, la dernière publiée.` });
      return;
    }
    const { numero, fichier } = trouvee;
    if (fichier) await annoncer({ etape: "proposee", numero, actuelle, taille: fichier.taille });
    // Publiée sans installeur pour cette machine : le lancement n'en dérange personne.
    else if (demandee) await annoncer({ etape: "sans-installeur", numero, actuelle });
  } finally { verifie = false; }
}

/** Ce que le bandeau demande. Un geste qui ne va pas avec l'étape — un double clic, une
 *  page restée en arrière — ne fait rien. */
function faireLaMiseAJour(geste: GesteDeMiseAJour): void {
  const etape = etatMaj?.etape;
  if (geste === "nouveautes") void shell.openExternal(PAGE);
  else if (geste === "plus-tard" && etape !== "telechargement" && etape !== "installation") void annoncer(null);
  else if (geste === "telecharger" && (etape === "proposee" || etape === "echec")) void prendreLaMiseAJour();
  else if (geste === "installer" && etape === "prete") void installer();
  else if (geste === "ouvrir" && etape === "a-la-main" && installeur) {
    const fichier = installeur;
    void shell.openPath(fichier).then((erreur) => { if (erreur) shell.showItemInFolder(fichier); });
  }
}

async function prendreLaMiseAJour(): Promise<void> {
  if (!trouvee?.fichier) return;
  const { numero, fichier } = trouvee, actuelle = app.getVersion();
  let dite = 0;
  void annoncer({ etape: "telechargement", numero, actuelle, part: 0 });
  try {
    installeur = await telecharger(fichier, telecharges(), (part) => {
      // Un pour cent à la fois : le téléchargement arrive en milliers de morceaux.
      if (part - dite < 0.01) return;
      dite = part;
      void annoncer({ etape: "telechargement", numero, actuelle, part });
    });
  } catch (e) {
    console.error(e);
    await annoncer({ etape: "echec", numero, actuelle, message: e instanceof MiseAJourRefusee ? e.message : "Vérifiez la connexion à Internet." });
    return;
  }
  // Sous Linux, poser un paquet demande un mot de passe : le système s'en charge.
  const seule = process.platform === "win32" || (process.platform === "darwin" && appliInstallee(process.execPath));
  if (seule) await annoncer({ etape: "prete", numero, actuelle });
  else await laisserLaMain(numero);
}

async function installer(): Promise<void> {
  if (!trouvee || !installeur) return;
  const { numero } = trouvee, fichier = installeur;
  await annoncer({ etape: "installation", numero, actuelle: app.getVersion() });
  if (process.platform === "darwin") {
    // Le remplacement fige l'appli quelques secondes : la page doit l'avoir dit avant.
    await new Promise((ok) => setTimeout(ok, 200));
    try { remplacer(appliInstallee(process.execPath)!, fichier, numero); }
    catch (e) { console.error(e); return await laisserLaMain(numero); }
    rmSync(fichier, { force: true });
    app.relaunch();
  } else {
    // Les options d'electron-builder : sans question, attendre la fermeture, rouvrir.
    const enfant = spawn(fichier, ["--updated", "/S", "--force-run"], { detached: true, stdio: "ignore" });
    const parti = await new Promise<boolean>((ok) => { enfant.once("spawn", () => ok(true)); enfant.once("error", () => ok(false)); });
    if (!parti) return await laisserLaMain(numero);
    enfant.unref();
  }
  app.quit();
}

/** Le repli : l'installeur est là, et la personne fait le dernier geste. */
const laisserLaMain = (numero: string) => annoncer({
  etape: "a-la-main", numero, actuelle: app.getVersion(),
  message: process.platform === "darwin"
    ? `Ibid ${numero} est téléchargée. Ouvrez le disque, quittez Ibid, puis glissez la nouvelle version dans Applications.`
    : `Ibid ${numero} est téléchargée. Ouvrez l'installeur pour finir, puis relancez Ibid.`,
});

const menuDesMisesAJour = (): MenuItemConstructorOptions[] => [
  { id: "mises-a-jour", label: "Vérifier les mises à jour…", click: () => { void verifierLesMisesAJour(true); } },
  { label: "Vérifier au lancement", type: "checkbox", checked: reglages().verifier !== false,
    click: (c) => regler({ verifier: c.checked }) },
];

const allerA = (page: string) => {
  if (service && fenetre) void fenetre.loadURL(`http://127.0.0.1:${service.port}${page}?jeton=${service.jeton}`);
};

async function nouvelleBase(): Promise<void> {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: "Nouvelle base", buttonLabel: "Créer", filters: EXTENSIONS,
    defaultPath: join(app.getPath("userData"), "Nouvelle base.ibid.db"),
  });
  if (!canceled && filePath) await changer("creer", filePath);
}

function menus(): Menu {
  const mac = process.platform === "darwin";
  const modele: MenuItemConstructorOptions[] = [
    ...(mac ? [{
      label: "Ibid",
      submenu: [
        { role: "about", label: "À propos d'Ibid" }, ...menuDesMisesAJour(), { type: "separator" },
        { role: "hide", label: "Masquer Ibid" },
        { role: "hideOthers", label: "Masquer les autres" },
        { role: "unhide", label: "Tout afficher" }, { type: "separator" },
        { role: "quit", label: "Quitter Ibid" },
      ],
    } satisfies MenuItemConstructorOptions] : []),
    {
      label: "Fichier",
      submenu: [
        { label: "Ajouter une citation", accelerator: "CmdOrCtrl+N", click: () => allerA("/saisir.html") },
        { label: "Saisie rapide", accelerator: RACCOURCI, registerAccelerator: false, click: () => { void saisieRapide(); } },
        { label: "Raccourci actif dans tous les logiciels", type: "checkbox",
          checked: globalShortcut.isRegistered(RACCOURCI), click: (c) => changerLeRaccourci(c.checked) },
        { type: "separator" },
        { label: "Nouvelle base…", click: () => { void nouvelleBase(); } },
        { label: "Ouvrir une base…", accelerator: "CmdOrCtrl+O", click: () => {
          void choisirUneBase().then((c) => c ? changer("ouvrir", c) : undefined);
        } },
        { label: "Montrer le fichier de la base", click: montrerLaBase },
        ...(mac ? [] : [{ type: "separator" }, { role: "quit", label: "Quitter" }] satisfies MenuItemConstructorOptions[]),
      ],
    },
    {
      // Sans ce menu, macOS ne connaît ni Cmd+C ni Cmd+V dans la fenêtre.
      label: "Édition",
      submenu: [
        { role: "undo", label: "Annuler" }, { role: "redo", label: "Rétablir" },
        { type: "separator" },
        { role: "cut", label: "Couper" }, { role: "copy", label: "Copier" },
        { role: "paste", label: "Coller" }, { role: "selectAll", label: "Tout sélectionner" },
      ],
    },
    {
      label: "Présentation",
      submenu: [
        { label: "Page précédente", accelerator: "CmdOrCtrl+Left", click: () => {
          fenetre?.webContents.navigationHistory.goBack();
        } },
        { role: "reload", label: "Recharger" }, { type: "separator" },
        { role: "resetZoom", label: "Taille réelle" },
        { role: "zoomIn", label: "Agrandir" }, { role: "zoomOut", label: "Réduire" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Plein écran" },
      ],
    },
    ...(mac ? [] : [{ label: "Aide", submenu: menuDesMisesAJour() }]),
  ];
  return Menu.buildFromTemplate(modele);
}

/** Ce que l'appli confie au système : Zotero et le web. Un `file:` ou un schéma inconnu
 *  lancerait un programme sur la foi d'un texte importé. */
function versLeSysteme(adresse: string): void {
  if (/^(https?|zotero):/i.test(adresse)) void shell.openExternal(adresse);
}

function ouvrirLaFenetre(s: Service): void {
  const chezNous = (adresse: string) => {
    try { return new URL(adresse).origin === new URL(s.url).origin; } catch { return false; }
  };
  app.on("web-contents-created", (_, contenu) => {
    contenu.on("will-navigate", (e) => {
      if (chezNous(e.url)) return;
      e.preventDefault();
      versLeSysteme(e.url);
    });
    contenu.setWindowOpenHandler(({ url }) => {
      if (chezNous(url)) return { action: "allow" };
      versLeSysteme(url);
      return { action: "deny" };
    });
  });
  // Copier est la seule permission dont l'écran se sert.
  session.defaultSession.setPermissionRequestHandler((_, permission, rendre) =>
    rendre(permission === "clipboard-sanitized-write"));

  fenetre = new BrowserWindow({ width: 1280, height: 860, minWidth: 480, minHeight: 500, title: "Ibid" });
  // La saisie rapide part avec la fenêtre : seule, elle tiendrait la base ouverte.
  fenetre.on("closed", () => { fenetre = null; rapide?.close(); });
  void fenetre.loadURL(s.url);
}

async function lancer(): Promise<void> {
  Menu.setApplicationMenu(menus());
  let chemin = await premiereBase();
  while (chemin && !service) {
    try {
      service = await servir(chemin);
    } catch (e) {
      // Base déjà tenue, synchronisée, illisible : le message du noyau le dit, et on en
      // choisit une autre. Une panne se dit au même endroit : une appli n'a pas de console.
      chemin = await demander("Cette base ne s'ouvre pas", messageSansTerminal((e as Error).message));
    }
  }
  if (!service) { app.quit(); return; }
  ouvrirLaFenetre(service);
  // Pris par un autre logiciel, le raccourci manque sans arrêter l'appli : la case du menu
  // se montre décochée, et « Saisie rapide » s'y ouvre quand même.
  poserLeRaccourci(reglages().raccourci !== false);
  Menu.setApplicationMenu(menus());
  const appli = process.platform === "darwin" ? appliInstallee(process.execPath) : null;
  if (appli) nettoyer(appli);
  try { rmSync(telecharges(), { recursive: true, force: true }); } catch { /* l'installeur le tient encore : au prochain lancement */ }
  const { verifier, verifieLe = 0 } = reglages();
  // `--base` est un essai : il ne doit dépendre ni du réseau ni d'une version publiée.
  if (app.isPackaged && !demandee() && verifier !== false && Date.now() - verifieLe > UN_JOUR)
    void verifierLesMisesAJour(false);
}

// Une seule appli à la fois : la seconde montrerait un refus de verrou à qui a seulement
// double-cliqué deux fois.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (fenetre?.isMinimized()) fenetre.restore();
    fenetre?.focus();
  });
  // Fermer la fenêtre quitte, sur Mac aussi : une appli sans fenêtre tiendrait le verrou
  // de la base sans que rien ne le montre.
  app.on("window-all-closed", () => { if (service) app.quit(); });
  app.on("before-quit", (e) => {
    if (!service) return;
    e.preventDefault();
    const s = service;
    service = null;
    globalShortcut.unregisterAll();
    const { db } = s.base();
    void s.arreter().finally(() => { db.close(); app.quit(); });
  });
  void app.whenReady().then(lancer).catch((e: unknown) => {
    dialog.showErrorBox("Ibid ne démarre pas", e instanceof Error ? e.message : String(e));
    app.exit(1);
  });
}
