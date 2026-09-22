// Le refus, comme type.
//
// CE QUI A RENDU CE FICHIER NÉCESSAIRE. Chaque appelant énumérait les erreurs qu'il sait
// rendre lisibles : `if (e instanceof TexteVide || e instanceof PassageInconnu || …)`.
// Une liste par route de la couture, une par commande, et la même connaissance recopiée
// une vingtaine de fois — avec, à chaque fois, la moitié manquante.
//
// Elle a manqué deux fois le 22 septembre, à une heure d'intervalle, et par ma main :
// `LocatorEtiquete` et `LangueMalformee` ont été ajoutées à la liste de `/api/citer` et
// pas à celle de `/api/versionner`. Conséquence mesurée : une langue mal écrite envoyée
// depuis l'écran ne rendait pas un refus lisible, elle SORTAIT du service, avec sa pile.
// Une règle appliquée à une route sur deux n'est pas une règle — et c'est la phrase que
// ce dépôt répète depuis une semaine.
//
// La liste ne peut pas être juste : elle vieillit à chaque erreur ajoutée, et son défaut
// ne se voit qu'en tombant sur le cas. Le TYPE, lui, ne vieillit pas. Une erreur qui
// descend d'ici se déclare lisible par sa nature, et tout ce qui la rattrape la traite
// comme telle sans avoir à la connaître.
//
// Ce qui N'EN descend pas garde son sens : une erreur qui n'est pas un refus — une
// contrainte SQL inattendue, une faute de programmation — doit continuer de remonter avec
// sa pile. C'est la distinction que les listes essayaient d'exprimer, et qu'elles
// exprimaient mal.

/** Un refus que le noyau NOMME, et dont le message s'adresse à qui s'est trompé.
 *
 *  Toute erreur destinée à être lue en descend. Ce qui n'en descend pas est un défaut du
 *  programme, et doit remonter tel quel. */
export class Refusable extends Error {}
