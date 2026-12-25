// IHM-3 — conduire l'appli ASSEMBLÉE, et non son code : `node coques/bureau/eprouver.ts EXECUTABLE [IMAGE]`.
//
// Hors de `npm test`, parce qu'il faut un écran et une appli de 270 Mo. Il lance le vrai
// exécutable sur une base jetable, entre une citation par la couture depuis la page, relit
// l'écran, en fait une carte en cliquant « Apprendre », presse le raccourci de la saisie
// rapide comme on le ferait au clavier (sauf sur Mac, qui l'interdit à un essai), quitte, et vérifie que le verrou est rendu. La page se conduit par le port de
// débogage de Chromium : rien dans l'appli ne connaît cet essai.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [executable, image] = process.argv.slice(2);
if (!executable) { console.error("usage : eprouver.ts EXECUTABLE [IMAGE.png]"); process.exit(2); }

const dossier = mkdtempSync(join(tmpdir(), "ibid-eprouver-"));
const base = join(dossier, "essai.ibid.db");
const PORT = 9333;
const enfant = spawn(executable, [
  `--base=${base}`, `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(dossier, "profil")}`,
  ...(process.platform === "linux" ? ["--no-sandbox"] : []),
], { stdio: "inherit" });
const fini = new Promise<number | null>((ok) => enfant.once("exit", ok));
const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function attendre<T>(quoi: string, essayer: () => Promise<T | null | undefined | false>): Promise<T> {
  for (let i = 0; i < 120; i++) {
    const vu = await essayer().catch(() => null);
    if (vu) return vu;
    await dormir(250);
  }
  throw new Error(`jamais vu : ${quoi}`);
}

try {
  type Cible = { type: string; url: string; webSocketDebuggerUrl: string };
  const fenetre = (motif: RegExp) => async () => {
    const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json() as Cible[];
    return cibles.find((c) => c.type === "page" && motif.test(c.url));
  };
  /** Une fenêtre, conduite par le port de débogage. */
  const conduire = async (page: Cible) => {
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let n = 0;
    type Rendu = { result?: { value?: unknown }; data?: string; exceptionDetails?: unknown };
    const commander = (method: string, params: object = {}) => new Promise<Rendu>((ok, ko) => {
      const id = ++n;
      ws.addEventListener("message", function lire(m) {
        const r = JSON.parse(String(m.data)) as { id?: number; result?: Rendu; error?: unknown };
        if (r.id !== id) return;
        ws.removeEventListener("message", lire);
        if (r.error) ko(new Error(JSON.stringify(r.error))); else ok(r.result ?? {});
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const dans = async (expression: string) => {
      const r = await commander("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.equal(r.exceptionDetails, undefined, JSON.stringify(r.exceptionDetails));
      return r.result?.value;
    };
    const photographier = async (vers: string) => {
      const { data } = await commander("Page.captureScreenshot");
      writeFileSync(vers, Buffer.from(data!, "base64"));
    };
    return { ws, commander, dans, photographier, fermer: () => ws.send(JSON.stringify({ id: ++n, method: "Page.close" })) };
  };
  const { commander, dans, photographier, fermer } =
    await conduire(await attendre("la fenêtre", fenetre(/^http:\/\/127\.0\.0\.1/)));

  await attendre("la bibliothèque", () => dans("document.title.includes('Bibliothèque') && document.readyState === 'complete'"));
  assert.equal(await dans("typeof require + typeof process"), "undefinedundefined", "la page voit Node");
  const statut = await dans(`fetch("/api/citer", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texte: "Μῆνιν ἄειδε, θεά", langue: "grc" }) })
    .then(async (r) => r.status + " " + (r.ok ? "" : await r.text()))`);
  assert.match(String(statut), /^20\d /, `la citation n'entre pas : ${statut}`);
  await commander("Page.reload");
  await attendre("la citation à l'écran", () => dans("document.body.innerText.includes('Μῆνιν ἄειδε')"));
  assert.ok(existsSync(`${base}.verrou`), "la base n'est pas verrouillée");
  if (image) await photographier(image);

  // « Apprendre », en cliquant : la ligne, le panneau, le bouton.
  await dans("document.querySelector('.centre tbody tr[data-version] .col-texte').click()");
  await attendre("« Apprendre » sur la fiche", () => dans(`(() => {
    const d = [...document.querySelectorAll('#fiche details')].find((x) => x.querySelector('summary')?.textContent === 'Apprendre');
    if (d) d.open = true; return !!d; })()`));
  await attendre("le bouton des cartes", () => dans(`(() => {
    const b = document.querySelector('#fiche .apprendre button[type=submit]');
    if (!b || b.disabled) return false; b.click(); return true; })()`));
  await attendre("la carte créée", () => dans("document.querySelector('#fiche .apprendre .fait')?.textContent.includes('1 carte créée')"));

  // Le vrai raccourci, depuis le vrai presse-papier.
  const COPIE = "Arma virumque cano";
  if (process.platform !== "darwin") {
    if (process.platform === "win32") execFileSync("powershell", ["-NoProfile", "-STA", "-Command",
      `Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.Clipboard]::SetText('${COPIE}'); [Windows.Forms.SendKeys]::SendWait('^+y')`]);
    else {
      // `xclip` reste en vie pour servir ce qu'on a copié : on ne l'attend pas.
      spawn("xclip", ["-selection", "clipboard"], { stdio: ["pipe", "ignore", "ignore"] }).stdin.end(COPIE);
      await dormir(500);
      execFileSync("xdotool", ["key", "ctrl+shift+y"]);
    }
    const r = await conduire(await attendre("la saisie rapide", fenetre(/rapide\.html/)));
    await attendre("le texte copié", () => r.dans(`document.getElementById('texte')?.value === ${JSON.stringify(COPIE)}`));
    if (image) await r.photographier(image.replace(/\.png$/, "-rapide.png"));
    await r.dans("document.getElementById('enregistrer').click()");
    await attendre("le reçu", () => r.dans("document.getElementById('dit').textContent.startsWith('Enregistrée')"));
    // La Bibliothèque la montre sans qu'on la recharge.
    await attendre("la citation dans l'autre fenêtre", () => dans("document.querySelector('.centre tbody').innerText.includes('Arma virumque')"));
  }
  // Fermer la fenêtre, comme on le fait à la main : l'appli doit quitter d'elle-même.
  fermer();
  const code = await Promise.race([fini, dormir(15_000).then(() => "encore ouverte")]);
  assert.equal(code, 0, `sortie : ${code}`);
  assert.ok(!existsSync(`${base}.verrou`), "le verrou reste après la fermeture");
  console.log("L'appli s'ouvre, enregistre, relit, crée une carte, quitte et rend la base.");
} finally {
  enfant.kill();
  await dormir(300);
  rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
}
