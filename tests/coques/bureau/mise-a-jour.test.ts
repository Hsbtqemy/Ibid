// IHM-3 — ce qu'une mise à jour accepte, et ce qu'elle refuse.
//
// L'échange de l'appli se conduit pour de bon par `coques/bureau/eprouver-maj.ts`, qui
// demande un écran et un Mac. Ici, la question à GitHub et le fichier reçu.

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { appliInstallee, chercher, nettoyer, nomInstalleur, plusRecente, telecharger } from "../../../coques/bureau/mise-a-jour.ts";
import { dossierTemporaire } from "../../temporaire.ts";

const OCTETS = new TextEncoder().encode("un installeur");
const EMPREINTE = createHash("sha256").update(OCTETS).digest("hex");
const ADRESSE = "https://github.com/Hsbtqemy/Ibid/releases/download/v1.10.0/Ibid-1.10.0-mac-arm64.dmg";
const piece = { name: "Ibid-1.10.0-mac-arm64.dmg", browser_download_url: ADRESSE, digest: `sha256:${EMPREINTE}`, size: OCTETS.length };

const repondre = (t: test.TestContext, corps: object, status = 200) =>
  t.mock.method(globalThis, "fetch", async () =>
    new Response(corps instanceof Uint8Array ? corps : JSON.stringify(corps), { status }));

test("les numéros se comparent en nombres, et un numéro d'essai ne se propose pas", () => {
  assert.ok(plusRecente("v1.10.0", "1.9.3"));
  assert.ok(plusRecente("2.0.0", "1.99.99"));
  assert.ok(!plusRecente("1.0.0", "1.0.0"));
  assert.ok(!plusRecente("1.0.0", "1.0.1"));
  assert.ok(!plusRecente("1.1.0-rc1", "1.0.0"));
  assert.ok(!plusRecente("", "1.0.0"));
});

test("une version plus récente se trouve, avec l'installeur de cette machine", async (t) => {
  repondre(t, { tag_name: "v1.10.0", assets: [piece] });
  const v = await chercher("1.9.0", "darwin", "arm64");
  assert.deepEqual(v, { numero: "1.10.0", fichier: { nom: piece.name, adresse: ADRESSE, empreinte: EMPREINTE, taille: OCTETS.length } });
  assert.equal((await chercher("1.9.0", "win32", "x64"))?.fichier, null);
  assert.equal(await chercher("1.10.0", "darwin", "arm64"), null);
});

test("un fichier sans empreinte, ou d'une autre adresse, ne se propose pas", async (t) => {
  for (const change of [{ digest: null }, { browser_download_url: "https://exemple.org/Ibid.dmg" }]) {
    const m = repondre(t, { tag_name: "v1.10.0", assets: [{ ...piece, ...change }] });
    assert.equal((await chercher("1.9.0", "darwin", "arm64"))?.fichier, null);
    m.mock.restore();
  }
});

test("un refus de GitHub se dit, et ne passe pas pour « à jour »", async (t) => {
  repondre(t, {}, 403);
  await assert.rejects(chercher("1.0.0", "darwin", "arm64"), /403/);
});

test("le fichier reçu s'écrit entier, et un fichier changé en route s'efface", async (t) => {
  const dossier = dossierTemporaire("ibid-maj-");
  const f = { nom: piece.name, adresse: ADRESSE, empreinte: EMPREINTE, taille: OCTETS.length };
  repondre(t, OCTETS);
  let part = 0;
  const vers = await telecharger(f, dossier, (p) => { part = p; });
  assert.deepEqual(new Uint8Array(readFileSync(vers)), OCTETS);
  assert.equal(part, 1);
  await assert.rejects(telecharger({ ...f, empreinte: "0".repeat(64) }, dossier, () => {}), /n'est pas celui/);
  assert.deepEqual(readdirSync(dossier), []);
});

test("seule une appli posée quelque part se remplace", () => {
  assert.equal(appliInstallee("/Applications/Ibid.app/Contents/MacOS/Ibid"), "/Applications/Ibid.app");
  assert.equal(appliInstallee("/Volumes/Ibid/Ibid.app/Contents/MacOS/Ibid"), null);
  assert.equal(appliInstallee("/private/var/folders/x/AppTranslocation/Y/d/Ibid.app/Contents/MacOS/Ibid"), null);
  assert.equal(appliInstallee("/opt/Ibid/Ibid"), null);
});

test("le ménage n'efface que les restes d'une mise à jour", () => {
  const d = dossierTemporaire("ibid-maj-");
  for (const nom of ["Ibid.app", "Zotero.app", ".Ibid-mise-a-jour-abc"]) mkdirSync(join(d, nom));
  writeFileSync(join(d, ".Ibid-mise-a-jour-abc", "x"), "");
  nettoyer(join(d, "Ibid.app"));
  assert.deepEqual(readdirSync(d).sort(), ["Ibid.app", "Zotero.app"]);
  assert.ok(existsSync(join(d, "Ibid.app")));
});

test("le nom cherché est celui que la fabrication donne", () => {
  const source = readFileSync(new URL("../../../coques/bureau/construire.ts", import.meta.url), "utf8");
  assert.match(source, /`Ibid-\$\{version\}-mac-\$\{puce\}\.dmg`/);
  assert.match(source, /"Ibid-\$\{version\}-windows-\$\{arch\}\.\$\{ext\}"/);
  assert.match(source, /"Ibid-\$\{version\}-linux-\$\{arch\}\.\$\{ext\}"/);
  assert.equal(nomInstalleur("1.1.0", "linux", "x64"), "Ibid-1.1.0-linux-amd64.deb");
  assert.equal(nomInstalleur("1.1.0", "win32", "x64"), "Ibid-1.1.0-windows-x64.exe");
});
