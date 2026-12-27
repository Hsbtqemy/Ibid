// IHM-3 — ce qui part dans l'appli suffit à la faire tourner.
//
// L'appli se conduit pour de bon par `coques/bureau/eprouver.ts`, qui demande un écran. Ici
// on garde ce qui casserait sans bruit : un module du dépôt importé, mais pas embarqué.

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { rassembler } from "../../../coques/bureau/construire.ts";
import { dossierTemporaire } from "../../temporaire.ts";

test("tout ce que l'appli importe voyage avec elle", () => {
  const vers = dossierTemporaire("ibid-appli-");
  rassembler(vers);
  const { main, version } = JSON.parse(readFileSync(join(vers, "package.json"), "utf8")) as { main: string; version: string };
  assert.match(version, /^\d+\.\d+\.\d+/);
  const vus = new Set<string>();
  const suivre = (fichier: string, depuis: string) => {
    assert.ok(existsSync(fichier) && statSync(fichier).isFile(), `${fichier} manque, importé par ${depuis}`);
    if (vus.has(fichier)) return;
    vus.add(fichier);
    const source = readFileSync(fichier, "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
    for (const m of source.matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+)"/g))
      suivre(join(dirname(fichier), m[1]!), fichier);
  };
  suivre(join(vers, main), "package.json");
  assert.ok(vus.size > 40, `seulement ${vus.size} modules suivis : la lecture des imports a cessé de marcher`);
  for (const f of ["LICENSE", "TIERS.md", "node_modules/citeproc/package.json", "coques/web/public/index.html"])
    assert.ok(existsSync(join(vers, f)), `${f} manque`);
});
