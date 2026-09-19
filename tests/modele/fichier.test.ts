import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire, baseDEssai } from "../temporaire.ts";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { saisir } from "../../noyau/modele/saisie.ts";
import { ecrireFichier, estUneBase, CibleEstUneBase } from "../../noyau/modele/fichier.ts";

// Le ménage se fait à la sortie du processus, par `dossierTemporaire`, et non dans un
// `after` : sous Windows un fichier ouvert ne se supprime pas, et un ménage qui passe
// avant la fermeture d'une base ferait échouer le fichier d'essai entier sans qu'aucune
// case ne soit rouge.
const dossier = () => dossierTemporaire("sitacion-fichier-");

// Une vraie base sur le disque : c'est sa SIGNATURE qu'on veut voir refuser, et non une
// extension de fichier.
const base = (d: string, nom = "sitacion.db") => {
  const chemin = join(d, nom);
  const db = baseDEssai(chemin);
  migrer(db);
  saisir(db, { texte: "le travail de saisie de plusieurs mois", langue: "fr" });
  db.close();
  return chemin;
};

describe("écrire un fichier sans détruire ce qu'on ne visait pas", () => {
  test("écrire sur la base qu'on est en train de lire est refusé", () => {
    const d = dossier(), chemin = base(d);
    const avant = readFileSync(chemin);
    assert.throws(() => ecrireFichier(chemin, "une sauvegarde", chemin), CibleEstUneBase);
    assert.deepEqual(readFileSync(chemin), avant, "la base n'a pas été touchée");
  });

  test("écrire sur une AUTRE base est refusé aussi", () => {
    const d = dossier(), lue = base(d), autre = base(d, "un-autre-travail.db");
    const avant = readFileSync(autre);
    // La base d'à côté n'est pas moins précieuse que celle qu'on lit, et l'extension ne
    // prouve rien : c'est la signature qui décide.
    assert.throws(() => ecrireFichier(autre, "un document", lue), CibleEstUneBase);
    assert.deepEqual(readFileSync(autre), avant);
  });

  test("une base nommée autrement qu'en .db est reconnue quand même", () => {
    const d = dossier(), chemin = base(d, "mes-citations");
    assert.equal(estUneBase(chemin), true);
    assert.equal(estUneBase(join(d, "rien-du-tout")), false, "un fichier absent n'est pas une base");
    writeFileSync(join(d, "texte.txt"), "SQLite format 2\u0000 presque");
    assert.equal(estUneBase(join(d, "texte.txt")), false);
  });

  test("écrire deux fois au même nom reste permis", () => {
    const d = dossier(), cible = join(d, "citations.docx");
    // Rendre, relire, rendre de nouveau est le geste normal. Refuser l'écrasement en
    // général rendrait la commande inutilisable pour se protéger d'une frappe.
    ecrireFichier(cible, "premier jet");
    ecrireFichier(cible, "second jet");
    assert.equal(readFileSync(cible, "utf8"), "second jet");
  });

  test("le contenu binaire passe octet pour octet", () => {
    const d = dossier(), cible = join(d, "citations.docx");
    // Un docx est un zip : une écriture qui passerait par du texte le corromprait sans
    // qu'aucune erreur ne se produise, et le fichier ne s'ouvrirait que chez le
    // destinataire.
    const octets = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff, 0x80, 0x0a, 0x1a]);
    ecrireFichier(cible, octets);
    assert.deepEqual(new Uint8Array(readFileSync(cible)), octets);
  });

  test("une écriture qui échoue laisse le fichier précédent entier", () => {
    const d = dossier(), cible = join(d, "citations.docx");
    ecrireFichier(cible, "le document d'hier");

    // On fait échouer l'écriture du provisoire en occupant sa place par un dossier.
    // C'est un disque plein ou une machine éteinte en moins spectaculaire : l'écriture
    // s'interrompt après avoir commencé.
    mkdirSync(`${cible}.part`);
    assert.throws(() => ecrireFichier(cible, "le document d'aujourd'hui"));
    // L'écriture directe remplaçait l'ancien fichier avant d'avoir produit le nouveau :
    // il ne restait ni l'un ni l'autre.
    assert.equal(readFileSync(cible, "utf8"), "le document d'hier");
  });

  test("le fichier provisoire ne survit pas à son renommage", () => {
    const d = dossier();
    ecrireFichier(join(d, "citations.docx"), "un document");
    assert.deepEqual(readdirSync(d).filter((f) => f.endsWith(".part")), []);
  });
});
