// RCH-1 — les recherches sauvegardées.
//
// Une recherche qu'on rejoue est une QUESTION conservée, pas une réponse. C'est toute la
// différence entre « mes citations sur la mimèsis », qui grossit à mesure qu'on lit, et
// une liste figée le jour où on l'a faite — laquelle cesserait d'être vraie sans cesser
// d'être affichée.
//
// Rien ici ne stocke de texte de tag, de libellé de collection ni de résultat : un
// prédicat, des identifiants, et la réponse se refait à chaque fois.

import type { DatabaseSync } from "node:sqlite";
import { ulid } from "../modele/id.ts";
import { trier } from "../typo/collation.ts";
import { cleDeTexte, ecrire, lire, vide, type Predicat } from "./predicat.ts";
import { chercher, type Ordre, type Reponse, type Sens } from "./chercher.ts";
import { Refusable } from "../refus.ts";

export type Recherche = {
  id: string;
  label: string;
  sortLabel: string;
  predicat: Predicat;
  note: string | null;
};

export class Introuvable extends Refusable {}
export class SansCritere extends Refusable {}

function depuisLigne(l: Record<string, unknown>): Recherche {
  return {
    id: String(l.id), label: String(l.label), sortLabel: String(l.sort_label),
    // Relu et validé : une forme inattendue se refuse ici, et non devant une liste de
    // résultats qu'on croit complète.
    predicat: lire(String(l.predicate)),
    note: l.note === null || l.note === undefined ? null : String(l.note),
  };
}

export function recherche(db: DatabaseSync, id: string): Recherche {
  const l = db.prepare(
    "SELECT id, label, sort_label, predicate, note FROM saved_search WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!l) throw new Introuvable(`aucune recherche ${id}`);
  return depuisLigne(l);
}

export function parLibelle(db: DatabaseSync, label: string): Recherche | null {
  const l = db.prepare(
    "SELECT id, label, sort_label, predicate, note FROM saved_search WHERE label = ?")
    .get(label.trim()) as Record<string, unknown> | undefined;
  return l ? depuisLigne(l) : null;
}

/** Enregistre une recherche, ou remplace le prédicat de celle qui porte ce libellé.
 *
 *  Remplacer plutôt que refuser : on affine une recherche des dizaines de fois avant
 *  qu'elle soit juste, et l'identifiant ne bouge pas — ce qui pointe vers elle continue
 *  de pointer vers elle. */
export function enregistrer(
  db: DatabaseSync, label: string, predicat: Predicat,
  o: { note?: string; sortLabel?: string } = {},
): Recherche {
  const propre = label.trim();
  if (!propre) throw new SansCritere("une recherche sans libellé ne se retrouve pas");
  // Une recherche vide rendrait la base entière à chaque rejeu, sous couleur de
  // sélection. La refuser à l'enregistrement évite de la retrouver dans six mois.
  if (vide(predicat)) throw new SansCritere("une recherche sans aucun critère n'en est pas une");
  // Et pas davantage un critère de texte qui ne se cherche pas : enregistrée, elle
  // échouerait à chaque rejeu, ou pire, élargirait la liste à chaque rejeu.
  if (predicat.texte) cleDeTexte(predicat.texte);

  const deja = db.prepare("SELECT id FROM saved_search WHERE label = ?").get(propre) as
    { id?: string } | undefined;
  if (deja?.id) {
    db.prepare("UPDATE saved_search SET predicate = ?, note = COALESCE(?, note) WHERE id = ?")
      .run(ecrire(predicat), o.note ?? null, String(deja.id));
    return recherche(db, String(deja.id));
  }
  const id = ulid();
  db.prepare(`INSERT INTO saved_search (id, label, sort_label, predicate, note)
              VALUES (?,?,?,?,?)`)
    .run(id, propre, (o.sortLabel ?? propre).trim() || propre, ecrire(predicat), o.note ?? null);
  return recherche(db, id);
}

/** Dans l'ordre alphabétique d'une langue — trié après lecture, comme partout. */
export function recherches(db: DatabaseSync, langue = "fr"): Recherche[] {
  const lues = db.prepare("SELECT id, label, sort_label, predicate, note FROM saved_search")
    .all().map((l) => depuisLigne(l as Record<string, unknown>));
  return trier(lues, langue, (r) => r.sortLabel);
}

export function renommer(db: DatabaseSync, id: string, label: string, sortLabel?: string): Recherche {
  const propre = label.trim();
  if (!propre) throw new SansCritere("une recherche sans libellé ne se retrouve pas");
  recherche(db, id);
  db.prepare("UPDATE saved_search SET label = ?, sort_label = ? WHERE id = ?")
    .run(propre, (sortLabel ?? propre).trim() || propre, id);
  return recherche(db, id);
}

export function supprimerRecherche(db: DatabaseSync, id: string): void {
  recherche(db, id);
  db.prepare("DELETE FROM saved_search WHERE id = ?").run(id);
}

/** Rejoue une recherche. La réponse est refaite, jamais relue : c'est ce qui fait qu'une
 *  recherche sauvegardée intègre les citations ajoutées depuis. */
export function rejouer(
  db: DatabaseSync, id: string, o: { page?: number; depuis?: number; ordre?: Ordre; sens?: Sens } = {},
): Reponse {
  return chercher(db, recherche(db, id).predicat, o);
}
