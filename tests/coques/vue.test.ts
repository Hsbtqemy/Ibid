import { test, describe } from "node:test";
import assert from "node:assert/strict";
// Un `.js` et non un `.ts` : un navigateur ne charge pas de TypeScript, et le dépôt ne
// compile pas. Ce que l'écran FORMULE s'éprouve quand même ici, sans navigateur — c'est
// toute la raison de l'avoir séparé de son DOM.
import {
  phraseDuCompte, suivante, margeDe, presseCitation, phraseDeLEtat, alerteDIndex, phraseDesMuettes,
  libelleSansSource,
  lignesDuRecu, phraseDeLaTrouvabilite, phraseDuRetrait, ligneDUsage,
  compteDuDossier, precisionDuDossier, phraseDeLaSuppression, phraseDesDossiers,
  phraseDuCompteDuLieu, libelleDeLaSuite, lesLangues, tagsDeLaLigne, sourceEnLigne, nomDeLangue, enteteDeVersion,
  lignesVisibles, arianeDuLieu, phraseDuLieuVide, nomDOrigine, compteDuTexte, phraseDesDefauts, phraseDeLaSelection, titreDuLot, partDuLot, phraseDeLaSuppressionEnLot, phraseDuGesteEnLot, ligneDuDoublon, difference, phraseDesCartes, changementsDeLaModif, phraseDesChangements, phraseDesPaires, ligneDeLaPaire, phraseDesLibres, tagCorrespond, phraseDuTag, provenanceLisible, phraseDeLOeuvre, phraseDeLaFrise, etendueDuGroupe, ongletDeLaPage, pastilleDesDues, libelleDeReviser, phraseDuLivre, titreDuGroupeZotero, precisionDeLaNotice, quandLisible, phraseDeLaSauvegarde, phraseDeLIndex, phraseDeLaBibliotheque, comptesDuTravail, avertissementDeLExport, ordreApresDeplacement, phraseDesGroupesMuets, partageDesUsages, phraseDuPeutEtre, phraseDeLaRelecture, marqueDeCopie, sousLeTag, toucheDansLArbre, phraseDuTagPris, adresseDeSaisie, livreDeLAdresse, formeChangee, phraseDesMarquesPerdues,
} from "../../coques/web/public/vue.js";
import type { Recu } from "../../coques/web/public/vue.js";

const reponse = (total: number, combien: number, tronquee: boolean) => ({
  total, tronquee, trouvailles: Array.from({ length: combien }, (_, i) => ({ version: `V${i}` })),
});

describe("ce que l'écran dit d'une liste", () => {
  test("le total s'affiche toujours, et une liste partielle le dit", () => {
    // L'invariant 7 est une affaire d'écran autant que de requête : montrer vingt lignes
    // sans dire qu'il y en a trois cents, c'est l'écran qui ment alors que la requête
    // disait vrai.
    assert.equal(phraseDuCompte(3, 3), "3 citations.");
    assert.equal(phraseDuCompte(1, 1), "1 citation.");
    assert.equal(phraseDuCompte(300, 20), "300 citations — les 20 premières.");
    // L'écran EMPILE les pages : la phrase parle de ce qu'il y a sous les yeux, et non
    // du dernier appel. Elle disait « celles-ci vont de la 21e à la 26e » pendant que
    // vingt-six lignes étaient affichées.
    assert.equal(phraseDuCompte(26, 26), "26 citations.");
    assert.equal(phraseDuCompte(26, 20), "26 citations — les 20 premières.");
  });

  test("un total sans lignes se dit, au lieu de faire croire à une base vide", () => {
    assert.equal(phraseDuCompte(0, 0), "Aucune citation.");
    assert.equal(phraseDuCompte(5, 0), "5 citations, dont aucune n'est affichée.");
  });

  test("la suite s'annonce là où elle commence", () => {
    // La ligne de commande, elle, proposait de repartir de là où elle venait de
    // commencer : la pagination tournait en rond. Ici c'est éprouvé.
    assert.equal(suivante(reponse(300, 20, true), 0), 20);
    assert.equal(suivante(reponse(300, 20, true), 20), 40);
    assert.equal(suivante(reponse(25, 5, false), 20), null);
  });
});

describe("ce que l'écran dit d'une citation", () => {
  test("la marge donne la source, l'adresse et la page", () => {
    assert.equal(
      margeDe({ source: "La République (1932)", adresse: "VII, 514", annonce: "p. 76", versions: 1 }),
      "La République (1932) · VII, 514 · p. 76");
    // Le locator arrive DÉJÀ annoncé par le noyau : recomposer « p. » ici ferait sortir
    // une position EPUB en fausse page.
    assert.match(margeDe({ source: null, adresse: null, annonce: "EPUB /6/14!/4", versions: 1 }),
                 /EPUB/);
    assert.match(margeDe({ source: null, adresse: null, annonce: null, versions: 1 }),
                 /source non identifiée/);
    // Deux versions répondent : le taire ferait croire qu'on a perdu l'autre langue.
    assert.match(margeDe({ source: "X", adresse: null, annonce: null, versions: 2 }),
                 /2 versions répondent/);
    assert.equal(margeDe({ source: "X", adresse: null, annonce: null, versions: 1 }), "X");
  });

  test("le presse-papier porte les deux formes à la fois", () => {
    const p = presseCitation({ html: "<p>…</p>", plat: "« … »" });
    // L'une sans l'autre ferait coller du balisage dans un éditeur de texte, ou perdre
    // les italiques dans Word. C'est la promesse de REN-1, et elle se tient ici.
    assert.equal(p["text/html"], "<p>…</p>");
    assert.equal(p["text/plain"], "« … »");
  });
});

describe("ce que l'écran dit de la base", () => {
  test("une clé périmée s'annonce à l'écran, et pas seulement en console", () => {
    assert.equal(alerteDIndex({ perimees: 0 }), null);
    const a = alerteDIndex({ perimees: 4 });
    assert.match(a!, /4 citation/);
    assert.match(a!, /incomplètes/);
    assert.match(a!, /écran Réglages/, "un avertissement sans manœuvre ne s'actionne pas");
    assert.equal(phraseDeLEtat({ concepts: 3, collections: 2 }), "3 tag(s), 2 chantiers");
    assert.equal(phraseDeLEtat({ concepts: 0, collections: 1 }), "0 tag(s), 1 chantier");
    assert.doesNotMatch(phraseDeLEtat({ concepts: 1, collections: 4 }), /collection/, "le mot du schéma ne passe pas l'écran");
  });
});

describe("les citations qu'aucun mot ne retrouve", () => {
  test("elles se disent à part de l'alerte d'index", () => {
    // Deux faits différents, donc deux phrases. Une clé périmée se répare d'un
    // geste ; une clé vide ne se répare qu'en recoupant le texte. Les confondre
    // ferait croire qu'recalculer l'index suffit.
    assert.equal(phraseDesMuettes({ muettes: 0 }), null);
    assert.match(String(phraseDesMuettes({ muettes: 3 })), /3 citation\(s\)/);
    assert.match(String(phraseDesMuettes({ muettes: 1 })), /aucune recherche par le texte/);
    assert.equal(alerteDIndex({ perimees: 0 }), null);
  });

  test("sans compte, on ne dit rien plutôt que d'annoncer zéro", () => {
    // Une couture plus ancienne que cet écran ne rend pas le champ. Ne pas savoir n'est
    // pas la même chose que savoir qu'il n'y en a pas.
    assert.equal(phraseDesMuettes({}), null);
  });
});

describe("la marque d'une océrisation non relue", () => {
  test("elle est dans la marge, avec ce qui dit d'où vient le texte", () => {
    // Même nature que la source : la marge dit d'où vient ce qu'on lit, et « une machine
    // l'a lu, personne ne l'a relu » en fait partie.
    assert.match(margeDe({ source: "Platon", adresse: "Rép. 514a", annonce: "p. 76",
                           versions: 1, aVerifier: true }),
                 /Platon · Rép\. 514a · p\. 76 · à vérifier$/);
  });

  test("et elle ne s'invite pas quand un humain a écrit le texte", () => {
    const nu = { adresse: null, annonce: null, versions: 1 };
    assert.doesNotMatch(margeDe({ source: "Platon", ...nu, aVerifier: false }), /à vérifier/);
    // Et quand la couture est plus ancienne que la marque, l'écran ne dit rien plutôt
    // que « relu » : ne pas savoir n'est pas la même chose que savoir que non.
    assert.doesNotMatch(margeDe({ source: "Platon", ...nu }), /à vérifier/);
  });
});


describe("le reçu d'une saisie", () => {
  const recu: Recu = {
    passage: "P1", version: "V1", texte: "μῆνιν ἄειδε", langue: "grc",
    source: null, page: null,
    adresse: "1 1–1 7", systeme: "book-line",
    debut: "00000001.00000001", fin: "00000001.00000007~",
    repli: "μηνιν αειδε", sens: "ltr", avisMuette: null,
  };
  const dit = (r: Recu) => Object.fromEntries(lignesDuRecu(r));

  test("la clé de tri est MONTRÉE, parce que c'est la seule chose qui la trahit", () => {
    // « 1-7 » écrit en une seule composante donne une composante textuelle qui se range
    // après tous les rangs numériques. Le libellé, lui, reste impeccable : sans la clé
    // sous les yeux, la faute ne se découvre qu'en demandant « le livre I dans l'ordre »
    // des mois plus tard.
    assert.equal(dit(recu)["clé de tri"], "00000001.00000001 → 00000001.00000007~");
    // Les deux bornes toujours, terminateur compris : c'est lui qui dit que l'intervalle
    // est fermé sur les subdivisions.
    const point = { ...recu, debut: "00000514.a", fin: "00000514.a~" };
    assert.equal(dit(point)["clé de tri"], "00000514.a → 00000514.a~");
  });

  test("une citation sans adresse le dit, au lieu de taire la ligne", () => {
    const nu = { ...recu, adresse: null, systeme: null, debut: null, fin: null };
    assert.equal(dit(nu).adresse, "aucune");
    // Et pas de clé de tri inventée pour une adresse qui n'existe pas.
    assert.equal("clé de tri" in dit(nu), false);
  });

  test("le retrait d'un usage se dit avant d'être fait, puis une fois fait", () => {
    const r = { usage: "U", claim: "un claim", collection: "chapitre II", versions: 1, carte: true, ecrit: false };
    assert.equal(phraseDuRetrait(r),
      "Partiraient avec l'usage : ce qu'il établissait — « un claim », sa carte de thème (son journal de réponses reste). La citation resterait entière.");
    assert.equal(phraseDuRetrait({ ...r, carte: false, claim: null, ecrit: true }),
      "Retiré : aucun claim. La citation reste entière.");
    assert.equal(ligneDUsage({ collection: null, claim: null, contexte: null }), "[détaché] — sans claim");
    assert.equal(ligneDUsage({ collection: "chapitre II", claim: "x", contexte: "§ 3" }), "[chapitre II] x  (§ 3)");
  });

  test("le traducteur s'affiche quand la version en a un, et jamais sinon", () => {
    assert.equal("trad." in dit(recu), false);
    const traduite = { ...recu, traducteurs: ["Bréan, Simon"] };
    assert.equal(dit(traduite)["trad."], "Bréan, Simon");
  });

  test("la source et la page ne s'affichent que quand il y en a une", () => {
    assert.equal("source" in dit(recu), false);
    assert.equal("page" in dit(recu), false);
    const avec = { ...recu, source: "Platon, Œuvres", page: "273" };
    assert.equal(dit(avec).source, "Platon, Œuvres");
    assert.equal(dit(avec).page, "273");
  });

  test("ce par quoi la citation se retrouve, ou l'avis qu'elle ne se retrouvera pas", () => {
    assert.deepEqual(phraseDeLaTrouvabilite(recu),
                     { grave: false, texte: "retrouvable par : μηνιν αειδε" });
    // L'avis vient du noyau et n'est pas réécrit à l'écran : deux formulations d'une
    // même règle finissent par ne plus dire la même chose.
    const muette = { repli: "", avisMuette: "aucun mot ne la retrouvera" };
    assert.deepEqual(phraseDeLaTrouvabilite(muette),
                     { grave: true, texte: "aucun mot ne la retrouvera" });
  });
});

describe("le choix « aucune source » d'une liste de sources", () => {
  test("une liste vide dit par où on en obtient une, et n'a pas l'air d'une panne", () => {
    // Zéro source est l'état NORMAL d'une base neuve. La phrase d'avant disait
    // « aucune n'est rapatriée », ce qui est devenu faux le 21 septembre : on peut en
    // nommer une sans Zotero. Elle vivait en DEUX exemplaires, un par écran, et seul
    // celui de la saisie avait été corrigé.
    assert.match(libelleSansSource(0), /nommée ni rapatriée/);
    assert.equal(libelleSansSource(3), "sans source");
    // Et le mot « rapatriée » seul n'y est plus, qui ne nommait qu'une des deux issues.
    assert.doesNotMatch(libelleSansSource(0), /^sans source — aucune n'est rapatriée$/);
  });
});

describe("le reçu d'une saisie montre l'œuvre et sa forme à trier", () => {
  const base = {
    passage: "01P", version: "01V", texte: "un texte", langue: "fr", sens: "ltr" as const,
    source: null, page: null, adresse: null, systeme: null, debut: null, fin: null,
    repli: "un texte", avisMuette: null,
  };

  test("la forme à trier paraît quand elle diffère du titre, et seulement là", () => {
    // C'est le même raisonnement que la clé de tri d'une adresse : le libellé est
    // impeccable dans les deux cas, et l'écart est la seule chose qui distingue une
    // œuvre qui se rangera où on l'espère d'une œuvre rangée sous son article.
    const avec = new Map(lignesDuRecu({
      ...base, oeuvre: "La République", oeuvreTri: "République, La",
    } as unknown as Recu));
    assert.match(avec.get("œuvre")!, /rangée sous « République, La »/);

    const sans = new Map(lignesDuRecu({
      ...base, oeuvre: "Iliade", oeuvreTri: "Iliade",
    } as unknown as Recu));
    assert.equal(sans.get("œuvre"), "Iliade");
  });

  test("le rôle ne paraît que s'il n'est pas le défaut, et les auteurs se joignent", () => {
    const traduction = new Map(lignesDuRecu({
      ...base, role: "translation", auteurs: ["Platon", "Chambry"],
    } as unknown as Recu));
    assert.equal(traduction.get("rôle"), "translation");
    assert.equal(traduction.get("auteur"), "Platon, Chambry");

    const original = new Map(lignesDuRecu({ ...base, role: "original" } as unknown as Recu));
    assert.equal(original.has("rôle"), false, "« original » est le défaut : ne rien dire");
  });
});

describe("ce que l'écran dit des dossiers", () => {
  test("le compte montré est celui que le clic rendra, selon la case", () => {
    const n = { citations: 1, avecSousDossiers: 4 };
    assert.equal(compteDuDossier(n, true), 4);
    assert.equal(compteDuDossier(n, false), 1);
  });

  test("le fil d'Ariane dit le lieu, et dit quand les sous-dossiers sont laissés dehors", () => {
    assert.equal(precisionDuDossier(true, true), null);
    assert.match(precisionDuDossier(false, true) ?? "", /ici seulement/);
    // Sans sous-dossier, la case ne change rien : la phrase n'a pas à le dire.
    assert.equal(precisionDuDossier(false, false), null);
  });

  test("supprimer un dossier dit toujours qu'aucune citation ne part", () => {
    const s = { label: "X", citations: 3, sousDossiers: 0, ecrit: false };
    assert.match(phraseDeLaSuppression(s), /n'en supprime aucune/);
    assert.match(phraseDeLaSuppression({ ...s, ecrit: true }), /aucune n'a disparu/);
    assert.equal(phraseDeLaSuppression({ ...s, citations: 0 }), "« X » est vide.");
    assert.equal(phraseDeLaSuppression({ ...s, citations: 0, ecrit: true }), "« X » supprimé.");
    assert.match(phraseDeLaSuppression({ ...s, sousDossiers: 2 }), /d'abord/);
    assert.match(phraseDuLieuVide({ type: "dossier", id: "x", chemin: ["A", "Livre X"] }), /« Livre X » est vide/);
    assert.equal(phraseDesDossiers([]), "aucun dossier");
    assert.equal(phraseDeLEtat({ concepts: 3, collections: 2, dossiers: 5 }),
                 "5 dossier(s), 3 tag(s), 2 chantiers");
  });
});

describe("la Bibliothèque, en phrases", () => {
  test("la ligne de compte donne le total, et ce qui manque quand la liste est coupée", () => {
    assert.equal(phraseDuCompteDuLieu(37, 37), "37 citations");
    assert.equal(phraseDuCompteDuLieu(1, 1), "1 citation");
    assert.equal(phraseDuCompteDuLieu(37, 30), "37 citations, 30 affichées");
    assert.equal(phraseDuCompteDuLieu(0, 0), "Aucune citation.");
  });

  test("le bouton de suite dit combien il en montre, jamais un défilement sans total", () => {
    assert.equal(libelleDeLaSuite(37, 30, 30), "Montrer les 7 dernières");
    assert.equal(libelleDeLaSuite(100, 30, 30), "Montrer les 30 suivantes (sur 70)");
    assert.equal(libelleDeLaSuite(31, 30, 30), "Montrer la dernière");
  });

  test("la source d'une citation tient en une ligne, sans virgule orpheline", () => {
    const t = { champs: { auteur: "Proust, Marcel", titre: "Du côté de chez Swann", livre: "Du côté de chez Swann",
                          editeur: "Gallimard", traducteur: null }, annonce: "p. 3", langues: ["fr"] };
    const dite = (choisis: string[], ou = {}) => sourceEnLigne(t, choisis, ou).map((m) => m.texte + m.suite).join("");
    assert.equal(dite(["auteur", "titre", "texte", "page", "tags"]), "Proust, Marcel, Du côté de chez Swann, p. 3");
    // Le livre qui porte le nom de l'œuvre ne se répète pas ; un champ vide ne laisse rien.
    assert.equal(dite(["titre", "livre", "traducteur", "editeur"]), "Du côté de chez Swann, Gallimard");
    // Sur la page d'une œuvre, l'auteur et le titre sont déjà en tête.
    assert.equal(dite(["auteur", "titre", "page"], { dansLOeuvre: true }), "p. 3");
    assert.deepEqual(sourceEnLigne({}, ["auteur", "page"]), []);
  });

  test("langues, tags, origine et en-tête de version", () => {
    assert.equal(lesLangues(["grc", "fr"]), "grc · fr");
    assert.deepEqual(tagsDeLaLigne(["a", "b", "c"]), { montres: ["a", "b"], reste: 1 });
    assert.deepEqual(tagsDeLaLigne(undefined), { montres: [], reste: 0 });
    assert.equal(nomDeLangue("grc"), "grec ancien");
    assert.equal(nomDeLangue("fr"), "français");
    assert.equal(nomDeLangue("und"), "langue inconnue");
    assert.equal(nomDOrigine("manual"), "saisie à la main");
    const e = enteteDeVersion({ langue: "fr", role: "translation", base: false, traducteurs: ["Leroux"],
                                source: "GF", annonce: "p. 273" });
    assert.deepEqual(e, { gauche: "français · traduction, trad. Leroux", droite: "GF · p. 273" });
    assert.equal(enteteDeVersion({ langue: "grc", role: "original", base: true, source: null, annonce: null }).gauche,
                 "grec ancien · original, texte de base");
  });

  test("un arbre replié cache toute la branche, et rien d'autre", () => {
    const items = [["thèse", 0], ["partie", 1], ["chapitre", 2], ["annexe", 1], ["postdoc", 0]]
      .map(([nom, profondeur]) => ({ nom: String(nom), profondeur: Number(profondeur) }));
    const noms = (replie: string) => lignesVisibles(items, (x) => x.nom !== replie)
      .map((l) => l.item.nom + (l.enfants ? (l.ouvert ? " -" : " +") : ""));
    assert.deepEqual(noms(""), ["thèse -", "partie -", "chapitre", "annexe", "postdoc"]);
    assert.deepEqual(noms("partie"), ["thèse -", "partie +", "annexe", "postdoc"]);
    assert.deepEqual(noms("thèse"), ["thèse +", "postdoc"]);
  });

  test("le fil d'Ariane du lieu", () => {
    assert.deepEqual(arianeDuLieu(null), ["Toute la base"]);
    assert.deepEqual(arianeDuLieu({ type: "dossier", id: "x", chemin: ["Platon", "République"] }), ["Platon", "République"]);
    assert.deepEqual(arianeDuLieu({ type: "travail", id: "x", libelle: "Chapitre II" }), ["Chantiers", "Chapitre II"]);
    assert.deepEqual(arianeDuLieu({ type: "aVerifier" }), ["À vérifier"]);
    assert.deepEqual(arianeDuLieu({ type: "recherche", id: "x", libelle: "mimèsis" }), ["Recherches enregistrées", "mimèsis"]);
    assert.match(phraseDuLieuVide({ type: "nonClassees" }), /rangées/);
    assert.deepEqual(arianeDuLieu({ type: "sansAuteur" }), ["Auteurs", "Sans auteur"]);
    assert.match(phraseDuLieuVide({ type: "sansAuteur" }), /ont un auteur/);
    assert.match(phraseDuLieuVide({ type: "sansTitre" }), /une œuvre ou un livre/);
  });
});

describe("la saisie, en phrases", () => {
  test("le compteur dit les lignes et les mots du texte tel qu'il est", () => {
    assert.equal(compteDuTexte(""), "");
    assert.equal(compteDuTexte("un"), "1 ligne · 1 mot");
    assert.equal(compteDuTexte("μῆνιν ἄειδε θεὰ\nΠηληϊάδεω Ἀχιλῆος\n"), "2 lignes · 5 mots");
  });
});

describe("ce que la saisie propose, en phrases", () => {
  test("le bandeau des défauts et la ligne du doublon", () => {
    assert.equal(phraseDesDefauts([]), "");
    assert.equal(phraseDesDefauts([{ genre: "cesure", nombre: 1 }, { genre: "espaces", nombre: 2 }]),
                 "Copié d'un PDF ? 1 mot coupé en fin de ligne · 2 espaces en double");
    assert.match(ligneDuDoublon({ adresse: "Il. I, 1", oeuvre: "Iliade", source: null, origine: "manual",
                                  creeeLe: "2026-12-03T10:00:00.000Z", raison: "mêmes premiers mots" }),
                 /^Déjà là \(Il\. I, 1, Iliade\) — saisie à la main, entrée le 3 déc\.? 2026 : mêmes premiers mots\.$/);
  });
});

describe("agir sur plusieurs citations, en phrases", () => {
  test("la barre, le titre et la part", () => {
    assert.equal(phraseDeLaSelection(1, 160), "1 cochée sur 160");
    assert.equal(phraseDeLaSelection(4, 160), "4 cochées sur 160");
    assert.equal(titreDuLot(1), "1 citation cochée");
    assert.equal(titreDuLot(4), "4 citations cochées");
    assert.equal(partDuLot(2, 4), "2 sur 4");
    assert.equal(partDuLot(4, 4), "toutes les 4");
    assert.equal(partDuLot(2, 2), "les deux");
    assert.equal(partDuLot(1, 1), "1 sur 1");
  });

  test("supprimer en lot : l'annonce, le blocage, le fait", () => {
    const r = { citations: 3, versions: 4, usages: 0, cartes: 2, bloquees: 0, ecrit: false };
    assert.equal(phraseDeLaSuppressionEnLot(r),
                 "Supprimer 3 citations emporterait 4 versions et 2 cartes de révision. Les livres et les œuvres restent.");
    assert.match(phraseDeLaSuppressionEnLot({ ...r, usages: 1, bloquees: 1 }), /^Une d'entre elles est employée .*rien ne sera supprimé/);
    assert.equal(phraseDeLaSuppressionEnLot({ ...r, ecrit: true }), "3 citations supprimées.");
  });

  test("ce qu'un geste en lot a fait", () => {
    assert.equal(phraseDuGesteEnLot("classer", 3), "Tag posé sur 3 citations.");
    assert.equal(phraseDuGesteEnLot("classer", 0), "Toutes avaient déjà ce tag.");
    assert.equal(phraseDuGesteEnLot("ranger", 1), "Une citation rangée dans le dossier.");
    assert.equal(phraseDuGesteEnLot("marquer", 2), "2 citations marquées « à vérifier ».");
  });
});

describe("modifier une citation, en phrases", () => {
  test("la différence mot à mot redonne chaque texte", () => {
    const avant = "nisi in caritate", apres = "non intratur in veritatem nisi per caritatem";
    const d = difference(avant, apres);
    assert.equal(d.filter((s) => s.genre !== "ajoute").map((s) => s.texte).join(""), avant);
    assert.equal(d.filter((s) => s.genre !== "retire").map((s) => s.texte).join(""), apres);
    assert.deepEqual(difference("le soleil", "le soleil"), [{ genre: "meme", texte: "le soleil" }]);
    assert.deepEqual(difference("le soleil", "le grand soleil").map((s) => s.genre), ["meme", "ajoute", "meme"]);
  });

  test("le bandeau des cartes", () => {
    assert.equal(phraseDesCartes(0), "");
    assert.match(phraseDesCartes(1), /^1 carte de révision masque .* elle sera à refaire\.$/);
    assert.match(phraseDesCartes(2), /^2 cartes .* elles seront à refaire\.$/);
  });

  test("le décompte compare l'état chargé à l'état courant", () => {
    const v = { version: "a", langue: "grc", texte: "λόγος", role: "original", page: "273", aVerifier: false, fige: false };
    const charge = { versions: [v], tags: [{ id: "t1", label: "logos" }], dossiers: ["d1"], note: null };
    assert.deepEqual(changementsDeLaModif(charge, charge), []);
    const courant = { versions: [{ ...v, texte: "λόγος ἐστί" }], tags: [{ label: "parole" }], dossiers: ["d1"], note: "à relire" };
    const dits = changementsDeLaModif(charge, courant);
    assert.deepEqual(dits, ["le texte grec ancien", "2 tags", "ma note"]);
    assert.equal(phraseDesChangements(dits), "3 changements : le texte grec ancien, 2 tags, ma note");
    assert.equal(phraseDesChangements([]), "aucun changement");
  });

  test("la mise en forme seule est un changement, et le texte changé la comprend", () => {
    const v = { version: "V1", langue: "fr", texte: "le Cratyle", role: "original", page: "", aVerifier: false, fige: false, marques: [] };
    const charge = { versions: [v], tags: [], dossiers: [], note: "" };
    const mise = { ...v, marques: [{ kind: "italic" as const, debut: 3, fin: 10 }] };
    assert.deepEqual(changementsDeLaModif(charge, { ...charge, versions: [mise] }), ["la mise en forme"]);
    assert.equal(changementsDeLaModif(charge, { ...charge, versions: [{ ...mise, texte: "un Cratyle" }] }).length, 1);
    assert.equal(formeChangee(v, { ...v }), false);
    assert.match(phraseDesMarquesPerdues([{ kind: "italic", mots: "Cratyle" }]), /« Cratyle » \(en italique\)/);
  });
});

describe("la page des tags, en phrases", () => {
  test("les paires, les libres, le filtre, le tag choisi", () => {
    assert.equal(phraseDesPaires(1), "1 paire se ressemble");
    assert.equal(phraseDesPaires(3), "3 paires se ressemblent");
    assert.equal(ligneDeLaPaire({ a: { label: "éducation", citations: 41 }, b: { label: "education", citations: 3 }, raison: "à l'accent ou à la casse près" }),
                 "« éducation » · 41 et « education » · 3 — à l'accent ou à la casse près");
    assert.equal(phraseDesLibres(27), "27 à ranger");
    assert.ok(tagCorrespond("Éducation", "educ"));
    assert.ok(!tagCorrespond("caverne", "muse"));
    assert.equal(phraseDuTag({ citations: 14, directes: 10 }), "14 citations, dont 4 par ses sous-tags");
    assert.equal(phraseDuTag({ citations: 0, directes: 0 }), "aucune citation");
  });
});

describe("d'où vient une citation", () => {
  test("le livre et la page d'abord ; un repère les remplace, dans l'œuvre", () => {
    const proust = { auteurs: ["Proust"], oeuvre: "À la recherche", source: "Swann (Folio, 1988)", adresse: null, annonce: "p. 12" };
    assert.deepEqual(provenanceLisible(proust), { titre: "Proust, Swann (Folio, 1988)", place: "p. 12" });
    assert.deepEqual(provenanceLisible({ auteurs: ["Platon"], oeuvre: "La République", source: "Belles Lettres 1932",
      adresse: "Rép. 514a", annonce: "p. 273" }), { titre: "Platon, La République", place: "Rép. 514a" });
    assert.deepEqual(provenanceLisible({ auteurs: ["Pascal"], oeuvre: "Pensées" }), { titre: "Pascal, Pensées", place: null });
    assert.deepEqual(provenanceLisible({}), { titre: null, place: null });
  });
});

describe("la page d'une œuvre, en phrases", () => {
  test("le compte, la frise, l'étendue d'un groupe", () => {
    assert.equal(phraseDeLOeuvre({ citations: 115, placees: 96, travaux: [1, 2] }),
                 "115 citations · 96 placées dans le texte, 19 sans livre ni page · citée dans 2 chantiers");
    assert.equal(phraseDeLOeuvre({ citations: 3, placees: 3, travaux: [] }), "3 citations · toutes placées dans le texte");
    assert.equal(phraseDeLOeuvre({ citations: 0, placees: 0 }), "0 citation");
    assert.equal(phraseDeLaFrise({ divisions: [1, 2], systeme: { libelle: "Stephanus" }, frise: { marques: [1, 2, 3] } }),
                 "Répartition des citations : 3 citations placées dans l'œuvre (Stephanus), découpée en 2 livres.");
    assert.equal(etendueDuGroupe({ premiere: "Rép. 514a", derniere: "Rép. 541b" }), "Rép. 514a–Rép. 541b");
    assert.equal(etendueDuGroupe({ premiere: "Rép. 514a", derniere: "Rép. 514a" }), "Rép. 514a");
  });
});

describe("la barre d'onglets du téléphone", () => {
  test("chaque page allume son onglet, et les pages rares allument « Plus »", () => {
    assert.equal(ongletDeLaPage("/"), "bibliotheque");
    assert.equal(ongletDeLaPage("/index.html"), "bibliotheque");
    assert.equal(ongletDeLaPage("/modifier.html"), "bibliotheque");
    assert.equal(ongletDeLaPage("/saisir.html"), "saisie");
    assert.equal(ongletDeLaPage("/reviser.html"), "reviser");
    assert.equal(ongletDeLaPage("/travaux.html"), "travaux");
    for (const p of ["/tags.html", "/base.html"]) assert.equal(ongletDeLaPage(p), "plus");
    assert.equal(ongletDeLaPage("/inconnue.html"), null);
  });

  test("la pastille se tait à zéro et se borne au-delà de 99", () => {
    assert.equal(pastilleDesDues(0), "");
    assert.equal(pastilleDesDues(-1), "");
    assert.equal(pastilleDesDues(Number.NaN), "");
    assert.equal(pastilleDesDues(7), "7");
    assert.equal(pastilleDesDues(99), "99");
    assert.equal(pastilleDesDues(240), "99+");
  });

  test("ce que la pastille dit à un lecteur d'écran, nombre entier compris", () => {
    assert.equal(libelleDeReviser(0), "Réviser, rien n'est dû");
    assert.equal(libelleDeReviser(1), "Réviser, 1 carte due");
    assert.equal(libelleDeReviser(240), "Réviser, 240 cartes dues");
  });
});

describe("le livre, à la saisie", () => {
  test("chaque sorte de livre se dit en deux mots", () => {
    assert.equal(phraseDuLivre(null), "");
    assert.match(phraseDuLivre(null, "Folio"), /« Folio » n'est pas choisi .* sans livre/);
    assert.equal(phraseDuLivre({ genre: "base", edition: "E", libelle: "x", citations: 3 }), "dans Ibid · 3 citations");
    assert.equal(phraseDuLivre({ genre: "base", edition: "E", libelle: "x", citations: 0 }), "dans Ibid · aucune citation encore");
    assert.match(phraseDuLivre({ genre: "zotero", cle: "K", bibliotheque: "1", libelle: "x" }), /^notice Zotero$/);
    assert.match(phraseDuLivre({ genre: "nomme", libelle: "x" }), /^nouveau livre$/);
  });

  test("le groupe Zotero compte les AUTRES notices", () => {
    assert.equal(titreDuGroupeZotero(0), "Dans Zotero · aucune autre notice");
    assert.equal(titreDuGroupeZotero(1), "Dans Zotero · 1 autre notice");
    assert.equal(titreDuGroupeZotero(3), "Dans Zotero · 3 autres notices");
  });

  test("une notice se précise par qui et par son genre, quand ce n'est pas un livre", () => {
    assert.equal(precisionDeLaNotice({ auteurs: "Platon", type: "book" }), "Platon");
    assert.equal(precisionDeLaNotice({ auteurs: "Vernant", type: "journalArticle" }), "Vernant · article");
    assert.equal(precisionDeLaNotice({ auteurs: "", type: "thesis" }), "thèse");
    assert.equal(precisionDeLaNotice({ auteurs: "Loraux", type: "book", groupe: "Séminaire" }), "Loraux · groupe « Séminaire »");
    assert.equal(phraseDesGroupesMuets([]), "");
    assert.equal(phraseDesGroupesMuets(["Séminaire"]), "le groupe « Séminaire » n'a pas répondu : ses notices manquent ici");
    assert.match(phraseDesGroupesMuets(["A", "B"]), /^les groupes « A », « B » n'ont pas répondu/);
  });
});

describe("l'écran Réglages", () => {
  const maintenant = new Date(2026, 11, 16, 9, 30);
  test("une date se lit à l'heure du poste, et l'année seulement si elle change", () => {
    assert.equal(quandLisible(new Date(2026, 11, 16, 8, 5).toISOString(), maintenant), "aujourd'hui, 8 h 05");
    assert.equal(quandLisible(new Date(2026, 11, 12, 18, 2).toISOString(), maintenant), "12 décembre, 18 h 02");
    assert.equal(quandLisible(new Date(2025, 0, 3, 7, 0).toISOString(), maintenant), "3 janvier 2025, 7 h 00");
  });

  test("jamais sauvegardée se dit franchement", () => {
    assert.equal(phraseDeLaSauvegarde({ derniere: null, nombre: 0 }, maintenant), "Aucune sauvegarde.");
    assert.equal(phraseDeLaSauvegarde({ derniere: { le: new Date(2026, 11, 12, 18, 2).toISOString() }, nombre: 3 }, maintenant),
      "Dernière : 12 décembre, 18 h 02 · 3 sauvegardes dans ce dossier");
  });

  test("l'index dit ce qui manque, puis ce qui est muet", () => {
    assert.equal(phraseDeLIndex({ versions: 0, perimees: 0, muettes: 0 }), "Aucune citation encore.");
    assert.equal(phraseDeLIndex({ versions: 9, perimees: 0, muettes: 0 }), "À jour.");
    assert.equal(phraseDeLIndex({ versions: 9, perimees: 2, muettes: 1 }),
      "2 citations pas encore indexées · 1 citation ne se retrouve par aucun mot.");
  });

  test("la bibliothèque dit d'où elle vient", () => {
    assert.match(phraseDeLaBibliotheque({ bibliotheque: null, provenance: null }), /Aucune bibliothèque/);
    assert.equal(phraseDeLaBibliotheque({ bibliotheque: "2979700", provenance: "editions" }),
      "Bibliothèque 2979700 — celle d'où viennent les livres importés.");
  });
});

describe("l'écran Chantiers", () => {
  const U = (id: string, o: { ecarteLe?: string; texte?: string | null; source?: string | null } = {}) =>
    ({ id, ecarteLe: o.ecarteLe ?? null, texte: o.texte === undefined ? "t" : o.texte, source: o.source === undefined ? "s" : o.source });

  test("les comptes ne regardent que les usages en jeu pour l'export", () => {
    const c = comptesDuTravail([U("a"), U("b", { source: null }), U("c", { ecarteLe: "x", source: null }), U("d", { texte: null })]);
    assert.deepEqual(c, { enJeu: 3, ecartes: 1, sansSource: 1, sansTexte: 1 });
    assert.equal(avertissementDeLExport(c),
      "1 citation n'a pas de source : elle sortira sans référence ; 1 usage n'a aucun texte à rendre et ne sera pas dans le document.");
    assert.equal(avertissementDeLExport({ sansSource: 0, sansTexte: 0 }), "");
  });

  test("déplacer un usage en jeu garde les écartés à la fin", () => {
    const us = [U("a"), U("x", { ecarteLe: "t" }), U("b"), U("c")];
    assert.deepEqual(ordreApresDeplacement(us, "c", 0), ["c", "a", "b", "x"]);
    assert.deepEqual(ordreApresDeplacement(us, "a", 9), ["b", "c", "a", "x"]);
    assert.deepEqual(ordreApresDeplacement(us, "x", 0), ["a", "x", "b", "c"], "un écarté ne se déplace pas");
  });
});

describe("l'arbre des tags au clavier", () => {
  // a ─ a1 ─ a1x
  //   └ a2
  // b (fermé, un enfant caché)
  const lignes = [
    { id: "a", parent: null, enfants: true, ouvert: true },
    { id: "a1", parent: "a", enfants: true, ouvert: true },
    { id: "a1x", parent: "a1", enfants: false, ouvert: false },
    { id: "a2", parent: "a", enfants: false, ouvert: false },
    { id: "b", parent: null, enfants: true, ouvert: false },
  ];
  test("haut, bas, début et fin suivent l'arbre tel qu'il se voit", () => {
    assert.deepEqual(toucheDansLArbre(lignes, "a1x", "ArrowDown"), { focus: "a2" });
    assert.deepEqual(toucheDansLArbre(lignes, "a", "ArrowUp"), null);
    assert.deepEqual(toucheDansLArbre(lignes, "b", "ArrowDown"), null);
    assert.deepEqual(toucheDansLArbre(lignes, "a2", "Home"), { focus: "a" });
    assert.deepEqual(toucheDansLArbre(lignes, "a", "End"), { focus: "b" });
  });
  test("droite ouvre puis descend ; gauche ferme puis remonte", () => {
    assert.deepEqual(toucheDansLArbre(lignes, "b", "ArrowRight"), { basculer: "b" });
    assert.deepEqual(toucheDansLArbre(lignes, "a", "ArrowRight"), { focus: "a1" });
    assert.deepEqual(toucheDansLArbre(lignes, "a2", "ArrowRight"), null);
    assert.deepEqual(toucheDansLArbre(lignes, "a1", "ArrowLeft"), { basculer: "a1" });
    assert.deepEqual(toucheDansLArbre(lignes, "a1x", "ArrowLeft"), { focus: "a1" });
    assert.deepEqual(toucheDansLArbre(lignes, "b", "ArrowLeft"), null);
  });
  test("un focus perdu revient en haut ; une autre touche ne fait rien", () => {
    assert.deepEqual(toucheDansLArbre(lignes, "parti", "ArrowDown"), { focus: "a" });
    assert.equal(toucheDansLArbre(lignes, "a", "x"), null);
    assert.equal(toucheDansLArbre([], null, "ArrowDown"), null);
  });
  test("sous un tag : lui et tous ses descendants, pas ses frères", () => {
    const tags = [{ id: "a", parent: null }, { id: "a1", parent: "a" }, { id: "a1x", parent: "a1" },
      { id: "a2", parent: "a" }, { id: "b", parent: null }];
    assert.deepEqual([...sousLeTag(tags, "a1")].sort(), ["a1", "a1x"]);
    assert.equal(sousLeTag(tags, "a").size, 4);
  });
  test("la phrase du tag pris dit comment le poser et comment renoncer", () => {
    assert.match(phraseDuTagPris("métaphore"), /« métaphore » est pris.*Ctrl\+V.*Échap/);
  });
});

describe("le travail relu", () => {
  const us = [{ id: "a", ecarteLe: null }, { id: "b", ecarteLe: null }, { id: "c", ecarteLe: null },
    { id: "x", ecarteLe: "2026-12-16" }];
  const peutEtre = [{ usage: "b", page: "275", lieuxDuDocument: ["274"] }, { usage: "x", page: null, lieuxDuDocument: [] }];
  test("sans relecture, tout est à exploiter", () => {
    const p = partageDesUsages(us, null);
    assert.deepEqual(p.jeu.map((u) => u.id), ["a", "b", "c"]);
    assert.deepEqual(p.citees, []);
    assert.deepEqual(p.ecartes.map((u) => u.id), ["x"]);
  });
  test("citées, confirmées, refusées ; une écartée reste écartée", () => {
    const p = partageDesUsages(us, { citees: ["a", "x"], peutEtre });
    assert.deepEqual(p.citees.map((u) => u.id), ["a"]);
    assert.deepEqual(p.jeu.map((u) => u.id), ["b", "c"]);
    assert.deepEqual(p.peutEtre.map((x) => x.usage), ["b"], "l'approchant d'une écartée ne se montre pas");
    const q = partageDesUsages(us, { citees: ["a"], peutEtre, confirmees: ["b"] });
    assert.deepEqual(q.citees.map((u) => u.id), ["a", "b"]);
    assert.deepEqual(q.peutEtre, []);
    assert.deepEqual(partageDesUsages(us, { citees: [], peutEtre, refusees: ["b"] }).peutEtre, []);
  });
  test("les phrases de la relecture", () => {
    assert.equal(phraseDuPeutEtre(peutEtre[0]!), "p. 275 dans Ibid ; le document cite 274");
    assert.equal(phraseDuPeutEtre(peutEtre[1]!), "sans page dans Ibid ; le document cite ce livre sans page");
    assert.equal(phraseDeLaRelecture({ champs: 1, illisibles: 0, signets: 0 }), "1 référence Zotero dans le document");
    assert.match(phraseDeLaRelecture({ champs: 3, illisibles: 1, signets: 2 }), /3 références.*1 illisible.*2 rangées en signets/);
  });
});

describe("la marque de copie", () => {
  const m = new Date("2026-12-16T10:00:00");
  test("quand, en abrégé typographique", () => {
    assert.equal(marqueDeCopie(null, null, false, m), null);
    assert.equal(marqueDeCopie("2026-12-12T09:00:00", null, false, m)!.texte, "copiée le 12 déc.");
    assert.equal(marqueDeCopie("2026-06-03T09:00:00", null, false, m)!.texte, "copiée le 3 juin");
    assert.equal(marqueDeCopie("2026-12-16T08:00:00", null, false, m)!.texte, "copiée aujourd'hui");
  });
  test("« pas encore dans le document » seulement si la relecture est postérieure à la copie", () => {
    const apres = { quand: "2026-12-13T09:00:00" };
    assert.deepEqual(marqueDeCopie("2026-12-12T09:00:00", apres, false, m),
      { texte: "copiée le 12 déc., pas encore dans le document", absente: true });
    assert.equal(marqueDeCopie("2026-12-12T09:00:00", apres, true, m)!.absente, false);
    assert.equal(marqueDeCopie("2026-12-14T09:00:00", apres, false, m)!.absente, false, "relue avant la copie : on ne sait pas");
  });
});

describe("saisir une citation d'un ouvrage absent d'Ibid", () => {
  test("l'adresse porte le travail, le titre et la notice, et la saisie les relit", () => {
    const a = adresseDeSaisie("Chapitre II", { titre: "Les Lois", uri: { type: "groups", bibliotheque: "4321", cle: "LOIS1951" } });
    assert.match(a, /^\/saisir\.html\?/);
    const q = new URLSearchParams(a.split("?")[1]);
    assert.equal(q.get("travail"), "Chapitre II");
    assert.deepEqual(livreDeLAdresse(a.split("?")[1]!),
      { genre: "zotero", cle: "LOIS1951", bibliotheque: "4321", type: "groups", libelle: "Les Lois" });
  });

  test("sans URI, le titre seul : à chercher, pas à prendre pour choisi", () => {
    const a = adresseDeSaisie("Chapitre II", { titre: "Mimésis" });
    assert.equal(new URLSearchParams(a.split("?")[1]).get("zotero"), null);
    assert.deepEqual(livreDeLAdresse(a.split("?")[1]!), { genre: "titre", libelle: "Mimésis" });
    assert.equal(livreDeLAdresse("?travail=x"), null);
    // Un type inconnu ne passe pas pour un groupe.
    assert.equal(livreDeLAdresse("?zotero=K&zotero-bibliotheque=1&zotero-type=autre")?.genre, "zotero");
    assert.equal((livreDeLAdresse("?zotero=K&zotero-bibliotheque=1&zotero-type=autre") as { type: string }).type, "users");
  });
});

describe("les états vides de la Bibliothèque (écran 8)", async () => {
  const v = await import("../../coques/web/public/vue.js");
  test("une liste qui n'est pas vide n'a pas d'état", () => {
    assert.equal(v.etatDeLaListeVide({ lieu: { type: "tout" }, total: 3 }), null);
  });

  test("la base vide propose d'importer ou de saisir", () => {
    const e = v.etatDeLaListeVide({ lieu: { type: "tout" }, total: 0 })!;
    assert.equal(e.titre, "Cette base est vide");
    assert.deepEqual(e.actions!.map((a) => a.libelle), ["Importer de Zotero", "D'une liseuse", "Nouvelle citation"]);
  });

  test("la recherche sans résultat nomme le lieu, et propose la graphie grecque que le noyau a trouvée", () => {
    const lieu = { type: "dossier" as const, id: "D", chemin: ["République", "Livre VII"] };
    const e = v.etatDeLaListeVide({ lieu, total: 0, texte: "apeikason", suggestion: { texte: "απεικασον", total: 2 } })!;
    assert.equal(e.titre, "Aucune citation ne contient « apeikason » dans Livre VII");
    assert.match(e.phrase, /ne translittère pas : tape le grec, même sans accents, « απεικασον »/);
    assert.deepEqual(e.actions!.map((a) => [a.libelle, a.geste]),
                     [["Chercher « απεικασον »", "graphie"], ["Chercher dans toute la base", "partout"]]);
    const partout = v.etatDeLaListeVide({ lieu: { type: "tout" }, total: 0, texte: "zzz" })!;
    assert.equal(partout.titre, "Aucune citation ne contient « zzz »");
    assert.deepEqual(partout.actions, [], "déjà dans toute la base : rien à proposer de plus");
  });

  test("un dossier vide propose d'y saisir, ou de le supprimer", () => {
    const e = v.etatDeLaListeVide({ lieu: { type: "dossier", id: "D 1", chemin: ["Livre X"] }, total: 0 })!;
    assert.equal(e.titre, "Livre X est vide");
    assert.equal(e.actions![0]!.href, "/saisir.html?dossier=D%201");
    assert.equal(e.actions![1]!.geste, "supprimer-dossier");
  });

  test("des filtres sans résultat se retirent ; un vide qui est une bonne nouvelle n'a qu'une phrase", () => {
    assert.equal(v.etatDeLaListeVide({ lieu: { type: "tout" }, total: 0, filtres: true })!.actions![0]!.geste, "sans-filtres");
    const sous = v.etatDeLaListeVide({ lieu: { type: "dossier", id: "D 1", chemin: ["Thèse"] }, total: 0, sousEcartes: 3 })!;
    assert.match(sous.phrase, /sous-dossiers en portent 3/);
    assert.deepEqual(sous.actions!.map((a) => a.geste), ["avec-sous-dossiers"], "un dossier plein dessous ne se propose pas à supprimer");
    const e = v.etatDeLaListeVide({ lieu: { type: "aVerifier" }, total: 0 })!;
    assert.equal(e.titre, undefined);
    assert.match(e.phrase, /Rien à vérifier/);
  });

  test("l'index en retard a son titre, sa phrase et son bouton", () => {
    assert.equal(v.etatDeLIndex({ perimees: 0 }), null);
    const e = v.etatDeLIndex({ perimees: 37 })!;
    assert.equal(e.titre, "Cette liste est incomplète");
    assert.equal(e.phrase, "37 citations ne sont pas encore indexées : aucune recherche par les mots ne les trouve. Les dossiers et les tags, si.");
    assert.equal(e.action, "Indexer maintenant");
    assert.match(v.etatDeLIndex({ perimees: 1 })!.phrase, /^1 citation n'est pas encore indexée/);
  });
});

describe("l'avertissement sous la liste", async () => {
  const v = await import("../../coques/web/public/vue.js");
  test("avertissementSansIndex : l'alerte d'index ne se redit pas sous la liste", () => {
    const index = "2 citation(s) ont une clé périmée et n'apparaissent dans AUCUN résultat.\nCette liste est donc incomplète.";
    const ampute = "Cette recherche désigne 1 chose(s) que la base ne connaît plus : x.";
    assert.equal(v.avertissementSansIndex(index, true), null);
    assert.equal(v.avertissementSansIndex(index, false), index);
    assert.equal(v.avertissementSansIndex(`${index}\n\n${ampute}`, true), ampute);
    assert.equal(v.avertissementSansIndex(null, true), null);
  });
});

describe("l'écran Importer (écran 2)", async () => {
  const v = await import("../../coques/web/public/vue.js");
  const rap = {
    surlignages: 492, nouveaux: 471, inchanges: 14, majes: 0, preserves: 0, ecartes: 7, notes: 38,
    ouvrages: { total: 6, nouveaux: [] }, connusDeZotero: [], extraits: null, ecrit: false,
    parOuvrage: Array.from({ length: 6 }, (_, i) => ({
      ouvrage: `L${i}`, surlignages: 1, nouveaux: 1, inchanges: 0, majes: 0, preserves: 0, ecartes: 0, laisses: 0, notes: 0, aCompleter: null,
      langue: "fr", source: { edition: null, auteurs: "", libelle: `L${i}`, deZotero: false, nouvelle: true }, suggestion: null })),
  };

  test("l'en-tête et le pied disent les comptes de la maquette, sans « (s) »", () => {
    assert.equal(v.compteDeLAnnonce(rap), "471 entreraient · 14 déjà là · 7 écartés, supprimés ici, ne reviennent pas");
    assert.deepEqual(v.piedDeLAnnonce(rap), ["6 ouvrages", "492", "471", "dont 38 avec ma note"]);
    assert.equal(v.entreraientDeLOuvrage({ ...rap.parOuvrage[0]!, nouveaux: 160, inchanges: 8 }), "160 · 8 là");
    assert.equal(v.libelleDeLEcriture(471, 0), "Faire entrer 471 citations");
    assert.equal(v.libelleDeLEcriture(1, 0), "Faire entrer 1 citation");
    assert.equal(v.libelleDeLEcriture(0, 3), "Mettre à jour 3 citations");
    assert.equal(v.libelleDeLaRelecture(2), "Faire entrer 2 citations");
    assert.equal(v.libelleDeLaRelecture(0), "Mettre à jour depuis Zotero", "une correction faite dans Zotero entre aussi");
  });

  test("la source d'un ouvrage dit si elle naîtrait, et d'où elle vient", () => {
    const o = rap.parOuvrage[0]!;
    assert.equal(v.sourceDeLOuvrage(o), "nouvelle : « L0 »");
    assert.equal(v.sourceDeLOuvrage({ ...o, source: { edition: "E", auteurs: "", libelle: "Essais, éd. Villey", deZotero: true, nouvelle: false } }),
                 "Essais, éd. Villey (Zotero)");
  });

  test("Zotero fermé et le fichier refusé ont un titre qui nomme, et la phrase dit la suite", () => {
    const maintenant = new Date(2026, 11, 16, 18, 0);
    const z = v.etatDeZoteroFerme({ constat: "rien n'écoute", derniere: new Date(2026, 11, 14, 8, 40).toISOString() }, maintenant);
    assert.equal(z.titre, "Zotero ne répond pas");
    assert.match(z.phrase, /notices copiées le 14 décembre, 8 h 40\. Ouvre Zotero/);
    assert.equal(v.etatDeZoteroFerme({ constat: "x", derniere: null }).phrase,
                 "Tes citations restent là. Ouvre Zotero pour relire les annotations.");
    const k = v.etatDuFichierRefuse("KoboReader.sqlite", "illisible");
    assert.equal(k.titre, "Ce fichier Kobo ne se lit pas");
    assert.match(k.phrase, /Rien n'a été écrit dans Ibid/);
    assert.equal(v.etatDuFichierRefuse("carnet.html", "x").titre, "Ce fichier ne se lit pas");
  });

  test("la carte Zotero date sa dernière lecture, ou dit qu'il n'y en a pas eu", () => {
    const maintenant = new Date(2026, 11, 16, 18, 0);
    assert.match(v.phraseDeZotero({ bibliotheque: null, derniere: null, annotations: 0 }), /dans Réglages/);
    assert.equal(v.phraseDeZotero({ bibliotheque: "1", derniere: null, annotations: 0 }),
                 "Bibliothèque 1 · jamais lue depuis cette base");
    assert.equal(v.phraseDeZotero({ bibliotheque: "1", derniere: new Date(2026, 11, 16, 8, 40).toISOString(), annotations: 3 }, maintenant),
                 "Lue aujourd'hui, 8 h 40 · 3 annotations en base");
  });
});

describe("l'écran Réviser (écran 5)", async () => {
  const v = await import("../../coques/web/public/vue.js");
  test("l'en-tête dit le compte, puis le détail par mode", () => {
    const e = { total: 12, parMode: [{ mode: "cloze", libelle: "texte à trous", dues: 9 },
                                     { mode: "claim_to_quote", libelle: "thème → citation", dues: 3 }] };
    assert.equal(v.titreDeLaSeance(e), "12 cartes dues");
    assert.equal(v.detailDeLaSeance(e), "texte à trous 9, thème → citation 3");
    assert.equal(v.titreDeLaSeance({ total: 0, parMode: [] }), "Réviser");
    assert.equal(v.detailDeLaSeance({ total: 1, parMode: [e.parMode[0]!] }), "");
  });

  test("« 3 sur 12 » compte ce qu'on a vu et ce qui reste", () => {
    assert.equal(v.positionDeLaCarte("texte à trous", 2, 10), "texte à trous · 3 sur 12");
    assert.equal(v.positionDeLaCarte("texte à trous", 0, 1), "texte à trous · 1 sur 1");
  });

  test("la prochaine carte se dit comme on la dirait", () => {
    const maintenant = new Date(2026, 11, 16, 18, 0);
    assert.equal(v.quandTombe(new Date(2026, 11, 17, 8, 10).toISOString(), maintenant), "demain matin");
    assert.equal(v.quandTombe(new Date(2026, 11, 17, 20, 0).toISOString(), maintenant), "demain soir");
    assert.equal(v.quandTombe(new Date(2026, 11, 16, 18, 40).toISOString(), maintenant), "aujourd'hui, 18 h 40");
    assert.equal(v.quandTombe(new Date(2026, 11, 24, 9, 0).toISOString(), maintenant), "le 24 décembre");
    const fin = v.etatDeFinDeSeance({ due: new Date(2026, 11, 17, 8, 10).toISOString(), lieu: "Il. I, 1–2" }, {}, maintenant);
    assert.equal(fin.titre, "Rien n'est dû");
    assert.equal(fin.phrase, "Prochaine carte demain matin : Il. I, 1–2.");
    assert.equal(v.etatDeFinDeSeance(null, { travail: "T" }).titre, "Rien n'est dû dans ce chantier");
  });
});

describe("les étiquettes du noyau, à l'écran", () => {
  test("chaque rôle, autorité et profil du noyau a son libellé français", async () => {
    const v = await import("../../coques/web/public/vue.js");
    const { ROLES, AUTORITES } = await import("../../noyau/modele/saisie.ts");
    for (const r of ROLES) if (r !== "original") assert.notEqual(v.libelleDuRole(r), r);
    for (const a of AUTORITES) assert.notEqual(v.libelleDeLAutorite(a), a);
    assert.equal(v.libelleDuProfil("francais"), "français");
    assert.equal(v.libelleDuProfil("un-profil-neuf"), "un-profil-neuf", "l'inconnu se montre tel quel");
    assert.equal(v.libelleDuRole("constructor"), "constructor");
  });
});

describe("choisir et corriger ce qu'on importe", async () => {
  const v = await import("../../coques/web/public/vue.js");
  const x = [{ cle: "a", issue: "nouveau" }, { cle: "b", issue: "maj" }, { cle: "c", issue: "inchange" }];
  const o = { nouveaux: 1, majes: 1 };

  test("décocher un surlignage, puis le dernier : l'ouvrage entier est laissé", () => {
    const un = v.basculerUn(undefined, x, "a", false);
    assert.deepEqual(un, new Set(["a"]));
    assert.deepEqual(v.apresLesChoix(o, un, x), { nouveaux: 0, majes: 1, laisses: 1 });
    assert.equal(v.basculerUn(un, x, "b", false), true);
    assert.deepEqual(v.apresLesChoix(o, true), { nouveaux: 0, majes: 0, laisses: 2 });
    assert.deepEqual(v.basculerUn(true, x, "a", true), new Set(["b"]), "en reprendre un seul d'un ouvrage laissé");
    assert.equal(v.basculerUn(new Set(["b"]), x, "b", true), undefined);
    assert.deepEqual(v.apresLesChoix(o, undefined), { nouveaux: 1, majes: 1, laisses: 0 });
  });

  test("un livre sans auteur se voit, et compléter se dit", () => {
    const source = { edition: null, libelle: "L", auteurs: "", deZotero: false, nouvelle: true };
    assert.deepEqual(v.auteurDeLOuvrage({ source, aCompleter: null }), { texte: "sans auteur", manque: true });
    assert.deepEqual(v.auteurDeLOuvrage({ source, aCompleter: "Platon" }), { texte: "recevra son auteur : Platon", manque: false });
    assert.equal(v.auteurDeLOuvrage({ source: { ...source, deZotero: true }, aCompleter: null }), null);
    const la = { ...source, libelle: "La République", nouvelle: false };
    assert.equal(v.nomDeLOuvrage({ ouvrage: "La République (Platon)", source: la }), "La République");
    assert.equal(v.nomDeLOuvrage({ ouvrage: "scan_12", source: la }), "scan_12");
    assert.equal(v.libelleDeLEcriture(0, 0, 2), "Donner leur auteur à 2 livres");
    assert.equal(v.libelleDeLEcriture(0, 0, 0, 3), "Ajouter la page à 3 citations");
    assert.equal(v.libelleDeLEcriture(0, 0, 1, 3), "Ajouter les auteurs et les pages");
  });

  const livre = (l: string, auteurs: string, cochees: number, citations: number) =>
    ({ libelle: l, auteurs, cochees, citations, publication: { editeur: "GF", lieu: null, date: null } });
  test("le lot dit sa portée, et ne montre que ce que ses livres partagent", () => {
    const etat = { livres: [livre("A", "Platon", 1, 3), livre("B", "", 1, 1)], sansLivre: 0, langues: [{ langue: "fr", n: 2 }] };
    const c = v.champsDuLot(etat);
    assert.equal(c.titre, null);
    assert.deepEqual(c.auteurs, { valeur: "", differe: true });
    assert.deepEqual(c.editeur, { valeur: "GF", differe: false });
    assert.equal(v.porteeDuLot(etat), "Vaut pour toutes les citations de ces 2 livres : 4, dont 2 cochées.");
    assert.equal(v.porteeDuLot({ ...etat, livres: [livre("B", "", 1, 1)] }), "Vaut pour la citation de ce livre.");
    assert.equal(v.phraseDeLaCorrection({ deplacees: 0, livres: 2, langue: 1 }), "2 livres corrigés, langue corrigée sur 1 citation.");
  });

  test("« Modifier » compte le livre corrigé et le livre changé", () => {
    const ver = { version: "V", langue: "fr", texte: "t", role: "original", page: null, aVerifier: false, fige: false, source: "A" };
    const charge = { versions: [ver], tags: [], dossiers: [], note: null,
      livres: [{ edition: "E", libelle: "A", auteurs: "", publication: { editeur: null } }] };
    const courant = (livreDeV: string, titre: string, auteurs: string) => ({ ...charge, versions: [{ ...ver, livre: livreDeV }],
      livres: [{ edition: "E", titre, auteurs, publication: { editeur: "" } }] });
    assert.deepEqual(changementsDeLaModif(charge, courant("A", "A", "")), []);
    assert.deepEqual(changementsDeLaModif(charge, courant("B", "A", "Platon")), ["le livre", "les infos de « A »"]);
  });
});

describe("« Modifier » : le repère, le traducteur, et ce que Zotero donne", async () => {
  const v = await import("../../coques/web/public/vue.js");
  test("l'écriture d'un repère suit ses rangs, quand elle les contient", () => {
    assert.equal(v.ecritureDuRepere("Rép. 514a", "514 a", "517 b"), "Rép. 517b");
    assert.equal(v.ecritureDuRepere("Il. I, 7", "1 7", "1 9"), "Il. I, 7", "un chiffre romain ne se devine pas");
    assert.equal(v.ecritureDuRepere("Ps 50, 1", "50 1", "51 3"), "Ps 51, 3");
    assert.equal(v.ecritureDuRepere("Rép. 514a–517a", "517 a", "518 c"), "Rép. 514a–518c");
    assert.equal(v.ecritureDuRepere("Rép. 514", "14", "15"), "Rép. 514");
    assert.equal(v.ecritureDuRepere("", "", "5"), "");
  });
  test("un repère ou un traducteur changé se compte, et Zotero se dit", () => {
    const ver = { version: "V", langue: "fr", texte: "t", role: "translation", page: null, aVerifier: false, fige: false, traducteur: "Robin, Léon" };
    const rep = { id: "R", systeme: "stephanus", de: "514 a", a: "", libelle: "Rép. 514a", preferee: true };
    const charge = { versions: [ver], tags: [], dossiers: [], note: null, adresses: [rep] };
    assert.deepEqual(changementsDeLaModif(charge, charge), []);
    assert.deepEqual(changementsDeLaModif(charge, { ...charge, versions: [{ ...ver, traducteur: "" }], adresses: [] }),
                     ["le traducteur", "le repère dans l'œuvre"]);
    assert.equal(v.phraseDeZoteroCorrige({ page: "273", langue: "grc" }),
                 "Zotero donne page 273, langue : grec ancien. Votre correction est gardée quand on le relit.");
  });
});

describe("le bandeau d'une mise à jour", async () => {
  const { bandeauDeMiseAJour } = await import("../../coques/web/public/vue.js");
  const gestes = (etape: string) => bandeauDeMiseAJour({ etape, numero: "1.2.0" })?.gestes.map(([g]: string[]) => g);
  test("chaque étape offre ses gestes, et rien pendant qu'elle travaille", () => {
    assert.deepEqual(gestes("proposee"), ["telecharger", "nouveautes", "plus-tard"]);
    assert.deepEqual(gestes("sans-installeur"), ["nouveautes", "plus-tard"]);
    assert.deepEqual(gestes("telechargement"), []);
    assert.deepEqual(gestes("prete"), ["installer", "plus-tard"]);
    assert.deepEqual(gestes("installation"), []);
    assert.deepEqual(gestes("a-la-main"), ["ouvrir", "plus-tard"]);
    assert.deepEqual(gestes("echec"), ["telecharger", "nouveautes", "plus-tard"]);
    assert.equal(bandeauDeMiseAJour({ etape: "inconnue", numero: "1.2.0" }), null);
  });
  test("la phrase dit la taille et l'avance", () => {
    assert.match(bandeauDeMiseAJour({ etape: "proposee", numero: "1.2.0", taille: 116_000_000 })!.phrase, /1\.2\.0 est disponible \(116 Mo\)/);
    assert.match(bandeauDeMiseAJour({ etape: "telechargement", numero: "1.2.0", part: 0.426 })!.phrase, /42 %/);
  });
});
