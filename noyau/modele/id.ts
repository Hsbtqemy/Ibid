// Identifiants du noyau — ULID.
//
// Pourquoi pas un auto-incrément : le mobile écrira, puisque l'état de révision
// change à chaque carte, et deux appareils hors ligne créeraient tous deux la ligne
// 42. Il faut donc un identifiant généré localement et globalement unique.
//
// Pourquoi pas UUIDv4 : son désordre fragmente l'index. Un ULID porte
// l'horodatage en tête, donc les insertions restent locales dans l'arbre B et les
// identifiants s'ordonnent dans le temps sans colonne supplémentaire.

// Base 32 de Crockford : ni I, ni L, ni O, ni U — rien qui se confonde à la lecture
// ou se transforme en juron par accident.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const TEMPS = 10; // 48 bits d'horodatage
const ALEA = 16; //  80 bits de hasard

function encoderTemps(ms: number): string {
  let s = "";
  for (let i = TEMPS - 1; i >= 0; i--) {
    s = ALPHABET[ms % 32] + s;
    ms = Math.floor(ms / 32);
  }
  return s;
}

function encoderAlea(octets: Uint8Array): string {
  let s = "";
  for (const o of octets) s += ALPHABET[o % 32];
  return s;
}

// Incrémente la partie aléatoire, en base 32, en propageant la retenue. Sert à
// garder l'ordre à l'intérieur d'une même milliseconde : sans ça, deux citations
// saisies dans la même milliseconde sortiraient dans un ordre arbitraire.
function incrementer(alea: string): string | null {
  const c = alea.split("");
  for (let i = c.length - 1; i >= 0; i--) {
    const v = ALPHABET.indexOf(c[i]!);
    if (v < ALPHABET.length - 1) {
      c[i] = ALPHABET[v + 1]!;
      return c.join("");
    }
    c[i] = ALPHABET[0]!;
  }
  return null; // 80 bits épuisés dans la même milliseconde : hors de portée réelle
}

export function creerGenerateur(maintenant: () => number = Date.now) {
  let dernierMs = -1;
  let dernierAlea = "";
  return function ulid(): string {
    const ms = maintenant();
    if (ms === dernierMs) {
      const suivant = incrementer(dernierAlea);
      // Le débordement ne peut arriver qu'après 2^80 identifiants dans la même
      // milliseconde ; on repart alors sur du hasard frais plutôt que de mentir sur
      // la monotonie.
      dernierAlea = suivant ?? encoderAlea(crypto.getRandomValues(new Uint8Array(ALEA)));
    } else {
      dernierMs = ms;
      dernierAlea = encoderAlea(crypto.getRandomValues(new Uint8Array(ALEA)));
    }
    return encoderTemps(ms) + dernierAlea;
  };
}

export const ulid = creerGenerateur();

const FORME = /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26}$/;
export const estUlid = (s: string): boolean => FORME.test(s);

// L'instant de création, lisible sans colonne dédiée.
export function horodatage(id: string): Date {
  let ms = 0;
  for (const c of id.slice(0, TEMPS)) ms = ms * 32 + ALPHABET.indexOf(c);
  return new Date(ms);
}
