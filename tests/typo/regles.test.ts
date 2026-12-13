import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  plier, seReplient, REGLE_VERSION, plainteRequeteMuette,
} from "../../noyau/typo/regles.ts";

describe("pliage — Unicode", () => {
  test("un mot grec combinant et le même précomposé donnent la même clé", () => {
    const combinant = "ἀλήθεια";
    const precompose = "ἀλήθεια";
    assert.notEqual(combinant, precompose, "les deux graphies diffèrent bien octet pour octet");
    assert.ok(seReplient(combinant, precompose));
  });

  test("une requête sans accents remonte la forme polytonique", () => {
    assert.ok(seReplient("ἀλήθεια", "αληθεια"));
    // Esprit rude, accent circonflexe, iota souscrit : tout tombe.
    assert.ok(seReplient("ὥδη", "ωδη"));
    assert.equal(plier("ᾳ"), "α");
  });

  test("sigma médian et sigma final se replient sur la même clé", () => {
    assert.ok(seReplient("κόσμος", "κοσμοσ"));
    assert.equal(plier("Σοφία"), plier("σοφια"));
  });

  test("« oeuvre » et « œuvre » se rejoignent, dans les deux sens", () => {
    // Ni « œ » ni « æ » ne se décomposent : Unicode les tient pour des lettres, et
    // seules les ligatures de présentation se défont toutes seules. D'où la règle.
    assert.equal("œ".normalize("NFKD"), "œ", "le fait mesuré qui justifie l'entrée");
    assert.ok(seReplient("œuvre", "oeuvre"));
    assert.ok(seReplient("Cæsar", "caesar"));
    assert.ok(seReplient("ﬁn", "fin"), "la ligature de présentation, elle, tombe seule");
  });

  test("une requête en hébreu non ponctué remonte la forme ponctuée", () => {
    const ponctue = "בְרֵאשִׁית";
    assert.ok(seReplient(ponctue, "בראשית"));
    // Et les cinq finales rejoignent leur forme médiane, comme le sigma.
    assert.ok(seReplient("שלום", "שלומ"));
    assert.ok(seReplient("מלך", "מלכ"));
  });

  test("ce qu'aucune bibliothèque standard ne fait est bien fait ici", () => {
    assert.equal("ς".toLowerCase(), "ς", "JavaScript n'a pas de casefold");
    assert.equal(plier("ς"), "σ");
    assert.equal("ß".toLowerCase(), "ß");
    assert.equal(plier("Straße"), "strasse");
  });

  test("la règle sur-rapproche là où elle ne peut pas trancher, et jamais l'inverse", () => {
    // Le turc y perd la distinction du i sans point, le suédois celle du rond en chef.
    // Du bruit, jamais du silence : c'est le sens autorisé.
    assert.ok(seReplient("Işık", "isik"));
    assert.ok(seReplient("Malmö", "malmo"));
    assert.ok(seReplient("København", "kobenhavn"));
  });

  test("la règle porte un numéro", () => {
    assert.equal(typeof REGLE_VERSION, "number");
    assert.ok(REGLE_VERSION >= 1);
  });
});

describe("pliage — la césure", () => {
  test("un mot coupé en fin de ligne se recolle, et se retrouve", () => {
    // Le cas réel : une citation tirée d'un PDF. Sans ce traitement, elle est
    // INTROUVABLE par un mot qu'elle contient — le défaut que ce chantier interdit.
    assert.equal(plier("quelque chose de plus posi-\ntif"), "quelque chose de plus positif");
    assert.ok(plier("quelque chose de plus posi-\ntif").includes("positif"));
    // Avec un retour chariot, et avec de l'espace autour : la mise en page varie.
    assert.equal(plier("posi-\r\ntif"), "positif");
    assert.equal(plier("posi- \n  tif"), "positif");
    // Le tiret conditionnel et le tiret d'union Unicode font la même coupure.
    assert.equal(plier("posi\u00ADtif"), "positif");
    assert.equal(plier("posi\u2010\ntif"), "positif");
  });

  test("un tiret sans saut de ligne n'est pas une coupure, et se retire quand même", () => {
    // Deux chemins différents pour un même effet, et c'est voulu : « porte-parole » et
    // « porteparole » se rejoignent dans les DEUX sens, donc celui qui tape l'un
    // trouve l'autre. Sur-rapprocher est le sens autorisé.
    assert.equal(plier("porte-parole"), "porteparole");
    assert.equal(plier("porteparole"), "porteparole");
    assert.equal(plier("porte-\nparole"), "porteparole");
    assert.equal(seReplient("porte-parole", "porteparole"), true);
  });

  test("ce que la règle ne prétend pas faire", () => {
    // Un mot coupé sans tiret ne se recolle pas : « posi tif » est indiscernable de
    // deux mots, et rien ne permet de trancher.
    assert.equal(plier("posi\ntif"), "posi tif");
    // Et « porte parole » avec une espace ne rejoint pas « porte-parole » : le choix
    // inverse aurait rapproché toutes les paires de mots voisins.
    assert.notEqual(plier("porte parole"), plier("porte-parole"));
  });

  test("un tiret entre chiffres disparaît aussi, et c'est sans dommage", () => {
    // « 1914-1918 » et « 19141918 » se rejoignent. Du bruit, jamais du silence : une
    // requête sur « 1914-1918 » trouve toujours le texte qui le porte.
    assert.equal(seReplient("1914-1918", "19141918"), true);
    assert.ok(plier("la guerre de 1914-1918").includes("19141918"));
  });
});

describe("pliage — ce qu'il ne fait pas", () => {
  test("il ne lemmatise pas", () => {
    // Un génitif ne rejoint pas son nominatif : c'est un autre métier, et il n'a pas
    // sa place dans une clé.
    assert.ok(!seReplient("ἀληθείας", "ἀλήθεια"));
  });

  test("replier une clé déjà pliée ne la change pas", () => {
    // Garde-fou : les entrées du tableau s'appliquent en série, et une entrée future
    // dont la sortie serait l'entrée d'une autre casserait la règle en silence.
    for (const s of ["ΚΌΣΜΟΣ", "œuvre", "Straße", "Işık", "\u05D1\u05B0\u05E8\u05B5\u05D0\u05E9\u05C1\u05B4\u05D9\u05EA", "שלום"]) {
      const une = plier(s);
      assert.equal(plier(une), une, `non idempotent sur ${JSON.stringify(s)}`);
    }
  });

  test("il ne touche pas au texte qu'on lui donne", () => {
    const source = "Μῆνιν ἄειδε, θεά";
    const avant = [...source];
    plier(source);
    assert.deepEqual([...source], avant);
  });
});

describe("les caractères sans largeur", () => {
  // Ni la normalisation ni `\p{M}` ni `\s` ne les touchent : ils traversaient la règle
  // intacts, et un mot qui en porte un au milieu ne se retrouvait pas. Le défaut se
  // trouvait à l'endroit le plus difficile à voir — on ne voit pas ce qui n'a pas de
  // largeur, et le texte paraît juste à l'écran comme dans un rendu.
  test("un mot coupé par un invisible se retrouve quand même", () => {
    for (const [nom, c] of [
      ["espace nulle", "\u200B"], ["liant nul", "\u200C"], ["liant", "\u200D"],
      ["marque gauche-droite", "\u200E"], ["marque droite-gauche", "\u200F"],
      ["joint de mots", "\u2060"], ["indicateur d'ordre des octets", "\uFEFF"],
    ] as const)
      assert.ok(seReplient(`exem${c}ple`, "exemple"), nom);
  });

  test("les isolants que notre propre rendu pose ne cachent pas la citation", () => {
    // `isoler()` encadre une version droite-à-gauche par U+2068 et U+2069. Une citation
    // hébraïque recopiée depuis notre sortie les rapporte avec elle — et redeviendrait
    // introuvable dans notre propre base.
    assert.ok(seReplient("\u2068שלום עולם\u2069", "שלום עולם"));
    assert.equal(plier("\u2066abc\u2069"), "abc");
  });

  test("un indicateur d'ordre des octets en tête ne change rien", () => {
    // Le cas le plus banal de tous : un texte collé depuis un éditeur commence par lui.
    assert.ok(seReplient("\uFEFFΜῆνιν ἄειδε", "μηνιν αειδε"));
  });

  test("une espace nulle n'empêche plus la césure de se reconnaître", () => {
    // `\s` ne voit pas l'espace nulle : glissée entre le tiret et le saut de ligne, elle
    // aurait fait échouer le recollage. D'où le retrait des invisibles EN PREMIER.
    assert.equal(plier("posi-\u200B\ntif"), "positif");
  });

  test("les séparateurs de ligne restent des espaces", () => {
    // U+2028 et U+2029 ne sont PAS des invisibles à retirer : `\s` les prend déjà, et
    // les retirer collerait deux mots que la mise en page séparait.
    assert.equal(plier("un\u2028mot"), "un mot");
    assert.equal(plier("un\u2029mot"), "un mot");
  });

  test("la ponctuation ne sépare plus deux mots qu'on cherche côte à côte", () => {
    // Le pire défaut selon la règle écrite en tête du fichier : une correspondance
    // manquante se cache. Mesuré sur cinq façons normales de chercher une citation à
    // moitié retenue, QUATRE étaient muettes — la clé gardait la virgule, le
    // deux-points, le point-virgule, l'apostrophe.
    const cas: Array<[string, string]> = [
      ["Chante, déesse, la colère d’Achille", "chante déesse"],
      ["Miserere mei, Deus, secundum magnam", "deus secundum"],
      ["Il dit : « la mimèsis »", "dit la mimèsis"],
      ["l’homme est la mesure ; de toutes choses", "mesure de toutes"],
    ];
    for (const [texte, requete] of cas)
      assert.ok(plier(texte).includes(plier(requete)),
                `« ${requete} » ne retrouve pas ${JSON.stringify(plier(texte))}`);

    // Et le tiret reste EXCLU : lui se retire tout à fait, pour que « porte-\nparole »
    // rejoigne « porteparole ». Le mettre avec la ponctuation rapprocherait « porte
    // parole » de « porte-parole », ce que la règle écarte depuis la version 1.
    assert.equal(plier("porte-parole"), "porteparole");
    assert.notEqual(plier("porte parole"), plier("porte-parole"));
  });

  test("une requête sans aucun mot le DIT, au lieu de se lire comme une absence", () => {
    // « rien pour « … » » ferait croire que le corpus ne contient pas ce qu'on cherche,
    // alors que c'est la requête qui ne cherche rien.
    // TROIS sortes de signes, et la plainte doit valoir pour les trois : la ponctuation
    // devient une espace, le tiret se retire, la marque combinante disparaît. La
    // première version de cette phrase accusait « la ponctuation » — faux d'un tiret
    // cadratin. Une plainte qui nomme la CAUSE vieillit avec la règle ; celle qui nomme
    // l'EFFET reste juste, et c'est pourquoi elle n'énumère rien.
    for (const muette of ["…", "—", "« ; »", "\u0301"]) {
      assert.equal(plier(muette), "", `« ${muette} » devrait se plier sur rien`);
      assert.match(plainteRequeteMuette(muette)!, /absence de requête/);
      assert.doesNotMatch(plainteRequeteMuette(muette)!, /ponctuation|tiret|marque/,
                          "la plainte nomme l'effet, pas la cause");
    }
    assert.equal(plainteRequeteMuette("mimèsis"), null, "rien à dire sur une vraie requête");
    assert.equal(plainteRequeteMuette("   "), null, "ni sur une requête vide, déjà traitée");
  });

  test("une fraction typographique se retrouve par sa barre de clavier", () => {
    // NFKD décompose « ½ » en « 1⁄2 » et GARDE U+2044, qui n'est pas la barre du
    // clavier. La citation était donc introuvable par « 1/2 », tapé comme tout le
    // monde le tape — silence, pas erreur, et la règle écrite en tête du fichier dit
    // que c'est le pire défaut possible.
    // La PROPRIÉTÉ, et non la forme de la clé : celle-ci a changé en version 5, où la
    // barre devient une espace, et un essai qui épingle la forme fait tomber une règle
    // qui tient toujours.
    assert.ok(seReplient("½", "1/2"));
    // Toute la famille, puisque c'est NFKD qui produit le séparateur.
    for (const [f, tape] of [["¼", "1/4"], ["¾", "3/4"], ["⅓", "1/3"], ["⅔", "2/3"]] as const)
      assert.ok(seReplient(f, tape), `« ${f} » ne se retrouve pas par « ${tape} »`);
    // Reçue à la barre de division aussi, que personne ne tape mais qu'on reçoit. Et ce
    // repli TIENT toujours la règle : U+2044 et U+2215 ne sont pas de la ponctuation
    // pour Unicode mais des symboles mathématiques, donc la version 5 ne les touche pas.
    assert.ok(seReplient("1∕2", "1/2"));
    // La barre ne COLLE pas les deux chiffres : « 1/2 » ne devient pas le nombre douze,
    // et sur-rapprocher n'autorise pas ça.
    assert.notEqual(plier("1/2"), "12");
    assert.equal(plier("1/2"), "1 2");
  });

  test("le numéro de règle a suivi", () => {
    // « Une modification de ce fichier qui change une clé DOIT l'incrémenter » : c'est ce
    // numéro qui rend les lignes périmées repérables, et l'écran qui les annonce.
    //
    // La barre de fraction est la version 4 : elle CHANGE une clé — « ½ » ne produit
    // plus « 1⁄2 » — donc toutes les lignes écrites sous la 3 sont périmées, et c'est
    // ce numéro qui le dit.
    assert.ok(REGLE_VERSION >= 5);
  });
});

describe("la règle, accents gardés", async () => {
  const { plierAccents } = await import("../../noyau/typo/regles.ts");
  test("elle ne suspend QUE les marques : le reste de la règle s'applique", () => {
    assert.equal(plierAccents("Ὅς"), plierAccents("ὅς"));
    assert.equal(plierAccents("ὅς".normalize("NFD")), plierAccents("ὅς"), "composition indifférente");
    assert.notEqual(plierAccents("ἤ"), plierAccents("ἥ"));
    assert.equal(plierAccents("λόγος"), "λόγοσ", "le sigma final se replie toujours");
    assert.equal(plierAccents("posi-\ntif, dit-il"), "positif ditil");
    assert.equal(plierAccents("ex\u200Bemple"), "exemple");
  });
  test("une marque gardée est une forme recomposée, comparable à ce qu'on tape", () => {
    assert.equal(plierAccents("é".normalize("NFD")), "é");
  });
});
