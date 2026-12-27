// REN-1 — la mise en forme d'une citation, portée jusqu'à la sortie.
//
// Ce qui sort : l'italique et le gras de l'auteur, et l'italique de celui qui cite. Le
// surlignage n'en est JAMAIS : c'est un repère de lecture, et il ne franchit pas cette
// ligne. Un seul endroit le dit, `SORTANTES`, et toutes les sorties passent par lui.

import type { Marque } from "../modele/mise-en-forme.ts";
import { base } from "../typo/langue.ts";
import { echapper } from "./docx.ts";

const SORTANTES = { italic: "i", emphasis_added: "i", bold: "b" } as const;

/** Ce que le rendu pose ou convertit de lui-même : les blancs autour des signes doubles, et
 *  les isolants directionnels. Tout le reste traverse, dans l'ordre. */
const POSES = /[ \t\u00A0\u202F\u2068\u2069]/;

/** Les marques du texte SOURCE, recomptées sur le texte rendu.
 *
 *  Le profil ajoute des insécables, donc décale les bornes. Mais il ne touche qu'à des
 *  blancs : le n-ième signe qui n'en est pas un est le même des deux côtés, et c'est lui
 *  qui sert de repère. Une marque qui ne couvre que des blancs disparaît. */
export function surLeRendu(source: string, rendu: string, marques: readonly Marque[]): Marque[] {
  if (!marques.length) return [];
  const places: number[] = [];
  [...rendu].forEach((c, i) => { if (!POSES.test(c)) places.push(i); });
  const rangs: number[] = [0];
  for (const c of source) rangs.push(rangs.at(-1)! + (POSES.test(c) ? 0 : 1));
  return marques.flatMap((m) => {
    const premier = rangs[m.debut]!, dernier = rangs[m.fin]! - 1;
    return dernier < premier ? []
      : [{ kind: m.kind, debut: places[premier]!, fin: places[dernier]! + 1 }];
  });
}

/** Le texte échappé, avec ses `<i>` et ses `<b>` — le HTML restreint que `docx.ts` lit, et
 *  que Word consomme au collage. Découpé à chaque borne, donc jamais mal emboîté. */
export function baliser(texte: string, marques: readonly Marque[] = []): string {
  const dehors = marques.filter((m) => m.kind in SORTANTES) as
    Array<Marque & { kind: keyof typeof SORTANTES }>;
  if (!dehors.length) return echapper(texte);
  const points = [...texte];
  const bornes = [...new Set([0, points.length, ...dehors.flatMap((m) => [m.debut, m.fin])])].sort((a, b) => a - b);
  return bornes.slice(0, -1).map((debut, i) => {
    const fin = bornes[i + 1]!;
    const ici = new Set(dehors.filter((m) => m.debut <= debut && m.fin >= fin).map((m) => SORTANTES[m.kind]));
    return ["b", "i"].reduce((s, b) => (ici.has(b as "b" | "i") ? `<${b}>${s}</${b}>` : s),
                             echapper(points.slice(debut, fin).join("")));
  }).join("");
}

const MENTIONS: Record<string, string> = {
  fr: "je souligne", en: "emphasis added", de: "Hervorhebung von mir",
  it: "corsivo mio", es: "la cursiva es mía",
};

/** « je souligne », quand celui qui cite a ajouté son italique — sinon rien. Dans la langue
 *  de l'appareil critique : celle du style, et le français sans style. */
export const mentionDeSoulignement = (marques: readonly Marque[] | undefined, langue: string): string | null =>
  marques?.some((m) => m.kind === "emphasis_added") ? MENTIONS[base(langue)] ?? MENTIONS.en! : null;
