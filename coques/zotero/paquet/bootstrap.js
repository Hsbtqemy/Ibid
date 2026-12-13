// IHM-2 — le cycle de vie du greffon, tel que Zotero l'appelle.
//
// Ce fichier ne contient aucune logique : il charge `ibid.js` — le noyau et la coque,
// assemblés par `npm run greffon` — dans sa propre portée, et lui passe la main. Il
// reste en JavaScript nu parce que Zotero le lit tel quel.

var Ibid;

function install() {}

async function startup({ id, version, rootURI }) {
  // `loadSubScriptWithOptions` et `allowUnsafeURL` : depuis Zotero 11, `loadSubScript`
  // refuse une adresse `jar:`, qui est celle de tout greffon installé. L'option est
  // ignorée par les versions qui ne la connaissent pas.
  const portee = {};
  Services.scriptloader.loadSubScriptWithOptions(rootURI + "ibid.js",
    { target: portee, allowUnsafeURL: true });
  Ibid = portee.Ibid;
  Ibid.demarrer({ id, version, rootURI });
  for (const f of Zotero.getMainWindows()) Ibid.fenetre(f);
}

function onMainWindowLoad({ window }) {
  Ibid?.fenetre(window);
}

function onMainWindowUnload({ window }) {
  Ibid?.quitterFenetre(window);
}

async function shutdown() {
  for (const f of Zotero.getMainWindows()) Ibid?.quitterFenetre(f);
  await Ibid?.arreter();
  Ibid = undefined;
}

function uninstall() {}
