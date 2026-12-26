// Les types de `marques.js`, pour les essais — voir `vue.d.ts`.

export type Marque = { kind: "italic" | "bold" | "emphasis_added" | "highlight"; debut: number; fin: number };

export const BITS: Record<Marque["kind"], number>;
export function masquesDe(texte: string, marques?: readonly Marque[]): number[];
export function marquesDepuis(texte: string, masques: readonly number[]): Marque[];
export function morceaux(texte: string, masques: readonly number[]): Array<{ texte: string; masque: number }>;
export function basculer(texte: string, masques: readonly number[], debut: number, fin: number, kind: Marque["kind"]): number[];
