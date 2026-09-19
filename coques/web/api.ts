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
import { perimees } from "../../noyau/modele/indexer.ts";
import { retrouver, type Trouvee } from "../../noyau/modele/saisie.ts";
import { profil, livres, ProfilIllisible } from "../../noyau/rendu/profils.ts";
import { monter } from "../../noyau/rendu/sortie.ts";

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

/** Une trouvaille de recherche redevient la forme que le rendu sait lire.
 *
 *  `retrouver` et `chercher` ne rendent pas la même chose — l'une des versions, l'autre
 *  des passages —, et le montage travaille sur la première. Plutôt que de recomposer un
 *  `Trouvee` à la main ici, on relit par identifiant : une forme recopiée dérive, et on
 *  en a fait l'expérience trois fois cette semaine. */
function versions(db: DatabaseSync, ids: readonly string[]): Trouvee[] {
  const trouvees: Trouvee[] = [];
  for (const id of ids) {
    const texte = db.prepare("SELECT text_raw FROM text_version WHERE id = ?").get(id) as
      { text_raw?: string } | undefined;
    if (!texte?.text_raw) throw new Refus(`aucune citation ${id}`);
    const t = retrouver(db, String(texte.text_raw)).find((x) => x.version === id);
    if (!t) throw new Refus(
      `la citation ${id} n'est pas indexée — elle n'apparaît dans aucun résultat.\n` +
      "La réindexer : npm run indexer");
    trouvees.push(t);
  }
  return trouvees;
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
      return { statut: 200, corps: reponse };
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
