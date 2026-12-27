import { test, describe, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ouvrir, migrer } from "../../noyau/modele/migrer.ts";
import { ClientZotero } from "../../noyau/zotero/client.ts";
import { importer, lienZotero, lienSource, langueDe, autresBibliotheques } from "../../noyau/zotero/importer.ts";
import { voir } from "../../noyau/modele/voir.ts";
import { retrouver } from "../../noyau/modele/saisie.ts";
import { corriger, texteImporte } from "../../noyau/modele/corriger.ts";
import { marquesDe, poserMarques } from "../../noyau/modele/mise-en-forme.ts";
import { aModifier } from "../../noyau/modele/modifier.ts";
import { citationsDeLaNotice } from "../../noyau/zotero/notice.ts";
import { supprimer } from "../../noyau/modele/supprimer.ts";
import { ecarter, ecartees, reprendre, listerEcartees } from "../../noyau/zotero/ecarter.ts";
import { seul } from "../seul.ts";

const item = (data: Record<string, unknown>) => ({ key: data.key, version: 1, data });

/** Une bibliothèque : une notice, son PDF, et des annotations dessus. */
const BIBLIOTHEQUE = [
  item({ key: "LIVRE", itemType: "book", title: "La République", publisher: "Les Belles Lettres", date: "1932", language: "grc" }),
  item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
  item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
         annotationText: "Μετὰ ταῦτα δή, εἶπον", annotationColor: "#ffd400",
         annotationPageLabel: "273", annotationPosition: '{"pageIndex":272}', annotationSortIndex: "00272|000000" }),
  item({ key: "A2", itemType: "annotation", parentItem: "PDF", annotationType: "underline",
         annotationText: "ἀπείκασον", annotationColor: "#f19837", annotationPageLabel: "274" }),
  item({ key: "A3", itemType: "annotation", parentItem: "PDF", annotationType: "note",
         annotationComment: "une remarque de moi", annotationColor: "#2ea8e5" }),
  // Un PDF déposé seul, sans notice : l'annotation qui en vient n'a pas de source.
  item({ key: "ORPHELIN", itemType: "attachment", contentType: "application/pdf" }),
  item({ key: "A4", itemType: "annotation", parentItem: "ORPHELIN", annotationType: "highlight",
         annotationText: "un passage sans notice", annotationPageLabel: "3" }),
];

function zoteroDEssai(tous: unknown[]) {
  const s = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url!, "http://x");
    const seul = url.pathname.match(/\/items\/([A-Z0-9]+)$/);
    res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "7" });
    if (seul) {
      res.end(JSON.stringify(tous.find((i) => (i as { key: string }).key === seul[1])));
      return;
    }
    const debut = Number(url.searchParams.get("start"));
    const lot = Math.min(Number(url.searchParams.get("limit")) || 100, 100);
    res.end(JSON.stringify(tous.slice(debut, debut + lot)));
  });
  return new Promise<{ base: string; arreter: () => Promise<void> }>((ok) =>
    s.listen(0, "127.0.0.1", () => ok({
      base: `http://127.0.0.1:${(s.address() as { port: number }).port}/api`,
      arreter: () => new Promise((r) => { s.closeAllConnections(); s.close(() => r()); }),
    })));
}

// La fermeture s'enregistre ici, et non à la fin de chaque essai : un `assert` qui
// échoue saute les lignes qui suivent, le serveur reste ouvert, et `node --test` ne
// rend jamais la main. Une suite suspendue est pire qu'une suite en échec — elle
// n'apprend rien, et c'est ce qui est arrivé au premier essai de bout en bout.
const monterSur = async (ctx: TestContext, items: unknown[]) => {
  const z = await zoteroDEssai(items);
  const db = ouvrir(":memory:");
  migrer(db);
  ctx.after(async () => { await z.arreter(); db.close(); });
  return { db, client: new ClientZotero({ bibliotheque: "1", baseLocale: z.base }) };
};

const monter = (ctx: TestContext) => monterSur(ctx, BIBLIOTHEQUE);

describe("importer des annotations", () => {
  test("il annonce ce qu'il ferait sans rien écrire", async (ctx) => {
    const { db, client } = await monter(ctx);
    const r = await importer(db, client, "1");
    assert.equal(r.annotations, 4);
    // Le compte des citations vaut dans les DEUX modes. Ne pas l'avoir vérifié ici
    // a laissé passer un mode d'annonce qui annonçait zéro citation sur quatre.
    assert.equal(r.citations.total, 3, "trois annotations portent un texte de la source");
    assert.equal(r.citations.creees, 0, "…mais rien n'a été écrit");
    assert.equal(r.citations.majes, 0);
    assert.equal(r.commentaires, 1, "la note reste un commentaire");
    assert.equal(r.orphelines, 1, "le PDF sans notice donne une citation sans source");
    assert.equal(r.sources, 1, "une notice serait sollicitée");
    assert.equal(r.ecrit, false);
    // Et la somme des sortes retombe sur le nombre d'annotations : c'est ce que le
    // premier essai sur une bibliothèque réelle a démenti.
    assert.equal(r.citations.total + r.commentaires + r.aConfirmer + r.sansObjet + r.ecartees,
                 r.annotations);
    // Rien n'est entré : un import qui écrit avant d'avoir dit ce qu'il fait ne se
    // relit pas.
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 0);
  });

  test("il écrit trois citations sur quatre annotations, et remonte à la source", async (ctx) => {
    const { db, client } = await monter(ctx);
    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.total, 3);
    assert.equal(r.citations.creees, 3);
    assert.equal(r.citations.majes, 0);
    assert.equal(r.sources, 1, "une seule notice, redemandée une seule fois");

    const t = seul(retrouver(db, "μετα ταυτα"), "citation");
    assert.equal(t.source, "La République (Les Belles Lettres, 1932)");
    assert.equal(t.locator, "273");
    // La note n'a produit aucune version : les mots du lecteur ne sont pas cités.
    assert.equal(retrouver(db, "une remarque de moi").length, 0);
  });

  test("il dit combien de notices ont leur forme CSL, et le manque se voit", async (ctx) => {
    // Le manque ne se verrait autrement qu'au moment de rendre, c'est-à-dire trop
    // tard : la citation serait là, sa référence non.
    const { db, client } = await monter(ctx);
    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.sources, 1);
    // Le Zotero d'essai ne joint pas de CSL-JSON : c'est exactement le cas qu'il faut
    // voir annoncé, plutôt que découvert plus tard.
    assert.equal(r.csl, 0);

    // Et l'annonce ne compte rien : aucune notice n'a été demandée.
    const annonce = await importer(db, client, "1");
    assert.equal(annonce.csl, 0);
  });

  test("une page et une langue corrigées ici survivent à la relecture, et Zotero reste lisible", async (ctx) => {
    const items = structuredClone(BIBLIOTHEQUE) as Array<{ data: Record<string, unknown> }>;
    const { db, client } = await monterSur(ctx, items);
    await importer(db, client, "1", { ecrire: true });
    const v = String(db.prepare("SELECT id FROM text_version WHERE origin_key = 'A1'").get()!.id);
    const lu = () => { const x = db.prepare("SELECT locator AS p, language AS l FROM text_version WHERE id = ?").get(v)!; return [x.p, x.l]; };
    const vue = () => aModifier(db, v).versions[0]!.zotero;
    assert.equal(vue(), null);
    db.prepare("UPDATE text_version SET locator = '514', language = 'fr' WHERE id = ?").run(v);
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(lu(), ["514", "fr"]);
    assert.deepEqual(vue(), { page: "273", langue: "grc" });
    // Revenue à celle de Zotero, elle la suit de nouveau.
    db.prepare("UPDATE text_version SET locator = '273', language = 'grc' WHERE id = ?").run(v);
    items[2]!.data.annotationPageLabel = "275";
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(lu(), ["275", "grc"]);
    // Une page retirée ici ne revient pas ; d'avant la migration 038, on garde aussi.
    db.prepare("UPDATE text_version SET locator = NULL, locator_kind = NULL WHERE id = ?").run(v);
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(lu(), [null, "grc"]);
    db.exec("UPDATE zotero_annotation SET imported_locator = NULL, imported_language = NULL");
    db.prepare("UPDATE text_version SET locator = '9', locator_kind = 'page', language = 'und' WHERE id = ?").run(v);
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(lu(), ["9", "grc"]);
  });

  test("ce qu'on laisse n'entre pas, et la lecture rapide suivante le repropose", async (ctx) => {
    const { db, client } = await monter(ctx);
    const vu = await importer(db, client, "1");
    assert.deepEqual(vu.parOuvrage.map((o) => [o.cle, o.nouvelles, o.extraits.length]).sort(), [["", 1, 1], ["LIVRE", 2, 2]]);
    const r = await importer(db, client, "1", { ecrire: true, laisser: { "": true, LIVRE: ["A2"] } });
    assert.equal(r.citations.creees, 1);
    assert.equal(r.citations.laissees, 2);
    const livre = r.parOuvrage.find((o) => o.cle === "LIVRE")!;
    assert.equal(livre.edition, db.prepare("SELECT id FROM edition").get()!.id);
    // Le compteur n'a pas avancé : sans quoi `--rapide` ne reverrait jamais ce qu'on a laissé.
    const rapide = await importer(db, client, "1", { rapide: true, ecrire: true });
    assert.equal(rapide.citations.creees, 2);
  });

  test("une réimportation ne crée aucun doublon", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.total, 3);
    assert.equal(r.citations.creees, 0);
    assert.equal(r.citations.majes, 3);
    assert.equal(db.prepare("SELECT count(*) n FROM text_version").get()!.n, 3);
    assert.equal(db.prepare("SELECT count(*) n FROM passage").get()!.n, 3);
    // Et la notice n'a pas été dupliquée non plus.
    assert.equal(db.prepare("SELECT count(*) n FROM edition").get()!.n, 1);
  });

  test("ce que Zotero dit de chaque annotation est conservé", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const a = db.prepare(`SELECT za.forme, za.provenance, za.couleur, za.position_json, za.ordre
                            FROM zotero_annotation za
                            JOIN text_version v ON v.id = za.version_id
                           WHERE v.origin_key = 'A1'`).get()!;
    assert.equal(a.forme, "highlight");
    assert.equal(a.provenance, "auteur");
    assert.equal(a.couleur, "#ffd400");
    assert.equal(a.position_json, '{"pageIndex":272}');
    assert.equal(a.ordre, "00272|000000");
    // Le soulignement se distingue, sans changer de statut.
    const u = db.prepare(`SELECT za.forme FROM zotero_annotation za JOIN text_version v ON v.id = za.version_id
                           WHERE v.origin_key = 'A2'`).get()!;
    assert.equal(u.forme, "underline");
  });

  test("une citation sans notice s'enregistre quand même, et reste retrouvable", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const t = seul(retrouver(db, "sans notice"), "citation");
    assert.equal(t.source, null);
    assert.equal(t.locator, "3");
  });

  test("le retour à la source se dérive de la clé, sans rien stocker", () => {
    assert.equal(lienZotero("A1"), "zotero://select/library/items/A1");
  });

  test("une citation tirée d'un PDF rouvre le PDF à sa page, et y désigne l'annotation", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const l = db.prepare(`SELECT v.id, za.piece, za.piece_format FROM zotero_annotation za
                            JOIN text_version v ON v.id = za.version_id
                           WHERE v.origin_key = 'A1'`).get()!;
    assert.equal(l.piece, "PDF");
    assert.equal(l.piece_format, "application/pdf");
    // pageIndex 272, compté depuis zéro : la page 273 du lecteur — et c'est aussi son
    // libellé ici, ce qui ne prouve rien ; l'essai suivant les sépare.
    assert.equal(voir(db, String(l.id)).origine.annotation?.lien,
      "zotero://open-pdf/library/items/PDF?page=273&annotation=A1");
  });

  test("la page ouverte est celle du lecteur, pas le libellé qu'on cite", () => {
    // Un livre à liminaires : la page imprimée « 3 » est la onzième du fichier.
    assert.equal(lienSource("A9", { cle: "PDF", format: "application/pdf" }, '{"pageIndex":10}'),
      "zotero://open-pdf/library/items/PDF?page=11&annotation=A9");
  });

  test("sans page sûre, le lien ne promet pas de page", () => {
    const pdf = { cle: "PDF", format: "application/pdf" };
    // Une position sans pageIndex, ou illisible : l'annotation seule mène Zotero au passage.
    assert.equal(lienSource("A2", pdf, null), "zotero://open-pdf/library/items/PDF?annotation=A2");
    assert.equal(lienSource("A2", pdf, "{pas du json"), "zotero://open-pdf/library/items/PDF?annotation=A2");
    assert.equal(lienSource("A2", pdf, '{"pageIndex":-1}'), "zotero://open-pdf/library/items/PDF?annotation=A2");
    // Un EPUB n'a pas de page, et un format inconnu n'autorise pas à en promettre une :
    // le lien de sélection, qui ne promet que ce qu'il fait.
    assert.equal(lienSource("E1", { cle: "EPUB", format: "application/epub+zip" }, '{"pageIndex":3}'),
      lienZotero("E1"));
    assert.equal(lienSource("E1", { cle: "X", format: null }, '{"pageIndex":3}'), lienZotero("E1"));
    assert.equal(lienSource("E1", null, '{"pageIndex":3}'), lienZotero("E1"));
  });

  test("une lecture qui ne revoit pas la pièce n'efface pas son format", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    // Ce que voit une lecture --rapide : l'annotation a changé, sa pièce non.
    const seule = BIBLIOTHEQUE.filter((i) => i.key === "A1");
    const { client: rapide } = await monterSur(ctx, seule);
    await importer(db, rapide, "1", { ecrire: true });
    const l = db.prepare(`SELECT za.piece, za.piece_format FROM zotero_annotation za
                            JOIN text_version v ON v.id = za.version_id
                           WHERE v.origin_key = 'A1'`).get()!;
    assert.equal(l.piece, "PDF");
    assert.equal(l.piece_format, "application/pdf");
  });

  test("deux annotations sur le même paragraphe donnent deux passages, sans fusion", async (ctx) => {
    const meme = { itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
                   annotationText: "ἀπείκασον τοιούτῳ πάθει", annotationPageLabel: "514",
                   annotationPosition: '{"pageIndex":513}' };
    const { db, client } = await monterSur(ctx, [
      ...BIBLIOTHEQUE.slice(0, 2), item({ key: "B1", ...meme }), item({ key: "B2", ...meme }),
    ]);
    await importer(db, client, "1", { ecrire: true });
    const passages = db.prepare(`SELECT DISTINCT passage_id FROM text_version
                                  WHERE origin_key IN ('B1','B2')`).all();
    assert.equal(passages.length, 2);
  });

  test("aucune écriture n'est faite vers Zotero", async (ctx) => {
    const appels: string[] = [];
    const s = createServer((req, res) => {
      appels.push(`${req.method} ${req.url}`);
      const url = new URL(req.url!, "http://x");
      const seul = url.pathname.match(/\/items\/([A-Z0-9]+)$/);
      res.writeHead(200, { "Content-Type": "application/json", "Last-Modified-Version": "7" });
      res.end(JSON.stringify(seul
        ? BIBLIOTHEQUE.find((i) => (i as { key: string }).key === seul[1])
        : BIBLIOTHEQUE.slice(Number(url.searchParams.get("start")))));
    });
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", () => r()));
    const base = `http://127.0.0.1:${(s.address() as { port: number }).port}/api`;
    const db = ouvrir(":memory:"); migrer(db);
    await importer(db, new ClientZotero({ bibliotheque: "1", baseLocale: base }), "1", { ecrire: true });
    ctx.after(() => { s.closeAllConnections(); s.close(); db.close(); });
    assert.ok(appels.every((a) => a.startsWith("GET ")), `méthodes employées : ${[...new Set(appels.map((a) => a.split(" ")[0]))]}`);
  });
});

describe("la langue d'une citation importée", () => {
  test("elle suit la notice quand celle-ci en déclare une", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const langues = db.prepare(`SELECT origin_key k, language l FROM text_version ORDER BY origin_key`)
      .all().map((r) => [r.k, r.l]);
    // Les trois citations d'un ouvrage déclaré en grec sont du grec ; celle qui vient
    // d'un PDF sans notice reste indéterminée, faute de quoi la déclarer.
    assert.deepEqual(langues, [["A1", "grc"], ["A2", "grc"], ["A4", "und"]]);
  });

  test("une étiquette qui n'en est pas une ne devient pas une langue", () => {
    const db = ouvrir(":memory:"); migrer(db);
    // Zotero laisse saisir ce qu'on veut dans ce champ. Deviner « French » vaut « fr »
    // serait le début d'une table de correspondances sans fin ; on préfère avouer.
    const poser = (champs: unknown) => {
      db.prepare(`INSERT INTO zotero_item_cache (zotero_library_id, zotero_item_key,
                    zotero_item_version, fields_json, fetched_at) VALUES ('1','K',1,?,'now')`)
        .run(JSON.stringify(champs));
      db.prepare(`INSERT INTO edition (id, label, zotero_library_type, zotero_library_id, zotero_item_key)
                  VALUES ('E','x','users','1','K')`).run();
    };
    poser({ language: "Ancient Greek" });
    assert.equal(langueDe(db, "E"), "und");
    assert.equal(langueDe(db, undefined), "und");
    db.close();
  });
});

describe("une correction locale ne s'écrase pas", () => {
  /** Une bibliothèque qu'on peut faire changer entre deux imports : c'est tout l'objet
   *  du marqueur, et une constante partagée ne permet pas de l'éprouver. */
  const mouvante = () => [
    item({ key: "LIVRE", itemType: "book", title: "Héroïsme contrarié", date: "2021", language: "fr" }),
    item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
    // Le cas réel : un surlignage qui commence et finit au milieu d'un mot.
    item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
           annotationText: "ns, il nous semble qu'elle révèl", annotationPageLabel: "76" }),
  ];

  // Volontairement en SQL, et nommée pour qu'on ne la confonde pas avec la commande :
  // le marqueur doit tenir quelle que soit la main qui a corrigé, `corriger` comprise
  // mais pas seulement. Sous son premier nom, elle masquait la commande importée dans
  // toute la portée — l'appel à trois arguments tombait dans l'aide à deux, qui
  // écrivait l'identifiant dans le texte sans rien dire.
  const corrigerEnSql = (db: ReturnType<typeof ouvrir>, texte: string) =>
    db.prepare("UPDATE text_version SET text_raw = ? WHERE origin_key = 'A1'").run(texte);
  const texteDe = (db: ReturnType<typeof ouvrir>) =>
    db.prepare("SELECT text_raw t FROM text_version WHERE origin_key = 'A1'").get()!.t;
  const annotationDe = (bib: unknown[]) => (bib[2] as { data: Record<string, unknown> }).data;

  test("la réimportation laisse le texte corrigé, et le dit", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    corrigerEnSql(db, "Il nous semble qu'elle révèle");

    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.preservees, 1);
    assert.equal(r.citations.majes, 0, "la ligne corrigée ne compte pas comme mise à jour");
    assert.deepEqual(r.divergentes, [], "Zotero n'a pas bougé : rien à trancher");
    assert.equal(texteDe(db), "Il nous semble qu'elle révèle");
    // Et la clé de repli suit le texte retenu : la corriger sans réindexer la rendrait
    // introuvable par ses propres mots.
    assert.equal(retrouver(db, "il nous semble qu'elle révèle").length, 1);
    assert.equal(retrouver(db, "ns, il nous").length, 0, "l'ancien texte ne répond plus");
  });

  test("le reste se rafraîchit quand même sur une ligne corrigée", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    corrigerEnSql(db, "Il nous semble qu'elle révèle");
    annotationDe(bib).annotationPageLabel = "77";
    annotationDe(bib).annotationColor = "#5fb236";

    await importer(db, client, "1", { ecrire: true });
    const l = db.prepare(`SELECT v.locator p, za.couleur c FROM text_version v
                            JOIN zotero_annotation za ON za.version_id = v.id
                           WHERE v.origin_key = 'A1'`).get()!;
    assert.equal(l.p, "77", "la page vient de Zotero, ce n'est pas elle qu'on a recoupée");
    assert.equal(l.c, "#5fb236");
    assert.equal(texteDe(db), "Il nous semble qu'elle révèle");
  });

  test("changée des deux côtés, elle est signalée et non tranchée", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    corrigerEnSql(db, "Il nous semble qu'elle révèle");
    annotationDe(bib).annotationText = "il nous semble qu'elle révèle aussi";

    const r = await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(r.divergentes, ["A1"]);
    assert.equal(r.citations.preservees, 1);
    assert.equal(texteDe(db), "Il nous semble qu'elle révèle", "aucun des deux n'a été choisi");

    // Le signalement ne s'épuise pas : une divergence oubliée au deuxième import serait
    // une divergence tranchée en silence.
    const encore = await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(encore.divergentes, ["A1"]);
  });

  test("accepter le texte de Zotero lève le signalement", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    corrigerEnSql(db, "Il nous semble qu'elle révèle");
    annotationDe(bib).annotationText = "il nous semble qu'elle révèle aussi";
    await importer(db, client, "1", { ecrire: true });

    corrigerEnSql(db, "il nous semble qu'elle révèle aussi");
    const r = await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(r.divergentes, []);
    assert.equal(r.citations.majes, 1, "la ligne est redevenue celle de Zotero");

    // Et elle le reste : la base a bien été réalignée, pas seulement le texte.
    const apres = await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(apres.divergentes, []);
    assert.equal(apres.citations.preservees, 0);
  });

  test("une citation qu'on n'a pas touchée suit Zotero", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    annotationDe(bib).annotationText = "une phrase entièrement refaite";

    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.majes, 1);
    assert.equal(r.citations.preservees, 0);
    assert.equal(texteDe(db), "une phrase entièrement refaite");
    assert.equal(retrouver(db, "entièrement refaite").length, 1);
  });

  test("recouper avec `corriger`, puis réimporter : la correction tient", async (ctx) => {
    // Le chemin réel, de bout en bout — c'est celui-là qui compte, et aucun des
    // essais précédents ne l'emprunte : ils écrivent le texte en SQL.
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    const t = seul(retrouver(db, "il nous semble"), "citation");
    corriger(db, t.version, "Il nous semble qu’elle révèle aussi.");

    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.preservees, 1);
    assert.equal(texteDe(db), "Il nous semble qu’elle révèle aussi.");
    // Et ce que Zotero avait donné n'a pas été adopté au passage : c'est lui qui
    // permettra de reconnaître la correction au tour suivant.
    assert.equal(db.prepare("SELECT texte_importe t FROM zotero_annotation").get()!.t,
                 "ns, il nous semble qu'elle révèl");
  });

  test("remettre le texte de Zotero rend la main à l'import", async (ctx) => {
    // Ce que fait `corriger --depuis-zotero` : le seul chemin de sortie d'une
    // correction qu'on regrette, et il faut qu'il réaligne vraiment la ligne.
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    const t = seul(retrouver(db, "il nous semble"), "citation");
    corriger(db, t.version, "un texte qu'on ne voulait pas");

    const donne = texteImporte(db, t.version);
    assert.equal(donne, "ns, il nous semble qu'elle révèl");
    corriger(db, t.version, donne!);

    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.majes, 1, "la ligne est redevenue celle de Zotero");
    assert.equal(r.citations.preservees, 0);
    assert.deepEqual(r.divergentes, []);
  });

  test("une ligne sans base connue se comporte comme avant le marqueur", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    // C'est l'état d'une ligne écrite hors de l'import : on ne sait pas ce que Zotero
    // avait donné, donc on ne peut rien préserver de raisonné.
    db.prepare("UPDATE zotero_annotation SET texte_importe = NULL").run();
    corrigerEnSql(db, "une correction dont personne ne sait qu'elle en est une");
    annotationDe(bib).annotationText = "le texte de Zotero";

    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.citations.majes, 1);
    assert.equal(texteDe(db), "le texte de Zotero");
  });
});

describe("une annotation écartée ne revient pas", () => {
  test("supprimer une citation importée, puis réimporter, ne la recrée pas", async (ctx) => {
    // Sans registre, l'import ne connaît que la clé de l'annotation, la retrouve
    // intacte dans Zotero et recrée ce qu'on vient d'effacer : la décision est défaite
    // au passage suivant, sans que rien ne l'annonce.
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const t = seul(retrouver(db, "μετα ταυτα"), "citation");
    const c = supprimer(db, t.version, { ecrire: true, raison: "surlignage d'un titre courant" });
    assert.equal(c.origine, "A1", "la citation sait de quelle annotation elle vient");
    // Aucun `ecarter` à la main ici, et c'est tout l'objet de la case : la garantie
    // appartient au geste, pas à la ligne de commande. Tant qu'elle vivait dans la
    // façade, supprimer par le code effaçait une citation que l'import recréait — et
    // l'essai ne le voyait pas, parce qu'il faisait lui-même ce que le code omettait.
    assert.equal(c.ecarte, true);

    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.ecartees, 1);
    assert.equal(r.citations.total, 2, "elle n'est plus comptée parmi les citations");
    assert.equal(retrouver(db, "μετα ταυτα").length, 0, "et elle n'est pas revenue");
    // La somme retombe toujours sur le nombre d'annotations : c'est le contrôle qui a
    // démasqué le mode d'annonce faux, il doit tenir compte de la nouvelle sorte.
    assert.equal(r.citations.total + r.commentaires + r.aConfirmer + r.sansObjet + r.ecartees,
                 r.annotations);
    // Et le motif est conservé : une décision sans motif ne se réexamine pas.
    assert.deepEqual(listerEcartees(db).map((e) => [e.origin_key, e.raison]),
                     [["A1", "surlignage d'un titre courant"]]);
  });

  test("la reprendre la remet dans le champ de l'import", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const t = seul(retrouver(db, "μετα ταυτα"), "citation");
    assert.equal(supprimer(db, t.version, { ecrire: true }).ecarte, true);
    assert.equal((await importer(db, client, "1", { ecrire: true })).ecartees, 1);

    assert.equal(reprendre(db, "A1"), true);
    assert.equal(reprendre(db, "A1"), false, "reprendre deux fois n'annonce pas deux effets");
    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.ecartees, 0);
    assert.equal(r.citations.creees, 1, "elle est recréée, et comme une nouveauté");
    assert.equal(retrouver(db, "μετα ταυτα").length, 1);
  });

  test("une citation saisie à la main ne s'écarte pas : il n'y a rien à écarter", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const { saisir } = await import("../../noyau/modele/saisie.ts");
    const { version } = saisir(db, { texte: "une citation qui ne vient pas de Zotero", langue: "fr" });
    const c = supprimer(db, version, { ecrire: true });
    assert.equal(c.origine, null);
    assert.equal(c.ecarte, false);
    assert.deepEqual(listerEcartees(db), []);
  });

  test("écarter est idempotent et garde le premier motif", (ctx) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    ecarter(db, "1", "A1", "le motif qu'on a pris la peine d'écrire");
    ecarter(db, "1", "A1", "un second jet");
    const e = listerEcartees(db);
    assert.equal(e.length, 1);
    assert.equal(seul(e, "écartée").raison, "le motif qu'on a pris la peine d'écrire");
  });

  test("la décision ne déborde pas sur la même clé d'une autre bibliothèque", (ctx) => {
    // Une clé Zotero n'est unique que dans sa bibliothèque. Le registre l'identifiait
    // par la clé seule : refuser une annotation chez soi refusait, en silence, celle
    // que quelqu'un d'autre porte sous le même nom.
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    ecarter(db, "2979700", "A1", "surlignage d'un titre courant");
    assert.ok(ecartees(db, "2979700").has("A1"));
    assert.equal(ecartees(db, "5551234").has("A1"), false,
                 "l'autre bibliothèque n'a rien décidé, rien ne doit y être fermé");
    // Et deux bibliothèques peuvent écarter la même clé, chacune avec son motif.
    ecarter(db, "5551234", "A1", "une note de séminaire");
    assert.deepEqual(listerEcartees(db).map((e) => [e.origin_scope, e.raison]),
                     [["2979700", "surlignage d'un titre courant"],
                      ["5551234", "une note de séminaire"]]);
  });
});

describe("deux noms pour une seule bibliothèque", () => {
  test("l'import voit les notices rapatriées sous un autre nom", (ctx) => {
    // Une base remplie avant que le client traduise `0` en numéro de compte porte
    // l'ancien nom. Rien ne le dirait : les citations suivraient la nouvelle notice,
    // l'ancienne resterait sans emploi, et le compte des sources deviendrait faux
    // sans qu'aucune erreur ne se produise.
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    db.prepare(`INSERT INTO zotero_item_cache (zotero_library_id, zotero_item_key,
                  zotero_item_version, fields_json, fetched_at) VALUES ('0','ABCD',1,'{}','now')`).run();
    assert.deepEqual(autresBibliotheques(db, "29797"), ["0"]);
    assert.deepEqual(autresBibliotheques(db, "0"), [], "la sienne ne se signale pas");
  });
});

describe("les couleurs deviennent des tags", () => {
  const passageDe = (db: ReturnType<typeof ouvrir>, cle: string) =>
    String(db.prepare("SELECT passage_id p FROM text_version WHERE origin_key = ?").get(cle)!.p);

  test("elles s'annoncent avant d'être posées", async (ctx) => {
    const { db, client } = await monter(ctx);
    const r = await importer(db, client, "1");
    // Un import qui poserait des tags sans les annoncer d'abord écrirait dans le
    // classement de l'utilisateur sans le lui dire — plus intime qu'une citation de plus.
    // Le bleu de l'annotation « note » n'y est pas, et c'est juste : ses mots sont ceux
    // du lecteur, elle ne devient pas une citation, donc elle n'a rien à taguer.
    assert.equal(Object.hasOwn(r.couleurs, "#2ea8e5"), false);
    assert.deepEqual(r.couleurs, { "#ffd400": 1, "#f19837": 1 });
    assert.equal(db.prepare("SELECT count(*) n FROM passage_concept").get()!.n, 0,
                 "et rien n'a été écrit");
  });

  test("l'import pose un tag libre par couleur", async (ctx) => {
    const { db, client } = await monter(ctx);
    await importer(db, client, "1", { ecrire: true });
    const { conceptsDe } = await import("../../noyau/modele/concepts.ts");
    assert.deepEqual(conceptsDe(db, passageDe(db, "A1")).map((c) => c.label), ["zotero:jaune"]);
    assert.deepEqual(conceptsDe(db, passageDe(db, "A2")).map((c) => c.label), ["zotero:orange"]);
    // Sans couleur, pas de tag : rien ne s'invente.
    assert.deepEqual(conceptsDe(db, passageDe(db, "A4")), []);
  });

  test("une couleur changée déplace le tag et laisse les autres", async (ctx) => {
    const bib = [
      item({ key: "LIVRE", itemType: "book", title: "Héroïsme contrarié", date: "2021", language: "fr" }),
      item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
      item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
             annotationText: "une phrase surlignée", annotationColor: "#ffd400", annotationPageLabel: "76" }),
    ];
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });

    const { creer, affecter, conceptsDe } = await import("../../noyau/modele/concepts.ts");
    const passage = passageDe(db, "A1");
    affecter(db, passage, creer(db, "mimèsis").id);

    // L'utilisateur repasse son surlignage en rouge dans Zotero.
    (bib[2] as { data: Record<string, unknown> }).data.annotationColor = "#ff6666";
    await importer(db, client, "1", { ecrire: true });

    // Le tag suit la couleur, et le tag posé à la main reste : c'est la case « met à
    // jour sa version sans effacer les tags ajoutés localement ».
    assert.deepEqual(conceptsDe(db, passage).map((c) => c.label).sort(),
                     ["mimèsis", "zotero:rouge"]);
  });
});

describe("un item disparu de Zotero", () => {
  /** Deux notices, dont une qu'on peut retirer : il faut qu'il en RESTE une, sans quoi
   *  c'est la garde de lecture vide qui parle, et non la disparition. */
  const mouvante = () => [
    item({ key: "LIVRE", itemType: "book", title: "La République", date: "1932" }),
    item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
    item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
           annotationText: "un passage surligné", annotationPageLabel: "76" }),
    item({ key: "AUTRE", itemType: "book", title: "Le Banquet", date: "1929" }),
    item({ key: "PDF2", itemType: "attachment", contentType: "application/pdf", parentItem: "AUTRE" }),
    item({ key: "A2", itemType: "annotation", parentItem: "PDF2", annotationType: "highlight",
           annotationText: "une autre citation", annotationPageLabel: "12" }),
  ];
  /** Supprimer une notice dans Zotero emporte ses enfants : la pièce jointe et
   *  l'annotation sont à elle. */
  const retirerLivre = <T,>(bib: T[]): T[] => bib.splice(0, 3);

  test("il laisse ses citations en place, et se marque", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    assert.equal(retrouver(db, "un passage surligné").length, 1);

    retirerLivre(bib);
    const r = await importer(db, client, "1", { ecrire: true });

    // Invariant 5 : rien ne se supprime en cascade depuis une source externe.
    assert.equal(retrouver(db, "un passage surligné").length, 1, "la citation est intacte");
    assert.equal(r.disparues.length, 1);
    assert.equal(r.disparues[0]!.cle, "LIVRE");
    assert.equal(r.disparues[0]!.citations, 1, "et on dit ce que ça coûte");
    // Ni le cache ni l'édition ne sont effacés : sans eux, la citation ne pourrait plus
    // dire d'où elle vient, ce que l'invariant 4 refuse.
    assert.equal(db.prepare("SELECT count(*) n FROM edition WHERE zotero_item_key = 'LIVRE'").get()!.n, 1);
    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    assert.deepEqual(disparus(db, "1").map((d) => d.cle), ["LIVRE"]);
  });

  test("une lecture vide ne veut pas dire que tout a disparu", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });

    // Le cas qu'on redoute : l'API répond, mais ne rend rien — coupure en route, clé
    // sans droits. Marquer toute la base disparue ne se rattrape pas en confiance :
    // l'utilisateur verrait toutes ses sources signalées perdues, sans raison de croire
    // que c'est l'outil qui se trompe.
    bib.length = 0;
    const r = await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(r.disparues, [], "rien n'est marqué");
    assert.match(r.disparitionsNonComparees ?? "", /aucun item/);
    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    assert.deepEqual(disparus(db, "1"), []);
    // Et le refus se raconte au lieu de faire échouer l'import : ce qui a été lu reste
    // bon, c'est la comparaison qui ne l'est pas.
    assert.equal(retrouver(db, "un passage surligné").length, 1);
  });

  test("une notice revenue cesse d'être marquée, même sans être redemandée", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    const garde = retirerLivre(bib);
    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(disparus(db, "1").map((d) => d.cle), ["LIVRE"]);

    // La notice revient, mais SANS son annotation — l'utilisateur a restauré le livre et
    // pas le surlignage. On ne redemande que les notices dont on a besoin : celle-ci ne
    // repasse donc pas par le cache, et sa marque ne se lèverait pas toute seule. C'est
    // exactement le cas pour lequel la levée est écrite ici.
    bib.unshift(...garde.slice(0, 2));
    const r = await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(r.revenues, ["LIVRE"]);
    assert.deepEqual(disparus(db, "1"), []);
  });

  test("une notice revenue avec son annotation se lève par le cache", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    const garde = retirerLivre(bib);
    await importer(db, client, "1", { ecrire: true });

    // Ici la notice est redemandée, donc le rapatriement lève la marque avant même la
    // comparaison. Ce qui compte est le RÉSULTAT, pas lequel des deux chemins l'a fait —
    // et les deux existent parce qu'aucun ne couvre l'autre.
    bib.unshift(...garde);
    await importer(db, client, "1", { ecrire: true });
    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    assert.deepEqual(disparus(db, "1"), []);
    assert.equal(retrouver(db, "un passage surligné").length, 1);
  });

  test("elle s'annonce avant d'être écrite", async (ctx) => {
    const bib = mouvante();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    retirerLivre(bib);

    const annonce = await importer(db, client, "1");
    assert.equal(annonce.disparues.length, 1);
    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    assert.deepEqual(disparus(db, "1"), [], "annoncé, pas écrit");
  });
});

describe("la note de lecture", () => {
  const avecCommentaire = () => [
    item({ key: "LIVRE", itemType: "book", title: "La République", date: "1932" }),
    item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
    item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight",
           annotationText: "un passage surligné", annotationComment: "à rapprocher de Rép. VII",
           annotationPageLabel: "76" }),
  ];

  test("elle est conservée, et pas seulement comptée", async (ctx) => {
    const bib = avecCommentaire();
    const { db, client } = await monterSur(ctx, bib);
    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(r.notes, 1);

    const { noteDeLecture } = await import("../../noyau/zotero/notes.ts");
    const version = retrouver(db, "un passage surligné")[0]!.version;
    // Elle était calculée par l'interprétation, comptée par l'import, et écrite nulle
    // part. La moitié d'une case était fausse depuis le début.
    assert.equal(noteDeLecture(db, version), "à rapprocher de Rép. VII");
  });

  test("elle n'entre jamais dans le texte cité", async (ctx) => {
    const bib = avecCommentaire();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });

    // Les mots du LECTEUR ne vont pas dans la bouche du texte cité — c'est l'invariant 1
    // dans son esprit, et c'est la moitié de la case qui, elle, était vraie.
    const t = retrouver(db, "un passage surligné")[0]!;
    assert.equal(t.texte, "un passage surligné");
    assert.equal(retrouver(db, "à rapprocher").length, 0,
                 "et elle n'est pas non plus indexée comme du texte de citation");

    // Ni dans ce qu'on colle : on colle la citation et sa référence, pas ce qu'on avait
    // griffonné en marge. La forme des données l'interdit — `Trouvee` ne porte pas la
    // note —, et une case le vérifie plutôt que de s'y fier.
    const { monter } = await import("../../noyau/rendu/sortie.ts");
    const { profil } = await import("../../noyau/rendu/profils.ts");
    const { rendus } = await monter(db, [t], { profil: profil("francais") });
    for (const forme of [rendus[0]!.plat, rendus[0]!.html, rendus[0]!.paragraphe.html])
      assert.equal(forme.includes("rapprocher"), false, forme);
  });

  test("elle suit ce que Zotero en fait", async (ctx) => {
    const bib = avecCommentaire();
    const { db, client } = await monterSur(ctx, bib);
    await importer(db, client, "1", { ecrire: true });
    const { noteDeLecture, notesDeLecture } = await import("../../noyau/zotero/notes.ts");
    const version = retrouver(db, "un passage surligné")[0]!.version;

    // Récrite dans Zotero : elle se rafraîchit comme la page et la couleur.
    (bib[2] as { data: Record<string, unknown> }).data.annotationComment = "finalement, non";
    await importer(db, client, "1", { ecrire: true });
    assert.equal(noteDeLecture(db, version), "finalement, non");

    // Effacée dans Zotero : elle s'efface. C'est une observation, pas un travail à nous —
    // ce qui devient nôtre est le `claim`, et il se pose par un geste délibéré.
    delete (bib[2] as { data: Record<string, unknown> }).data.annotationComment;
    await importer(db, client, "1", { ecrire: true });
    assert.equal(noteDeLecture(db, version), null);
    assert.deepEqual([...notesDeLecture(db, [version])], []);
    assert.deepEqual([...notesDeLecture(db, [])], [], "et rien ne se demande pour rien");
  });
});

describe("ce qu'une lecture permet de conclure sur ce qui manque", () => {
  /** Un client qui rend UNE page non intégrale — ce que fait une lecture incrémentale,
   *  qui ne rapporte que ce qui a changé. Le vrai client sait déjà le dire ; c'est de ne
   *  pas l'écouter qui serait le défaut. */
  const incrementale = (integral: boolean) => ({
    inchangee: false,
    source: async () => "local",
    async *items() {
      yield {
        items: [
          item({ key: "PDF", itemType: "attachment", contentType: "application/pdf" }),
          item({ key: "A1", itemType: "annotation", parentItem: "PDF",
                 annotationType: "highlight", annotationText: "un passage lu depuis" }),
        ].map((i) => ({ data: i.data })),
        version: 9, reprise: 0, integral,
      };
    },
  });

  const avecCache = (ctx: TestContext) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    // Une notice en cache que la lecture ne reverra PAS : si la comparaison avait lieu,
    // elle serait marquée disparue.
    db.prepare(`INSERT INTO zotero_item_cache
                  (zotero_library_id, zotero_item_key, zotero_item_version, fields_json, fetched_at)
                VALUES ('1', 'AILLEURS', 1, '{}', '2026-01-01T00:00:00.000Z')`).run();
    return db;
  };

  test("une lecture incrémentale ne fait disparaître personne", async (ctx) => {
    const db = avecCache(ctx);
    const r = await importer(db, incrementale(false) as never, "1", { ecrire: true });

    // La mine : une lecture qui ne rapporte que ce qui a changé, comparée à la base
    // entière, marquerait disparue TOUTE la bibliothèque inchangée.
    assert.equal(r.citations.creees, 1, "l'import fait son travail");
    assert.deepEqual(r.disparues, []);
    assert.match(r.disparitionsNonComparees ?? "", /intégrale/);
    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    assert.deepEqual(disparus(db, "1"), []);
  });

  test("une lecture intégrale, elle, conclut", async (ctx) => {
    const db = avecCache(ctx);
    const r = await importer(db, incrementale(true) as never, "1", { ecrire: true });
    assert.deepEqual(r.disparues.map((d) => d.cle), ["AILLEURS"]);
    assert.equal(r.disparitionsNonComparees, null);
  });

  test("« rien n'a changé » n'est pas « la bibliothèque est vide »", async (ctx) => {
    const db = avecCache(ctx);
    // Zéro page dans les deux cas, et deux sens opposés. Sans la distinction, la seconde
    // exécution d'un import incrémental crierait à la disparition générale.
    const rien = { inchangee: true, source: async () => "local",
                   async *items() { /* 304 : rien n'est servi */ } };
    const r = await importer(db, rien as never, "1", { ecrire: true });
    assert.deepEqual(r.disparues, []);
    assert.match(r.disparitionsNonComparees ?? "", /rien n'a changé/);

    const vide = { inchangee: false, source: async () => "local",
                   async *items() { /* lecture qui ne rend rien */ } };
    const v = await importer(db, vide as never, "1", { ecrire: true });
    assert.deepEqual(v.disparues, []);
    assert.match(v.disparitionsNonComparees ?? "", /aucun item/);
  });
});

describe("une bibliothèque de groupe", () => {
  /** La même bibliothèque, servie deux fois : un compte et un groupe qui portent le MÊME
   *  numéro et les mêmes clés. C'est le pire cas — rien, à part le type, ne les distingue. */
  const monterLesDeux = async (ctx: TestContext) => {
    const perso = await zoteroDEssai(BIBLIOTHEQUE);
    const groupe = await zoteroDEssai(BIBLIOTHEQUE);
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(async () => { await perso.arreter(); await groupe.arreter(); db.close(); });
    return {
      db,
      perso: new ClientZotero({ bibliotheque: "1", baseLocale: perso.base }),
      groupe: new ClientZotero({ bibliotheque: "1", type: "groups", baseLocale: groupe.base }),
    };
  };

  test("ses citations se rangent sous groups/<id>, à côté de celles du compte", async (ctx) => {
    const { db, perso, groupe } = await monterLesDeux(ctx);
    await importer(db, perso, "1", { ecrire: true });
    const r = await importer(db, groupe, "groups/1", { ecrire: true });
    assert.equal(r.citations.creees, 3, "rien n'est pris pour une citation du compte");

    assert.equal(retrouver(db, "μετα ταυτα").length, 2, "deux citations, une par bibliothèque");
    const portees = db.prepare(`SELECT origin_scope AS p, count(*) AS n FROM text_version
                                 GROUP BY origin_scope ORDER BY origin_scope`).all()
      .map((l) => `${l.p}:${l.n}`);
    assert.deepEqual(portees, ["1:3", "groups/1:3"]);
    // La notice du groupe a son édition, typée, et non celle du compte.
    const editions = db.prepare(`SELECT zotero_library_type AS t FROM edition
                                  WHERE zotero_item_key = 'LIVRE' ORDER BY t`).all().map((l) => l.t);
    assert.deepEqual(editions, ["groups", "users"]);
    const versions = db.prepare(`SELECT DISTINCT e.zotero_library_type AS t FROM text_version v
                                   JOIN edition e ON e.id = v.edition_id
                                  WHERE v.origin_scope = 'groups/1'`).all().map((l) => l.t);
    assert.deepEqual(versions, ["groups"], "une citation du groupe pend de l'édition du groupe");
    // Chaque lecture a son compteur.
    const etats = db.prepare("SELECT zotero_library_id AS b FROM zotero_sync_state ORDER BY b")
      .all().map((l) => l.b);
    assert.deepEqual(etats, ["1", "groups/1"]);

    // Et la réimportation retrouve les siennes.
    const encore = await importer(db, groupe, "groups/1", { ecrire: true });
    assert.equal(encore.citations.creees, 0);
    assert.equal(encore.citations.majes, 3);
  });

  test("une disparition dans le groupe ne marque pas la notice du compte", async (ctx) => {
    const perso = await zoteroDEssai(BIBLIOTHEQUE);
    const items = [...BIBLIOTHEQUE];
    const groupe = await zoteroDEssai(items);
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(async () => { await perso.arreter(); await groupe.arreter(); db.close(); });
    const cPerso = new ClientZotero({ bibliotheque: "1", baseLocale: perso.base });
    const cGroupe = new ClientZotero({ bibliotheque: "1", type: "groups", baseLocale: groupe.base });
    await importer(db, cPerso, "1", { ecrire: true });
    await importer(db, cGroupe, "groups/1", { ecrire: true });

    items.splice(0, 5); // le livre, son PDF et ses trois annotations
    const r = await importer(db, cGroupe, "groups/1", { ecrire: true });
    assert.deepEqual(r.disparues.map((d) => d.cle), ["LIVRE"]);
    // Deux : la troisième citation du groupe vient du PDF sans notice.
    assert.equal(r.disparues[0]!.citations, 2, "les citations du groupe, pas celles du compte");

    const { disparus } = await import("../../noyau/zotero/disparition.ts");
    assert.deepEqual(disparus(db, "1"), [], "la notice du compte n'a pas bougé");
    assert.deepEqual(disparus(db, "groups/1").map((d) => d.cle), ["LIVRE"]);
    assert.deepEqual(disparus(db).map((d) => d.cle), ["LIVRE"]);
  });

  test("une ligne d'avant la portée n'est adoptée que par le compte", async (ctx) => {
    const { db, groupe } = await monterLesDeux(ctx);
    // Une citation importée avant la migration 013 : portée vide. Avant elle, seule la
    // bibliothèque personnelle s'importait ; un groupe qui l'adopterait la volerait.
    db.prepare(`INSERT INTO passage (id) VALUES ('P0')`).run();
    db.prepare(`INSERT INTO text_version (id, passage_id, role, language, text_raw, authority,
                  origin, origin_key, origin_scope, is_base)
                VALUES ('V0','P0','original','und','ancien texte','unpublished_other',
                        'zotero_annotation','A1','',1)`).run();
    const annonce = await importer(db, groupe, "groups/1");
    assert.equal(annonce.citations.dejaLa, 0);
    await importer(db, groupe, "groups/1", { ecrire: true });
    const v0 = db.prepare("SELECT origin_scope AS p, text_raw AS t FROM text_version WHERE id = 'V0'").get()!;
    assert.equal(v0.p, "", "la ligne ancienne garde sa portée vide");
    assert.equal(v0.t, "ancien texte");
  });

  test("un groupe n'est pas un autre nom du compte", (ctx) => {
    const db = ouvrir(":memory:");
    migrer(db);
    ctx.after(() => db.close());
    db.prepare(`INSERT INTO zotero_item_cache (zotero_library_id, zotero_item_key,
                  zotero_item_version, fields_json, fetched_at) VALUES ('29797','ABCD',1,'{}','now')`).run();
    assert.deepEqual(autresBibliotheques(db, "groups/4321"), []);
  });
});

describe("la mise en forme venue de Zotero", () => {
  const avec = (texte: string) => [
    item({ key: "LIVRE", itemType: "book", title: "Études" }),
    item({ key: "PDF", itemType: "attachment", contentType: "application/pdf", parentItem: "LIVRE" }),
    item({ key: "A1", itemType: "annotation", parentItem: "PDF", annotationType: "highlight", annotationText: texte }),
  ];
  const version = (db: Parameters<typeof marquesDe>[0]) =>
    db.prepare("SELECT id, text_raw AS texte FROM text_version").get() as { id: string; texte: string };

  test("elle entre, un réimport ne la double pas, et ce qu'on a surligné reste", async (ctx) => {
    const items = avec("le <i>Cratyle</i> de Platon");
    const { db, client } = await monterSur(ctx, items);
    await importer(db, client, "1", { ecrire: true });
    const { id, texte } = version(db);
    assert.equal(texte, "le Cratyle de Platon");
    assert.deepEqual(marquesDe(db, id).posees, [{ kind: "italic", debut: 3, fin: 10 }]);
    // La section d'Ibid dans Zotero la reçoit, et « revenir à ce texte » la rendrait.
    assert.deepEqual(citationsDeLaNotice(db, "1", "LIVRE")[0]!.marques, [{ kind: "italic", debut: 3, fin: 10 }]);
    corriger(db, id, "le Cratyle, de Platon");
    assert.deepEqual(aModifier(db, id).versions[0]!.importe!.marques, [{ kind: "italic", debut: 3, fin: 10 }]);
    corriger(db, id, texte);

    poserMarques(db, id, [{ kind: "italic", debut: 3, fin: 10 }, { kind: "highlight", debut: 0, fin: 2 }]);
    await importer(db, client, "1", { ecrire: true });
    assert.equal(marquesDe(db, id).posees.length, 2);

    // L'italique ôté ici à la main ne revient pas tant que Zotero n'a pas changé d'avis.
    poserMarques(db, id, [{ kind: "highlight", debut: 0, fin: 2 }]);
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(marquesDe(db, id).posees, [{ kind: "highlight", debut: 0, fin: 2 }]);

    (items[2] as { data: Record<string, unknown> }).data.annotationText = "le Cratyle de <i>Platon</i>";
    await importer(db, client, "1", { ecrire: true });
    assert.deepEqual(marquesDe(db, id).posees.map((m) => [m.kind, m.debut]).sort(), [["highlight", 0], ["italic", 14]]);
  });

  test("une base d'avant, où les balises se lisaient, se répare au réimport sans crier au changement", async (ctx) => {
    const { db, client } = await monterSur(ctx, avec("le <i>Cratyle</i>"));
    await importer(db, client, "1", { ecrire: true });
    const { id } = version(db);
    db.prepare("UPDATE text_version SET text_raw = 'le <i>Cratyle</i>' WHERE id = ?").run(id);
    db.prepare("UPDATE zotero_annotation SET texte_importe = 'le <i>Cratyle</i>', imported_formats = NULL").run();
    db.prepare("DELETE FROM text_format").run();
    const r = await importer(db, client, "1", { ecrire: true });
    assert.equal(version(db).texte, "le Cratyle");
    assert.deepEqual(marquesDe(db, id).posees, [{ kind: "italic", debut: 3, fin: 10 }]);
    assert.doesNotMatch(JSON.stringify(r), /<i>/);
  });
});
