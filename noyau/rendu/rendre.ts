// REN-1 — sortir une citation, en ligne de commande.
//
// Le geste unitaire du produit : insérer une citation dans le chapitre qu'on écrit.
// Le `## Contexte` de REN-1 le dit — il ne passe pas par un fichier, il passe par le
// presse-papier, et c'est l'essentiel de l'usage réel.
//
// Une FAÇADE, et rien d'autre : elle lit des arguments, appelle `sortie.ts`, et
// imprime. Elle a longtemps porté tout le montage, et l'en-tête qu'elle portait encore
// annonçait qu'aucun profil typographique n'était appliqué — ce qui avait cessé d'être
// vrai le jour où les profils sont arrivés. Un commentaire faux se lit comme un vrai,
// et il vieillit là où personne ne le relit.

import { plainteRequeteMuette } from "../typo/regles.ts";
import { migrer } from "../modele/migrer.ts";
import { baseOuSortir, baseDemandee, drapeau } from "../modele/entree.ts";
import { retrouver } from "../modele/saisie.ts";
import { parCollection } from "../modele/travail.ts";
// Importée, pas recopiée : la mention que CPAL impose doit avoir un seul original.
import { ATTRIBUTION } from "./moteur.ts";

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const { refuserLesInconnues, OPTIONS_DE_LA_PORTE, lecteur, motsLibres } = await import("../modele/entree.ts");
  refuserLesInconnues(args,
    [...OPTIONS_DE_LA_PORTE, "bibliographie", "brut", "collection", "docx", "dossier",
     "html", "index", "latex", "niveaux", "profil", "style", "suite"],
    "sa VALEUR serait devenue un mot de la requête : « rien » aurait voulu dire\n" +
    "« rien pour une question que vous n'avez pas posée ».");
  const arg = lecteur(args);
  let base: string | undefined;
  let nomStyle: string | null = null;
  // Le dossier de données de Zotero se déplace dans ses préférences : `styles` le
  // prévoit déjà, et l'oublier ici obligerait à choisir entre les deux commandes.
  let dossierZotero: string | null = null;
  // Le défaut est le français, et il s'assume : le style de citation de la première
  // installation réelle se déclare `fr-FR`, et un outil pour les humanités françaises
  // qui sortirait « il dit: » par défaut demanderait un réglage pour être correct.
  // `--profil aucun` rend le comportement d'avant, et l'aide le dit.
  let nomProfil = "francais";
  let docxVers: string | null = null;
  let latexVers: string | null = null;
  // Le document d'un TRAVAIL, par opposition au résultat d'une recherche : ses usages,
  // dans l'ordre, un passage autant de fois qu'il est cité.
  let travail: string | null = null;
  let niveauxDonnes: string | null = null;
  // LES HUIT OPTIONS À VALEUR, nommées une fois : `motsLibres` les saute, et le lecteur
  // les lit. La boucle d'avant faisait les deux à la main et ne voyait pas la forme
  // collée — `rendre --style=chicago` rendait SANS le style, en silence, ce qui donne un
  // texte nu qu'on colle dans un mémoire en croyant qu'il porte sa référence.
  const A_VALEUR = ["base", "style", "dossier", "profil", "docx", "latex", "collection", "niveaux"];
  base = arg("base") ?? base;
  nomStyle = arg("style") ?? null;
  dossierZotero = arg("dossier") ?? null;
  nomProfil = arg("profil") ?? nomProfil;
  docxVers = arg("docx") ?? null;
  latexVers = arg("latex") ?? null;
  travail = arg("collection") ?? null;
  niveauxDonnes = arg("niveaux") ?? null;
  const requete = motsLibres(args, A_VALEUR).join(" ");

  if (!requete && !travail) {
    console.error(
      "usage : rendre MOTS [--style NOM] [--suite] [--html] [--brut] [--base FICHIER]\n" +
      "        rendre --collection LIBELLE [les mêmes options]\n\n" +
      "  Sort la citation prête à coller. Sous Windows, la mettre au presse-papier :\n" +
      "    npm run rendre -- mimesis | clip\n\n" +
      "  --collection LIBELLE|ID  le document d'un TRAVAIL au lieu d'une recherche : ses\n" +
      "                  usages, dans leur ordre, un passage autant de fois qu'il y est\n" +
      "                  cité. C'est ce que `--index` demande pour montrer plusieurs\n" +
      "                  occurrences d'un même passage — une recherche ne rend un\n" +
      "                  passage qu'une fois par version.\n" +
      "                  Les lister : npm run ranger -- --liste\n" +
      "  --style NOM     un style CSL, par le CHEMIN d'un fichier .csl — qui se lit\n" +
      "                  sans Zotero —, ou par le titre ou le nom d'un style installé\n" +
      "                  dans Zotero. Sans lui, la référence sort dans une forme\n" +
      "                  minimale, qui n'est celle d'aucune discipline.\n" +
      "                  Les lister : npm run styles -- --liste\n" +
      "  --dossier CHEMIN  le dossier de données de Zotero, s'il a été déplacé\n" +
      "  --index         ajoute en annexe l'index des passages cités, dans l'ordre du\n" +
      "                  TEXTE — le nôtre, par les clés de tri —, où chaque page est un\n" +
      "                  renvoi que le traitement de texte calcule. À actualiser par F9,\n" +
      "                  tout sélectionner d'abord. Les pages viennent de lui, l'ordre\n" +
      "                  vient de nous : son propre index trie alphabétiquement sur ce\n" +
      "                  qui s'affiche, et met « Rép. 10a » avant « Rép. 9a ».\n" +
      "  --niveaux LISTE les paliers de l'index, dans l'ordre — auteur, oeuvre,\n" +
      "                  concept, thesaurus. Défaut : « oeuvre ». Le feuillet reste le\n" +
      "                  passage, nommé par son locus.\n" +
      "                    --niveaux auteur,oeuvre,concept    l'index classique\n" +
      "                    --niveaux thesaurus,auteur,oeuvre  l'index des motifs, où le\n" +
      "                               thésaurus déplie ses étages en autant de paliers\n" +
      "  --bibliographie la liste des ouvrages cités, dans l'ordre que le style impose,\n" +
      "                  à la suite des citations. Demande un style, et un style qui en\n" +
      "                  prévoie une.\n" +
      "  --suite         les citations sont les notes d'UN document, dans l'ordre :\n" +
      "                  la seconde note du même ouvrage sort « Ibid. », comme le\n" +
      "                  veut ton style à notes. Sans ce mot, chaque citation est\n" +
      "                  rendue seule — un « Ibid. » dans un presse-papier désignerait\n" +
      "                  ce qui a été collé avant, que personne ne connaît ici.\n" +
      "  --html          la forme que Word et LibreOffice consomment en gardant la\n" +
      "                  mise en forme\n" +
      "  --brut          le texte seul, sans guillemets ni référence, et sans profil\n" +
      "  --docx FICHIER  écrit un document Word au lieu d'afficher. La référence y\n" +
      "                  descend en NOTE DE BAS DE PAGE — ce que le presse-papier ne\n" +
      "                  sait pas porter, et que ton style à notes demande.\n" +
      "  --latex FICHIER le même document, en LaTeX, à compiler avec LuaLaTeX — deux\n" +
      "                  passes s'il porte un index. La note y est le texte que le\n" +
      "                  style a produit : LaTeX n'a pas de champ Zotero à garder.\n" +
      "  --profil NOM    règles typographiques appliquées au RENDU : espaces avant les\n" +
      "                  signes doubles, seuil de bloc, isolants bidi. Défaut :\n" +
      "                  « francais ». « aucun » ne touche à rien. Un profil reçu\n" +
      "                  d'ailleurs se désigne par le chemin de son fichier.\n" +
      "                  Il vaut AUSSI pour la référence produite par le style : sans\n" +
      "                  quoi la fine insécable du moteur CSL contredirait la règle\n" +
      "                  demandée, dans la même ligne. La langue qui décide est alors\n" +
      "                  celle du style, pas celle de la citation.\n\n" +
      "  Aucune règle typographique n'est appliquée au TEXTE : le profil est un\n" +
      "  arbitrage ouvert de REN-1, et le texte source ne se modifie jamais.\n\n" +
      `  ${ATTRIBUTION}`);
    process.exit(2);
  }

  const db = baseOuSortir(baseDemandee(base));
  migrer(db);
  // Une liste incomplète donnée pour entière est ce que l'invariant 7 interdit.
  const alerte = (await import("../modele/indexer.ts")).avertirIndex(db);
  if (alerte) console.error(`${alerte}\n`);
  let trouvees;
  if (travail) {
    const { designerCollection, Introuvable } = await import("../modele/collections.ts");
    let quelle;
    try {
      // La MÊME désignation que les trois autres portes : libellé, identifiant ou
      // fragment. L'idiome qui vivait ici était recopié à l'identique dans
      // `passages-cites`, et ni `chercher` ni `reviser` ne l'avaient.
      quelle = designerCollection(db, travail);
    } catch (e) {
      if (!(e instanceof Introuvable)) throw e;
      console.error((e as Error).message);
      db.close();
      process.exit(1);
    }
    const citees = parCollection(db, quelle!.id);
    // Un usage sans texte à rendre se DIT : un document plus court que le travail qu'il
    // prétend porter, sans un mot, est le silence que ce dépôt poursuit partout.
    if (citees.sansTexte.length)
      console.error(
        `${citees.sansTexte.length} usage(s) de « ${quelle!.label} » n'ont aucun texte ` +
        "à rendre, et ne sont pas dans ce document :\n  " +
        `${citees.sansTexte.join("\n  ")}\n`);
    trouvees = citees.trouvees;
    if (trouvees.length === 0) {
      console.error(`« ${quelle!.label} » ne cite rien qui se rende.`);
      process.exit(1);
    }
    // Les mots restent utilisables AVEC une collection : ils filtrent son contenu.
    if (requete) {
      const dedans = new Set(retrouver(db, requete).map((t) => t.version));
      trouvees = trouvees.filter((t) => dedans.has(t.version));
      if (trouvees.length === 0) {
        console.error(plainteRequeteMuette(requete)
          ?? `Rien pour « ${requete} » dans « ${quelle!.label} ».`);
        process.exit(1);
      }
    }
  } else {
    trouvees = retrouver(db, requete);
    if (trouvees.length === 0) {
      console.error(plainteRequeteMuette(requete)
        ?? `Rien pour « ${requete} » dans ${base}.`);
      process.exit(1);
    }
  }
  const enBrut = drapeau(args, "brut");
  // « Ibid. » demande un document ; sans style, il n'y a pas de référence à répéter.
  const enSuite = drapeau(args, "suite");
  // La bibliographie ne s'ajoute pas d'elle-même : coller UNE citation dans un chapitre
  // ne demande pas la liste des ouvrages cités, et l'exporter sans l'avoir demandée
  // ferait un document que personne n'a voulu.
  const avecBiblio = drapeau(args, "bibliographie");
  // L'index des passages cités, en annexe : notre ordre, et des renvois `PAGEREF` que le
  // traitement de texte résout en pages. Demandé, jamais d'office — une annexe dans un
  // document qu'on colle ailleurs est du bruit.
  //
  // Il indexe CE QUE LE DOCUMENT PORTE. Sur une recherche, un passage n'y paraît
  // qu'une fois par version ; c'est `--collection` qui donne les occurrences multiples,
  // le cas pour lequel un index locorum existe, parce qu'un travail cite un passage
  // autant de fois qu'il veut.
  const avecIndex = drapeau(args, "index");
  let niveaux;
  {
    const { niveauxDemandes, NiveauInconnu } = await import("./passages-cites.ts");
    try { niveaux = niveauxDemandes(niveauxDonnes ?? undefined); }
    catch (e) {
      if (!(e instanceof NiveauInconnu)) throw e;
      console.error((e as Error).message);
      db.close();
      process.exit(1);
    }
  }
  // Demander des paliers sans demander d'index ne ferait rien, en silence.
  if (niveauxDonnes && !avecIndex) {
    console.error("--niveaux ne vaut que pour l'index : ajoute --index, sinon il ne se " +
                  "passe rien.");
    db.close();
    process.exit(2);
  }
  const enXml = drapeau(args, "html");

  const { profil, ProfilIllisible } = await import("./profils.ts");
  let regles;
  try {
    regles = profil(nomProfil);
  } catch (e) {
    if (!(e instanceof ProfilIllisible)) throw e;
    console.error((e as Error).message);
    db.close();
    process.exit(1);
  }

  // Le style ne se charge qu'une fois, et seulement s'il est demandé : sans lui, rien
  // de tout l'étage CSL n'est touché — ni le moteur, ni les localisations.
  let styleXml: string | null = null;
  if (nomStyle && !enBrut) {
    const { installation, lireStyle, styleDuFichier, StyleIntrouvable } =
      await import("./styles.ts");
    try {
      // LE FICHIER D'ABORD, et Zotero seulement après. Un `.csl` qu'on a sous la main se
      // rend sans installation : l'invariant 4 donne à Zotero les métadonnées, pas les
      // styles, qui sont des fichiers publics. `profils.ts` suit déjà cette convention.
      styleXml = styleDuFichier(nomStyle);
      if (styleXml === null) {
        const chez = dossierZotero
          ? (await import("./styles.ts")).recenser(dossierZotero)
          : installation();
        if (!chez) {
          console.error(
            "aucun dossier de données Zotero trouvé, et « " + nomStyle + " » n'est pas " +
            "un chemin de fichier.\n" +
            "  Recenser l'installation : npm run styles\n" +
            "  Ou donner le chemin d'un fichier .csl, qui se lit sans Zotero.");
          db.close();
          process.exit(1);
        }
        styleXml = lireStyle(nomStyle, chez);
      }
    } catch (e) {
      if (!(e instanceof StyleIntrouvable)) throw e;
      console.error((e as Error).message);
      db.close();
      process.exit(1);
    }
  }

  // `--suite` sans style ne faisait RIEN, et ne le disait pas. Le mot ne porte que sur
  // la référence : sans style il n'y a pas de référence à reprendre, donc pas d'« Ibid. »
  // possible. Demander une suite et recevoir des citations indépendantes, sans un mot,
  // c'est le silence qu'on passe son temps à chasser ailleurs.
  if (avecBiblio && !styleXml)
    console.error(
      "« --bibliographie » demande un style : la liste des ouvrages cités se met en\n" +
      "forme comme les références, et sans style il n'y a pas de forme.\n" +
      "  Ajouter : --style NOM   (les lister : npm run styles -- --liste)\n");

  if (enSuite && !styleXml)
    console.error(
      "« --suite » demande un style : « Ibid. » reprend une RÉFÉRENCE, et sans style il\n" +
      "n'y en a pas à reprendre. Les citations sortent indépendantes.\n" +
      (enBrut ? "  « --brut » ne rend que le texte : les deux mots s'excluent.\n"
              : "  Ajouter : --style NOM   (les lister : npm run styles -- --liste)\n"));

  // Le montage vit dans `sortie.ts` : cette commande n'est plus qu'une façade. Une
  // coque appellera le même montage, donc rendra exactement la même chose — ce que
  // deux assemblages parallèles n'auraient jamais garanti bien longtemps.
  const { monter } = await import("./sortie.ts");
  const { StyleIllisible } = styleXml
    ? await import("./reference.ts")
    : { StyleIllisible: null };

  let sortie;
  try {
    sortie = await monter(db, trouvees,
      // Les champs ne servent qu'à un document : le presse-papier ne sait pas les
      // porter, et le RTF qu'ils demandent coûte un rendu de plus.
      { profil: regles, styleXml, suite: enSuite, champs: Boolean(docxVers),
        bibliographie: avecBiblio, index: avecIndex, niveaux: niveaux! });
  } catch (e) {
    if (StyleIllisible && !(e instanceof StyleIllisible)) throw e;
    console.error((e as Error).message);
    db.close();
    process.exit(1);
  }

  // Les avis sont rendus par le montage, et imprimés ici : une référence appauvrie ne
  // se distingue pas d'une complète à la lecture.
  for (const a of sortie!.avis) console.error(a.message);

  if (enBrut) {
    console.log(trouvees.map((t) => t.texte).join("\n\n"));
  } else if (docxVers || latexVers) {
    const { ecrireFichier, CibleEstUneBase } = await import("../modele/fichier.ts");
    const pages = sortie!.rendus.map((r) => r.paragraphe);
    // La bibliographie à la suite, après un paragraphe vide. Pas de titre : Zotero n'en
    // met pas non plus, et « Bibliographie » ou « Œuvres citées » est une décision qui
    // appartient à qui écrit, pas à l'outil qui exporte.
    // L'index vient APRÈS la bibliographie : c'est l'ordre d'une annexe.
    const biblio = sortie!.bibliographie;
    if (biblio?.entrees.length) {
      pages.push({ html: "", langue: biblio.langue });
      for (const e of biblio.entreesHtml) pages.push({ html: e, langue: biblio.langue });
    }
    // L'index APRÈS la bibliographie : c'est l'ordre d'une annexe. Et construit par
    // NOUS, parce que l'épreuve dans Word l'a montré — son propre index trie
    // alphabétiquement sur ce qui s'affiche, ce qui met « Rép. 10a » avant « Rép. 9a ».
    if (avecIndex && sortie!.cites?.length) {
      const { indexDuDocument } = await import("./passages-cites.ts");
      pages.push(...indexDuDocument(sortie!.cites));
    }

    try {
      // `--docx ibid.db` écrasait la base, et l'écriture directe remplaçait le
      // document précédent avant d'avoir produit le nouveau. Le second cas est le pire
      // des deux : ce qui écrase une sauvegarde est une sauvegarde, mais ce qui écrase
      // un chapitre de thèse est une liste de citations, et l'original n'est nulle part.
      // Les DEUX formats disent les mêmes paragraphes : le montage est fait une fois, et
      // chacun le dit dans sa langue.
      if (docxVers) ecrireFichier(docxVers, (await import("./docx.ts")).docx(pages), base);
      if (latexVers) ecrireFichier(latexVers, (await import("./latex.ts")).latex(pages), base);
    } catch (e) {
      if (!(e instanceof CibleEstUneBase)) throw e;
      console.error(`${(e as Error).message}\nChoisir un autre fichier : ` +
                    (latexVers && !docxVers ? "--latex citations.tex" : "--docx citations.docx"));
      db.close();
      process.exit(1);
    }
    // Ce que la commande annonce doit être ce que le document contient : c'est le STYLE
    // qui décide où la référence se pose, et l'annonce le disait en note quoi qu'il
    // arrive — y compris pour un style auteur-date qui n'en met aucune.
    // Les CITATIONS, et non les paragraphes : la bibliographie en ajoute, et le compte
    // annonçait « 4 citations » pour deux. C'est la deuxième fois que cette ligne ment
    // sur le document qu'elle décrit ; elle le décrit maintenant en entier.
    const citations = sortie!.rendus.map((r) => r.paragraphe);
    const enNote = citations.filter((p) => p.note && p.placement !== "texte").length;
    const dansLeTexte = citations.filter((p) => p.note && p.placement === "texte").length;
    const ou = enNote ? `${enNote} en note de bas de page`
             : dansLeTexte ? `${dansLeTexte} avec leur référence dans le texte`
             : "sans référence";
    const nbBiblio = biblio?.entrees.length ?? 0;
    const suite = nbBiblio ? `, et ${nbBiblio} ouvrage(s) en bibliographie` : "";
    const fichiers = [docxVers, latexVers].filter(Boolean).join("\n");
    console.log(`${fichiers}\n  ${citations.length} citation(s), ${ou}${suite}`);
  } else {
    // Plusieurs résultats : on les sort tous plutôt que d'en choisir un à la place de
    // qui écrit. Affiner la requête est son geste, pas le nôtre.
    console.log(sortie!.rendus.map((r) => (enXml ? r.html : r.plat)).join("\n\n"));
    const b = sortie!.bibliographie;
    if (b) {
      if (!b.prevue)
        console.error("\nCe style ne prévoit pas de bibliographie : il n'y en a pas à faire.");
      else if (b.entrees.length === 0)
        console.error(
          "\nAucun ouvrage à mettre en bibliographie : aucune des citations trouvées\n" +
          "n'a sa notice en cache. Le style, lui, en prévoit bien une.");
      else console.log(`\n${(enXml ? b.entreesHtml : b.entrees).join("\n\n")}`);
    }
  }

  db.close();
}
