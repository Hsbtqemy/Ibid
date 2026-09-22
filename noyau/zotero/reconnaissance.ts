// ZOT-1 — la reconnaissance.
//
// Une lecture, un compte rendu, et rien d'autre : aucune écriture, ni dans Zotero ni
// dans une base. Elle existe pour répondre aux questions dont dépendent les chantiers
// suivants, et auxquelles aucun raisonnement ne peut répondre à la place d'une
// bibliothèque réelle :
//
//   · le gisement d'annotations est-il celui qu'on suppose ?
//   · combien portent un libellé de page, qui est ce que ZOT-2 rattache ?
//   · combien portent un commentaire, qui va dans la note et jamais dans le texte ?
//   · quelles couleurs, qui deviendront des tags libres ?
//   · et surtout : les noms de champs sont-ils ceux qu'on attend ? Le cadrage disait
//     qu'ils n'avaient pas été confirmés. Cette commande le confirme ou l'infirme, au
//     lieu de le supposer.
//
// Elle compte donc aussi ce qu'elle ne reconnaît PAS, ce qui est le plus utile des
// deux : un champ absent se verrait, un champ renommé passerait inaperçu.

import { ClientZotero, expliquer, type Config, verifierBibliotheque, CleAbsente, cleZotero }
  from "./client.ts";

export type Compte = {
  source: string;
  /** Ce que l'API DÉCLARE contenir, à comparer à ce que notre parcours a vu. */
  declare: { items: number | null; annotations: number | null };
  /** Ce qui a été constaté sur l'API locale quand on ne l'a pas retenue. */
  constat: string | null;
  version: number;
  reprises: number;
  items: number;
  parType: Record<string, number>;
  annotations: {
    total: number;
    parType: Record<string, number>;
    avecLibellePage: number;
    avecCommentaire: number;
    avecTexte: number;
    couleurs: Record<string, number>;
    /** Les NOMS de champs portés par les annotations, et combien en portent chacun.
     *  C'est ce qui confirme ou infirme le mapping, et aucune valeur n'en sort. */
    champs: Record<string, number>;
    /** Annotations dont la forme ne correspond pas à ce que le cadrage supposait.
     *  C'est le chiffre qui compte : zéro confirme le mapping, le reste l'infirme. */
    inattendues: number;
  };
  pieces: { total: number; parFormat: Record<string, number> };
  /** Les notes. Là où l'annotation manque, c'est là que les citations peuvent vivre —
   *  et rien dans le cadrage ne les avait regardées. Des COMPTES uniquement : aucun
   *  contenu ne sort d'ici, ni à l'écran ni ailleurs. */
  notes: {
    total: number;
    rattachees: number;
    autonomes: number;
    avecCitation: number;
    avecPage: number;
    avecTags: number;
    parLongueur: Record<string, number>;
  };
};

const SANS_BALISES = /<[^>]*>/g;
const CITATION = /<blockquote[\s>]/i;
// « p. 12 », « pp. 12-14 », « page 12 » : la marque d'une note qui situe ce qu'elle cite.
const PAGE = /\b(?:pp?\.|pages?)\s*\d/i;
const tranche = (n: number) =>
  n === 0 ? "vide" : n < 80 ? "moins de 80 signes" : n < 400 ? "80 à 400" :
  n < 2000 ? "400 à 2 000" : "plus de 2 000 signes";

const compter = (r: Record<string, number>, c: unknown) => {
  const k = typeof c === "string" && c !== "" ? c : "(absent)";
  r[k] = (r[k] ?? 0) + 1;
};

export async function reconnaitre(cfg: Config): Promise<Compte> {
  const client = new ClientZotero(cfg);
  const source = await client.source();
  const compte: Compte = {
    source,
    declare: {
      items: await client.compter(),
      annotations: await client.compter({ itemType: "annotation" }),
    },
    constat: source === "local" ? null : expliquer(client.raison, client.baseLocale, client.cible),
    version: 0, reprises: 0, items: 0, parType: {},
    annotations: { total: 0, parType: {}, avecLibellePage: 0, avecCommentaire: 0,
                   avecTexte: 0, couleurs: {}, champs: {}, inattendues: 0 },
    pieces: { total: 0, parFormat: {} },
    notes: { total: 0, rattachees: 0, autonomes: 0, avecCitation: 0, avecPage: 0,
             avecTags: 0, parLongueur: {} },
  };

  for await (const page of client.items()) {
    // Une reprise remet les compteurs à zéro : la passe précédente portait sur un
    // état de la bibliothèque qui n'existe plus.
    if (page.reprise > compte.reprises) {
      compte.reprises = page.reprise;
      Object.assign(compte, { items: 0, parType: {},
        annotations: { total: 0, parType: {}, avecLibellePage: 0, avecCommentaire: 0,
                       avecTexte: 0, couleurs: {}, champs: {}, inattendues: 0 },
        pieces: { total: 0, parFormat: {} },
        notes: { total: 0, rattachees: 0, autonomes: 0, avecCitation: 0, avecPage: 0,
                 avecTags: 0, parLongueur: {} } });
    }
    compte.version = page.version;

    for (const brut of page.items) {
      compte.items++;
      const d = (brut as { data?: Record<string, unknown> })?.data ?? {};
      const type = d.itemType;
      compter(compte.parType, type);

      if (type === "annotation") {
        const a = compte.annotations;
        a.total++;
        // Le recensement des NOMS : c'est la seule façon de voir un champ renommé ou
        // un champ qu'on ignorait. Les valeurs ne sortent jamais d'ici.
        for (const [nom, valeur] of Object.entries(d))
          if (valeur !== null && valeur !== undefined && valeur !== "" &&
              !(Array.isArray(valeur) && valeur.length === 0))
            a.champs[nom] = (a.champs[nom] ?? 0) + 1;
        compter(a.parType, d.annotationType);
        compter(a.couleurs, d.annotationColor);
        if (typeof d.annotationPageLabel === "string" && d.annotationPageLabel !== "") a.avecLibellePage++;
        if (typeof d.annotationComment === "string" && d.annotationComment !== "") a.avecCommentaire++;
        if (typeof d.annotationText === "string" && d.annotationText !== "") a.avecTexte++;
        // Une annotation dont aucun des champs attendus n'est présent n'est pas une
        // annotation vide : c'est un mapping faux.
        if (d.annotationType === undefined && d.annotationText === undefined) a.inattendues++;
      } else if (type === "attachment") {
        compte.pieces.total++;
        compter(compte.pieces.parFormat, d.contentType);
      } else if (type === "note") {
        const n = compte.notes;
        const html = typeof d.note === "string" ? d.note : "";
        n.total++;
        if (d.parentItem) n.rattachees++; else n.autonomes++;
        if (CITATION.test(html)) n.avecCitation++;
        if (PAGE.test(html)) n.avecPage++;
        if (Array.isArray(d.tags) && d.tags.length > 0) n.avecTags++;
        compter(n.parLongueur, tranche(html.replace(SANS_BALISES, "").trim().length));
      }
    }
  }
  return compte;
}

/** Ce que ZOT-2 suppose trouver. Le reste n'est pas une erreur : c'est ce que le
 *  cadrage ne connaissait pas, et c'est souvent le plus instructif. */
const ATTENDUS = new Set([
  "itemType", "key", "version", "parentItem", "tags", "relations", "dateAdded", "dateModified",
  "annotationType", "annotationText", "annotationComment", "annotationColor", "annotationPageLabel",
]);

const champsAnnotation = (champs: Record<string, number>): string => {
  const lignes = Object.entries(champs).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (lignes.length === 0) return "    (aucune annotation)";
  return lignes.map(([nom, n]) =>
    `    ${String(n).padStart(6)}  ${nom.padEnd(24)}${ATTENDUS.has(nom) ? "attendu" : "← non cadré"}`).join("\n");
};

function rendre(c: Compte): string {
  const liste = (r: Record<string, number>, n = 8) => {
    const tout = Object.entries(r).sort((a, b) => b[1] - a[1]);
    const montres = tout.slice(0, n);
    // Dire ce qu'on ne montre pas : un total qui ne retombe pas sur ses pieds fait
    // douter du compte entier, et on ne saurait pas que la faute est à l'affichage.
    const reste = tout.slice(n).reduce((s, [, v]) => s + v, 0);
    return [
      ...montres.map(([k, v]) => `    ${String(v).padStart(6)}  ${k}`),
      ...(reste ? [`    ${String(reste).padStart(6)}  (${tout.length - n} autres types)`] : []),
    ].join("\n") || "    (aucun)";
  };
  const a = c.annotations, n = c.notes;
  const part = (v: number) => a.total ? ` (${Math.round((v / a.total) * 100)} %)` : "";
  const partN = (v: number) => n.total ? ` (${Math.round((v / n.total) * 100)} %)` : "";
  return [
    `Source      ${c.source}${c.reprises ? `  — ${c.reprises} reprise(s), la bibliothèque bougeait` : ""}`,
    ...(c.constat ? [`            API locale écartée : ${c.constat}`] : []),
    `Version     ${c.version}`,
    `Items       ${c.items}` +
      (c.declare.items !== null && c.declare.items !== c.items
        ? `   ⚠ l'API en déclare ${c.declare.items} : la lecture est incomplète`
        : c.declare.items !== null ? "   (conforme à ce que l'API déclare)" : ""),
    "",
    "Par type",
    liste(c.parType, 20),
    "",
    `Annotations ${a.total}` +
      (c.declare.annotations !== null
        ? `   — l'API en déclare ${c.declare.annotations}`
        : "   — l'API ne sait pas les compter par ce filtre"),
    `  avec texte          ${a.avecTexte}${part(a.avecTexte)}`,
    `  avec libellé de page ${a.avecLibellePage}${part(a.avecLibellePage)}   ← ce que ZOT-2 rattache`,
    `  avec commentaire    ${a.avecCommentaire}${part(a.avecCommentaire)}   ← va dans la note, jamais dans le texte`,
    `  de forme inattendue ${a.inattendues}${part(a.inattendues)}   ← doit être à zéro`,
    "  par type",
    liste(a.parType),
    "  par couleur",
    liste(a.couleurs),
    "  champs observés — noms seulement, aucune valeur",
    champsAnnotation(a.champs),
    "",
    `Notes        ${n.total}`,
    `  rattachées à un item ${n.rattachees}   ·   autonomes ${n.autonomes}`,
    `  contenant une citation en bloc ${n.avecCitation}${partN(n.avecCitation)}`,
    `  mentionnant une page           ${n.avecPage}${partN(n.avecPage)}`,
    `  portant des tags               ${n.avecTags}${partN(n.avecTags)}`,
    "  par longueur",
    liste(n.parLongueur),
    "",
    `Pièces jointes ${c.pieces.total}`,
    liste(c.pieces.parFormat),
  ].join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const { lecteur, valeurFacultative, drapeau } = await import("../modele/entree.ts");
  const arg = lecteur(process.argv);
  const bibliotheque = arg("bibliotheque");
  if (!bibliotheque) {
    console.error(
      "usage : reconnaissance --bibliotheque ID [--groupe] [--json]\n" +
      "        reconnaissance --bibliotheque ID --csl [CLE_ITEM]\n\n" +
      "  --csl montre ce que Zotero rend en CSL-JSON : c'est cette forme, et non la\n" +
      "  sienne, qu'un moteur CSL sait lire. Sans clé, la première notice venue.\n\n" +
      "  L'identifiant est celui qui apparaît sur zotero.org/settings/keys.\n" +
      "  Zotero ouvert, la lecture passe par l'API locale et ne demande aucune clé.\n" +
      "  Zotero fermé, poser la clé dans IBID_ZOTERO_KEY.\n\n" +
      "  Aucune écriture : ni dans Zotero, ni dans une base.");
    process.exit(2);
  }
  const type = drapeau(process.argv, "groupe") ? "groups" : "users";
  const plainte = verifierBibliotheque(bibliotheque, type);
  if (plainte) { console.error(plainte); process.exit(2); }
  // Une sonde à part, qui ne compte rien : elle montre ce que l'API rend en CSL-JSON
  // pour UNE notice, parce que la forme exacte de cette réponse décide de tout ce que
  // REN-1 fera du moteur CSL — et qu'elle ne se devine pas.
  // `--csl` sans valeur prend la première notice venue : la question porte sur la forme
  // de la réponse, pas sur son contenu.
  const veutCsl = drapeau(process.argv, "csl");
  // `--csl` prend une clé OU rien : le lecteur strict refuserait `--csl` seul, qui est
  // l'usage principal. La facultativité se déclare, elle ne se subit pas.
  const cleCsl = valeurFacultative(process.argv, "csl");
  if (veutCsl) {
    const { csljson, csljsonJoint } = await import("./csljson.ts");
    const client = new ClientZotero({ bibliotheque, type, cle: cleZotero() });
    const item = cleCsl && !cleCsl.startsWith("--") ? cleCsl : undefined;
    // Les deux voies, montrées côte à côte : l'une remplace la réponse par du CSL-JSON,
    // l'autre en joint une part à la réponse normale. Laquelle répond, et ce qu'elle
    // rend, est justement ce qu'on cherche à savoir.
    for (const [nom, aller] of [["format=csljson", csljson], ["include=csljson", csljsonJoint]] as const) {
      console.log(`\n── ${nom} ─────────────────────────────`);
      try {
        console.log(JSON.stringify(await aller(client, item), null, 2));
      } catch (e) {
        if (e instanceof CleAbsente) { console.error(e.message); break; }
        // Un refus est un résultat : c'est lui qui dit que cette voie n'existe pas ici.
        console.error(`refusé — ${(e as Error).message}`);
      }
    }
    // Pas de `process.exit` ici : sous Windows, couper le processus pendant qu'il reste
    // des descripteurs en vol fait abandonner libuv sur une assertion (`UV_HANDLE_CLOSING`)
    // — un plantage dont la cause n'a rien à voir avec ce qui s'affiche juste avant.
  } else {
    const compte = await reconnaitre({
    bibliotheque,
    type,
    cle: cleZotero(),
  }).catch((e: unknown) => {
    if (!(e instanceof CleAbsente)) throw e;
    console.error(e.message);
    process.exit(1);
  });
    console.log(drapeau(process.argv, "json") ? JSON.stringify(compte, null, 2) : rendre(compte));
  }
}
