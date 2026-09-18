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

import { ClientZotero, expliquer, type Config } from "./client.ts";

export type Compte = {
  source: string;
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
    /** Annotations dont la forme ne correspond pas à ce que le cadrage supposait.
     *  C'est le chiffre qui compte : zéro confirme le mapping, le reste l'infirme. */
    inattendues: number;
  };
  pieces: { total: number; parFormat: Record<string, number> };
};

const compter = (r: Record<string, number>, c: unknown) => {
  const k = typeof c === "string" && c !== "" ? c : "(absent)";
  r[k] = (r[k] ?? 0) + 1;
};

export async function reconnaitre(cfg: Config): Promise<Compte> {
  const client = new ClientZotero(cfg);
  const source = await client.source();
  const compte: Compte = {
    source,
    constat: source === "local" ? null : expliquer(client.raison, client.baseLocale),
    version: 0, reprises: 0, items: 0, parType: {},
    annotations: { total: 0, parType: {}, avecLibellePage: 0, avecCommentaire: 0,
                   avecTexte: 0, couleurs: {}, inattendues: 0 },
    pieces: { total: 0, parFormat: {} },
  };

  for await (const page of client.items()) {
    // Une reprise remet les compteurs à zéro : la passe précédente portait sur un
    // état de la bibliothèque qui n'existe plus.
    if (page.reprise > compte.reprises) {
      compte.reprises = page.reprise;
      Object.assign(compte, { items: 0, parType: {},
        annotations: { total: 0, parType: {}, avecLibellePage: 0, avecCommentaire: 0,
                       avecTexte: 0, couleurs: {}, inattendues: 0 },
        pieces: { total: 0, parFormat: {} } });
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
      }
    }
  }
  return compte;
}

function rendre(c: Compte): string {
  const liste = (r: Record<string, number>, n = 8) =>
    Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, n)
      .map(([k, v]) => `    ${String(v).padStart(6)}  ${k}`).join("\n") || "    (aucun)";
  const a = c.annotations;
  const part = (n: number) => a.total ? ` (${Math.round((n / a.total) * 100)} %)` : "";
  return [
    `Source      ${c.source}${c.reprises ? `  — ${c.reprises} reprise(s), la bibliothèque bougeait` : ""}`,
    ...(c.constat ? [`            API locale écartée : ${c.constat}`] : []),
    `Version     ${c.version}`,
    `Items       ${c.items}`,
    "",
    "Par type",
    liste(c.parType),
    "",
    `Annotations ${a.total}`,
    `  avec texte          ${a.avecTexte}${part(a.avecTexte)}`,
    `  avec libellé de page ${a.avecLibellePage}${part(a.avecLibellePage)}   ← ce que ZOT-2 rattache`,
    `  avec commentaire    ${a.avecCommentaire}${part(a.avecCommentaire)}   ← va dans la note, jamais dans le texte`,
    `  de forme inattendue ${a.inattendues}${part(a.inattendues)}   ← doit être à zéro`,
    "  par type",
    liste(a.parType),
    "  par couleur",
    liste(a.couleurs),
    "",
    `Pièces jointes ${c.pieces.total}`,
    liste(c.pieces.parFormat),
  ].join("\n");
}

if (process.argv[1] && import.meta.filename === (await import("node:path")).resolve(process.argv[1])) {
  const arg = (n: string) => {
    const i = process.argv.indexOf(`--${n}`);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const bibliotheque = arg("bibliotheque");
  if (!bibliotheque) {
    console.error(
      "usage : reconnaissance --bibliotheque <id> [--groupe] [--json]\n\n" +
      "  L'identifiant est celui qui apparaît sur zotero.org/settings/keys.\n" +
      "  Zotero ouvert, la lecture passe par l'API locale et ne demande aucune clé.\n" +
      "  Zotero fermé, poser la clé dans SITACION_ZOTERO_KEY.\n\n" +
      "  Aucune écriture : ni dans Zotero, ni dans une base.");
    process.exit(2);
  }
  const compte = await reconnaitre({
    bibliotheque,
    type: process.argv.includes("--groupe") ? "groups" : "users",
    cle: process.env.SITACION_ZOTERO_KEY,
  });
  console.log(process.argv.includes("--json") ? JSON.stringify(compte, null, 2) : rendre(compte));
}
