// IHM-1 — ce que l'écran DIT, et rien de ce qu'il décide.
//
// Des fonctions pures, sans DOM, pour une raison précise : « ce qui ne vit qu'à l'écran
// n'est couvert par rien ». Tout ce qui se formule ici est éprouvé par la suite d'essais,
// sans navigateur.
//
// Ce qu'on ne trouvera PAS ici, et volontairement : le sens d'écriture d'une langue, le
// seuil de bloc, la façon dont un locator s'annonce. Ce sont des règles du domaine, elles
// vivent dans le noyau, et la couture les transporte. Les réécrire ici en ferait deux
// exemplaires — la faute qu'on a réparée six fois cette semaine.
//
// En JavaScript et non en TypeScript : un navigateur ne charge pas de `.ts`, et le dépôt
// ne compile pas. Le contrôle de types ne couvre donc pas ce fichier, ce qui est une
// raison de plus pour qu'il ne contienne que des phrases.

/** Ce qu'on annonce d'une liste de résultats.
 *
 *  L'invariant 7 est une affaire d'écran autant que de requête : montrer vingt lignes
 *  sans dire qu'il y en a trois cents, c'est l'écran qui ment alors que la requête disait
 *  vrai. Le total s'affiche donc TOUJOURS, et une liste partielle le dit.
 *
 *  `montrees` est ce qu'il y a SOUS LES YEUX, et non ce qu'a rendu le dernier appel :
 *  l'écran empile les pages. La phrase disait « celles-ci vont de la 21e à la 26e »
 *  pendant que vingt-six lignes étaient affichées — elle parlait de la dernière page à
 *  qui regardait la liste entière. */
export function phraseDuCompte(total, montrees) {
  if (total === 0) return "Aucune citation.";
  const combien = `${total} citation${total > 1 ? "s" : ""}`;
  if (montrees === 0) return `${combien}, dont aucune n'est affichée.`;
  if (montrees >= total) return `${combien}.`;
  return `${combien} — les ${montrees} premières.`;
}

/** Y a-t-il une suite à montrer, et à partir d'où ? */
export function suivante(reponse, depuis = 0) {
  return reponse.tronquee ? depuis + reponse.trouvailles.length : null;
}

/** La ligne de marge d'un résultat : d'où il vient, et où il se trouve.
 *
 *  `annonce` est ce que le noyau a déjà décidé du locator — « p. 76 », « empl. 1234 »,
 *  « EPUB … ». On ne le recompose pas ici : écrire « p. » devant n'importe quoi ferait
 *  sortir une position EPUB en fausse page. */
export function margeDe(t) {
  return [
    t.source ?? "source non identifiée",
    t.adresse,
    t.annonce,
    // Le dire plutôt que le taire : la citation est là dans deux langues, et une seule
    // ligne pourrait faire croire qu'on a perdu l'autre.
    t.versions > 1 ? `${t.versions} versions répondent` : null,
    // L'invariant 7 sur la même ligne que la source, parce que c'est de même nature :
    // la marge dit d'où vient ce qu'on lit, et « une machine l'a lu, personne ne l'a
    // relu » en fait partie.
    t.aVerifier ? "à vérifier" : null,
  ].filter(Boolean).join(" · ");
}

/** Ce qu'on met dans le presse-papier, sous ses deux formes.
 *
 *  Les deux à la fois, et c'est la promesse de REN-1 : le HTML pour que Word et
 *  LibreOffice gardent les italiques et les insécables, le texte brut pour tout le reste.
 *  Fournir l'un sans l'autre ferait coller du balisage dans un éditeur de texte. */
export function presseCitation(rendu) {
  return {
    "text/html": rendu.html,
    "text/plain": rendu.plat,
  };
}

/** L'état de la base, en une phrase — et l'alerte quand il y en a une.
 *
 *  Une clé périmée exclut une citation de TOUTE recherche par le texte. Ce n'est pas une
 *  statistique : tant que ce nombre n'est pas nul, aucune liste de cette base n'est
 *  entière, et l'écran doit le porter aussi visiblement que la console le ferait. */
export function phraseDeLEtat(etat) {
  // Les dossiers en tête quand la couture les compte : c'est le contenant par lequel on
  // navigue. Sans compte — une couture plus ancienne —, on ne dit rien plutôt que zéro.
  const dossiers = typeof etat.dossiers === "number" ? `${etat.dossiers} dossier(s), ` : "";
  // « chantier », jamais « collection » : le mot du schéma ne passe pas l'écran (§2, trois
  // contenants que l'écran ne confond jamais).
  const travaux = etat.collections === 1 ? "1 chantier" : `${etat.collections} chantiers`;
  return `${dossiers}${etat.concepts} tag(s), ${travaux}`;
}

export function alerteDIndex(etat) {
  if (!etat.perimees) return null;
  return `${etat.perimees} citation(s) ont une clé périmée et n'apparaissent dans AUCUN ` +
    "résultat de recherche par le texte. Les listes ci-dessous sont donc incomplètes.\n" +
    "Les recalculer : écran Réglages, « Recherche ».";
}

/** Les citations qu'aucun mot ne retrouve, s'il y en a.
 *
 *  Ce n'est PAS l'alerte d'index, et les confondre serait fâcheux : une clé périmée se
 *  répare en une commande, une clé vide ne se répare qu'en recoupant le texte. L'une dit
 *  que la liste est incomplète aujourd'hui, l'autre qu'une citation précise ne remontera
 *  jamais. D'où deux phrases, et deux tons.
 *
 *  Sans compte — une couture plus ancienne que cet écran —, on ne dit rien plutôt que
 *  d'annoncer zéro : ne pas savoir n'est pas la même chose que savoir qu'il n'y en a pas. */
export function phraseDesMuettes(etat) {
  if (typeof etat.muettes !== "number" || !etat.muettes) return null;
  return `${etat.muettes} citation(s) sans aucun mot : aucune recherche par le texte ne les trouvera.`;
}

/** Ce qui est dû, en une phrase.
 *
 *  Zéro se dit, et se dit autrement : « rien n'est dû » est une bonne nouvelle, pas un
 *  vide. Un écran qui affiche « 0 carte » là où il pourrait dire qu'on a fini demande à
 *  son lecteur de traduire. */
export function phraseDesDues(etat) {
  if (!etat.total) return "Rien n'est dû.";
  const combien = `${etat.total} carte${etat.total > 1 ? "s" : ""} due${etat.total > 1 ? "s" : ""}`;
  if (!etat.parMode || etat.parMode.length < 2) return `${combien}.`;
  return `${combien} — ${etat.parMode.map((m) => `${m.libelle} ${m.dues}`).join(", ")}.`;
}

/** L'en-tête de Réviser (écran 5) : le compte en titre, le détail par mode à côté. */
export function titreDeLaSeance(etat) {
  // Rien de dû : le titre ne le redit pas, l'état de fin de séance le dit en dessous.
  if (!etat.total) return "Réviser";
  return `${etat.total} carte${etat.total > 1 ? "s" : ""} due${etat.total > 1 ? "s" : ""}`;
}
export function detailDeLaSeance(etat) {
  if (!etat.parMode || etat.parMode.length < 2) return "";
  return etat.parMode.map((m) => `${m.libelle} ${m.dues}`).join(", ");
}

/** « texte à trous · 3 sur 12 » : où l'on en est. Le total est ce qu'on a déjà vu plus
 *  ce qui reste dû — une carte notée « encore » revient, et le total grandit avec elle. */
export function positionDeLaCarte(libelle, vues, restant) {
  return `${libelle} · ${vues + 1} sur ${vues + Math.max(restant, 1)}`;
}

/** Quand tombe la prochaine carte, comme on le dirait : « demain matin », « aujourd'hui,
 *  18 h 40 », « le 14 décembre ». */
export function quandTombe(iso, maintenant = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const jour = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(d) - jour(maintenant)) / 86_400_000);
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
  if (ecart <= 0) return `aujourd'hui, ${heure}`;
  if (ecart === 1) return d.getHours() < 12 ? "demain matin" : d.getHours() < 18 ? "demain après-midi" : "demain soir";
  const annee = d.getFullYear() === maintenant.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `le ${d.getDate()} ${MOIS[d.getMonth()]}${annee}`;
}

/** Écran 8 : la séance finie. Le titre nomme la situation, la phrase dit la suite. */
export function etatDeFinDeSeance(prochaine, filtre = {}, maintenant = new Date()) {
  const ici = filtre.travail ? " dans ce chantier" : filtre.mode ? " dans ce mode" : "";
  return {
    titre: `Rien n'est dû${ici}`,
    phrase: prochaine
      ? `Prochaine carte ${quandTombe(prochaine.due, maintenant)}${prochaine.lieu ? ` : ${prochaine.lieu}` : ""}.`
      : "Aucune carte n'attend. Pour en créer, ouvrir une citation dans la Bibliothèque, puis « Apprendre ».",
    action: "Retour à la bibliothèque",
  };
}

/** Les quatre notes, par leur mot. L'ordre numérique est celui de FSRS, et il compte :
 *  la formule se sert de `note - 3`. */
export function libelleDeLaNote(note) {
  return { 1: "encore", 2: "difficile", 3: "bien", 4: "facile" }[note] ?? String(note);
}


/** Le reçu d'une saisie : ce que la base a ÉCRIT, en lignes prêtes à afficher.
 *
 *  Un écran qui répond « enregistré » et rien d'autre demande qu'on le croie. Ce reçu
 *  existe pour qu'on n'ait pas à : il relit la citation depuis la base et montre, entre
 *  autres, LA CLÉ DE TRI — la seule chose qui dise qu'une adresse s'ordonnera comme on
 *  l'espère. « 1-7 » écrit en une seule composante donne une composante textuelle, qui se
 *  range après tous les rangs numériques ; le libellé, lui, reste impeccable. C'est
 *  exactement le genre de faute qu'on ne voit jamais si on ne la montre pas.
 *
 *  Pas de mise en forme typographique ici : le texte s'affiche tel qu'il est entré,
 *  puisque `text_raw` est intouchable et que toute forme appartient au rendu. */
export function lignesDuRecu(recu) {
  return [
    ["langue", recu.langue],
    // LE RÔLE quand il n'est pas le défaut : sans lui, une traduction saisie comme telle
    // serait indiscernable d'un original, et c'est précisément ce que la saisie ne
    // savait pas dire avant le 22 septembre.
    ...(recu.role && recu.role !== "original" ? [["rôle", recu.role]] : []),
    // L'ŒUVRE ET LA FORME SOUS LAQUELLE ELLE SE RANGE, ensemble et seulement quand elles
    // diffèrent. C'est le même raisonnement que la clé de tri d'une adresse, plus bas :
    // « La République » entrée sans forme à trier se range sous L, le libellé est
    // impeccable dans les deux cas, et rien d'autre ne distingue les deux.
    ...(recu.oeuvre
      ? [["œuvre", recu.oeuvreTri && recu.oeuvreTri !== recu.oeuvre
          ? `${recu.oeuvre}   [rangée sous « ${recu.oeuvreTri} »]`
          : recu.oeuvre]]
      : []),
    ...(recu.auteurs?.length ? [["auteur", recu.auteurs.join(", ")]] : []),
    // QUI A FAIT CETTE VERSION, relu de la base comme le reste : un traducteur refusé
    // par le noyau ne s'affiche pas parce qu'on l'a tapé.
    ...(recu.traducteurs?.length ? [["trad.", recu.traducteurs.join(", ")]] : []),
    ...(recu.source ? [["source", recu.source]] : []),
    ...(recu.page ? [["page", recu.page]] : []),
    recu.adresse
      ? ["adresse", `${recu.adresse}   [${recu.systeme}]`]
      : ["adresse", "aucune"],
    // Les deux bornes TOUJOURS, même pour une adresse ponctuelle : la borne haute porte
    // un terminateur — « 00000514.a~ » —, et c'est lui qui rend l'intervalle fermé sur les
    // subdivisions. Les masquer quand elles « se ressemblent » cacherait la seule marque
    // qui dise que « Rép. 514a » contient bien sa ligne 3.
    ...(recu.adresse ? [["clé de tri", `${recu.debut} → ${recu.fin}`]] : []),
  ];
}

/** Ce qu'un retrait d'usage emporte, ou a emporté — en une phrase, à lire AVANT de
 *  confirmer. Les mêmes lignes que la commande `ranger --retirer`, et la même règle :
 *  chaque morceau n'apparaît que s'il est vrai de CET usage. La citation, elle, reste
 *  toujours, et la phrase le dit toujours. */
export function phraseDuRetrait(r) {
  const part = [
    r.claim ? `ce qu'il établissait — « ${r.claim} »` : "aucun claim",
    ...(r.carte ? ["sa carte de thème (son journal de réponses reste)"] : []),
  ].join(", ");
  return r.ecrit
    ? `Retiré : ${part}. La citation reste entière.`
    : `Partiraient avec l'usage : ${part}. La citation resterait entière.`;
}

/** Une ligne d'usage, telle que la liste sous la citation la montre. */
export function ligneDUsage(u) {
  return `[${u.collection ?? "détaché"}] ${u.claim ?? "— sans claim"}${u.contexte ? `  (${u.contexte})` : ""}`;
}

/** Par quels mots la citation se retrouvera — ou l'avis qu'aucun ne la retrouvera.
 *
 *  L'avis vient du noyau et n'est pas réécrit ici : la même règle dite en deux endroits
 *  finit par se dire de deux façons, et c'est la faute que ce dépôt a réparée six fois. */
export function phraseDeLaTrouvabilite(recu) {
  if (recu.avisMuette) return { grave: true, texte: recu.avisMuette };
  const r = recu.repli ?? "";
  return { grave: false, texte: `retrouvable par : ${r.slice(0, 60)}${r.length > 60 ? "…" : ""}` };
}

/** Ce qu'on met en tête d'une liste de sources : le choix « aucune », et ce qu'il veut
 *  dire quand la liste est vide.
 *
 *  ÉCRIT ICI PARCE QU'IL Y EN AVAIT DEUX. La saisie et l'océrisation portaient chacune
 *  leur version de la phrase, et le 22 septembre la seconde est devenue fausse sans que
 *  la première le soit : les éditions ne viennent plus seulement de Zotero, on peut en
 *  nommer une. Une phrase corrigée à un endroit sur deux est exactement ce que ce fichier
 *  existe pour empêcher.
 *
 *  Zéro source n'est pas une panne, c'est l'état NORMAL d'une base neuve — d'où une
 *  phrase qui dit par où on en obtient une, plutôt qu'une liste vide qu'on prend pour un
 *  écran cassé. */
export function libelleSansSource(combien) {
  return combien
    ? "sans source"
    : "sans source — aucune n'est encore nommée ni rapatriée";
}

/** Le compte rendu d'un recueil de liseuse, en lignes prêtes à afficher.
 *
 *  Les mêmes chiffres que la commande `recueillir`, dans la langue de l'écran : aucune
 *  option de ligne de commande n'y est nommée. Chaque ligne secondaire n'apparaît que
 *  si elle compte quelque chose — un Kobo n'a pas de « limite de l'éditeur », et un zéro
 *  qu'on n'a pas à lire est un zéro qu'on finit par ne plus lire du tout. */
export function lignesDuRecueil(r) {
  const rap = r.rapport;
  const lu = r.lecture;
  const ecrit = rap.ecrit;
  const detail = [
    `${rap.nouveaux} ${ecrit ? "ajoutée(s)" : "nouvelle(s)"}`,
    ...(rap.inchanges ? [`${rap.inchanges} déjà là`] : []),
    ...(rap.majes ? [`${rap.majes} ${ecrit ? "mise(s) à jour" : "à mettre à jour"}`] : []),
    ...(rap.preserves ? [`${rap.preserves} corrigée(s) ici depuis, laissée(s) telle(s)`] : []),
    ...(rap.ecartes ? [`${rap.ecartes} supprimée(s) ici, qui ne reviennent pas`] : []),
    ...(rap.laisses ? [`${rap.laisses} laissée(s) de côté`] : []),
  ].join(", ");
  const lignes = [
    ["lu", lu.format === "carnet"
      ? `carnet de l'appli Kindle (${lu.forme}) — ${lu.entrees} entrée(s)`
      : lu.format === "apple_books"
        ? `Apple Books — ${lu.lignes} annotation(s) dans la base de ce Mac`
        : lu.appareil === "kindle"
          ? `Kindle — ${lu.entrees} entrée(s), lu en ${lu.encodage}`
          : `Kobo — ${lu.lignes} signet(s) dans la base`],
    ["surlignages", `${rap.surlignages} (${detail})`],
    ...(rap.notes ? [["notes", `${rap.notes} — gardée(s) à côté de la citation, jamais dans le texte`]] : []),
    ["ouvrages", `${rap.ouvrages.total}` +
      (rap.ouvrages.nouveaux.length ? ` (${rap.ouvrages.nouveaux.length} nouvelle(s) source(s), nommée(s) par leur titre)` : "")],
  ];
  if (lu.format === "carnet") {
    if (lu.signets) lignes.push(["signets", `${lu.signets} — pas des citations`]);
    if (lu.notesSansSurlignage)
      lignes.push(["notes seules", `${lu.notesSansSurlignage} — sans surlignage, donc gardée(s) nulle part`]);
    if (lu.nonReconnues.length)
      lignes.push(["non reconnues", `${lu.nonReconnues.length} — ni devinées, ni importées`]);
  } else if (lu.format === "apple_books") {
    if (lu.sansTexte) lignes.push(["sans texte", `${lu.sansTexte} — signets`]);
    if (lu.supprimees) lignes.push(["supprimées", `${lu.supprimees} — qu'Apple Books garde marquées`]);
    if (!lu.bibliotheque)
      lignes.push(["ouvrages", "bibliothèque d'Apple Books illisible : nommés par leur identifiant"]);
    else if (lu.livresInconnus)
      lignes.push(["livres inconnus", `${lu.livresInconnus} — absents de la bibliothèque, nommés par leur identifiant`]);
    if (lu.absentes.length) lignes.push(["non gardé", `colonnes absentes de cette version d'Apple Books : ${lu.absentes.join(", ")}`]);
  } else if (lu.appareil === "kindle") {
    if (lu.signets) lignes.push(["signets", `${lu.signets} — pas des citations`]);
    if (lu.limites.length)
      lignes.push(["limite de l'éditeur", `Kindle a refusé d'extraire dans : ${lu.limites.slice(0, 3).join(" · ")}`]);
    if (lu.remplaces) lignes.push(["remplacés", `${lu.remplaces} — l'ancienne forme d'un surlignage étendu depuis`]);
    if (lu.notesSansSurlignage)
      lignes.push(["notes seules", `${lu.notesSansSurlignage} — sans surlignage, donc gardée(s) nulle part`]);
    if (lu.nonReconnues.length)
      lignes.push(["non reconnues", `${lu.nonReconnues.length} — ni devinées, ni importées`]);
  } else {
    if (lu.sansTexte) lignes.push(["sans texte", `${lu.sansTexte} — marque-pages`]);
    if (lu.caches) lignes.push(["effacés", `${lu.caches} — que Kobo garde mais n'affiche plus`]);
    if (lu.absentes.length) lignes.push(["non gardé", `colonnes absentes de cette version de Kobo : ${lu.absentes.join(", ")}`]);
  }
  // Le nom seul : « kindle:kindle » est l'identité que la base garde, pas une phrase.
  lignes.push(["appareil", r.portee.slice(r.portee.indexOf(":") + 1)]);
  lignes.push(["langue", r.langue === "und" ? "und — non déterminée" : r.langue]);
  return lignes;
}

/** Ce qui mérite d'être dit à part, avant de confirmer : une phrase par avertissement. */
export function avisDuRecueil(r) {
  const avis = [];
  if (!r.rapport.surlignages)
    avis.push("Ce fichier ne contient aucun surlignage reconnu : rien n'entrerait.");
  if (r.lecture.format === "carnet" && r.rapport.surlignages)
    avis.push("Amazon peut tronquer le carnet d'un livre sans le dire. Un surlignage déjà recueilli " +
              "depuis la liseuse est reconnu s'il est écrit pareil.");
  if (r.langue === "und" && r.rapport.surlignages)
    avis.push("Langue inconnue (« und ») : la choisir ici évite de la corriger ensuite, citation par citation.");
  // Les ouvrages qui ressemblent à une notice de Zotero ne se redisent pas ici : la table
  // les suggère, ligne par ligne, sous un filet pointillé, avec « Rattacher ».
  if (r.rapport.completes && !r.rapport.ecrit)
    avis.push(`${r.rapport.completes > 1 ? `${r.rapport.completes} livres déjà là n'ont` : "Un livre déjà là n'a"} pas d'auteur ` +
      "dans Ibid, alors que la source le donne : écrire l'ajoutera, sans toucher aux citations.");
  if (r.rapport.pages && !r.rapport.ecrit)
    avis.push(`${r.rapport.pages > 1 ? `${r.rapport.pages} citations déjà là n'ont` : "Une citation déjà là n'a"} pas de page, ` +
      "alors que le fichier la donne : écrire l'ajoutera, et la référence citera cette page. L'emplacement Kindle reste à côté.");
  if (r.anciens)
    avis.push(`${r.anciens} citation(s) déjà en base sont l'ancienne forme d'un surlignage étendu depuis. Elles restent.`);
  return avis;
}


// ─── l'écran Importer (écran 2) ───────────────────────────────────────────────

/** « 1 citation », « 3 citations » : un mot qui s'accorde au nombre, sans « (s) ». */
const accorde = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

/** Ce que la carte Zotero dit d'elle-même, avant qu'on la relise. */
export function phraseDeZotero(z, maintenant = new Date()) {
  if (!z.bibliotheque) return "À relier dans Réglages.";
  if (!z.derniere) return `Bibliothèque ${z.bibliotheque} · jamais lue depuis cette base`;
  return `Lue ${quandLisible(z.derniere, maintenant).replace(/^(\d)/, "le $1")}` +
    (z.annotations ? ` · ${accorde(z.annotations, "annotation")} en base` : "");
}

/** L'en-tête de l'annonce, à droite : ce qui entrerait, ce qui est déjà là, et ce qui ne
 *  reviendra pas. Un compte nul ne se dit pas — sauf le premier, qui est la réponse. */
export function compteDeLAnnonce(rap) {
  const ecrit = rap.ecrit;
  return [
    ecrit ? `${rap.nouveaux} entrée${rap.nouveaux > 1 ? "s" : ""}` : `${rap.nouveaux} entreraient`,
    ...(rap.inchanges ? [`${rap.inchanges} déjà là`] : []),
    ...(rap.majes ? [`${rap.majes} ${ecrit ? "mise" : "à mettre"}${ecrit && rap.majes > 1 ? "s" : ""} à jour`] : []),
    ...(rap.preserves ? [`${rap.preserves} corrigée${rap.preserves > 1 ? "s" : ""} ici, laissée${rap.preserves > 1 ? "s" : ""} telle${rap.preserves > 1 ? "s" : ""}`] : []),
    ...(rap.laisses ? [`${rap.laisses} laissé${rap.laisses > 1 ? "s" : ""} de côté`] : []),
    ...(rap.ecartes ? [`${rap.ecartes} écarté${rap.ecartes > 1 ? "s" : ""}, supprimé${rap.ecartes > 1 ? "s" : ""} ici, ne reviennent pas`] : []),
  ].join(" · ");
}

/** La case « entreraient » d'un ouvrage : « 160 · 8 là ». */
export function entreraientDeLOuvrage(o) {
  return `${o.nouveaux}${o.inchanges ? ` · ${o.inchanges} là` : ""}`;
}

/** Le pied de la table : « 6 ouvrages · 492 · 471 · dont 38 avec ma note ». */
export function piedDeLAnnonce(rap) {
  return [accorde(rap.parOuvrage.length, "ouvrage"), String(rap.surlignages), String(rap.nouveaux),
    ...(rap.notes ? [`dont ${rap.notes} avec ma note`] : [])];
}

/** La source d'un ouvrage, telle que la case la dit. */
export function sourceDeLOuvrage(o) {
  if (o.source.nouvelle) return `nouvelle : « ${o.source.libelle} »`;
  return o.source.deZotero ? `${o.source.libelle} (Zotero)` : o.source.libelle;
}

/** Le geste d'une relecture de Zotero. Rien de neuf n'est pas rien à faire : un titre, un
 *  auteur ou un surlignage corrigé dans Zotero n'arrive ici qu'en écrivant, et l'annonce ne
 *  sait pas le compter — elle ne demande pas les notices. */
export function libelleDeLaRelecture(nouveaux) {
  return nouveaux ? libelleDeLEcriture(nouveaux, 0) : "Mettre à jour depuis Zotero";
}

/** Le bouton de la barre collée : ce qu'il fera, en nombre. */
export function libelleDeLEcriture(nouveaux, majes, completes = 0, pages = 0) {
  if (!nouveaux && !majes && completes && pages) return "Ajouter les auteurs et les pages";
  if (!nouveaux && !majes && pages) return `Ajouter la page à ${accorde(pages, "citation")}`;
  if (!nouveaux && !majes && completes)
    return completes > 1 ? `Donner leur auteur à ${completes} livres` : "Donner son auteur au livre";
  if (nouveaux && majes) return `Faire entrer ${accorde(nouveaux, "citation")}, en mettre ${majes} à jour`;
  if (majes) return `Mettre à jour ${accorde(majes, "citation")}`;
  return `Faire entrer ${accorde(nouveaux, "citation")}`;
}

const ISSUES = { nouveau: "entrerait", inchange: "déjà là", maj: "à mettre à jour",
                 preserve: "corrigée ici, laissée telle", ecarte: "écarté, ne revient pas" };
/** Ce qu'il adviendrait d'un surlignage montré sous son ouvrage. */
export function issueDuSurlignage(issue) { return ISSUES[issue] ?? issue; }

/** Ce qu'un ouvrage ferait entrer une fois retiré ce qu'on laisse. `laisse` : rien, `true`
 *  pour tout l'ouvrage, ou les clés écartées — qui se lisent alors dans ses `extraits`. */
export function apresLesChoix(o, laisse, extraits = []) {
  if (!laisse) return { nouveaux: o.nouveaux, majes: o.majes, laisses: 0 };
  if (laisse === true) return { nouveaux: 0, majes: 0, laisses: o.nouveaux + o.majes };
  const n = (issue) => extraits.filter((x) => x.issue === issue && laisse.has(x.cle)).length;
  const nouveaux = n("nouveau"), majes = n("maj");
  return { nouveaux: o.nouveaux - nouveaux, majes: o.majes - majes, laisses: nouveaux + majes };
}

/** Un surlignage se choisit s'il a encore quelque chose à faire entrer. */
export const seChoisit = (x) => x.issue === "nouveau" || x.issue === "maj";

/** Les choix d'un ouvrage après avoir coché ou décoché UN de ses surlignages : `true` quand
 *  plus aucun n'est pris, rien quand tous le sont. */
export function basculerUn(laisse, extraits, cle, pris) {
  const cles = extraits.filter(seChoisit).map((x) => x.cle);
  const s = new Set(laisse === true ? cles : laisse ?? []);
  if (pris) s.delete(cle); else s.add(cle);
  return s.size === 0 ? undefined : s.size === cles.length ? true : s;
}

/** Le nom d'un ouvrage. Son auteur est écrit dessous : on ne le répète pas entre parenthèses,
 *  mais un livre renommé depuis garde ici le nom que la source lui donne. */
export function nomDeLOuvrage(o) {
  const { nouvelle, libelle } = o.source;
  return nouvelle || o.ouvrage.startsWith(`${libelle} (`) ? libelle : o.ouvrage;
}

/** La ligne sous le titre d'un ouvrage : son auteur, ou qu'il n'en a pas. */
export function auteurDeLOuvrage(o) {
  if (o.aCompleter) return { texte: `recevra son auteur : ${o.aCompleter}`, manque: false };
  if (o.source.auteurs) return { texte: o.source.auteurs, manque: false };
  return o.source.deZotero ? null : { texte: "sans auteur", manque: true };
}

/** L'annonce d'une relecture de Zotero, en lignes : le compte des citations d'abord. */
export function lignesDeZotero(r) {
  const rap = r.rapport;
  const c = rap.citations;
  const lignes = [
    ["annotations", String(rap.annotations)],
    ["citations", rap.ecrit
      ? `${c.total} (${c.creees} entrée${c.creees > 1 ? "s" : ""}, ${c.majes} mise${c.majes > 1 ? "s" : ""} à jour` +
        (c.preservees ? `, ${c.preservees} corrigée${c.preservees > 1 ? "s" : ""} ici, laissée${c.preservees > 1 ? "s" : ""} telle${c.preservees > 1 ? "s" : ""}` : "") + ")"
      : `${c.total}${c.dejaLa ? ` (${c.dejaLa} déjà là)` : ""}`],
  ];
  if (c.laissees) lignes.push(["laissées", `${c.laissees} — proposées de nouveau à la prochaine relecture`]);
  if (rap.notes) lignes.push(["dont notées", `${rap.notes} — la note de lecture reste à côté du texte`]);
  if (rap.commentaires) lignes.push(["commentaires", `${rap.commentaires} — tes mots, jamais du texte cité`]);
  if (rap.ecartees) lignes.push(["écartées", `${rap.ecartees} — décidées non citables ici`]);
  if (rap.aConfirmer) lignes.push(["à confirmer", String(rap.aConfirmer) +
    (rap.formesAConfirmer.length ? ` — ${rap.formesAConfirmer.join(", ")}` : "")]);
  if (rap.orphelines) lignes.push(["sans source", `${rap.orphelines} — pièce jointe sans notice`]);
  lignes.push(["sources", String(rap.sources)]);
  const couleurs = Object.values(rap.couleurs ?? {}).reduce((n, x) => n + x, 0);
  if (couleurs) lignes.push(["couleurs", `${Object.keys(rap.couleurs).length} — ${rap.ecrit ? "devenues" : "deviendraient"} des tags libres`]);
  return lignes;
}

/** Ce que la relecture de Zotero signale à part : rien de ceci n'empêche d'écrire. */
export function avisDeZotero(r) {
  const rap = r.rapport;
  const avis = [];
  if (rap.disparues.length) {
    const n = rap.disparues.reduce((x, d) => x + d.citations, 0);
    avis.push(`${accorde(rap.disparues.length, "notice")} ne ${rap.disparues.length > 1 ? "sont" : "est"} plus dans Zotero ` +
      `et ${rap.ecrit ? "sont marquées" : "seraient marquées"} disparues. Rien n'est supprimé : ` +
      `${accorde(n, "citation")} gardent de quoi dire d'où elles viennent.`);
  }
  if (rap.divergentes.length)
    avis.push(`${accorde(rap.divergentes.length, "citation")} ont changé dans Zotero après avoir été corrigées ici : ` +
      "le texte d'ici est gardé, à toi de trancher.");
  if (rap.disparitionsNonComparees) avis.push(rap.disparitionsNonComparees.replace(/ : un import sans --rapide les compare\.$/, "."));
  if (r.anciennes?.length)
    avis.push(`Cette base porte aussi des notices de ${r.anciennes.join(", ")} : les citations suivront ` +
      `celles de ${r.bibliotheque}.`);
  return avis;
}

/** Écran 8 : Zotero fermé. Tout reste lisible, et la phrase le dit d'abord. */
export function etatDeZoteroFerme(inj, maintenant = new Date()) {
  return {
    titre: "Zotero ne répond pas",
    phrase: (inj.derniere
      ? `Tes citations restent là, avec les notices copiées ${quandLisible(inj.derniere, maintenant).replace(/^(\d)/, "le $1")}. `
      : "Tes citations restent là. ") + "Ouvre Zotero pour relire les annotations.",
    detail: inj.constat,
    action: "Réessayer",
  };
}

/** Écran 8 : macOS garde les notes d'Apple Books. `appli` est celle qu'il faut autoriser —
 *  Ibid installé, ou le terminal d'où il est lancé — et `null` quand on ne sait pas la nommer. */
export function etatDAppleBooksProtege({ appli }) {
  const nom = appli ? `« ${appli} »` : "l'appli d'où Ibid est lancé";
  const elle = appli ? nom : "cette appli";
  return {
    titre: "Ton Mac protège les notes d'Apple Books",
    phrase: `Dans Confidentialité et sécurité › Accès complet au disque, active ${nom}, à ajouter avec « + » s'il le faut. ` +
      (appli === "Ibid" ? "Quitte ensuite Ibid (Cmd+Q), rouvre-le et relance l'import."
        : `Quitte ensuite ${elle} (Cmd+Q), relance Ibid, puis l'import.`),
    detail: `Cet accès vaut pour tous tes fichiers : tu peux le retirer après l'import.`,
    action: "Ouvrir les réglages",
  };
}

/** Écran 8 : un fichier que le recueil refuse. Rien n'est écrit, et la phrase dit la suite. */
export function etatDuFichierRefuse(nom, message) {
  const kobo = /\.sqlite$/i.test(nom ?? "");
  return {
    titre: kobo ? "Ce fichier Kobo ne se lit pas" : "Ce fichier ne se lit pas",
    phrase: kobo
      ? "La liseuse n'a sans doute pas été éjectée proprement. Rien n'a été écrit dans Ibid. " +
        "Rebranche-la, éjecte-la, puis choisis de nouveau « .kobo/KoboReader.sqlite »."
      : "Rien n'a été écrit dans Ibid.",
    detail: message,
    action: "Choisir le fichier…",
  };
}

// ─── les dossiers ─────────────────────────────────────────────────────────────

/** Le séparateur d'un chemin de dossiers, le même que celui du noyau et du terminal. */
export const SEPARATEUR = " › ";

/** Une ligne de l'arbre : le libellé, et LE compte que le clic rendra.
 *
 *  Avec les sous-dossiers, le compte est celui de la branche entière ; sans, celui de ce
 *  qui est rangé ici. Montrer l'un et cliquer sur l'autre ferait douter de la liste, pas
 *  du nombre — la règle que la couture tient pour les tags. */
export function compteDuDossier(n, avecSousDossiers) {
  return avecSousDossiers ? n.avecSousDossiers : n.citations;
}

/** Ce que le fil d'Ariane ajoute quand la case « avec les sous-dossiers » est décochée
 *  sur un dossier qui en a : la liste ne contient alors que ce qui est rangé ICI. Sans
 *  sous-dossier, la case ne change rien, et la phrase n'a pas à le dire. */
export function precisionDuDossier(avecSousDossiers, aDesSousDossiers) {
  return avecSousDossiers || !aDesSousDossiers ? null : "ici seulement, sans les sous-dossiers";
}

/** Ce qu'une suppression de dossier emporte, ou a emporté, à lire AVANT de confirmer.
 *  La citation reste toujours, et la phrase le dit toujours. */
export function phraseDeLaSuppression(s) {
  if (s.ecrit)
    return s.citations
      ? `« ${s.label} » supprimé. ${s.citations} citation(s) n'y sont plus rangées ; aucune n'a disparu.`
      : `« ${s.label} » supprimé.`;
  if (s.sousDossiers)
    return `« ${s.label} » porte ${s.sousDossiers} dossier(s) : les déplacer ou les supprimer d'abord.`;
  if (!s.citations) return `« ${s.label} » est vide.`;
  return `« ${s.label} » contient ${s.citations} citation(s). Le supprimer les en sort, ` +
    "et n'en supprime aucune.";
}

/** Les dossiers d'une citation, en une ligne. */
export function phraseDesDossiers(dossiers) {
  return dossiers.length
    ? `Rangée dans ${dossiers.length} dossier(s) :`
    : "aucun dossier";
}

// ─── la base ──────────────────────────────────────────────────────────────────

/** Le libellé du bouton du bandeau, en morceaux : le second se met en gras. */
export function libelleDeLaBase(ouverte) {
  return ["base ", ouverte.nom];
}

/** Ce que le menu écrit sous le nom d'une base : rien, sauf si elle ne s'ouvre plus, ou si
 *  une autre porte le même nom — le dossier est alors ce qui les distingue. */
export function precisionDeBase(b, toutes) {
  if (b.existe === false) return "fichier introuvable";
  return toutes.some((x) => x.chemin !== b.chemin && x.nom === b.nom)
    ? b.chemin.replace(/[\\/][^\\/]*$/, "") : "";
}

// ─── la Bibliothèque ──────────────────────────────────────────────────────────

/** La ligne de compte : « 37 citations ». Un compte nu est le total, montré en entier
 *  (invariant 7) ; une liste partielle dit combien elle en montre. */
export function phraseDuCompteDuLieu(total, montrees) {
  if (total === 0) return "Aucune citation.";
  const combien = `${total} citation${total > 1 ? "s" : ""}`;
  return montrees >= total ? combien : `${combien}, ${montrees} affichée${montrees > 1 ? "s" : ""}`;
}

/** Le libellé du bouton de suite : jamais de défilement infini sans total. */
export function libelleDeLaSuite(total, montrees, page) {
  const reste = Math.max(0, total - montrees);
  const n = Math.min(reste, page);
  return n === reste
    ? `Montrer ${n > 1 ? `les ${n} dernières` : "la dernière"}`
    : `Montrer les ${n} suivantes (sur ${reste})`;
}

/** Les langues d'une ligne : « grc · fr ». */
export function lesLangues(langues) {
  return (langues ?? []).join(" · ");
}

/** La source d'une citation, en une ligne, pour la liste du téléphone : les mêmes champs que
 *  la table, ceux que l'on a choisis, dans l'ordre d'une référence. Des morceaux et non une
 *  phrase, parce que l'auteur et le titre n'ont pas le même dessin ; chacun porte la virgule
 *  qui le sépare du suivant. */
export function sourceEnLigne(t, choisis, { dansLOeuvre = false } = {}) {
  const c = t.champs ?? {};
  const dit = (avant, v) => (v ? `${avant}${v}` : null);
  const morceaux = [
    // Sur la page d'une œuvre, l'auteur et le titre sont déjà en tête.
    ["auteur", dansLOeuvre ? null : c.auteur], ["titre", dansLOeuvre ? null : c.titre],
    ["traducteur", dit("trad. ", c.traducteur)], ["paru-dans", dit("dans ", c["paru-dans"])],
    ["livre", c.livre === c.titre ? null : c.livre], ["collection", c.collection],
    ["lieu", c.lieu], ["editeur", c.editeur], ["date", c.date],
    ["page", [t.adresse ?? t.annonce, t.precision].filter(Boolean).join(", ")],
    ["langues", lesLangues(t.langues)],
    ["ajout", c.ajout ? `ajoutée le ${new Date(c.ajout).toLocaleDateString("fr")}` : null],
  ].filter(([id, texte]) => texte && choisis.includes(id));
  return morceaux.map(([id, texte], i) => ({ id, texte, suite: i < morceaux.length - 1 ? ", " : "" }));
}

/** Les tags d'une ligne : deux pastilles, puis « +n ». */
export function tagsDeLaLigne(tags, place = 2) {
  const t = tags ?? [];
  return { montres: t.slice(0, place), reste: Math.max(0, t.length - place) };
}

/** Le nom d'une langue en français, d'après son étiquette ; l'étiquette elle-même quand
 *  le navigateur ne la connaît pas — mieux vaut « grc » qu'une langue inventée. */
export function nomDeLangue(etiquette) {
  // Les langues anciennes que les navigateurs ne nomment pas toujours, et qui sont le
  // cœur de cette base.
  const anciennes = { grc: "grec ancien", la: "latin", hbo: "hébreu biblique", san: "sanskrit", arc: "araméen",
                     und: "langue inconnue" };
  if (anciennes[etiquette]) return anciennes[etiquette];
  try {
    const nom = new Intl.DisplayNames(["fr"], { type: "language", fallback: "none" }).of(etiquette);
    return nom ?? etiquette;
  } catch {
    return etiquette;
  }
}

const ROLES = {
  original: "original", translation: "traduction", transliteration: "translittération",
  modernized: "modernisation",
};

/** L'en-tête d'une version dans la fiche, en deux morceaux : ce qu'elle est à gauche,
 *  où elle se trouve à droite — SON livre, SA page (invariant 3), et l'emplacement de la
 *  liseuse quand il est à côté d'une page. */
export function enteteDeVersion(v) {
  const gauche = [
    nomDeLangue(v.langue),
    [ROLES[v.role] ?? v.role, v.base ? "texte de base" : null,
     v.traducteurs?.length ? `trad. ${v.traducteurs.join(", ")}` : null].filter(Boolean).join(", "),
  ].join(" · ");
  const droite = [v.source ?? "source non identifiée", v.publication, v.annonce, v.lecture].filter(Boolean).join(" · ");
  return { gauche, droite };
}

/** D'où vient une citation, en deux morceaux : « Proust, À la recherche du temps perdu » et
 *  « p. 12 ». LE LIVRE ET LA PAGE SONT LA RÈGLE (Hugo, 26 décembre) ; un repère comme
 *  « Rép. 514a » les remplace quand la citation en a un, et se lit alors dans l'œuvre et
 *  non dans le livre. `null` quand on ne sait rien. */
export function provenanceLisible({ auteurs, oeuvre, source, adresse, annonce }) {
  const titre = adresse ? oeuvre ?? source : source ?? oeuvre;
  return {
    titre: [auteurs?.join(", "), titre].filter(Boolean).join(", ") || null,
    place: adresse ?? annonce ?? null,
  };
}

/** Ce qu'un arbre replié laisse voir. `items` est à plat, dans l'ordre, chacun avec sa
 *  `profondeur` ; `ouvert(item)` dit si sa branche est dépliée. */
export function lignesVisibles(items, ouvert) {
  const lignes = [];
  let sous = Infinity;
  items.forEach((item, i) => {
    if (item.profondeur > sous) return;
    sous = Infinity;
    const enfants = (items[i + 1]?.profondeur ?? 0) > item.profondeur;
    const deplie = enfants && ouvert(item);
    if (enfants && !deplie) sous = item.profondeur;
    lignes.push({ item, enfants, ouvert: deplie });
  });
  return lignes;
}

/** Ce que rien ne renseigne, nommé pareil dans l'arbre, le fil d'Ariane et les tags. */
export const SANS = { auteur: "Sans auteur", titre: "Sans œuvre ni livre", tag: "sans tag" };

/** Le fil d'Ariane du lieu choisi, en segments. */
export function arianeDuLieu(lieu) {
  if (!lieu || lieu.type === "tout") return ["Toute la base"];
  if (lieu.type === "nonClassees") return ["Non classées"];
  if (lieu.type === "aVerifier") return ["À vérifier"];
  if (lieu.type === "sansAuteur") return ["Auteurs", SANS.auteur];
  if (lieu.type === "sansTitre") return ["Œuvres", SANS.titre];
  if (lieu.type === "dossier") return [...lieu.chemin];
  const rubrique = {
    travail: "Chantiers", tag: "Tags", auteur: "Auteurs", oeuvre: "Œuvres", recherche: "Recherches enregistrées",
  }[lieu.type];
  return [rubrique, lieu.libelle].filter(Boolean);
}

/** Ce qu'on dit d'un lieu vide, à la place de « Aucune citation ». */
export function phraseDuLieuVide(lieu) {
  if (lieu?.type === "dossier")
    return `« ${lieu.chemin.at(-1)} » est vide. Range-y des citations depuis leur fiche, ` +
      "par « Ranger dans un dossier ».";
  if (lieu?.type === "nonClassees") return "Toutes les citations sont rangées dans un dossier.";
  if (lieu?.type === "aVerifier") return "Rien à vérifier : tout ce qu'une machine a lu a été relu.";
  if (lieu?.type === "sansAuteur") return "Toutes les citations ont un auteur.";
  if (lieu?.type === "sansTitre") return "Toutes les citations ont une œuvre ou un livre.";
  if (!lieu || lieu.type === "tout") return "La base est vide. « + Ajouter » en fait entrer une.";
  return "Aucune citation.";
}

/** Écran 8 : ce que la Bibliothèque montre quand la liste est vide. Un titre qui nomme la
 *  situation, une phrase qui dit la cause et la suite, un ou deux gestes.
 *
 *  `null` quand la liste n'est pas vide. `{ phrase }` seule pour les lieux dont le vide
 *  est une bonne nouvelle (rien à vérifier, tout est rangé) : une ligne y suffit.
 *
 *  Un geste porte un `href` (il mène ailleurs) ou un `geste` (l'écran le fait ici). */
export function etatDeLaListeVide({ lieu, total, texte, filtres, suggestion, sousEcartes }) {
  if (total) return null;
  const ici = !lieu || lieu.type === "tout" ? "" :
    lieu.type === "dossier" ? lieu.chemin.at(-1) : (lieu.libelle ?? arianeDuLieu(lieu).at(-1));
  const mots = (texte ?? "").trim();
  if (mots) return {
    titre: `Aucune citation ne contient « ${mots} »${ici ? ` dans ${ici}` : ""}`,
    phrase: suggestion
      ? `La recherche ignore les accents mais ne translittère pas : tape le grec, même sans accents, « ${suggestion.texte} ».`
      : "La recherche ignore les accents et la casse, pas l'orthographe.",
    actions: [
      ...(suggestion ? [{ libelle: `Chercher « ${suggestion.texte} »`, geste: "graphie" }] : []),
      ...(ici ? [{ libelle: "Chercher dans toute la base", geste: "partout" }] : []),
    ],
  };
  if (filtres) return {
    titre: "Aucune citation ne répond à ces filtres",
    phrase: "Chaque filtre restreint la liste : ensemble, ils n'en laissent aucune.",
    actions: [{ libelle: "Retirer les filtres", geste: "sans-filtres" }],
  };
  if (!lieu || lieu.type === "tout") return {
    titre: "Cette base est vide",
    phrase: "Commence par ce que tu as déjà surligné, ou par une citation à la main.",
    actions: [
      { libelle: "Importer de Zotero", href: "/saisir.html?mode=importer" },
      { libelle: "D'une liseuse", href: "/saisir.html?mode=importer" },
      { libelle: "Nouvelle citation", href: "/saisir.html", plein: true },
    ],
  };
  // Vide en propre, mais pas dessous : le dire vide proposerait de le supprimer à tort.
  if (lieu.type === "dossier" && sousEcartes) return {
    titre: `Aucune citation n'est rangée dans ${ici} même`,
    phrase: `Ses sous-dossiers en portent ${sousEcartes}, que la case « avec les sous-dossiers » laisse de côté.`,
    actions: [{ libelle: "Montrer celles des sous-dossiers", geste: "avec-sous-dossiers", plein: true }],
  };
  if (lieu.type === "dossier") return {
    titre: `${ici} est vide`,
    phrase: "Range-y des citations depuis leur fiche, ou saisis-en une directement dans ce dossier.",
    actions: [
      { libelle: "Nouvelle citation ici", href: `/saisir.html?dossier=${encodeURIComponent(lieu.id)}`, plein: true },
      { libelle: "Supprimer le dossier", geste: "supprimer-dossier" },
    ],
  };
  return { phrase: phraseDuLieuVide(lieu) };
}

/** Les étiquettes du noyau (en anglais, ou sans accent) telles que l'écran les écrit. La
 *  valeur envoyée reste l'étiquette ; une étiquette inconnue se montre telle quelle. */
const PROFILS = { aucun: "aucun", francais: "français", "francais-insecables": "français, insécables" };
const AUTORITES = { published: "publiée", own: "de moi", unpublished_other: "inédite, d'un autre" };
const connu = (table, cle) => (Object.hasOwn(table, cle) ? table[cle] : cle);
export const libelleDuProfil = (p) => connu(PROFILS, p);
export const libelleDeLAutorite = (a) => connu(AUTORITES, a);
export const libelleDuRole = (r) => connu(ROLES, r);

/** Écran 8 : l'index en retard, au-dessus de la liste. Sa manœuvre est un bouton. */
/** L'avertissement d'une recherche, moins ce que l'alerte d'index dit déjà.
 *
 *  La couture répète, à chaque recherche par le texte, que des clés sont périmées — la
 *  ligne de commande n'a que ce moyen de le dire. L'écran, lui, le porte déjà dans
 *  l'alerte d'index, avec le geste qui répare : le redire en dessous, en jargon de
 *  console, ferait deux alertes pour un seul fait. Le reste de l'avertissement (une
 *  recherche amputée) passe tel quel. */
export function avertissementSansIndex(texte, indexAffiche) {
  if (!texte || !indexAffiche) return texte ?? null;
  const reste = texte.split("\n\n").filter((d) => !/^\d+ citation\(s\) ont une clé périmée/.test(d));
  return reste.length ? reste.join("\n\n") : null;
}

export function etatDeLIndex(etat) {
  if (!etat.perimees) return null;
  const n = etat.perimees;
  return {
    titre: "Cette liste est incomplète",
    phrase: `${n} citation${n > 1 ? "s ne sont" : " n'est"} pas encore indexée${n > 1 ? "s" : ""} : ` +
      `aucune recherche par les mots ne ${n > 1 ? "les" : "la"} trouve. Les dossiers et les tags, si.`,
    action: "Indexer maintenant",
  };
}

/** D'où le texte est venu, en mots : la colonne `origin` du schéma. */
export function nomDOrigine(origine) {
  return { manual: "saisie à la main", zotero_annotation: "annotation Zotero", file_import: "import de fichier" }[origine]
    ?? origine;
}

// ─── la saisie ────────────────────────────────────────────────────────────────

/** Le compteur sous le texte : « 8 lignes · 50 mots ». Les lignes comptent celles du
 *  texte tel qu'il est — des vers restent des vers. */
export function compteDuTexte(texte) {
  const t = (texte ?? "").replace(/\s+$/, "");
  if (!t.trim()) return "";
  const lignes = t.split("\n").length;
  const mots = t.split(/\s+/).filter(Boolean).length;
  return `${lignes} ligne${lignes > 1 ? "s" : ""} · ${mots} mot${mots > 1 ? "s" : ""}`;
}

const DEFAUTS = {
  cesure: (n) => `${n} mot${n > 1 ? "s" : ""} coupé${n > 1 ? "s" : ""} en fin de ligne`,
  retour: (n) => `${n} retour${n > 1 ? "s" : ""} à la ligne dans une phrase`,
  espaces: (n) => `${n} espace${n > 1 ? "s" : ""} en double`,
  ligature: (n) => `${n} ligature${n > 1 ? "s" : ""} (ﬁ, ﬂ…)`,
};

/** Le bandeau sous le texte : « Copié d'un PDF ? 1 mot coupé en fin de ligne · 2 espaces
 *  en double ». Vide quand il n'y a rien. */
export function phraseDesDefauts(defauts) {
  if (!defauts?.length) return "";
  return `Copié d'un PDF ? ${defauts.map((d) => DEFAUTS[d.genre]?.(d.nombre) ?? d.genre).join(" · ")}`;
}

/** Un doublon probable, en une ligne : où il est, d'où il vient, quand il est entré. */
export function ligneDuDoublon(d) {
  const ou = [...new Set([d.adresse, d.oeuvre, d.source])].filter(Boolean).join(", ");
  const quand = new Date(d.creeeLe).toLocaleDateString("fr", { day: "numeric", month: "short", year: "numeric" });
  return `Déjà là${ou ? ` (${ou})` : ""} — ${nomDOrigine(d.origine)}, entrée le ${quand} : ${d.raison}.`;
}

// ─── agir sur plusieurs citations (§12) ───────────────────────────────────────

/** « 4 cochées sur 160 », dans la barre au-dessus de la table. */
export function phraseDeLaSelection(n, total) {
  return `${n} ${n > 1 ? "cochées" : "cochée"} sur ${total}`;
}

/** Le titre du panneau qui remplace la fiche. */
export function titreDuLot(n) {
  return n > 1 ? `${n} citations cochées` : "1 citation cochée";
}

/** La part d'un tag ou d'un dossier dans la sélection : « 2 sur 4 », « toutes » si 4 sur 4. */
export function partDuLot(n, citations) {
  if (citations > 1 && n === citations) return citations === 2 ? "les deux" : `toutes les ${citations}`;
  return `${n} sur ${citations}`;
}

/** Ce que supprimer les citations cochées emporterait, ou a emporté. Le blocage d'abord :
 *  quand une seule citation est employée, rien ne part, et c'est ce qu'il faut lire. */
export function phraseDeLaSuppressionEnLot(r) {
  const c = r.citations > 1 ? `${r.citations} citations` : "la citation";
  if (r.ecrit) return r.citations > 1 ? `${r.citations} citations supprimées.` : "Citation supprimée.";
  if (r.bloquees)
    return `${r.bloquees > 1 ? `${r.bloquees} d'entre elles sont employées` : r.citations > 1 ? "Une d'entre elles est employée" : "Elle est employée"}` +
      " dans un chantier : rien ne sera supprimé. Retirer d'abord ces usages, ou les décocher.";
  const avec = [
    `${r.versions} ${r.versions > 1 ? "versions" : "version"}`,
    ...(r.cartes ? [`${r.cartes} ${r.cartes > 1 ? "cartes" : "carte"} de révision`] : []),
  ].join(" et ");
  return `Supprimer ${c} emporterait ${avec}. Les livres et les œuvres restent.`;
}

/** Ce qu'un geste en lot a fait, dit sous le panneau. `n` : combien de citations ont
 *  CHANGÉ — celles qui l'avaient déjà ne comptent pas, et la phrase le dit quand c'est
 *  toutes. */
export function phraseDuGesteEnLot(geste, n) {
  const cit = n > 1 ? `${n} citations` : "1 citation";
  const Cit = n > 1 ? `${n} citations` : "Une citation";
  const e = n > 1 ? "es" : "e";
  switch (geste) {
    case "classer": return n ? `Tag posé sur ${cit}.` : "Toutes avaient déjà ce tag.";
    case "declasser": return `Tag retiré de ${cit}.`;
    case "ranger": return n ? `${Cit} rangé${e} dans le dossier.` : "Toutes y étaient déjà.";
    case "sortir": return `${Cit} sorti${e} du dossier.`;
    case "marquer": return n ? `${Cit} marqué${e} « à vérifier ».` : "Toutes l'étaient déjà.";
    case "lever": return n ? `Marque « à vérifier » levée sur ${cit}.` : "Aucune marque posée à la main à lever.";
    default: return "";
  }
}

// ─── corriger plusieurs citations à la fois ───────────────────────────────────

const INFOS_DU_LOT = ["auteurs", "editeur", "lieu", "date"];

/** Ce que le formulaire du lot montre au départ. Une valeur que tous les livres cochés
 *  partagent s'écrit dans le champ ; quand ils diffèrent, le champ est vide et le dit. */
export function champsDuLot(etat) {
  const livres = etat.livres;
  const commun = (valeurs) => {
    const uniques = [...new Set(valeurs)];
    return uniques.length > 1 ? { valeur: "", differe: true } : { valeur: uniques[0] ?? "", differe: false };
  };
  return {
    // Le titre ne se corrige qu'un livre à la fois.
    titre: livres.length === 1 ? { valeur: livres[0].libelle, differe: false } : null,
    ...Object.fromEntries(INFOS_DU_LOT.map((c) => [c,
      commun(livres.map((l) => (c === "auteurs" ? l.auteurs : l.publication[c]) ?? ""))])),
    langue: commun(etat.langues.map((l) => l.langue)),
  };
}

/** Ce que corriger ces livres toucherait. Le livre a parfois plus de citations que celles
 *  qu'on a cochées, et c'est ce qu'il faut lire avant. */
export function porteeDuLot(etat) {
  const total = etat.livres.reduce((n, l) => n + l.citations, 0);
  const cochees = etat.livres.reduce((n, l) => n + l.cochees, 0);
  const n = etat.livres.length;
  if (!n) return "Aucune n'a de livre : en donner un ci-dessous, l'auteur s'y attache.";
  const quoi = n > 1 ? `ces ${n} livres` : "ce livre";
  return (total > cochees
    ? `Vaut pour toutes les citations de ${quoi} : ${total}, dont ${cochees} cochée${cochees > 1 ? "s" : ""}.`
    : `Vaut pour ${total > 1 ? `les ${total} citations` : "la citation"} de ${quoi}.`) +
    (etat.sansLivre ? ` ${etat.sansLivre} cochée${etat.sansLivre > 1 ? "s" : ""} sans livre n'y gagne${etat.sansLivre > 1 ? "nt" : ""} rien.` : "");
}

/** Ce que la correction en lot a fait. */
export function phraseDeLaCorrection(r) {
  const dits = [
    ...(r.deplacees ? [`${r.deplacees} citation${r.deplacees > 1 ? "s" : ""} changée${r.deplacees > 1 ? "s" : ""} de livre`] : []),
    ...(r.livres ? [`${r.livres} livre${r.livres > 1 ? "s" : ""} corrigé${r.livres > 1 ? "s" : ""}`] : []),
    ...(r.langue ? [`langue corrigée sur ${r.langue} citation${r.langue > 1 ? "s" : ""}`] : []),
  ];
  return dits.length ? `${dits.join(", ")}.` : "Rien n'a changé.";
}

// ─── modifier une citation (§13) ──────────────────────────────────────────────

/** Ce que Zotero avait donné, face au texte d'aujourd'hui : la différence mot à mot, en
 *  segments. Les espaces restent attachés aux mots, pour que les segments mis bout à bout
 *  redonnent chaque texte exactement — on ne montre pas une différence qui n'existe pas. */
export function difference(avant, apres) {
  const decouper = (t) => t.match(/\s*\S+|\s+$/g) ?? [];
  const a = decouper(avant ?? ""), b = decouper(apres ?? "");
  const cle = (x) => x.trim();
  // La plus longue sous-suite commune, par programmation dynamique : les citations sont
  // courtes, et un résultat exact vaut mieux qu'une heuristique rapide.
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = cle(a[i]) === cle(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const segments = [];
  const pousser = (genre, texte) => {
    const dernier = segments[segments.length - 1];
    if (dernier && dernier.genre === genre) dernier.texte += texte;
    else segments.push({ genre, texte });
  };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (cle(a[i]) === cle(b[j])) { pousser("meme", b[j]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) pousser("retire", a[i++]);
    else pousser("ajoute", b[j++]);
  }
  while (i < a.length) pousser("retire", a[i++]);
  while (j < b.length) pousser("ajoute", b[j++]);
  return segments;
}

/** Le bandeau ambre sur une version que des cartes à trous masquent. */
export function phraseDesCartes(n) {
  if (!n) return "";
  return n > 1
    ? `${n} cartes de révision masquent des mots de ce texte : si vous le corrigez, elles seront à refaire.`
    : "1 carte de révision masque des mots de ce texte : si vous le corrigez, elle sera à refaire.";
}

/** La mise en forme n'est plus celle qu'on a chargée, ou ce qui en était perdu s'oublie. */
export const formeChangee = (avant, courant) => Boolean(courant.formeOubliee) ||
  JSON.stringify(courant.marques ?? []) !== JSON.stringify(avant.marques ?? []);

/** Ce qui était mis en forme, et que le texte d'aujourd'hui n'a plus à la même place. */
export function phraseDesMarquesPerdues(perdues) {
  const noms = { italic: "en italique", bold: "en gras", emphasis_added: "« je souligne »", highlight: "surligné" };
  return `Le texte a changé depuis, et cette mise en forme est à refaire : ${
    perdues.map((p) => `« ${p.mots} » (${noms[p.kind]})`).join(", ")}.`;
}

const traceDesReperes = (adresses) => JSON.stringify(adresses.map((a) =>
  [a.id ?? "", a.systeme, a.de.trim(), a.a.trim(), a.libelle.trim(), a.preferee]));

/** L'écriture d'un repère dont les rangs viennent de changer : « Rép. 514a » devient
 *  « Rép. 517a ». Les rangs s'y retrouvent collés, espacés ou à la virgule ; s'ils n'y sont
 *  pas, l'écriture est à celui qui l'a tapée, et elle ne bouge pas. */
export function ecritureDuRepere(libelle, avant, apres) {
  const morceaux = (r) => r.split(/[\s,]+/).filter(Boolean);
  const x = morceaux(avant), y = morceaux(apres);
  if (!x.length || !y.length) return libelle;
  for (const lien of ["", " ", ", ", ",", "."]) {
    const i = libelle.lastIndexOf(x.join(lien));
    // Un « 14 » trouvé dans « 514 » n'est pas ce rang-là.
    if (i < 0 || /\d/.test(libelle[i - 1] ?? "") || /[\da-z]/i.test(libelle[i + x.join(lien).length] ?? "")) continue;
    return libelle.slice(0, i) + y.join(lien) + libelle.slice(i + x.join(lien).length);
  }
  return libelle;
}

/** Ce que Zotero donne, quand on l'a corrigé ici. */
export function phraseDeZoteroCorrige(z) {
  const dits = [
    ...(z.page !== undefined ? [z.page ? `page ${z.page}` : "aucune page"] : []),
    ...(z.langue !== undefined ? [`langue : ${nomDeLangue(z.langue)}`] : []),
  ];
  return `Zotero donne ${dits.join(", ")}. Votre correction est gardée quand on le relit.`;
}

/** Une info du livre — titre, auteurs, adresse — n'est plus celle qu'on a chargée. */
export const livreChange = (avant, l) =>
  (l.titre !== undefined && l.titre.trim() !== avant.libelle) ||
  (l.auteurs !== undefined && l.auteurs.trim() !== avant.auteurs) ||
  Object.keys(l.publication).some((c) => l.publication[c].trim() !== (avant.publication[c] ?? ""));

/** Ce qui a changé entre l'état chargé et l'état courant, en mots, dans l'ordre de
 *  l'écran. Chaque état : `{ versions: [{version, langue, texte, role, page, aVerifier,
 *  fige}], tags: [{id?, label}], dossiers: [id], note }`. */
export function changementsDeLaModif(charge, courant) {
  const dits = [];
  const plusieurs = charge.versions.length > 1;
  for (const v of courant.versions) {
    const avant = charge.versions.find((x) => x.version === v.version);
    if (!avant) continue;
    const de = plusieurs ? ` (${nomDeLangue(avant.langue)})` : "";
    if (v.texte.trim() !== avant.texte) dits.push(`le texte ${nomDeLangue(v.langue)}`);
    else if (formeChangee(avant, v)) dits.push(`la mise en forme${de}`);
    if (v.langue.trim() !== avant.langue) dits.push(`la langue${de}`);
    if (v.role !== avant.role) dits.push(`le rôle${de}`);
    if (v.traducteur !== undefined && v.traducteur.trim() !== avant.traducteur) dits.push(`le traducteur${de}`);
    if (v.livre !== undefined && v.livre.trim() && v.livre.trim() !== (avant.source ?? "")) dits.push(`le livre${de}`);
    if ((v.page ?? "").trim() !== (avant.page ?? "")) dits.push(`la page${de}`);
    if ((v.emplacement ?? "").trim() !== (avant.emplacement ?? "")) dits.push(`l'emplacement Kindle${de}`);
    if (v.aVerifier !== avant.aVerifier) dits.push(`« à vérifier »${de}`);
    if (v.fige !== avant.fige) dits.push(`la typographie${de}`);
  }
  for (const l of courant.livres ?? []) {
    const avant = charge.livres.find((x) => x.edition === l.edition);
    if (livreChange(avant, l)) dits.push(`les infos de « ${avant.libelle} »`);
  }
  if (courant.adresses && traceDesReperes(courant.adresses) !== traceDesReperes(charge.adresses))
    dits.push("le repère dans l'œuvre");
  const compte = (n, un, des) => (n > 1 ? `${n} ${des}` : un);
  const idsAvant = new Set(charge.tags.map((t) => t.id));
  const idsApres = new Set(courant.tags.filter((t) => t.id).map((t) => t.id));
  const tags = courant.tags.filter((t) => !t.id || !idsAvant.has(t.id)).length +
    [...idsAvant].filter((id) => !idsApres.has(id)).length;
  if (tags) dits.push(compte(tags, "un tag", "tags"));
  const dAvant = new Set(charge.dossiers), dApres = new Set(courant.dossiers);
  const dossiers = [...dApres].filter((d) => !dAvant.has(d)).length + [...dAvant].filter((d) => !dApres.has(d)).length;
  if (dossiers) dits.push(compte(dossiers, "un dossier", "dossiers"));
  if ((courant.note ?? "").trim() !== (charge.note ?? "")) dits.push("ma note");
  return dits;
}

/** « 3 changements : le texte grec, un tag, ma note », dans la barre du bas. */
export function phraseDesChangements(dits) {
  if (!dits.length) return "aucun changement";
  return `${dits.length > 1 ? `${dits.length} changements` : "1 changement"} : ${dits.join(", ")}`;
}

// ─── la page des tags (§14) ───────────────────────────────────────────────────

/** « 3 paires se ressemblent », en tête de l'encadré approchant. */
export function phraseDesPaires(n) {
  return n > 1 ? `${n} paires se ressemblent` : "1 paire se ressemble";
}

/** Une paire, telle que l'encadré la montre. */
export function ligneDeLaPaire(p) {
  return `« ${p.a.label} » · ${p.a.citations} et « ${p.b.label} » · ${p.b.citations} — ${p.raison}`;
}

/** Le compte des tags libres, qui attendent d'être rangés au thésaurus. */
export function phraseDesLibres(n) {
  if (!n) return "aucun tag libre";
  return n > 1 ? `${n} à ranger` : "1 à ranger";
}

/** Le filtre « Chercher un tag » : sans accents ni casse, n'importe où dans le libellé. */
export function tagCorrespond(label, requete) {
  const plier = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return plier(label).includes(plier(requete.trim()));
}

/** Ce que le panneau dit du tag choisi : son compte, et ce qui le compte aussi. */
export function phraseDuTag(t) {
  const c = t.citations > 1 ? `${t.citations} citations` : t.citations ? "1 citation" : "aucune citation";
  const heritees = t.citations - t.directes;
  return heritees > 0 ? `${c}, dont ${heritees} par ses sous-tags` : c;
}

// ─── la page d'une œuvre (§15) ────────────────────────────────────────────────

/** « 115 citations · 96 placées dans le texte, 19 sans livre ni page · citée dans 2 chantiers ». */
export function phraseDeLOeuvre(f) {
  const n = (x, un, des) => `${x} ${x > 1 ? des : un}`;
  const sans = f.citations - f.placees;
  const morceaux = [n(f.citations, "citation", "citations")];
  if (f.citations) morceaux.push(sans ? `${f.placees} ${f.placees > 1 ? "placées" : "placée"} dans le texte, ${sans} sans livre ni page`
    : f.citations > 1 ? "toutes placées dans le texte" : "placée dans le texte");
  if (f.travaux?.length) morceaux.push(`citée dans ${n(f.travaux.length, "chantier", "chantiers")}`);
  return morceaux.join(" · ");
}

/** Ce que la frise dit au lecteur d'écran, qui ne la voit pas. */
export function phraseDeLaFrise(f) {
  const livres = f.divisions.length ? `, découpée en ${f.divisions.length} ${f.divisions.length > 1 ? "livres" : "livre"}` : "";
  return `Répartition des citations : ${f.frise.marques.length} ${f.frise.marques.length > 1 ? "citations placées" : "citation placée"}` +
    ` dans l'œuvre${f.systeme ? ` (${f.systeme.libelle})` : ""}${livres}.`;
}

/** « Rép. 514a–Rép. 541b », l'étendue d'un groupe, de sa première à sa dernière citation. */
export function etendueDuGroupe(g) {
  if (!g.premiere) return "";
  return g.premiere === g.derniere ? g.premiere : `${g.premiere}–${g.derniere}`;
}

/** L'onglet de la barre du téléphone qui correspond à la page (spécification des écrans,
 *  §3.5). Les écrans rangés sous « Plus » allument « Plus » : sans quoi, sur Importer, la
 *  barre ne dirait plus du tout où l'on est. La modification d'une citation reste sous la
 *  Bibliothèque, d'où on l'ouvre et où l'on revient. */
export function ongletDeLaPage(chemin) {
  const page = String(chemin).replace(/^\/+/, "").replace(/\.html$/, "");
  if (page === "" || page === "index" || page === "modifier") return "bibliotheque";
  if (page === "saisir") return "saisie";
  if (page === "reviser") return "reviser";
  if (page === "travaux") return "travaux";
  if (page === "tags" || page === "base") return "plus";
  return null;
}

/** La pastille de Réviser : rien quand rien n'est dû — une pastille à zéro serait une
 *  alarme pour rien —, et « 99+ » au-delà, que la barre reste lisible sous le pouce. */
export function pastilleDesDues(total) {
  if (!Number.isInteger(total) || total <= 0) return "";
  return total > 99 ? "99+" : String(total);
}

/** Ce que la pastille dit à qui ne la voit pas. */
export function libelleDeReviser(total) {
  if (!Number.isInteger(total) || total <= 0) return "Réviser, rien n'est dû";
  return `Réviser, ${total} carte${total > 1 ? "s" : ""} due${total > 1 ? "s" : ""}`;
}

/** La ligne sous le champ « livre », une fois le livre choisi (spécification des écrans,
 *  §6), en deux mots (Hugo, 26 décembre : « trop verbeux »). La sorte du livre se voit
 *  avant d'enregistrer ; ce que l'enregistrement en fera est dans `docs/`. */
export function phraseDuLivre(choix, saisi = "") {
  if (!choix) {
    return saisi.trim()
      ? `« ${saisi.trim()} » n'est pas choisi : la citation sera sans livre.`
      : "";
  }
  if (choix.genre === "base") {
    const n = choix.citations ?? 0;
    return `dans Ibid · ${n > 1 ? `${n} citations` : n ? "1 citation" : "aucune citation encore"}`;
  }
  if (choix.genre === "zotero") return "notice Zotero";
  return "nouveau livre";
}

/** Le titre du groupe Zotero dans la liste des livres. « autres » : les notices déjà
 *  dans la base sont rangées plus haut, avec « déjà dans Ibid ». */
export function titreDuGroupeZotero(n) {
  if (!n) return "Dans Zotero · aucune autre notice";
  return `Dans Zotero · ${n} ${n > 1 ? "autres notices" : "autre notice"}`;
}

/** Ce qui se lit sous le libellé d'une notice : qui, et quel genre de document s'il
 *  n'est pas un livre. L'année est déjà dans le libellé. */
export function precisionDeLaNotice(n) {
  const genres = { book: "", bookSection: "chapitre", journalArticle: "article", thesis: "thèse",
    encyclopediaArticle: "article d'encyclopédie", manuscript: "manuscrit", webpage: "page web" };
  const genre = n.type in genres ? genres[n.type] : n.type;
  // Une notice de groupe le dit : deux exemplaires du même livre, l'un à soi et l'autre
  // au séminaire, ne se distinguent pas autrement dans la liste.
  return [n.auteurs, genre, n.groupe ? `groupe « ${n.groupe} »` : ""].filter(Boolean).join(" · ");
}

/** Les groupes Zotero qui n'ont pas répondu : la liste est incomplète, elle le dit. */
export function phraseDesGroupesMuets(noms) {
  if (!noms?.length) return "";
  const liste = noms.map((n) => `« ${n} »`).join(", ");
  return noms.length > 1
    ? `les groupes ${liste} n'ont pas répondu : leurs notices manquent ici`
    : `le groupe ${liste} n'a pas répondu : ses notices manquent ici`;
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
  "septembre", "octobre", "novembre", "décembre"];

/** « 12 décembre, 18 h 02 », ou « aujourd'hui, 18 h 02 » — à l'heure du poste qui
 *  regarde. L'année ne se dit que si elle n'est pas celle-ci. */
export function quandLisible(iso, maintenant = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
  const memeJour = d.toDateString() === maintenant.toDateString();
  if (memeJour) return `aujourd'hui, ${heure}`;
  const annee = d.getFullYear() === maintenant.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MOIS[d.getMonth()]}${annee}, ${heure}`;
}

/** Ce que l'encadré de sauvegarde dit en premier. Jamais sauvegardée se dit franchement :
 *  c'est le seul état de cet écran qui doive inquiéter. */
export function phraseDeLaSauvegarde(s, maintenant = new Date()) {
  if (!s.derniere) return "Aucune sauvegarde.";
  const autres = s.nombre > 1 ? ` · ${s.nombre} sauvegardes dans ce dossier` : "";
  return `Dernière : ${quandLisible(s.derniere.le, maintenant)}${autres}`;
}

/** L'état de l'index, en une phrase : ce qui manque d'abord, ce qui est muet ensuite. */
export function phraseDeLIndex(r) {
  const parts = [];
  if (r.perimees) parts.push(`${r.perimees} citation${r.perimees > 1 ? "s" : ""} pas encore indexée${r.perimees > 1 ? "s" : ""}`);
  if (r.muettes) parts.push(`${r.muettes} citation${r.muettes > 1 ? "s" : ""} ne se retrouve${r.muettes > 1 ? "nt" : ""} par aucun mot`);
  if (!parts.length) return r.versions ? "À jour." : "Aucune citation encore.";
  return parts.join(" · ") + ".";
}

/** D'où vient la bibliothèque Zotero que la base lit. */
export function phraseDeLaBibliotheque(z) {
  if (!z.bibliotheque) return "Aucune bibliothèque reliée.";
  const d = {
    environnement: "donnée par la variable IBID_ZOTERO_BIBLIOTHEQUE",
    reglage: "donnée ici",
    editions: "celle d'où viennent les livres importés",
    synchronisation: "celle de la dernière lecture",
  }[z.provenance] ?? "";
  return `Bibliothèque ${z.bibliotheque}${d ? ` — ${d}` : ""}.`;
}

/** Ce qu'un travail porte, pour ses onglets et l'avertissement de l'export. */
export function comptesDuTravail(usages) {
  const enJeu = usages.filter((u) => !u.ecarteLe);
  return {
    enJeu: enJeu.length,
    ecartes: usages.length - enJeu.length,
    sansSource: enJeu.filter((u) => u.texte && !u.source).length,
    sansTexte: enJeu.filter((u) => !u.texte).length,
  };
}

/** L'avertissement ambre au-dessus du bouton d'export, ou rien. */
export function avertissementDeLExport(c) {
  const dits = [];
  if (c.sansSource)
    dits.push(`${c.sansSource} citation${c.sansSource > 1 ? "s n'ont" : " n'a"} pas de source : ${c.sansSource > 1 ? "elles sortiront" : "elle sortira"} sans référence`);
  if (c.sansTexte)
    dits.push(`${c.sansTexte} usage${c.sansTexte > 1 ? "s n'ont" : " n'a"} aucun texte à rendre et ne ${c.sansTexte > 1 ? "seront" : "sera"} pas dans le document`);
  return dits.length ? dits.join(" ; ") + "." : "";
}

/** Où un travail peut aller : à la racine, ou sous tout travail hors de sa propre branche
 *  — le ranger sous un de ses chapitres fermerait une boucle, et le noyau le refuserait.
 *  Chaque cible se nomme par son chemin entier : deux « Chapitre I » ne se distinguent
 *  que par là. `liste` est celle de /api/travaux, dans l'ordre de l'arbre. */
export function ciblesDuDeplacement(liste, id) {
  const moi = liste.find((t) => t.id === id);
  const prefixe = moi ? (moi.chemin ?? [moi.libelle]) : null;
  const dansLaBranche = (t) => prefixe && (t.chemin ?? [t.libelle]).length >= prefixe.length &&
    prefixe.every((x, i) => (t.chemin ?? [t.libelle])[i] === x);
  return [{ id: "", nom: "à la racine" },
    ...liste.filter((t) => !dansLaBranche(t)).map((t) => ({ id: t.id, nom: (t.chemin ?? [t.libelle]).join(" › ") }))];
}

/** Le libellé de la case qui met les chapitres dans le document de la thèse, ou rien
 *  quand le travail n'en porte pas. */
export function caseDesSousTravaux(sous) {
  if (!sous?.length) return null;
  const n = sous.reduce((t, x) => t + (x.enJeu ?? 0), 0);
  return `avec ${sous.length === 1 ? "son sous-chantier" : `ses ${sous.length} sous-chantiers`}` +
    (n ? ` (${n} citation${n > 1 ? "s" : ""} de plus)` : "") + ", à la suite";
}

/** Le nouvel ordre d'un travail quand on déplace un usage EN JEU : les écartés gardent la
 *  fin, dans leur ordre. `vers` est l'index d'arrivée parmi les usages en jeu. */
export function ordreApresDeplacement(usages, id, vers) {
  const enJeu = usages.filter((u) => !u.ecarteLe).map((u) => u.id);
  const ecartes = usages.filter((u) => u.ecarteLe).map((u) => u.id);
  const de = enJeu.indexOf(id);
  if (de < 0) return usages.map((u) => u.id);
  enJeu.splice(de, 1);
  enJeu.splice(Math.max(0, Math.min(vers, enJeu.length)), 0, id);
  return [...enJeu, ...ecartes];
}

/** Le tag et tout ce qui descend de lui dans le thésaurus : là où on ne peut pas le
 *  ranger sans faire une boucle, que le noyau refuserait. */
export function sousLeTag(tags, id) {
  const dessous = new Set([id]);
  for (let change = true; change;) {
    change = false;
    for (const x of tags) if (x.parent && dessous.has(x.parent) && !dessous.has(x.id)) { dessous.add(x.id); change = true; }
  }
  return dessous;
}

/** Le clavier dans l'arbre des tags, au sens du motif « tree » de l'ARIA. `lignes` est
 *  l'arbre tel qu'il se voit, de haut en bas : `{id, parent, enfants, ouvert}`. Rend
 *  `{focus}` pour aller ailleurs, `{basculer}` pour ouvrir ou fermer un nœud, ou `null`
 *  quand la touche ne fait rien ici. */
export function toucheDansLArbre(lignes, id, touche) {
  const i = lignes.findIndex((l) => l.id === id);
  if (i < 0) return lignes.length ? { focus: lignes[0].id } : null;
  const l = lignes[i];
  switch (touche) {
    case "ArrowDown": return i + 1 < lignes.length ? { focus: lignes[i + 1].id } : null;
    case "ArrowUp": return i > 0 ? { focus: lignes[i - 1].id } : null;
    case "Home": return { focus: lignes[0].id };
    case "End": return { focus: lignes[lignes.length - 1].id };
    case "ArrowRight":
      if (!l.enfants) return null;
      if (!l.ouvert) return { basculer: l.id };
      return lignes[i + 1]?.parent === l.id ? { focus: lignes[i + 1].id } : null;
    case "ArrowLeft":
      if (l.enfants && l.ouvert) return { basculer: l.id };
      return l.parent && lignes.some((x) => x.id === l.parent) ? { focus: l.parent } : null;
    default: return null;
  }
}

/** Ce que l'écran dit quand un tag est pris au clavier, et quand il ne peut pas tomber
 *  là où on le pose. */
export function phraseDuTagPris(label) {
  return `« ${label} » est pris : aller au nœud où le ranger, puis Ctrl+V (⌘V sur Mac) ; ` +
    "« Ranger à la racine » le pose en haut de l'arbre ; Échap le repose.";
}

/** Les usages d'un travail, partagés selon la dernière relecture de son document.
 *  « Citées » : ce que la relecture a reconnu (même notice, même lieu) et ce qu'on a
 *  confirmé soi-même. « Peut-être » : l'approchant, hors des comptes, tant qu'on ne l'a
 *  ni confirmé ni écarté. Une écartée reste écartée, citée ou non. */
export function partageDesUsages(usages, relecture) {
  const confirmees = new Set(relecture?.confirmees ?? []);
  const refusees = new Set(relecture?.refusees ?? []);
  const citees = new Set([...(relecture?.citees ?? []), ...confirmees]);
  const enJeu = usages.filter((u) => !u.ecarteLe);
  return {
    jeu: enJeu.filter((u) => !citees.has(u.id)),
    citees: enJeu.filter((u) => citees.has(u.id)),
    ecartes: usages.filter((u) => u.ecarteLe),
    peutEtre: (relecture?.peutEtre ?? []).filter((p) => !confirmees.has(p.usage) && !refusees.has(p.usage)
      && enJeu.some((u) => u.id === p.usage)),
  };
}

/** « La page 275 dans Ibid ; le document cite p. 274, 280 » — ce qui rapproche et ce qui
 *  sépare, pour qu'on tranche. */
export function phraseDuPeutEtre(p) {
  const ici = p.page ? `p. ${p.page} dans Ibid` : "sans page dans Ibid";
  const la = p.lieuxDuDocument.length
    ? `le document cite ${p.lieuxDuDocument.join(", ")}`
    : "le document cite ce livre sans page";
  return `${ici} ; ${la}`;
}

/** Ce que la relecture a trouvé, en une ligne. */
export function phraseDeLaRelecture(r) {
  const dits = [`${r.champs} référence${r.champs > 1 ? "s" : ""} Zotero dans le document`];
  if (r.illisibles) dits.push(`${r.illisibles} illisible${r.illisibles > 1 ? "s" : ""}`);
  if (r.signets) dits.push(`${r.signets} rangée${r.signets > 1 ? "s" : ""} en signets, que la relecture ne lit pas`);
  return dits.join(" · ");
}

/** Les mois abrégés selon l'usage typographique français. */
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** La marque d'une carte copiée : quand, et — si le document a été relu APRÈS la copie et
 *  ne la cite pas — qu'elle n'y est pas encore. Une relecture plus ancienne que la copie
 *  ne dit rien du document d'aujourd'hui : elle se tait. */
export function marqueDeCopie(copieeLe, relecture, citee, maintenant = new Date()) {
  if (!copieeLe) return null;
  const d = new Date(copieeLe);
  if (Number.isNaN(d.getTime())) return null;
  const memeJour = d.toDateString() === maintenant.toDateString();
  const quand = memeJour ? "aujourd'hui" : `le ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
  const relueApres = relecture?.quand && new Date(relecture.quand) >= d;
  return {
    texte: relueApres && !citee ? `copiée ${quand}, pas encore dans le document` : `copiée ${quand}`,
    absente: Boolean(relueApres && !citee),
  };
}

/** L'adresse de la saisie pour un ouvrage que le document cite et qu'Ibid n'a pas encore.
 *
 *  Le travail est nommé, comme pour « + Ajouter ici ». Le livre l'est aussi :
 *  par sa notice Zotero quand le document en portait l'URI — la saisie la prend alors pour
 *  choisie —, sinon par son seul titre, que la saisie pose dans le champ pour qu'on
 *  choisisse soi-même. Un titre ne suffit pas à désigner une notice. */
export function adresseDeSaisie(travail, absente) {
  const q = new URLSearchParams({ travail });
  if (absente?.titre) q.set("livre", absente.titre);
  const u = absente?.uri;
  if (u?.cle && u.bibliotheque) {
    q.set("zotero", u.cle);
    q.set("zotero-bibliotheque", u.bibliotheque);
    q.set("zotero-type", u.type === "groups" ? "groups" : "users");
  }
  return `/saisir.html?${q}`;
}

/** Ce que l'adresse de la saisie dit du livre : une notice Zotero choisie, un titre à
 *  chercher, ou rien. Le pendant d'`adresseDeSaisie`, lu par la saisie. */
export function livreDeLAdresse(recherche) {
  const q = new URLSearchParams(recherche);
  const titre = q.get("livre")?.trim() ?? "";
  const cle = q.get("zotero")?.trim();
  const bibliotheque = q.get("zotero-bibliotheque")?.trim();
  if (cle && bibliotheque)
    return { genre: "zotero", cle, bibliotheque,
             type: q.get("zotero-type") === "groups" ? "groups" : "users",
             libelle: titre || cle };
  return titre ? { genre: "titre", libelle: titre } : null;
}

// ─── apprendre : créer des cartes ─────────────────────────────────────────────

/** Ce qu'un exercice demandera, dit pour qui n'a jamais vu une carte. */
export function phraseDeLExercice(e) {
  switch (e.mode) {
    case "cloze": return "retrouver les mots masqués";
    case "quote_to_source": return "lire la citation, dire d'où elle vient";
    case "source_to_quote": return "voir la source, retrouver la citation";
    case "claim_to_quote": return `partir de « ${e.usage.claim} »${e.usage.travail ? `, dans ${e.usage.travail}` : ""}`;
    case "version_confrontation": return `passer de ce texte à l'autre version (${nomDeLangue(e.enFace.langue)})`;
    default: return "";
  }
}

/** Ce qui est coché d'avance : un seul exercice, le plus simple, et rien dès qu'une carte
 *  existe — la citation s'apprend déjà, en ajouter est un choix.
 *  Le texte à trous ne se coche pas d'avance quand un autre est possible — son masque se
 *  confirme. */
export function exercicePropose(exercices) {
  const neufs = exercices.some((e) => e.cartes.length) ? [] : exercices;
  return (neufs.find((e) => e.mode === "quote_to_source") ?? neufs.find((e) => e.mode === "claim_to_quote")
    ?? neufs.find((e) => e.mode === "cloze"))?.cle ?? null;
}

const cartesDites = (n) => `${n} carte${n > 1 ? "s" : ""}`;

export const boutonApprendre = (n) => (n ? `Créer ${cartesDites(n)}` : "Créer les cartes");

/** Le reçu : ce qui a été créé, ce qui existait. */
export function phraseDesCartesCreees(r) {
  const dits = [];
  if (r.creees) dits.push(`${cartesDites(r.creees)} créée${r.creees > 1 ? "s" : ""}, à réviser dès maintenant`);
  if (r.refaites) dits.push("texte à trous refait");
  if (r.deja) dits.push(`${cartesDites(r.deja)} existai${r.deja > 1 ? "ent" : "t"} déjà`);
  const t = dits.join(" ; ");
  return t ? `${t[0].toUpperCase()}${t.slice(1)}.` : "";
}

/** L'annonce d'un lot de cartes, puis son reçu. */
export function phraseDuLotDeCartes(r) {
  const dits = [];
  if (r.aPoser) dits.push(`${cartesDites(r.aPoser)} ${r.ecrit ? "créée" : "à créer"}${r.ecrit && r.aPoser > 1 ? "s" : ""}`);
  else dits.push("aucune carte à créer");
  if (r.deja) dits.push(`${r.deja} existai${r.deja > 1 ? "ent" : "t"} déjà`);
  if (r.horsSujet) dits.push(`${r.horsSujet} citation${r.horsSujet > 1 ? "s" : ""} sans rien à demander`);
  const t = dits.join(" ; ");
  return `${t[0].toUpperCase()}${t.slice(1)}.`;
}

// ─── les mises à jour de l'appli ─────────────────────────────────────────────

/** Ce que le bandeau dit d'une mise à jour, et ses boutons : [geste, libellé]. Le premier
 *  est celui qui avance. */
export function bandeauDeMiseAJour({ etape, numero, taille, part, message }) {
  const plusTard = ["plus-tard", "Plus tard"], nouveautes = ["nouveautes", "Voir les nouveautés"];
  switch (etape) {
    case "proposee": return {
      phrase: `Ibid ${numero} est disponible (${Math.round((taille ?? 0) / 1e6)} Mo).`,
      gestes: [["telecharger", "Mettre à jour"], nouveautes, plusTard] };
    case "sans-installeur": return {
      phrase: `Ibid ${numero} est disponible, mais sans installeur pour cet ordinateur.`,
      gestes: [nouveautes, plusTard] };
    case "telechargement": return {
      phrase: `Téléchargement d'Ibid ${numero}… ${Math.floor((part ?? 0) * 100)} %`, gestes: [] };
    case "prete": return {
      phrase: `Ibid ${numero} est prête. Enregistrez la citation en cours : Ibid va se fermer et se rouvrir.`,
      gestes: [["installer", "Installer et rouvrir"], plusTard] };
    case "installation": return { phrase: `Installation d'Ibid ${numero}… Ibid va se rouvrir.`, gestes: [] };
    case "a-la-main": return {
      phrase: message ?? "", gestes: [["ouvrir", "Ouvrir l'installeur"], plusTard] };
    case "echec": return {
      phrase: `La mise à jour n'a pas pu être téléchargée. ${message ?? ""}`.trim(),
      gestes: [["telecharger", "Réessayer"], ["nouveautes", "Ouvrir la page de téléchargement"], plusTard] };
    default: return null;
  }
}
