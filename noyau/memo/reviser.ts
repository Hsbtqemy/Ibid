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
import { compterDues, repondre, refaireMasque, reprendre, Introuvable, CarteSansAncrage,
         MasqueInvalide, MasqueAReprendre, type Mode } from "./cartes.ts";
import { LotImpossible } from "./creation.ts";
// `collections.ts` a SA propre classe `Introuvable`, homonyme et distincte de celle de
// `cartes.ts` : un identifiant de collection mal tapé jetait donc sa pile d'appels, parce
// que la liste des erreurs dicibles n'en connaissait qu'une des deux.
import { Introuvable as CollectionIntrouvable } from "../modele/collections.ts";
import { presenter, prochaine, MODES, TOUS_LES_MODES, Perimee, type Bloc }
  from "./seance.ts";
import { reglage, fixer, fixees, oublierReglage, regleeALaMain, ReglageIllisible,
         type Consigne } from "./reglage.ts";
import { ENCORE, DIFFICILE, BIEN, FACILE, ReglageInvalide, type Note } from "./fsrs.ts";
import type { Profil } from "../rendu/profils.ts";

// `Object.create(null)` et `Object.hasOwn` : sans eux, `--note constructor` trouvait une
// FONCTION dans la chaîne de prototypes, la garde `if (!n)` la laissait passer, et
// l'utilisateur recevait une erreur interne au lieu de la liste des notes. Le même piège
// s'était déjà refermé sur le recensement des provenances d'annotation, en septembre.
const NOTES: Record<string, Note> = Object.assign(Object.create(null), {
  encore: ENCORE, difficile: DIFFICILE, bien: BIEN, facile: FACILE,
});

// Les libellés viennent du noyau : la commande et la coque doivent nommer les modes de
// la même façon, et deux listes divergent comme tout le reste.
const LIBELLE = MODES;
const estUnMode = (x: string): x is Mode => Object.hasOwn(MODES, x);

/** Une face, mise en page pour un terminal. Les blocs y gardent leur nature : c'est ce
 *  que `seance.ts` rend, et une commande n'a pas à réinventer un ordre. */
export function afficher(face: Bloc[]): string {
  return face.map((b) => {
    switch (b.quoi) {
      case "citation": {
        const dit = b.bloc ? `  ${b.texte}` : `« ${b.texte} »`;
        // Apprendre par cœur un texte qu'aucun humain n'a relu, c'est apprendre une
        // faute possible. La marque se voit donc ici aussi.
        return b.aVerifier ? `${dit}\n  [à vérifier : personne n'a relu ce texte]` : dit;
      }
      case "reference": return `  — ${b.texte}`;
      case "theme": return `? ${b.texte}`;
    }
  }).join("\n");
}

/** L'état du réglage, en distinguant ce que la base CHOISIT de ce qu'elle hérite.
 *
 *  La distinction n'est pas cosmétique : « rétention 0,9 » n'a pas le même sens selon
 *  qu'on l'a voulue ou qu'on la reçoit. Une valeur héritée suivra le code le jour où
 *  celui-ci changera de version de FSRS ; une valeur choisie, non. */
export function etatDuReglage(db: DatabaseSync): string {
  const r = reglage(db);
  const choisies = fixees(db);
  const dit = (nom: keyof Consigne, libelle: string, valeur: string) =>
    `  ${libelle.padEnd(22)} ${valeur}${choisies.has(nom) ? "" : "   (hérité)"}`;
  return [
    regleeALaMain(db)
      ? "Réglage de cette base. Ce qui est hérité suivra le code s'il change."
      : "Réglage d'origine — cette base ne fixe rien, et suivra le code s'il change.",
    dit("retention", "rétention visée", String(r.retention)),
    dit("paliers", "paliers", `${r.paliers.join(", ")} min`),
    dit("paliersReapprentissage", "réapprentissage",
        `${r.paliersReapprentissage.join(", ") || "aucun"} min`),
    dit("intervalleMax", "intervalle maximum", `${r.intervalleMax} jours`),
    dit("parametres", "paramètres", JSON.stringify(r.parametres)),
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
  const lignes = TOUS_LES_MODES
    .map((m) => [m, compterDues(db, maintenant, m)] as const)
    .filter(([, n]) => n > 0)
    .map(([m, n]) => `  ${LIBELLE[m].padEnd(24)} ${n}`);
  return [`${total} carte(s) due(s).`, ...lignes].join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { migrer } = await import("../modele/migrer.ts");
  const { profil, ProfilIllisible } = await import("../rendu/profils.ts");
  const { EntreeIllisible } = await import("../modele/entree.ts");

  const args = process.argv.slice(2);
  const { baseOuSortirNommee, lecteur, drapeau, refuserLesInconnues, OPTIONS_DE_LA_PORTE } = await import("../modele/entree.ts");
  refuserLesInconnues(args, [...OPTIONS_DE_LA_PORTE, "carte", "collection", "contre", "creer", "ecrire", "intervalle-max", "mode",
     "note", "paliers", "paliers-reapprentissage", "parametres-depuis", "profil",
     "reglage", "reglage-defaut", "reprendre", "retention", "trous", "version", "verso"],
    "la séance aurait répondu à une autre question, ou le réglage serait resté celui d'avant.");
  const arg = lecteur(args);

  if (drapeau(args, "help")) {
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
      "  --trous \"23-27\"   refait le masque d'une carte périmée, et la remet en jeu\n" +
      "  --reprendre       lève une mise de côté faite à la main\n" +
      "  --profil NOM      la typographie du rendu ; défaut : francais\n" +
      "  --base FICHIER    défaut : ibid.db\n\n" +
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
      "  Poser des cartes — par lot pour ce qui se déduit, un geste pour ce qui se\n" +
      "  décide. Comme `importer` et `supprimer`, un lot annonce avant d'écrire :\n\n" +
      "  reviser --creer quote_to_source --collection ID [--ecrire]\n" +
      "  reviser --creer source_to_quote --collection ID [--ecrire]\n" +
      "  reviser --creer claim_to_quote  --collection ID [--ecrire]\n" +
      "  reviser --creer cloze --version ID                 propose un masque\n" +
      "  reviser --creer cloze --version ID --trous \"23-27\" --ecrire\n" +
      "  reviser --creer version_confrontation --version ID --contre ID --ecrire\n\n" +
      "  Un texte à trous ne se pose pas par lot : son masque se confirme un par un.\n" +
      "  Une confrontation non plus : un passage à trois versions donne trois couples,\n" +
      "  et rien ne dit lequel on veut réviser.");
    process.exit(2);
  }

  const db = baseOuSortirNommee(arg("base"));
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
    if (drapeau(args, "reglage-defaut")) {
      const change = oublierReglage(db);
      dire((change ? "Réglage oublié.\n" : "Cette base ne fixait rien.\n") + etatDuReglage(db));
    }
    if (Object.keys(consigne).length) {
      const { repare } = fixer(db, consigne);
      dire([
        ...(repare.length
          ? [`Ce que la base gardait d'illisible a été jeté : ${repare.join(", ")}.`,
             "Ces réglages suivent de nouveau le code.", ""]
          : []),
        etatDuReglage(db),
      ].join("\n"));
    }
    if (drapeau(args, "reglage")) dire(etatDuReglage(db));

    const maintenant = new Date();
    const regles: Profil = profil(arg("profil") ?? "francais");
    // Un mode mal tapé rendait une séance VIDE, donc « rien n'est dû » — le silence le
    // plus trompeur qui soit, puisqu'il ressemble à une bonne nouvelle.
    const modeBrut = arg("mode");
    if (modeBrut !== undefined && !estUnMode(modeBrut))
      plaindre(`mode inconnu : ${modeBrut}. Attendu : ${TOUS_LES_MODES.join(" · ")}`);
    const mode = modeBrut as Mode | undefined;

    // ─── poser des cartes ───────────────────────────────────────────────────
    const creer = arg("creer") as Mode | undefined;
    if (creer) {
      const { parLot, proposerMasque, lireTrous } = await import("./creation.ts");
      const { creerCloze, creerConfrontation } = await import("./cartes.ts");
      if (!estUnMode(creer))
        plaindre(`mode inconnu : ${creer}. Attendu : ${TOUS_LES_MODES.join(" · ")}`);

      const version = arg("version");
      if (creer === "cloze") {
        if (!version)
          plaindre("un texte à trous ne se pose pas par lot : son masque se confirme un par\n" +
                   "un. Le poser sur une citation : --creer cloze --version ID");
        const texte = String((db.prepare("SELECT text_raw t FROM text_version WHERE id = ?")
          .get(version!) as { t?: string } | undefined)?.t ?? "");
        if (!texte) plaindre(`aucune citation ne porte l'identifiant ${version}`);
        const trous = arg("trous") ? lireTrous(arg("trous")!) : proposerMasque(texte);
        // Une proposition vide est une réponse, pas un défaut : ce texte n'a aucun mot
        // assez long pour qu'on le masque sans que la phrase devienne une devinette.
        if (!trous.length)
          plaindre("aucun mot assez long à masquer dans cette citation.\n" +
                   "Les désigner à la main : --trous \"23-27\", en caractères, le second exclu.");
        const { trouer } = await import("./seance.ts");
        const vu = trouer(texte, trous);
        const bornes = trous.map((t) => `${t.debut}-${t.fin}`).join(",");
        if (!drapeau(args, "ecrire"))
          dire([arg("trous") ? "Ce masque :" : "Masque proposé — à confirmer :",
                "", `  ${vu.troue}`, "",
                `  trous     ${bornes}`,
                `  cachés    ${vu.reponses.join(" · ")}`,
                // Le texte montré est le texte BRUT, sans la typographie du rendu, et
                // c'est voulu : les bornes se comptent là-dedans. Les montrer sur un
                // texte espacé donnerait des nombres qui ne se retapent pas.
                "  (texte brut : c'est là que les bornes se comptent)", "",
                `Poser : reviser --creer cloze --version ${version} --trous "${bornes}" --ecrire`]
            .join("\n"));
        dire(`Carte posée : ${creerCloze(db, version!, trous, maintenant)}`);
      }

      if (creer === "version_confrontation") {
        const a = arg("version"), b = arg("contre");
        if (!a || !b)
          plaindre("une confrontation ne se pose pas par lot : un passage à trois versions\n" +
                   "donne trois couples, et rien ne dit lequel on veut réviser.\n" +
                   "La poser sur un couple : --version ID --contre ID");
        if (!drapeau(args, "ecrire"))
          dire(`Confronterait ${a} à ${b}.\nPoser : ajouter --ecrire`);
        dire(`Carte posée : ${creerConfrontation(db, a!, b!, maintenant)}`);
      }

      const col = arg("collection");
      if (!col)
        plaindre(`${LIBELLE[creer]} se pose par lot sur une collection : ` +
                 "--collection LIBELLÉ|ID");
      // PAR LIBELLÉ AUTANT QUE PAR IDENTIFIANT. Cette porte n'acceptait que l'identifiant
      // — un ULID, qu'on ne tape pas — là où `ranger` et `rendre` prennent le nom du
      // chapitre qu'on écrit. C'était la seule des quatre dans ce cas.
      const { designerCollection, Introuvable } = await import("../modele/collections.ts");
      let quelle;
      try { quelle = designerCollection(db, col!); }
      catch (e) {
        if (!(e instanceof Introuvable)) throw e;
        plaindre((e as Error).message);
      }
      const lot = parLot(db, creer, quelle!.id, { ecrire: drapeau(args, "ecrire"), maintenant });
      dire([
        `${LIBELLE[creer]} — ${lot.aPoser.length} carte(s) ${lot.ecrit ? "posée(s)" : "à poser"}.`,
        ...(lot.deja ? [`  ${lot.deja} en avaient déjà une`] : []),
        ...(lot.horsSujet ? [`  ${lot.horsSujet} hors sujet : ce mode ne s'y applique pas`] : []),
        ...(lot.ecrit || !lot.aPoser.length ? [] : ["", "Poser : ajouter --ecrire"]),
      ].join("\n"));
    }

    const cible = arg("carte");
    if (cible) {
      // Refaire le masque : le geste que la péremption appelle. Les mots ont bougé, on
      // les redésigne sur le texte d'aujourd'hui — l'état FSRS, lui, ne bouge pas, parce
      // que redécouper un trou n'est pas recommencer à apprendre.
      if (arg("trous") && !arg("creer")) {
        const { lireTrous } = await import("./creation.ts");
        refaireMasque(db, cible, lireTrous(arg("trous")!));
        dire([`Masque refait sur ${cible}.`, "", afficher(presenter(db, cible, regles).recto)]
          .join("\n"));
      }
      if (drapeau(args, "reprendre")) {
        const repris = reprendre(db, cible);
        dire(repris ? `Carte ${cible} reprise.` : `La carte ${cible} n'était pas en attente.`);
      }
      const note = arg("note");
      if (note !== undefined) {
        const n = Object.hasOwn(NOTES, note.toLowerCase())
          ? NOTES[note.toLowerCase()] : undefined;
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
      const face = drapeau(args, "verso") ? p.verso : p.recto;
      dire([`${LIBELLE[p.mode]} — ${drapeau(args, "verso") ? "verso" : "recto"}`,
            "", afficher(face), "",
            drapeau(args, "verso")
              ? `Noter : reviser --carte ${cible} --note bien`
              : `Retourner : reviser --carte ${cible} --verso`].join("\n"));
    }

    const { presentation, ecartees } = prochaine(db, maintenant, regles, { mode });
    const mises = ecartees.length
      ? ["", `${ecartees.length} carte(s) enjambée(s), qui demandent un geste :`,
         ...ecartees.map((e) => `  ${e.carte}  ${LIBELLE[e.mode]}\n    ${e.pourquoi.split("\n")[0]}`)]
      : [];
    if (!presentation) dire([repartition(db, maintenant), ...mises].join("\n"));
    // `dire` sort du processus ; le `!` est une affirmation, pas un contournement.
    dire([repartition(db, maintenant), ...mises, "",
          `${LIBELLE[presentation!.mode]} — recto`, "", afficher(presentation!.recto), "",
          `Retourner : reviser --carte ${presentation!.carte} --verso`].join("\n"));
  } catch (e) {
    // Tout ce qu'un utilisateur peut provoquer se DIT, et ne jette pas sa pile. La liste
    // est explicite plutôt qu'un `catch` attrape-tout : une erreur qu'on n'avait pas
    // prévue doit remonter entière, parce qu'elle signale un défaut et non une faute de
    // frappe. L'essai de commande a montré qu'il y manquait `ReglageInvalide`.
    for (const classe of [Perimee, ReglageIllisible, ReglageInvalide, ProfilIllisible,
                          Introuvable, CollectionIntrouvable, CarteSansAncrage,
                          EntreeIllisible, MasqueInvalide, MasqueAReprendre, LotImpossible])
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
