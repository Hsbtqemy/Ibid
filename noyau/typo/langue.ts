// TYP-1 — l'étiquette de langue.
//
// Une règle de trois lignes, et elle était écrite à six endroits : la recherche, la
// facette des collections, l'espacement, le sens d'écriture, le choix d'une localisation
// CSL. Aucune ne divergeait — et c'est précisément le moment de les réunir, pas après.
//
// La note de runtime l'a dit de la façon la plus claire à propos d'un tout autre sujet :
// « les règles qui ne doivent jamais diverger existeraient en deux exemplaires, avec deux
// suites de tests. Cet écart-là ne se voit pas. » Ici l'écart se manifesterait par une
// recherche « en français » qui ne rendrait pas le même ensemble que la facette
// « français » de l'écran d'à côté, et personne ne saurait laquelle a tort.
//
// Ce qu'on compare, c'est la SOUS-ÉTIQUETTE PRIMAIRE d'une étiquette BCP 47 : `fr` pour
// `fr-CA`, `grc` pour `grc-x-ibycus`. Exiger l'étiquette entière laisserait dehors la
// moitié d'une base réelle — un utilisateur qui saisit en `fr-CA` et cherche en `fr`.

/** La sous-étiquette primaire, en minuscules. Chaîne vide si l'étiquette n'en a pas. */
export function base(etiquette: string): string {
  return etiquette.trim().toLowerCase().split("-")[0] ?? "";
}

/** Deux étiquettes désignent-elles la même langue, au sens où ce projet en a besoin ?
 *
 *  Une étiquette sans base — vide, ou faite de séparateurs — ne vaut aucune autre, pas
 *  même une seconde étiquette vide : sans quoi deux absences d'information se
 *  ressembleraient, ce qui est le contraire de ce qu'on veut savoir. */
export function memeLangue(a: string, b: string): boolean {
  const x = base(a);
  return x !== "" && x === base(b);
}
