// MEM-1 — réviser en ligne de commande.
//
// « Tout dans `noyau/` s'exerce en ligne de commande » : c'est la règle du dépôt, et elle
// vaut ici autant qu'ailleurs. Une séance de révision se prête mal à une commande, et
// c'est justement pour ça qu'il en faut une — sans elle, MEM ne s'éprouverait que par des
// essais, et la première coque découvrirait les manques.
//
// Elle n'est pas interactive, et c'est délibéré : trois gestes séparés — voir le recto,
// retourner, noter — plutôt qu'une boucle qui lit le clavier. Chacun est rejouable,
// scriptable, et une séance interrompue ne l'est jamais au milieu d'un état en mémoire.
//
// La création de cartes N'EST PAS ici : « une carte se crée par un geste, par lot, ou les
// deux » est un arbitrage ouvert du chantier, et une commande écrite avant lui trancherait
// par accident.

import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dues, compterDues, repondre, Introuvable, CarteSansAncrage, type Mode }
  from "./cartes.ts";
import { presenter, Perimee, type Bloc } from "./seance.ts";
import { reglage, fixer, oublierReglage, regleeALaMain, ReglageIllisible } from "./reglage.ts";
import { ENCORE, DIFFICILE, BIEN, FACILE, ReglageInvalide, type Note } from "./fsrs.ts";
import type { Profil } from "../rendu/profils.ts";

const NOTES: Record<string, Note> = {
  encore: ENCORE, difficile: DIFFICILE, bien: BIEN, facile: FACILE,
};

const LIBELLE: Record<Mode, string> = {
  cloze: "texte à trous",
  claim_to_quote: "thème → citation",
  quote_to_source: "citation → source",
  source_to_quote: "source → citation",
  version_confrontation: "version contre version",
};

/** Une face, mise en page pour un terminal. Les blocs y gardent leur nature : c'est ce
 *  que `seance.ts` rend, et une commande n'a pas à réinventer un ordre. */
export function afficher(face: Bloc[]): string {
  return face.map((b) => {
    switch (b.quoi) {
      case "citation": return b.bloc ? `  ${b.texte}` : `« ${b.texte} »`;
      case "reference": return `  — ${b.texte}`;
      case "theme": return `? ${b.texte}`;
    }
  }).join("\n");
}

export function etatDuReglage(db: DatabaseSync): string {
  const r = reglage(db);
  return [
    regleeALaMain(db)
      ? "Réglage de cette base."
      : "Réglage d'origine — cette base ne fixe rien, et suivra le code s'il change.",
    `  rétention visée        ${r.retention}`,
    `  paliers                ${r.paliers.join(", ")} min`,
    `  réapprentissage        ${r.paliersReapprentissage.join(", ") || "aucun"} min`,
    `  intervalle maximum     ${r.intervalleMax} jours`,
    `  paramètres             ${JSON.stringify(r.parametres)}`,
  ].join("\n");
}

const nombres = (brut: string, quoi: string): number[] => {
  const l = brut.split(",").map((x) => x.trim()).filter(Boolean).map(Number);
  if (l.some((n) => !Number.isFinite(n)))
    throw new ReglageIllisible(`${quoi} : attendu des nombres séparés par des virgules`);
  return l;
};

export function repartition(db: DatabaseSync, maintenant: Date): string {
  const total = compterDues(db, maintenant);
  if (!total) return "Rien n'est dû.";
  const lignes = (Object.keys(LIBELLE) as Mode[])
    .map((m) => [m, compterDues(db, maintenant, m)] as const)
    .filter(([, n]) => n > 0)
    .map(([m, n]) => `  ${LIBELLE[m].padEnd(24)} ${n}`);
  return [`${total} carte(s) due(s).`, ...lignes].join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../modele/migrer.ts");
  const { baseOuSortir } = await import("../modele/entree.ts");
  const { profil, ProfilIllisible } = await import("../rendu/profils.ts");
  const { EntreeIllisible } = await import("../modele/entree.ts");

  const args = process.argv.slice(2);
  const arg = (n: string) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };

  if (args.includes("--help")) {
    console.error(
      "usage : reviser                              ce qui est dû, et le recto de la première\n" +
      "        reviser --carte ID --verso           retourne la carte\n" +
      "        reviser --carte ID --note bien       répond, et programme la suivante\n" +
      "        reviser --reglage                    montre le paramétrage de FSRS\n\n" +
      "  Trois gestes séparés plutôt qu'une boucle : chacun est rejouable, et une séance\n" +
      "  interrompue ne l'est jamais au milieu d'un état en mémoire.\n\n" +
      "  --mode NOM        borne la séance à un mode : cloze, claim_to_quote,\n" +
      "                    quote_to_source, source_to_quote, version_confrontation\n" +
      "  --note NOM        encore · difficile · bien · facile\n" +
      "  --profil NOM      la typographie du rendu ; défaut : francais\n" +
      "  --base FICHIER    défaut : sitacion.db\n\n" +
      "  Le paramétrage, qui appartient à la base parce qu'il se réentraîne sur SON\n" +
      "  historique :\n\n" +
      "  --retention X            la rétention visée, strictement entre 0 et 1\n" +
      "  --paliers \"1,10\"         les paliers d'apprentissage, en minutes\n" +
      "  --paliers-reapprentissage \"10\"\n" +
      "  --intervalle-max N       en jours\n" +
      "  --parametres-depuis F    un fichier JSON portant les vingt-et-un nombres\n" +
      "  --reglage-defaut         oublie le réglage de cette base\n\n" +
      "  Changer le paramétrage ne réécrit aucune carte : la stabilité et la difficulté\n" +
      "  déjà calculées restent, seules les révisions à venir suivent le nouveau réglage.\n\n" +
      "  La création de cartes n'est pas ici : « par un geste, par lot, ou les deux »\n" +
      "  est un arbitrage encore ouvert.");
    process.exit(2);
  }

  const db = baseOuSortir(arg("base") ?? "sitacion.db");
  migrer(db);

  const dire = (s: string) => { console.log(s); db.close(); process.exit(0); };
  const plaindre = (s: string) => { console.error(s); db.close(); process.exit(1); };

  try {
    // Le réglage d'abord : c'est une manœuvre sur la base, pas une étape de séance.
    const consigne = {
      ...(arg("retention") !== undefined ? { retention: Number(arg("retention")) } : {}),
      ...(arg("paliers") !== undefined ? { paliers: nombres(arg("paliers")!, "paliers") } : {}),
      ...(arg("paliers-reapprentissage") !== undefined
        ? { paliersReapprentissage: nombres(arg("paliers-reapprentissage")!, "paliers-reapprentissage") }
        : {}),
      ...(arg("intervalle-max") !== undefined
        ? { intervalleMax: Number(arg("intervalle-max")) } : {}),
      ...(arg("parametres-depuis") !== undefined
        ? { parametres: parametresDeFichier(arg("parametres-depuis")!) }
        : {}),
    };
    if (args.includes("--reglage-defaut")) {
      const change = oublierReglage(db);
      dire((change ? "Réglage oublié.\n" : "Cette base ne fixait rien.\n") + etatDuReglage(db));
    }
    if (Object.keys(consigne).length) {
      fixer(db, consigne);
      dire(etatDuReglage(db));
    }
    if (args.includes("--reglage")) dire(etatDuReglage(db));

    const maintenant = new Date();
    const regles: Profil = profil(arg("profil") ?? "francais");
    const mode = arg("mode") as Mode | undefined;

    const cible = arg("carte");
    if (cible) {
      const note = arg("note");
      if (note !== undefined) {
        const n = NOTES[note.toLowerCase()];
        if (!n) plaindre(`note inconnue : ${note}. Attendu : ${Object.keys(NOTES).join(" · ")}`);
        const apres = repondre(db, cible, n!, maintenant, reglage(db));
        dire([
          `Noté « ${note.toLowerCase()} ».`,
          `  revue le    ${apres.etat.reviewed_at!.toISOString()}`,
          `  due le      ${apres.etat.due_at.toISOString()}`,
          `  état        ${apres.etat.state}${apres.etat.step === null ? "" : ` (palier ${apres.etat.step})`}`,
          "",
          repartition(db, maintenant),
        ].join("\n"));
      }
      const p = presenter(db, cible, regles);
      const face = args.includes("--verso") ? p.verso : p.recto;
      dire([`${LIBELLE[p.mode]} — ${args.includes("--verso") ? "verso" : "recto"}`,
            "", afficher(face), "",
            args.includes("--verso")
              ? `Noter : reviser --carte ${cible} --note bien`
              : `Retourner : reviser --carte ${cible} --verso`].join("\n"));
    }

    const liste = dues(db, maintenant, 1, mode);
    const premiere = liste[0];
    if (!premiere) dire(repartition(db, maintenant));
    const p = presenter(db, premiere!.id, regles);
    dire([repartition(db, maintenant), "",
          `${LIBELLE[p.mode]} — recto`, "", afficher(p.recto), "",
          `Retourner : reviser --carte ${premiere!.id} --verso`].join("\n"));
  } catch (e) {
    // Tout ce qu'un utilisateur peut provoquer se DIT, et ne jette pas sa pile. La liste
    // est explicite plutôt qu'un `catch` attrape-tout : une erreur qu'on n'avait pas
    // prévue doit remonter entière, parce qu'elle signale un défaut et non une faute de
    // frappe. L'essai de commande a montré qu'il y manquait `ReglageInvalide`.
    for (const classe of [Perimee, ReglageIllisible, ReglageInvalide, ProfilIllisible,
                          Introuvable, CarteSansAncrage, EntreeIllisible])
      if (e instanceof classe) plaindre((e as Error).message);
    throw e;
  }
}

/** Les vingt-et-un, lus dans un fichier. Un fichier absent ou du JSON de travers se
 *  disent : c'est une entrée d'utilisateur, pas un défaut du programme. */
function parametresDeFichier(chemin: string): number[] {
  let brut: string;
  try { brut = readFileSync(chemin, "utf8"); }
  catch { throw new ReglageIllisible(`fichier de paramètres introuvable ou illisible : ${chemin}`); }
  let v: unknown;
  try { v = JSON.parse(brut); }
  catch { throw new ReglageIllisible(`${chemin} : JSON illisible`); }
  if (!Array.isArray(v) || v.some((x) => typeof x !== "number"))
    throw new ReglageIllisible(`${chemin} : attendu une liste de nombres`);
  return v as number[];
}
