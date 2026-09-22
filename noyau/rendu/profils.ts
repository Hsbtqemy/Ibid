// REN-1 — les profils de rendu.
//
// Des FICHIERS, et non des enregistrements en base. Un profil est de la configuration :
// il dépend de la machine et de la destination — ce qu'on écrit, pour quelle revue, avec
// quelle police — et non du corpus. Le mettre en base le ferait voyager avec les
// citations, alors qu'il ne les concerne pas.
//
// Et il se partage : un laboratoire, un directeur de thèse, une revue peuvent en faire
// circuler un. C'est précisément pour ça qu'il est en JSON et non en module : un profil
// venu d'ailleurs ne doit pas s'exécuter. Le prix est qu'on perd les commentaires — d'où
// le champ `note`, qui existe pour dire POURQUOI un profil est réglé ainsi.
//
// Ce qu'un profil ne fait jamais : toucher `text_raw`. Invariant 1. Tout ce qui est ici
// s'applique au moment de sortir, et la base ne s'en aperçoit pas.

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Refusable } from "../refus.ts";

const DOSSIER = join(dirname(fileURLToPath(import.meta.url)), "profils");

/** Ce que l'espace avant les signes doubles vaut.
 *
 *  Trois options et non une règle en dur, parce que les trois ont des partisans réels :
 *  la règle de l'Imprimerie nationale distingue la fine insécable U+202F devant
 *  `; ! ?` et l'insécable U+00A0 devant `:` ; des éditeurs imposent U+00A0 partout ; et
 *  certaines polices n'ont pas de glyphe pour U+202F, où la fine sort en carré blanc. */
export type Espaces = "imprimerie-nationale" | "insecable" | "aucune";

/** Où se place l'appel de note par rapport à la ponctuation finale.
 *
 *  L'usage français le met AVANT : « …quelque chose de plus positif¹ ». L'usage anglais
 *  le met après, hors des guillemets. Les deux existent, aucun n'est une erreur.
 *
 *  Contrairement à l'espacement, ce réglage ne suit PAS la langue de la citation : il
 *  suit celle du document qu'on écrit. Une thèse française qui cite l'anglais place ses
 *  appels à la française. D'où un réglage simple ici, et non une seconde liste de
 *  langues. */
export type AppelDeNote = "avant-ponctuation" | "apres-ponctuation";

export type Profil = {
  nom: string;
  note?: string;
  espaces: Espaces;
  /** Les langues où la règle d'espacement s'applique, par étiquette de base.
   *
   *  Sans elle, la règle française s'appliquait à TOUT : « he said: hello » devenait
   *  « he said : hello », et « ¿Verdad? » devenait « ¿Verdad ? ». Pour une base de
   *  citations en humanités, le multilingue est le cas normal — c'est l'anglais, le
   *  grec et l'allemand qui étaient abîmés, pas un cas limite.
   *
   *  Une langue absente de la liste traverse sans modification. `und` — indéterminé —
   *  en fait partie par construction : ne pas savoir n'autorise pas à réécrire. */
  espacesPour: string[];
  appelDeNote: AppelDeNote;
  /** Au-delà de ce nombre de caractères, la citation se rend en bloc — sans guillemets,
   *  la référence détachée. Zéro désactive le bloc.
   *
   *  En caractères et non en lignes : « lignes » dépend de la largeur de la page, qui
   *  n'existe pas ici. 320 font environ quatre lignes d'une page ordinaire, ce qui est
   *  le seuil usuel de l'usage français. */
  seuilBloc: number;
  /** Encadrer une version en écriture droite-à-gauche par des isolants directionnels. */
  isolantsBidi: boolean;
};

export class ProfilIllisible extends Refusable {}

const ESPACES_CONNUES: readonly Espaces[] = ["imprimerie-nationale", "insecable", "aucune"];
const APPELS_CONNUS: readonly AppelDeNote[] = ["avant-ponctuation", "apres-ponctuation"];

/** Les clés qu'un profil peut porter, et rien d'autre.
 *
 *  Le module refusait les VALEURS fausses et acceptait les NOMS faux, alors que l'effet
 *  est le même : `"espces"` au lieu de `"espaces"` laissait le défaut « aucune »
 *  s'appliquer, et le rendu sortait sans une seule espace fine pendant que le fichier
 *  déclarait la règle de l'Imprimerie nationale. `"seuilbloc"` faisait disparaître le
 *  bloc. Une faute de frappe dans une clé est la façon la plus ordinaire dont un profil
 *  reçu d'ailleurs échoue, et c'était la seule qui ne se disait pas.
 *
 *  Le prix, et il est réel : un profil écrit pour une version future de l'outil, portant
 *  un réglage que celle-ci ne connaît pas, sera refusé en bloc plutôt qu'appliqué à
 *  moitié. C'est le bon sens du refus ici — appliquer à moitié un profil qu'on ne
 *  comprend pas produit un rendu que personne n'a demandé, et le jour où la question se
 *  posera vraiment, elle se réglera par un numéro de format, comme pour la sauvegarde. */
const CLES_CONNUES: readonly string[] = [
  "nom", "note", "espaces", "espacesPour", "appelDeNote", "seuilBloc", "isolantsBidi",
];

/** La forme d'une étiquette de langue BCP 47, et non la liste des langues du monde.
 *
 *  On ne peut pas vérifier qu'une étiquette désigne une langue qu'on connaît : un profil
 *  a le droit de nommer une langue absente de VOTRE corpus, et `zz` doit passer. Ce qu'on
 *  peut vérifier, c'est que c'en est une — `« français »` n'en est pas une, et
 *  l'accepter revenait à n'appliquer la règle à rien. Le module exige déjà de dire POUR
 *  QUI la règle vaut, au motif qu'une règle sans langue s'appliquerait à l'anglais et au
 *  grec ; une langue qui ne peut correspondre à rien est le même silence, par l'autre
 *  bout. */
const ETIQUETTE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/** Vérifie et complète. Un profil venu d'ailleurs est une entrée, pas du code : ce qu'il
 *  déclare de faux doit se dire, et non produire un rendu silencieusement différent de
 *  ce qu'il annonce. */
export function valider(brut: unknown, provenance: string): Profil {
  if (!brut || typeof brut !== "object")
    throw new ProfilIllisible(`${provenance} : ce n'est pas un objet JSON`);
  const o = brut as Record<string, unknown>;

  const inconnues = Object.keys(o).filter((k) => !CLES_CONNUES.includes(k));
  if (inconnues.length)
    throw new ProfilIllisible(
      `${provenance} : réglage${inconnues.length > 1 ? "s" : ""} inconnu${inconnues.length > 1 ? "s" : ""} ` +
      `${inconnues.map((k) => `« ${k} »`).join(", ")}.\n` +
      `Un profil ne porte que : ${CLES_CONNUES.join(", ")}.\n` +
      "Une clé mal orthographiée laisse son défaut s'appliquer, et le rendu sort " +
      "différent de ce que le fichier annonce.");

  const espaces = o.espaces ?? "aucune";
  if (!ESPACES_CONNUES.includes(espaces as Espaces))
    throw new ProfilIllisible(
      `${provenance} : « espaces » vaut « ${String(espaces)} », attendu ` +
      ESPACES_CONNUES.join(", "));

  // Une règle d'espacement sans langue ne veut rien dire, et c'est la façon dont le
  // défaut se serait reproduit : un profil qui déclare `espaces` sans dire pour qui
  // les appliquerait à tout, ou à rien, selon le défaut qu'on aurait choisi. Les deux
  // sont muets. On exige donc de le dire.
  const pour = o.espacesPour;
  if (espaces !== "aucune") {
    if (!Array.isArray(pour) || pour.length === 0 || pour.some((l) => typeof l !== "string"))
      throw new ProfilIllisible(
        `${provenance} : « espaces » vaut « ${String(espaces)} », il faut donc dire ` +
        "pour quelles langues — « espacesPour » : [\"fr\"] par exemple.\n" +
        "Une règle d'espacement sans langue s'appliquerait à l'anglais et au grec.");
  } else if (pour !== undefined && !Array.isArray(pour)) {
    throw new ProfilIllisible(`${provenance} : « espacesPour » doit être une liste`);
  }

  // Et chaque entrée doit être une étiquette de langue. « français » était accepté, et
  // ne correspondait à rien : la règle ne s'appliquait à AUCUNE citation, silencieusement.
  const malFormees = (Array.isArray(pour) ? pour : [])
    .filter((l) => typeof l === "string" && !ETIQUETTE.test(l));
  if (malFormees.length)
    throw new ProfilIllisible(
      `${provenance} : ${malFormees.map((l) => `« ${String(l)} »`).join(", ")} ` +
      `n'${malFormees.length > 1 ? "ont" : "a"} pas la forme d'une étiquette de langue.\n` +
      "Ce sont les codes de BCP 47 qu'on attend ici — « fr », « en », « grc », " +
      "« fr-FR » —, et non le nom de la langue.\n" +
      "Une étiquette qui ne peut correspondre à rien n'applique la règle à personne.");

  // Le défaut est l'usage anglais, qui est aussi le comportement d'avant ce réglage :
  // un profil qui ne dit rien ne doit pas se mettre à déplacer des appels de note.
  const appel = o.appelDeNote ?? "apres-ponctuation";
  if (!APPELS_CONNUS.includes(appel as AppelDeNote))
    throw new ProfilIllisible(
      `${provenance} : « appelDeNote » vaut « ${String(appel)} », attendu ` +
      APPELS_CONNUS.join(" ou "));

  const seuil = o.seuilBloc ?? 0;
  if (typeof seuil !== "number" || !Number.isInteger(seuil) || seuil < 0)
    throw new ProfilIllisible(`${provenance} : « seuilBloc » doit être un entier positif ou nul`);

  // Absent vaut faux ; présent mais faux se dit. La nuance compte : `"isolantsBidi":
  // "oui"` retombait en silence sur `false`, et une citation hébraïque sortait sans
  // isolants alors que le fichier disait le contraire. Un profil est une entrée, et
  // une entrée qu'on corrige sans le dire ment sur ce qu'elle produit.
  if (o.isolantsBidi !== undefined && typeof o.isolantsBidi !== "boolean")
    throw new ProfilIllisible(
      `${provenance} : « isolantsBidi » doit valoir true ou false, pas ` +
      `« ${String(o.isolantsBidi)} »`);

  return {
    nom: typeof o.nom === "string" && o.nom ? o.nom : provenance,
    note: typeof o.note === "string" ? o.note : undefined,
    espaces: espaces as Espaces,
    espacesPour: (Array.isArray(pour) ? pour : []).map((l) => String(l)),
    appelDeNote: appel as AppelDeNote,
    seuilBloc: seuil,
    isolantsBidi: o.isolantsBidi === true,
  };
}

/** Les profils livrés avec l'outil. */
export function livres(dossier = DOSSIER): string[] {
  return readdirSync(dossier)
    .map((f) => /^(.+)\.json$/.exec(f)?.[1])
    .filter((x): x is string => Boolean(x))
    .sort();
}

/** Un profil par son nom — parmi ceux livrés — ou par le chemin d'un fichier.
 *
 *  Les deux, et sans dossier de configuration inventé : un profil qu'on vous envoie
 *  arrive comme un fichier, et se désigne par son chemin. Un jour où plusieurs
 *  s'accumuleront, un dossier aura un sens ; aujourd'hui il n'en aurait pas. */
export function profil(designation: string, dossier = DOSSIER): Profil {
  const nom = designation.replace(/\.json$/, "");
  const chemin = livres(dossier).includes(nom)
    ? join(dossier, `${nom}.json`)
    : designation;
  let texte: string;
  try {
    texte = readFileSync(chemin, "utf8");
  } catch {
    throw new ProfilIllisible(
      `profil introuvable : « ${designation} ». Livrés : ${livres(dossier).join(", ")}.\n` +
      "Un profil reçu d'ailleurs se désigne par le chemin de son fichier.");
  }
  try {
    return valider(JSON.parse(texte), chemin);
  } catch (e) {
    if (e instanceof ProfilIllisible) throw e;
    throw new ProfilIllisible(`${chemin} : JSON illisible — ${(e as Error).message}`);
  }
}
