// IHM-3 — conduire une mise à jour sur l'appli INSTALLÉE :
// `node coques/bureau/eprouver-maj.ts EXECUTABLE INSTALLEUR`.
//
// L'appli se croit en 0.0.1, et GitHub lui répond que la version de l'installeur vient de
// paraître. Tout le reste est vrai : le menu, le téléchargement, l'empreinte, l'échange et la
// réouverture. Les réponses se changent par le port de débogage du processus principal, donc
// rien dans l'appli ne connaît cet essai. Sous Linux, où le système demande un mot de passe,
// l'essai s'arrête à l'ouverture du paquet.
//
// À ne pas lancer sur une appli dont on se sert : elle est remplacée.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const [executable, donne] = process.argv.slice(2);
if (!executable || !donne) { console.error("usage : eprouver-maj.ts EXECUTABLE INSTALLEUR"); process.exit(2); }
const installeur = resolve(donne);
const numero = /^Ibid-(\d+\.\d+\.\d+)-/.exec(basename(installeur))?.[1];
assert.ok(numero, "le nom de l'installeur ne dit pas sa version");

const octets = readFileSync(installeur);
const version = {
  tag_name: `v${numero}`,
  assets: [{
    name: basename(installeur), size: octets.length,
    browser_download_url: `https://github.com/Hsbtqemy/Ibid/releases/download/v${numero}/${basename(installeur)}`,
    digest: `sha256:${createHash("sha256").update(octets).digest("hex")}`,
  }],
};

const dossier = mkdtempSync(join(tmpdir(), "ibid-maj-"));
const PORT = 9334;
const enfant = spawn(executable, [
  `--inspect=${PORT}`, `--base=${join(dossier, "essai.ibid.db")}`, `--user-data-dir=${join(dossier, "profil")}`,
  ...(process.platform === "linux" ? ["--no-sandbox"] : []),
], { stdio: "inherit" });
const fini = new Promise<number | null>((ok) => enfant.once("exit", ok));
const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function attendre<T>(quoi: string, essayer: () => Promise<T | null | undefined | false>): Promise<T> {
  for (let i = 0; i < 240; i++) {
    const vu = await essayer().catch(() => null);
    if (vu) return vu;
    await dormir(250);
  }
  throw new Error(`jamais vu : ${quoi}`);
}

/** Évalue dans le processus principal, où `electron` et `fetch` sont ceux de l'appli. */
async function dans(expression: string): Promise<unknown> {
  const [cible] = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json() as { webSocketDebuggerUrl: string }[];
  const ws = new WebSocket(cible!.webSocketDebuggerUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  try {
    const r = await new Promise<{ result: { result: { value?: unknown }; exceptionDetails?: unknown } }>((ok) => {
      ws.onmessage = (m) => { const lu = JSON.parse(String(m.data)); if (lu.id === 1) ok(lu); };
      ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { awaitPromise: true, returnByValue: true, expression:
        `(async () => { const electron = process.getBuiltinModule("module").createRequire(process.execPath)("electron"); return (${expression}); })()` } }));
    });
    assert.equal(r.result.exceptionDetails, undefined, JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  } finally { ws.close(); }
}
const ouverte = () => dans("electron.BrowserWindow.getAllWindows().some((f) => /^http/.test(f.webContents.getURL()))");

const racine = process.platform === "darwin" ? executable.replace(/\/Contents\/MacOS\/[^/]+$/, "") : dirname(executable);
const temoin = join(racine, "avant-la-mise-a-jour");
try {
  await attendre("la fenêtre", ouverte);
  const avant = await dans("process.pid");
  // Sous Windows, l'ancien dossier est effacé : un fichier posé là en témoigne.
  if (process.platform === "win32") writeFileSync(temoin, "");
  const inode = statSync(racine).ino;

  await dans(`(() => {
    globalThis.__vu = [];
    electron.app.getVersion = () => "0.0.1";
    electron.dialog.showMessageBox = async (...a) => { const o = a.at(-1); globalThis.__vu.push(o.message); return { response: 0 }; };
    electron.shell.openPath = async (c) => { globalThis.__vu.push("ouvert : " + c); return ""; };
    const vrai = globalThis.fetch;
    globalThis.fetch = async (u, o) => {
      if (String(u).startsWith("https://api.github.com/")) return new Response(${JSON.stringify(JSON.stringify(version))});
      if (String(u).startsWith("https://github.com/")) return new Response(process.getBuiltinModule("fs").readFileSync(${JSON.stringify(installeur)}));
      return vrai(u, o);
    };
    electron.Menu.getApplicationMenu().getMenuItemById("mises-a-jour").click();
  })()`);
  /** Le bandeau, tel que la page l'affiche, et un clic sur un de ses boutons. */
  const presser = (geste: string) => attendre(`le bouton « ${geste} »`, () => dans(`electron.BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(
    '(() => { const b = document.querySelector(".mise-a-jour [data-geste=${geste}]"); const dit = b && b.closest(".mise-a-jour").innerText; b?.click(); return dit; })()')`));
  assert.match(String(await presser("telecharger")), new RegExp(`Ibid ${numero.replaceAll(".", "\\.")} est disponible`));

  if (process.platform === "linux") {
    await presser("ouvrir");
    const vu = await attendre("l'ouverture du paquet", async () => {
      const v = await dans("globalThis.__vu") as string[];
      return v.some((m) => m.startsWith("ouvert : ")) && v;
    });
    assert.equal(vu.length, 1, `une boîte de dialogue s'est ouverte : ${vu.join(" ; ")}`);
    await dans("void setTimeout(() => electron.app.quit(), 100)");
    assert.equal(await fini, 0);
  } else {
    await presser("installer");
    let vu: unknown = [];
    const suivre = setInterval(() => { void dans("globalThis.__vu").then((v) => { if (Array.isArray(v)) vu = v; }, () => {}); }, 300);
    const code = await Promise.race([fini, dormir(90_000).then(() => "encore ouverte")]);
    clearInterval(suivre);
    assert.equal(code, 0, `sortie : ${code} ; vu : ${JSON.stringify(vu)}`);
    if (process.platform === "darwin") {
      // Rouverte avec les mêmes options, elle répond au même port.
      await attendre("l'appli rouverte", ouverte);
      assert.notEqual(await dans("process.pid"), avant);
      assert.notEqual(statSync(racine).ino, inode, "l'appli n'a pas été remplacée");
      execFileSync("codesign", ["--verify", "--deep", "--strict", racine], { stdio: "inherit" });
      const restes = execFileSync("ls", ["-A", dirname(racine)], { encoding: "utf8" });
      assert.doesNotMatch(restes, /\.Ibid-mise-a-jour-/, "l'ancienne appli reste à côté");
      await dans("void setTimeout(() => electron.app.quit(), 100)");
    } else {
      await attendre("l'appli rouverte", async () =>
        !existsSync(temoin) && existsSync(executable) &&
        execFileSync("tasklist", ["/FI", "IMAGENAME eq Ibid.exe"], { encoding: "utf8" }).includes("Ibid.exe"));
      execFileSync("taskkill", ["/F", "/IM", "Ibid.exe"], { stdio: "ignore" });
    }
  }
  console.log("La version se trouve, se télécharge, se vérifie et s'installe.");
} finally {
  enfant.kill();
  await dormir(500);
  rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
}
