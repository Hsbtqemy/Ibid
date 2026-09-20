import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dossierTemporaire } from "../temporaire.ts";
import { profil, valider, livres, ProfilIllisible } from "../../noyau/rendu/profils.ts";
import {
  espacer, espacerHtml, isoler, enBloc, estDroiteAGauche,
} from "../../noyau/rendu/typographie.ts";

const FR = profil("francais");
const INS = profil("francais-insecables");
const RIEN = profil("aucun");

describe("l'espace avant les signes doubles", () => {
  test("la règle de l'Imprimerie nationale distingue la fine du deux-points", () => {
    // Fine insécable devant `; ! ?`, insécable ordinaire devant `:`.
    assert.equal(espacer("il dit: bonjour", FR, "fr"), "il dit\u00A0: bonjour");
    assert.equal(espacer("Vraiment?", FR, "fr"), "Vraiment\u202F?");
    assert.equal(espacer("ainsi; et donc", FR, "fr"), "ainsi\u202F; et donc");
    assert.equal(espacer("Enfin!", FR, "fr"), "Enfin\u202F!");
  });

  test("le tout-insécable ne se distingue que sur trois signes", () => {
    assert.equal(espacer("Vraiment?", INS, "fr"), "Vraiment\u00A0?");
    // Le deux-points prend l'insécable ordinaire dans les DEUX réglages : c'est ce que
    // prescrit l'Imprimerie nationale, donc le seul signe qui met tout le monde
    // d'accord.
    assert.equal(espacer("il dit: bonjour", INS, "fr"), espacer("il dit: bonjour", FR, "fr"));
  });

  test("une espace déjà là est remplacée, pas doublée", () => {
    assert.equal(espacer("il dit : bonjour", FR, "fr"), "il dit\u00A0: bonjour");
    assert.equal(espacer("il dit\u202F: bonjour", FR, "fr"), "il dit\u00A0: bonjour");
    // Rejouer la règle ne change plus rien : elle est idempotente.
    const une = espacer("il dit: bonjour", FR, "fr");
    assert.equal(espacer(une, FR, "fr"), une);
  });

  test("ce que la garde protège, et c'est là qu'est tout le risque", () => {
    // Sans la garde, la règle censée embellir abîmait toute adresse citée.
    assert.equal(espacer("voir http://exemple.org/a", FR, "fr"), "voir http://exemple.org/a");
    assert.equal(espacer("à 14:30", FR, "fr"), "à 14:30");
    assert.equal(espacer("le ratio 3:1", FR, "fr"), "le ratio 3:1");
    // Un deux-points collé à sa suite n'est pas une ponctuation de phrase.
    assert.equal(espacer("urn:x:y", FR, "fr"), "urn:x:y");
  });

  test("le profil qui ne touche à rien ne touche à rien", () => {
    const source = "il dit: bonjour ! Et partit?";
    assert.equal(espacer(source, RIEN, "fr"), source);
  });
});

describe("la langue décide avant la règle", () => {
  test("l'espace avant les signes doubles est un usage FRANÇAIS", () => {
    // Le défaut était vivant : la règle s'appliquait à toutes les langues. Pour une
    // base de citations en humanités, le multilingue est le cas normal — c'était
    // l'anglais, l'allemand et l'espagnol qui étaient abîmés, pas un cas limite.
    assert.equal(espacer("he said: hello", FR, "en"), "he said: hello");
    assert.equal(espacer("er sagte: hallo", FR, "de"), "er sagte: hallo");
    assert.equal(espacer("¿Verdad?", FR, "es"), "¿Verdad?");
    assert.equal(espacer("Really?", FR, "en"), "Really?");
    // Et le français reste servi.
    assert.equal(espacer("il dit: bonjour", FR, "fr"), "il dit\u00A0: bonjour");
  });

  test("l'étiquette se compare sur sa base, et la casse n'a pas à être devinée", () => {
    assert.equal(espacer("il dit: bonjour", FR, "fr-CA"), "il dit\u00A0: bonjour");
    assert.equal(espacer("il dit: bonjour", FR, "FR"), "il dit\u00A0: bonjour");
  });

  test("ne pas savoir n'autorise pas à réécrire", () => {
    // `und` est ce que l'import pose quand la notice ne déclare aucune langue. Une
    // citation dont on ignore la langue traverse intacte.
    assert.equal(espacer("il dit: bonjour", FR, "und"), "il dit: bonjour");
    assert.equal(espacer("il dit: bonjour", FR, ""), "il dit: bonjour");
  });

  test("un profil qui espace sans dire pour qui est refusé", () => {
    // C'est la façon dont le défaut se serait reproduit : sans langue déclarée, la
    // règle s'applique à tout ou à rien selon le défaut qu'on aurait choisi, et les
    // deux sont muets.
    assert.throws(() => valider({ espaces: "insecable" }, "x"), (e: unknown) => {
      assert.ok(e instanceof ProfilIllisible);
      assert.match((e as Error).message, /espacesPour/);
      assert.match((e as Error).message, /anglais et au grec/);
      return true;
    });
    assert.throws(() => valider({ espaces: "insecable", espacesPour: [] }, "x"), ProfilIllisible);
    assert.throws(() => valider({ espaces: "insecable", espacesPour: "fr" }, "x"), ProfilIllisible);
    // Sans règle d'espacement, la question ne se pose pas.
    assert.equal(valider({ espaces: "aucune" }, "x").espacesPour.length, 0);
  });

  test("une langue qui n'est pas une étiquette est refusée", () => {
    // Le même silence que ci-dessus, par l'autre bout : « français » était ACCEPTÉ, et
    // ne correspondait à aucune citation. Le fichier déclarait la règle de l'Imprimerie
    // nationale, le rendu sortait sans une seule espace fine, et rien ne le disait.
    assert.throws(
      () => valider({ espaces: "imprimerie-nationale", espacesPour: ["français"] }, "x"),
      (e: unknown) => {
        assert.ok(e instanceof ProfilIllisible);
        assert.match((e as Error).message, /étiquette de langue/);
        return true;
      });

    // Ce qu'on vérifie est la FORME, pas l'appartenance à une liste de langues connues :
    // un profil a le droit de nommer une langue absente de votre corpus.
    assert.deepEqual(valider({ espaces: "insecable", espacesPour: ["zz"] }, "x").espacesPour,
                     ["zz"]);
    for (const l of ["fr", "en", "grc", "fr-FR", "he-IL", "zh-Hant-TW"])
      assert.deepEqual(valider({ espaces: "insecable", espacesPour: [l] }, "x").espacesPour, [l]);
  });

  test("un réglage mal orthographié est refusé, et non ignoré", () => {
    // Le module refusait les VALEURS fausses et acceptait les NOMS faux, alors que
    // l'effet est le même. `espces` laissait le défaut « aucune » s'appliquer : le
    // rendu sortait sans espaces fines pendant que le fichier déclarait la règle.
    assert.throws(
      () => valider({ espces: "imprimerie-nationale", espacesPour: ["fr"] }, "x"),
      (e: unknown) => {
        assert.ok(e instanceof ProfilIllisible);
        assert.match((e as Error).message, /« espces »/);
        // Le message nomme ce qui EXISTE : un refus qui laisse chercher la bonne
        // orthographe se paie en allers-retours.
        assert.match((e as Error).message, /espaces/);
        return true;
      });
    // Et celui-là faisait disparaître le bloc sans qu'aucune ligne ne bouge ailleurs.
    assert.throws(() => valider({ espaces: "aucune", seuilbloc: 320 }, "x"), ProfilIllisible);
    // Les clés connues passent toutes, y compris les facultatives.
    assert.ok(valider({ nom: "x", note: "pourquoi", espaces: "aucune", espacesPour: [],
                        appelDeNote: "apres-ponctuation", seuilBloc: 0, isolantsBidi: false },
                      "x"));
  });

  test("les profils livrés se valident tous, et disent ce qu'ils font", () => {
    // Un profil livré qui ne passerait pas sa propre validation est le défaut le plus
    // gênant qu'on puisse poser : il ne se verrait qu'à l'usage de quelqu'un d'autre.
    for (const nom of livres()) {
      const p = profil(nom);
      assert.equal(p.nom.length > 0, true, nom);
      // La note existe parce que le JSON n'a pas de commentaires : c'est là que se dit
      // POURQUOI un profil est réglé ainsi.
      assert.ok(p.note, `${nom} n'explique pas pourquoi il est réglé ainsi`);
    }
  });
});

describe("les isolants directionnels", () => {
  test("une version droite-à-gauche est encadrée", () => {
    // Collée dans un paragraphe français, une citation hébraïque voit sa ponctuation
    // finale sauter de l'autre côté. Trois caractères invisibles règlent ça.
    assert.equal(isoler("שלום", "he", FR), "\u2068שלום\u2069");
    assert.equal(isoler("سلام", "ar-EG", FR), "\u2068سلام\u2069");
  });

  test("le français ne l'est pas, et le profil peut refuser", () => {
    assert.equal(isoler("bonjour", "fr", FR), "bonjour");
    assert.equal(isoler("שלום", "he", RIEN), "שלום");
  });

  test("c'est la langue qui décide, pas les caractères", () => {
    // Une citation hébraïque peut commencer par un chiffre ou une référence latine.
    assert.ok(estDroiteAGauche("he"));
    assert.ok(estDroiteAGauche("HE-IL"));
    assert.ok(estDroiteAGauche("arc"), "araméen");
    assert.ok(!estDroiteAGauche("fr"));
    assert.ok(!estDroiteAGauche("grc"));
    assert.ok(!estDroiteAGauche(""));
  });

  test("l'hébreu du projet est `hbo`, et c'est celui qui manquait", () => {
    // `hbo` — l'hébreu biblique. C'est ce que l'aide de `citer` donne en exemple, ce que
    // l'aide de `chercher` répète, et ce que porte le psaume du jeu d'essai. Il ne
    // figurait pas dans la liste : le psaume s'affichait de gauche à droite sur les trois
    // écrans et se collait sans isolant. Aucun essai ne le voyait, parce que tous
    // disaient `he`, que personne n'écrit ici.
    assert.ok(estDroiteAGauche("hbo"), "hébreu biblique");
    assert.equal(isoler("חָנֵּנִי אֱלֹהִים", "hbo", FR), "\u2068חָנֵּנִי אֱלֹהִים\u2069");
  });

  test("les deux codes d'une même langue ne se contredisent pas", () => {
    // Le trou n'était pas `hbo` en particulier : c'était une liste écrite dans un seul
    // système de codes pendant que le domaine écrit dans les deux. ISO 639-1 d'un côté,
    // 639-3 de l'autre, et `base()` rend ce qui a été tapé sans rien convertir. Un
    // désaccord entre les deux codes d'une langue est donc un texte à l'envers qui ne se
    // signale pas — d'où cet essai plutôt qu'une ligne de plus dans le précédent.
    for (const [court, longs] of [
      ["he", ["heb", "iw"]], ["ar", ["ara", "arb"]], ["fa", ["fas", "per", "pes"]],
      ["yi", ["yid", "ydd"]], ["ur", ["urd"]], ["ps", ["pus"]], ["sd", ["snd"]],
      ["ug", ["uig"]], ["dv", ["div"]], ["ks", ["kas"]],
    ] as const)
      for (const long of longs)
        assert.equal(estDroiteAGauche(long), estDroiteAGauche(court),
                     `${long} et ${court} désignent la même langue`);
  });
});

describe("le seuil de bloc", () => {
  test("il se compte en caractères, parce que « lignes » n'existe pas ici", () => {
    assert.equal(enBloc("x".repeat(321), FR), true);
    assert.equal(enBloc("x".repeat(320), FR), false);
  });

  test("un seuil nul le désactive", () => {
    assert.equal(enBloc("x".repeat(5000), RIEN), false);
  });
});

describe("les profils, qui sont des fichiers", () => {
  test("ceux qui sont livrés se désignent par leur nom", () => {
    assert.deepEqual(livres(), ["aucun", "francais", "francais-insecables"]);
    assert.equal(profil("francais").espaces, "imprimerie-nationale");
    assert.equal(profil("francais.json").nom, "francais");
  });

  test("un profil reçu d'ailleurs se désigne par le chemin de son fichier", () => {
    // C'est la raison d'être du choix des fichiers : un profil se partage. Un labo,
    // un directeur, une revue peuvent en faire circuler un.
    const d = dossierTemporaire("ibid-profil-");
    const f = join(d, "revue-x.json");
    writeFileSync(f, JSON.stringify({ nom: "revue-x", espaces: "insecable",
                                      espacesPour: ["fr"], seuilBloc: 500 }));
    const p = profil(f);
    assert.equal(p.nom, "revue-x");
    assert.equal(p.espaces, "insecable");
    assert.equal(p.seuilBloc, 500);
    assert.equal(p.isolantsBidi, false, "absent vaut faux, et non « non déclaré »");
  });

  test("ce qu'un profil déclare de faux se dit, au lieu de rendre autrement", () => {
    // Un profil venu d'ailleurs est une ENTRÉE, pas du code : une valeur inconnue qui
    // retomberait en silence sur un défaut produirait un rendu différent de ce que le
    // fichier annonce, et personne ne saurait pourquoi.
    assert.throws(() => valider({ espaces: "fine-partout", espacesPour: ["fr"] }, "x"), (e: unknown) => {
      assert.ok(e instanceof ProfilIllisible);
      assert.match((e as Error).message, /imprimerie-nationale/);
      return true;
    });
    assert.throws(() => valider({ seuilBloc: -1 }, "x"), ProfilIllisible);
    assert.throws(() => valider({ seuilBloc: 3.5 }, "x"), ProfilIllisible);
    assert.throws(() => valider("une chaîne", "x"), ProfilIllisible);
    // `"isolantsBidi": "oui"` retombait en silence sur faux : une citation hébraïque
    // sortait sans isolants alors que le fichier disait le contraire.
    assert.throws(() => valider({ isolantsBidi: "oui" }, "x"), ProfilIllisible);
    assert.throws(() => valider({ isolantsBidi: 1 }, "x"), ProfilIllisible);
    // Absent reste licite, et vaut faux.
    assert.equal(valider({}, "x").isolantsBidi, false);
  });

  test("l'appel de note est un réglage du document, pas de la langue citée", () => {
    // Une thèse française qui cite l'anglais place ses appels à la française : c'est le
    // document qui décide, d'où un réglage simple et non une seconde liste de langues.
    assert.equal(profil("francais").appelDeNote, "avant-ponctuation");
    assert.equal(profil("aucun").appelDeNote, "apres-ponctuation");
    // Le défaut est l'usage d'avant ce réglage : un profil muet ne déplace rien.
    assert.equal(valider({ espaces: "aucune" }, "x").appelDeNote, "apres-ponctuation");
    assert.throws(() => valider({ espaces: "aucune", appelDeNote: "au milieu" }, "x"),
                  ProfilIllisible);
  });

  test("un nom inconnu renvoie à ce qui existe", () => {
    assert.throws(() => profil("chicago"), (e: unknown) => {
      assert.match((e as Error).message, /Livrés : aucun, francais/);
      return true;
    });
  });

  test("un JSON illisible nomme le fichier", () => {
    const d = dossierTemporaire("ibid-profil-casse-");
    const f = join(d, "casse.json");
    writeFileSync(f, "{ ceci n'est pas du JSON");
    assert.throws(() => profil(f), (e: unknown) => {
      assert.ok(e instanceof ProfilIllisible);
      assert.match((e as Error).message, /casse\.json/);
      return true;
    });
  });
});

describe("l'espacement d'une sortie HTML", () => {
  test("le texte est espacé, la balise ne l'est pas", () => {
    const html = "<i>Revue</i> Simon, « Héroïsme : quels personnages ? »";
    assert.equal(espacerHtml(html, INS, "fr"),
                 "<i>Revue</i> Simon, « Héroïsme\u00A0: quels personnages\u00A0? »");
  });

  test("un attribut CSS ne reçoit pas d'insécable", () => {
    // Le défaut mesuré sur la sortie réelle de `citeproc` : `small-caps;` devenait
    // `small-caps\u00A0;`. Une insécable n'est pas un blanc CSS — seuls l'espace, la
    // tabulation et les fins de ligne le sont —, donc la valeur cessait d'être valide,
    // la déclaration tombait, et les PETITES CAPITALES disparaissaient du collage sans
    // qu'aucune erreur soit levée.
    const html = '<span style="font-variant:small-caps;">Bréan</span>';
    assert.equal(espacerHtml(html, INS, "fr"), html);
    assert.equal(espacerHtml(html, FR, "fr"), html);
  });

  test("une entité n'est pas cassée par la règle", () => {
    // `&#187;` devenait `&#187\u00A0;`, c'est-à-dire plus une entité du tout : le
    // guillemet fermant s'en allait avec.
    const html = "Simon, &#171;&#160;Héroïsme&#160;&#187;";
    assert.equal(espacerHtml(html, INS, "fr"), html);
  });

  test("« aucune » ne touche à rien, pas même à ce que le moteur a posé", () => {
    const html = "Héroïsme\u202F: quels personnages\u202F?";
    assert.equal(espacerHtml(html, RIEN, "fr"), html);
  });

  test("une insécable déjà posée se convertit, même sans mot devant elle", () => {
    // Mesuré sur la sortie de `citeproc` : un titre qui porte du balisage met une balise
    // entre le mot et son deux-points, et la fine posée par la locale française y
    // survivait au profil qui demandait l'insécable ordinaire. La garde de la règle sert
    // à ne pas POSER une espace dans « 14:30 » ou « http:// » ; elle n'a aucune raison
    // d'empêcher de CONVERTIR celle qui est là.
    const html = "<i>Le Cratyle</i>\u202F: un dialogue";
    assert.equal(espacerHtml(html, INS, "fr"), "<i>Le Cratyle</i>\u00A0: un dialogue");
    // Et rien n'est posé là où il n'y avait rien.
    assert.equal(espacerHtml("<i>Le Cratyle</i>: un dialogue", INS, "fr"),
                 "<i>Le Cratyle</i>: un dialogue");
    assert.equal(espacer("rendez-vous \u00E0 14:30", INS, "fr"), "rendez-vous \u00E0 14:30");
    assert.equal(espacer("http://exemple.org", INS, "fr"), "http://exemple.org");

    // Le cas que seule la règle de conversion tient : sous « francais », la promesse
    // totale de « insecable » ne joue pas, et sans elle la fine du moteur survivrait
    // devant le deux-points — là où l'Imprimerie nationale veut l'insécable ordinaire.
    // Retirer la conversion et ne garder que cette promesse laisse passer CE cas-là.
    assert.equal(espacerHtml("<i>Le Cratyle</i>\u202F: un dialogue et\u202F? encore", FR, "fr"),
                 "<i>Le Cratyle</i>\u00A0: un dialogue et\u202F? encore");
  });

  test("« insecable » ne laisse aucune fine, où qu'elle soit", () => {
    // Ce profil dit « l'insécable ordinaire PARTOUT au lieu de la fine », et il le dit
    // pour les polices sans glyphe pour U+202F, où la fine sort en carré blanc. Une fine
    // qui survit ailleurs que devant un signe double est un carré blanc aussi — dans des
    // guillemets que la locale du moteur a espacés, par exemple, et pour lesquels ce
    // profil n'a aucune règle. La promesse est totale ou elle ne vaut rien.
    const avecGuillemets = "Il dit \u00AB\u202Fceci\u202F\u00BB\u202F: et alors";
    assert.ok(!espacer(avecGuillemets, INS, "fr").includes("\u202F"));
    // L'Imprimerie nationale, elle, VEUT la fine dans les guillemets : on ne la lui
    // enlève pas.
    assert.ok(espacer(avecGuillemets, FR, "fr").includes("\u202F"));
  });

  test("une langue hors du profil traverse sans modification", () => {
    const html = "<i>Mimesis</i>: the representation of reality?";
    assert.equal(espacerHtml(html, INS, "en"), html);
  });
});
