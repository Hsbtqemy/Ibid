// ZOT-1 — le client de lecture.
//
// Un seul client, deux URL de base. L'API locale sur `localhost:23119/api/` sert les
// mêmes endpoints que `api.zotero.org`, depuis la base SQLite de Zotero : hors ligne,
// sans quota, plus rapide. Elle n'existe que sur le client de bureau — les
// applications mobiles ne l'exposent pas, et n'en ont pas besoin puisque leurs
// données passent par zotero.org.
//
// Ce module ne fait que transporter. Il n'écrit rien dans Zotero, ni maintenant ni
// plus tard : l'écriture est un autre chantier, mis en attente exprès.

export type Source = "local" | "web";

export type Config = {
  bibliotheque: string;
  type?: "users" | "groups";
  cle?: string;
  baseLocale?: string;
  baseWeb?: string;
  /** Plafond de requêtes simultanées. Quatre : au-delà, on se fait limiter. */
  concurrence?: number;
  /** Items par requête. L'API plafonne à 100. */
  lot?: number;
  /** Temporisations successives sur 429, en millisecondes. */
  attentes?: number[];
  dormir?: (ms: number) => Promise<void>;
};

export const DEFAUTS = {
  type: "users" as const,
  baseLocale: "http://localhost:23119/api",
  baseWeb: "https://api.zotero.org",
  concurrence: 4,
  lot: 100,
  attentes: [1_000, 4_000, 16_000],
};

/** Absence de clé : ce n'est pas une panne, c'est une manœuvre à faire. Le message le
 *  dit, plutôt que de laisser remonter une trace d'exception. */
export class CleAbsente extends Error {
  constructor() {
    super(
      "Aucune clé d'API Zotero. Zotero étant fermé, la lecture passe par zotero.org, " +
      "qui demande une clé : en créer une sur zotero.org/settings/keys, puis la ranger " +
      "dans le trousseau du système — jamais dans la base, qui doit rester copiable " +
      "sans danger.",
    );
    this.name = "CleAbsente";
  }
}

/** Plafond de requêtes simultanées. Sans lui, un import de bibliothèque entière part
 *  en centaines de requêtes parallèles et se fait limiter au bout de quelques
 *  secondes — après quoi tout est plus lent, pas plus rapide. */
export class Limiteur {
  #places: number;
  #file: Array<() => void> = [];
  #enCours = 0;
  #pic = 0;

  constructor(places: number) { this.#places = places; }
  /** Le maximum de requêtes réellement simultanées, pour pouvoir le vérifier. */
  get pic(): number { return this.#pic; }

  async prendre<T>(tache: () => Promise<T>): Promise<T> {
    if (this.#enCours >= this.#places) await new Promise<void>((r) => this.#file.push(r));
    this.#enCours++;
    this.#pic = Math.max(this.#pic, this.#enCours);
    try {
      return await tache();
    } finally {
      this.#enCours--;
      this.#file.shift()?.();
    }
  }
}

export type Page = { items: unknown[]; version: number };

/** La configuration une fois les défauts appliqués. Nommée plutôt que dérivée par
 *  `typeof this.#cfg` : le retrait de types natif de Node ne sait pas lire une requête
 *  de type sur un champ privé, et ce dépôt n'a pas de chaîne d'outillage pour l'aider. */
type ConfigResolue = {
  bibliotheque: string;
  type: "users" | "groups";
  cle?: string;
  baseLocale: string;
  baseWeb: string;
  concurrence: number;
  lot: number;
  attentes: number[];
  dormir: (ms: number) => Promise<void>;
};

export class ClientZotero {
  #cfg: ConfigResolue;
  #limiteur: Limiteur;
  #source: Source | null = null;

  constructor(cfg: Config) {
    this.#cfg = {
      ...DEFAUTS, ...cfg,
      dormir: cfg.dormir ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
    };
    this.#limiteur = new Limiteur(this.#cfg.concurrence);
  }

  get limiteur(): Limiteur { return this.#limiteur; }

  /** L'API locale quand elle répond, l'API web sinon — sans rien demander à personne.
   *
   *  Un 403 veut dire que l'API locale est désactivée dans les préférences : c'est une
   *  ABSENCE, pas une panne. On bascule, on ne s'arrête pas. */
  async source(): Promise<Source> {
    if (this.#source) return this.#source;
    try {
      const r = await fetch(`${this.#cfg.baseLocale}/${this.#cfg.type}/${this.#cfg.bibliotheque}/items?limit=1`,
                            { headers: { "Zotero-API-Version": "3" } });
      if (r.ok) return (this.#source = "local");
    } catch {
      // Zotero fermé : la connexion est refusée. Rien à signaler, on passe au web.
    }
    return (this.#source = "web");
  }

  async #requete(url: string, entetes: Record<string, string>): Promise<Response> {
    for (let essai = 0; ; essai++) {
      const r = await this.#limiteur.prendre(() => fetch(url, { headers: entetes }));
      if (r.status !== 429) return r;
      const attente = Number(r.headers.get("Retry-After")) * 1000 ||
                      this.#cfg.attentes[Math.min(essai, this.#cfg.attentes.length - 1)];
      if (essai >= this.#cfg.attentes.length) return r;
      await this.#cfg.dormir(attente);
    }
  }

  /** Les items de la bibliothèque, par lots, depuis une version donnée.
   *
   *  Générateur et non tableau : une bibliothèque de plusieurs milliers d'items ne
   *  tient pas en mémoire, et l'appelant doit pouvoir écrire au fil de l'eau.
   *
   *  `depuis` est le `Last-Modified-Version` de la synchronisation précédente — le
   *  mécanisme incrémental est déjà résolu par l'API, il n'y a rien à inventer. */
  async *items(depuis?: number): AsyncGenerator<Page> {
    const source = await this.source();
    const base = source === "local" ? this.#cfg.baseLocale : this.#cfg.baseWeb;
    const entetes: Record<string, string> = { "Zotero-API-Version": "3" };
    if (source === "web") {
      if (!this.#cfg.cle) throw new CleAbsente();
      entetes["Zotero-API-Key"] = this.#cfg.cle;
    }
    if (depuis !== undefined) entetes["If-Modified-Since-Version"] = String(depuis);

    let debut = 0;
    let version = depuis ?? 0;
    for (;;) {
      const url = `${base}/${this.#cfg.type}/${this.#cfg.bibliotheque}/items` +
                  `?limit=${this.#cfg.lot}&start=${debut}` +
                  (depuis !== undefined ? `&since=${depuis}` : "");
      const r = await this.#requete(url, entetes);

      // Rien n'a bougé depuis la dernière fois : c'est le cas nominal d'une seconde
      // exécution, et il ne coûte qu'un aller-retour.
      if (r.status === 304) return;
      if (!r.ok) throw new Error(`Zotero ${r.status} sur ${url}`);

      version = Number(r.headers.get("Last-Modified-Version")) || version;
      const items = (await r.json()) as unknown[];
      if (items.length > 0) yield { items, version };
      if (items.length < this.#cfg.lot) return;
      debut += items.length;
    }
  }
}
