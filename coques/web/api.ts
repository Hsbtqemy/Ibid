// IHM-1 — la couture.
//
// Ce que l'écran a le droit de demander, et rien de plus. Aucune requête SQL ne part
// d'ici : chaque route appelle une fonction du noyau, qui reste le seul écrivain et le
// seul à décider. L'écran affiche ce qu'on lui rend.
//
// Testable sans navigateur, et c'est une exigence de la fiche plutôt qu'un confort : ce
// qui ne vit qu'à l'écran n'est couvert par rien. La couture est donc une fonction pure
// de (requête → réponse), et le service HTTP qui l'enveloppe ne fait que du transport.
//
// Les refus nommés du noyau deviennent des réponses lisibles ; ce qui n'est pas nommé
// remonte, parce qu'une erreur inconnue déguisée en message d'utilisateur est un défaut
// qu'on ne retrouve plus.

import type { DatabaseSync } from "node:sqlite";
import { chercher, RechercheVide } from "../../noyau/recherche/chercher.ts";
import { TexteIndicible, type Predicat } from "../../noyau/recherche/predicat.ts";
import { tous as tousLesConcepts, passages } from "../../noyau/modele/concepts.ts";
import { collections, contenu } from "../../noyau/modele/collections.ts";
import { perimees, muettes } from "../../noyau/modele/indexer.ts";
import { parVersion, type Trouvee } from "../../noyau/modele/saisie.ts";
import { profil, livres, ProfilIllisible } from "../../noyau/rendu/profils.ts";
import { monter } from "../../noyau/rendu/sortie.ts";
import { estDroiteAGauche } from "../../noyau/rendu/typographie.ts";
import { annoncerLocator } from "../../noyau/rendu/formes.ts";
import { notesDeLecture } from "../../noyau/zotero/notes.ts";

export type Requete = {
  methode: string;
  chemin: string;
  parametres: URLSearchParams;
  corps?: unknown;
};

export type Reponse = { statut: number; corps: unknown };

export class Refus extends Error {}

/** Le style CSL, lu une fois par nom. Relire un fichier de style à chaque rendu coûte
 *  plus que tout le reste de la requête, et un style ne change pas pendant une séance. */
const styles = new Map<string, string>();

async function styleXml(nom: string | null, dossier: string | null): Promise<string | null> {
  if (!nom) return null;
  const cle = `${dossier ?? ""}::${nom}`;
  const deja = styles.get(cle);
  if (deja !== undefined) return deja;

  const { installation, lireStyle, recenser, StyleIntrouvable } =
    await import("../../noyau/rendu/styles.ts");
  const chez = dossier ? recenser(dossier) : installation();
  if (!chez)
    throw new Refus("aucun dossier de données Zotero trouvé. Le recenser : npm run styles");
  try {
    const xml = lireStyle(nom, chez);
    styles.set(cle, xml);
    return xml;
  } catch (e) {
    if (e instanceof StyleIntrouvable) throw new Refus(e.message);
    throw e;
  }
}

/** Le prédicat, construit à partir de ce que l'écran envoie.
 *
 *  Des IDENTIFIANTS, jamais des libellés : c'est la règle de MOD-2, et elle vaut ici
 *  autant qu'ailleurs — un écran qui enverrait « mimèsis » ferait de la recherche une
 *  chaîne, donc une chose qui meurt au premier renommage. */
function predicat(p: URLSearchParams): Predicat {
  return {
    texte: p.get("texte") ?? undefined,
    concepts: p.getAll("tag"),
    conceptsStricts: p.get("strict") === "1",
    collections: p.getAll("collection"),
    langues: p.getAll("langue"),
    editions: p.getAll("edition"),
  };
}

const entier = (v: string | null, defaut: number): number => {
  if (v === null) return defaut;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Refus(`« ${v} » n'est pas un nombre`);
  return Math.trunc(n);
};

/** Les citations à rendre, lues PAR IDENTIFIANT.
 *
 *  Et non par l'index de repli, comme c'était le cas : une clé périmée exclut une
 *  citation des recherches par le texte, mais pas de celles par tag ou par collection.
 *  L'écran pouvait donc lister une citation et refuser ensuite de la copier. Rendre une
 *  citation n'a aucune raison de dépendre de l'index de recherche. */
function versions(db: DatabaseSync, ids: readonly string[]): Trouvee[] {
  return ids.map((id) => {
    const t = parVersion(db, id);
    if (!t) throw new Refus(`aucune citation ${id}`);
    return t;
  });
}

export async function traiter(db: DatabaseSync, r: Requete): Promise<Reponse> {
  const { chemin, parametres: p } = r;

  try {
    if (r.methode === "GET" && chemin === "/api/etat") {
      return {
        statut: 200,
        corps: {
          profils: livres(),
          // Le nombre de clés périmées est un fait d'invariant 7, pas une statistique :
          // tant qu'il n'est pas nul, aucune liste de cette base n'est entière.
          perimees: perimees(db),
          // Une clé vide n'est pas un index en retard : elle est à jour et muette. Le
          // compte est ici parce que l'écran doit le porter aussi visiblement que la
          // console, et parce qu'il ne se déduit d'aucun autre chiffre.
          muettes: muettes(db),
          concepts: tousLesConcepts(db).length,
          collections: collections(db).length,
        },
      };
    }

    if (r.methode === "GET" && chemin === "/api/chercher") {
      const reponse = chercher(db, predicat(p), {
        page: entier(p.get("page"), 20),
        depuis: entier(p.get("depuis"), 0),
      });
      // Le sens d'écriture se décide PAR L'ÉTIQUETTE DE LANGUE, et cette règle vit dans
      // le noyau — « une citation hébraïque peut commencer par un chiffre », dit-il.
      // L'écran ne doit ni la redécider ni s'en remettre à l'heuristique du navigateur,
      // qui regarde les caractères. La couture la transporte, c'est tout.
      // Les notes de lecture en une requête, et non une par ligne.
      const notes = notesDeLecture(db, reponse.trouvailles.map((t) => t.version));
      return {
        statut: 200,
        corps: {
          ...reponse,
          trouvailles: reponse.trouvailles.map((t) => ({
            ...t,
            sens: estDroiteAGauche(t.langue) ? "rtl" : "ltr",
            // Et de même pour le locator : « p. » devant n'importe quoi ferait sortir
            // une position EPUB en fausse page. C'est le noyau qui sait le dire.
            annonce: t.locator ? annoncerLocator(t.locator, t.typeLocator) : null,
            // Ce que le LECTEUR avait noté en marge. Il s'affiche à côté de la citation
            // et ne part jamais dans un rendu : on colle la citation et sa référence,
            // pas ce qu'on avait griffonné.
            note: notes.get(t.version) ?? null,
          })),
        },
      };
    }

    if (r.methode === "GET" && chemin === "/api/concepts") {
      return {
        statut: 200,
        corps: tousLesConcepts(db, p.get("langue") ?? "fr").map((c) => ({
          ...c, citations: passages(db, c.id).length,
        })),
      };
    }

    if (r.methode === "GET" && chemin === "/api/collections") {
      return {
        statut: 200,
        corps: collections(db, p.get("langue") ?? "fr").map((c) => ({
          ...c, usages: contenu(db, c.id).length,
        })),
      };
    }

    if (r.methode === "GET" && chemin === "/api/styles") {
      // Les styles INSTALLÉS dans Zotero, pas une liste que nous tiendrions : c'est
      // l'invariant 4 dans son esprit — Zotero fait foi pour ce qui est à lui, et
      // l'utilisateur ne doit pas réinstaller ailleurs ce qu'il a déjà.
      const { installation, recenser } = await import("../../noyau/rendu/styles.ts");
      const dossier = p.get("dossier");
      const chez = dossier ? recenser(dossier) : installation();
      return {
        statut: 200,
        corps: chez
          ? {
              dossier: chez.dossier,
              styles: chez.styles
                .filter((x) => x.titre)
                .map((x) => ({ titre: x.titre, format: x.format, locale: x.locale }))
                .sort((a, b) => String(a.titre).localeCompare(String(b.titre), "fr")),
            }
          // Pas de dossier trouvé n'est pas une panne : on cite alors dans la forme
          // minimale, et l'écran doit pouvoir le dire plutôt que de rester muet.
          : { dossier: null, styles: [] },
      };
    }

    if (r.methode === "GET" && chemin === "/api/rendu") {
      const ids = p.getAll("version");
      if (!ids.length) throw new Refus("aucune citation à rendre");
      let regles;
      try {
        regles = profil(p.get("profil") ?? "francais");
      } catch (e) {
        if (e instanceof ProfilIllisible) throw new Refus(e.message);
        throw e;
      }
      const xml = await styleXml(p.get("style"), p.get("dossier"));
      const { StyleIllisible } = xml
        ? await import("../../noyau/rendu/reference.ts")
        : { StyleIllisible: null };
      try {
        return { statut: 200, corps: await monter(db, versions(db, ids), { profil: regles, styleXml: xml }) };
      } catch (e) {
        if (StyleIllisible && e instanceof StyleIllisible) throw new Refus(e.message);
        throw e;
      }
    }

    return { statut: 404, corps: { erreur: `rien à cette adresse : ${chemin}` } };
  } catch (e) {
    // Les refus que le noyau nomme deviennent des réponses : ils sont destinés à être
    // lus. Le reste remonte — une erreur inconnue déguisée en message d'utilisateur est
    // un défaut qu'on ne retrouve plus.
    if (e instanceof Refus || e instanceof RechercheVide || e instanceof TexteIndicible)
      return { statut: 400, corps: { erreur: (e as Error).message } };
    throw e;
  }
}
