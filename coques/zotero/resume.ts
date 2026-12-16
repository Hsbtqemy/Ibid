// IHM-2 — ce que le recueil dit, dans une boîte de dialogue de Zotero.
//
// La ligne de commande imprime vingt lignes alignées en colonnes ; une boîte de dialogue
// n'a ni police à chasse fixe ni place pour ça. On garde donc ce qui fait décider — combien
// de citations entreraient, combien ne sont pas des citations, ce qui disparaîtrait —, et
// on renvoie au reste par la commande qui le montre en entier.
//
// La même fonction sert à l'annonce et au compte rendu : c'est `r.ecrit` qui fait la
// différence, comme dans la ligne de commande. Deux textes écrits à part finiraient par
// ne plus compter la même chose.

import type { Rapport } from "../../noyau/zotero/importer.ts";

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n === 1 ? un : plusieurs}`;

/** `groupe` : le nom du groupe lu, ou `null` pour la bibliothèque personnelle. Le recueil
 *  lit la bibliothèque sélectionnée dans Zotero ; le dire en tête évite de faire entrer
 *  un groupe en croyant faire entrer la sienne. */
export function resumer(r: Rapport, anciennes: string[] = [], groupe: string | null = null): string {
  const c = r.citations;
  const l: string[] = [];
  if (groupe !== null) l.push(`Groupe « ${groupe || "sans nom"} »`, "");
  if (r.ecrit) {
    l.push(`${pluriel(c.creees, "citation est entrée", "citations sont entrées")} dans Ibid, ` +
      `${pluriel(c.majes, "a été mise à jour", "ont été mises à jour")}.`);
    if (c.preservees)
      l.push(`${pluriel(c.preservees, "citation corrigée", "citations corrigées")} dans Ibid ` +
        "garde son texte.");
  } else {
    l.push(`${pluriel(r.annotations, "annotation lue", "annotations lues")} ` +
      `${groupe !== null ? "dans ce groupe" : "dans ta bibliothèque"}.`);
    const nouvelles = c.total - c.dejaLa;
    const docs = pluriel(r.sources, "document", "documents");
    if (!c.dejaLa)
      l.push(`${pluriel(c.total, "deviendrait une citation", "deviendraient des citations")}, tirées de ${docs}.`);
    else if (!nouvelles)
      l.push(`${c.total === 1 ? "La citation, tirée" : `Les ${c.total} citations, tirées`} de ${docs}, ` +
        `${c.total === 1 ? "est déjà dans Ibid : elle serait mise à jour" : "sont déjà dans Ibid : elles seraient mises à jour"}.`);
    else
      l.push(`${pluriel(nouvelles, "deviendrait une citation", "deviendraient des citations")}, ` +
        `et ${pluriel(c.dejaLa, "déjà dans Ibid serait mise", "déjà dans Ibid seraient mises")} à jour, tirées de ${docs}.`);
  }
  if (r.notes) l.push(`${pluriel(r.notes, "porte", "portent")} une note de lecture, gardée à côté.`);

  const hors: string[] = [];
  if (r.commentaires) hors.push(pluriel(r.commentaires, "commentaire seul", "commentaires seuls"));
  if (r.ecartees) hors.push(pluriel(r.ecartees, "écartée exprès", "écartées exprès"));
  if (r.sansObjet) hors.push(`${r.sansObjet} sans texte`);
  if (r.aConfirmer)
    hors.push(`${r.aConfirmer} à confirmer (${r.formesAConfirmer.join(", ") || "forme inconnue"})`);
  if (hors.length) l.push(`Pas des citations : ${hors.join(", ")}.`);

  if (r.orphelines)
    l.push(`${pluriel(r.orphelines, "vient", "viennent")} d'un fichier sans notice : ` +
      "elles entreront sans source.");
  if (r.ecrit && r.csl < r.sources)
    l.push(`${pluriel(r.sources - r.csl, "document n'a", "documents n'ont")} pas de forme ` +
      "CSL : leurs citations ne pourront pas être citées dans un style.");

  if (r.disparues.length) {
    const n = r.disparues.reduce((s, d) => s + d.citations, 0);
    const un = r.disparues.length === 1;
    l.push("", `${pluriel(r.disparues.length, "document n'est", "documents ne sont")} plus dans ` +
      `la bibliothèque${r.ecrit ? (un ? " : marqué disparu" : " : marqués disparus") : ""}. ` +
      "Rien n'est supprimé : " +
      `${pluriel(n, "citation reste", "citations restent")} dans Ibid.`);
  }
  if (r.revenues.length)
    l.push(`${pluriel(r.revenues.length, "document disparu est revenu", "documents disparus sont revenus")}.`);
  if (r.divergentes.length)
    l.push("", `${pluriel(r.divergentes.length, "citation a changé", "citations ont changé")} dans ` +
      "Zotero alors que tu l'avais corrigée dans Ibid. Ton texte est gardé ; " +
      "`npm run importer` les liste.");
  if (anciennes.length)
    l.push("", `Cette base porte aussi des notices d'une autre bibliothèque (${anciennes.join(", ")}). ` +
      "Les citations suivront celle-ci.");
  if (r.disparitionsNonComparees) l.push("", r.disparitionsNonComparees);
  if (!r.ecrit) l.push("", "Rien n'a encore été écrit.");
  return l.join("\n");
}
