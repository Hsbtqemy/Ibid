// REN-1 — une SUITE de notes, et non une note.
//
// « Ibid. » n'est pas une propriété d'une citation : c'est une propriété de sa place
// dans un document. Le moteur CSL ne peut la calculer que s'il a vu la note d'avant,
// et il ne l'a vue que s'il est le même moteur. `reference.ts` en crée un par appel,
// exprès — un moteur partagé par des rendus indépendants produirait des « Ibid. » sans
// document pour les justifier, c'est-à-dire un « Ibid. » faux dans un presse-papier.
//
// Ce module est l'autre moitié : un moteur tenu pour toute la suite, un `noteIndex` par
// note, et `position` qui devient calculable. C'est le mot dont le projet porte le nom.
//
// ─── Ce que le document de Zotero a appris ───────────────────────────────────
//
// Trois notes sur le même article : la référence entière, puis « Ibid., p. 12 », puis
// « Ibid. » tout court. La troisième ne répète pas la page parce que le locator est le
// MÊME qu'à la note d'avant — `position="ibid"` et non `ibid-with-locator`. C'est la
// règle de CSL, et `tests/rendu/style-reel.test.ts` la tient contre le document réel.
//
// ─── Deux moteurs, un par format ─────────────────────────────────────────────
//
// `processCitationCluster` enregistre la grappe dans le moteur. Rejouer la suite après
// un `setOutputFormat` l'enregistrerait deux fois, et la seconde note se croirait
// quatrième. Un moteur par format est le seul montage qui ne demande pas de démontrer
// qu'un état interne se rejoue.
//
// ─── L'identité, qui décide de tout ──────────────────────────────────────────
//
// Deux notes sont « le même ouvrage » quand leurs notices portent le même `id`. Une
// notice SANS `id` ne peut donc pas prendre l'identifiant de repli d'un autre : ce que
// `reference.ts` peut se permettre — un rendu, un moteur — devient ici un « Ibid. »
// entre deux ouvrages différents. Chaque notice sans `id` reçoit le sien.

import { moteurCsl, monterLeMoteur, type Moteur } from "./moteur.ts";
import { locale } from "./locales.ts";
import { lieuCsl, nettoyer } from "./reference.ts";

/** Une note à rendre : une notice, et le lieu qu'on cite dedans. */
export type Note = {
  item: Record<string, unknown>;
  locator?: string | null;
  /** Ce qui suit la référence, dans la même note : « , je souligne ». */
  suffixe?: string | null;
  typeLocator?: string | null;
};

export type NoteRendue = { note: string; noteHtml: string; noteRtf?: string };

/** Les notices, avec un identifiant garanti distinct quand elles n'en portent pas. */
function identifier(notes: readonly Note[]):
    { ids: string[]; notices: Map<string, Record<string, unknown>> } {
  const notices = new Map<string, Record<string, unknown>>();
  const ids = notes.map((n, i) => {
    const propre = n.item.id;
    // `String(undefined)` vaudrait « undefined » pour tout le monde : c'est exactement
    // le repli commun qu'il ne faut pas ici.
    const id = propre === undefined || propre === null || propre === ""
      ? `ibid:note-${i}` : String(propre);
    // La notice est posée sous son identifiant ; si deux notes portent le même, c'est
    // qu'elles citent le même ouvrage, et la seconde ne doit rien écraser.
    if (!notices.has(id)) notices.set(id, { ...n.item, id });
    return id;
  });
  return { ids, notices };
}

/** Rend une suite de notes dans l'ordre du document, avec « Ibid. » là où il va.
 *
 *  L'ordre du tableau EST l'ordre des notes : le `noteIndex` en découle, et c'est lui
 *  que Zotero écrit dans son champ. Rendre la même suite deux fois donne le même
 *  résultat ; rendre une note seule ne donne jamais d'« Ibid. ». */
export async function suiteDeNotes(
  notes: readonly Note[], styleXml: string, o: { rtf?: boolean } = {},
): Promise<NoteRendue[]> {
  if (notes.length === 0) return [];
  const CSL = await moteurCsl();
  const { ids, notices } = identifier(notes);
  const sys = {
    retrieveLocale: (etiquette: string) => locale(etiquette),
    retrieveItem: (demande: string) => notices.get(demande),
  };

  // `prevue` se laisse renseigner par le moteur, pas deviner par une expression
  // régulière sur le XML : c'est lui qui décide, et lui seul.
  let prevue = false;
  const rendre = (format: string): string[] => {
    const moteur: Moteur = monterLeMoteur(CSL, sys, styleXml);
    moteur.setOutputFormat(format);
    const sorties: string[] = new Array(notes.length).fill("");
    const avant: [string, number][] = [];
    notes.forEach((n, i) => {
      const lieu = lieuCsl(n.locator, n.typeLocator);
      const grappe = {
        citationID: `ibid-${i}`,
        citationItems: [{ id: ids[i]!, ...(lieu ?? {}), ...(n.suffixe ? { suffix: n.suffixe } : {}) }],
        // Une note par appel de note : c'est ce que `noteType=1` veut dire dans les
        // préférences qu'un document Word porte, et ce que les styles à notes attendent.
        properties: { noteIndex: i + 1 },
      };
      // Le premier membre est un état de mise à jour dont on n'a rien à faire ; les
      // mises à jour sont dans le second, et il peut en porter plus d'une.
      const [, majs] = moteur.processCitationCluster(grappe, avant.slice(), []);
      for (const [rang, texte] of majs)
        if (rang >= 0 && rang < sorties.length) sorties[rang] = texte.trim();
      avant.push([`ibid-${i}`, i + 1]);
    });
    return sorties;
  };

  const texte = rendre("text");
  const html = rendre("html");
  // Un moteur de plus, donc une analyse de style de plus : on ne la paie que si le
  // format sert. Le RTF ne sert qu'à un champ de citation.
  const rtf = o.rtf ? rendre("rtf") : null;
  return notes.map((_, i) => ({
    note: texte[i]!, noteHtml: html[i]!, ...(rtf ? { noteRtf: rtf[i]! } : {}),
  }));
}

/** La bibliographie des ouvrages cités, telle que le style la veut.
 *
 *  Elle ne se calcule PAS avec le moteur de la suite, et la raison n'est pas l'économie.
 *  Une bibliographie est un ENSEMBLE d'ouvrages, trié par le style ; une suite de notes
 *  est une séquence, et elle se coupe à chaque notice absente du cache. Deux segments
 *  donneraient deux bibliographies triées chacune de son côté, et les recoller ne les
 *  trierait pas. Un seul moteur sur tous les ouvrages, donc, où `position` n'a aucun
 *  rôle à jouer.
 *
 *  Deux façons de ne rien rendre, et elles ne se disent pas pareil : un style SANS
 *  `<bibliography>` n'en prévoit aucune — le moteur répond `false` —, tandis qu'un style
 *  qui en prévoit une mais n'a aucun ouvrage à y mettre répond une liste vide. Les
 *  confondre faisait dire à la commande « ce style ne prévoit pas de bibliographie »
 *  quand la vraie raison était qu'aucune notice n'était au cache, et qu'elle venait de
 *  le dire deux lignes plus haut. D'où `prevue`, qui n'est pas une commodité. */
export async function bibliographieDe(
  items: readonly Record<string, unknown>[], styleXml: string,
): Promise<{ entrees: string[]; entreesHtml: string[]; prevue: boolean }> {
  const CSL = await moteurCsl();
  const notices = new Map<string, Record<string, unknown>>();
  const ids: string[] = [];
  items.forEach((item, i) => {
    const propre = item.id;
    const id = propre === undefined || propre === null || propre === ""
      ? `ibid:ouvrage-${i}` : String(propre);
    if (!notices.has(id)) { notices.set(id, { ...item, id }); ids.push(id); }
  });
  const sys = {
    retrieveLocale: (etiquette: string) => locale(etiquette),
    retrieveItem: (demande: string) => notices.get(demande),
  };

  // `prevue` se laisse renseigner par le moteur, pas deviner par une expression
  // régulière sur le XML : c'est lui qui décide, et lui seul.
  let prevue = false;
  const rendre = (format: string): string[] => {
    const moteur = monterLeMoteur(CSL, sys, styleXml);
    moteur.updateItems(ids);
    moteur.setOutputFormat(format);
    const faite = moteur.makeBibliography();
    if (faite === false) return [];
    prevue = true;
    return faite[1].map((e) => nettoyer(e));
  };

  // Sans aucun ouvrage, un seul moteur suffit : il n'y a rien à rendre, seulement à
  // savoir si le style en prévoyait une.
  if (items.length === 0) { rendre("text"); return { entrees: [], entreesHtml: [], prevue }; }
  const entrees = rendre("text");
  return { entrees, entreesHtml: rendre("html"), prevue };
}
