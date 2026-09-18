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
  /** Items par requête. Ramené au plafond de l'API, qui est 100. */
  lot?: number;
  /** Temporisations successives sur 429, en millisecondes. */
  attentes?: number[];
  /** Délai de garde par requête. Un service qui accepte la connexion et ne répond
   *  jamais ne doit pas suspendre la synchronisation indéfiniment. */
  delai?: number;
  dormir?: (ms: number) => Promise<void>;
};

export const DEFAUTS = {
  type: "users" as const,
  baseLocale: "http://localhost:23119/api",
  baseWeb: "https://api.zotero.org",
  concurrence: 4,
  lot: 100,
  attentes: [1_000, 4_000, 16_000],
  delai: 15_000,
};

/** Plafond de l'API. Demander davantage ne rend pas davantage — et faisait conclure à
 *  tort que la bibliothèque était finie. */
const LOT_MAX = 100;
/** Un `Retry-After` n'a pas à suspendre une session pour la journée. */
const ATTENTE_MAX = 60_000;
/** Au-delà, la bibliothèque change plus vite qu'on ne la lit. */
const REPRISES_MAX = 3;

/** La bibliothèque a changé pendant qu'on la parcourait, plusieurs fois de suite. */
export class BibliothequeMouvante extends Error {
  constructor(reprises: number) {
    super(`la bibliothèque a changé pendant la lecture ${reprises} fois de suite : ` +
          `réessayer quand Zotero aura fini de synchroniser`);
    this.name = "BibliothequeMouvante";
  }
}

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

export type Page = {
  items: unknown[];
  version: number;
  /** Numéro de reprise. Non nul quand la bibliothèque a bougé pendant la lecture et
   *  qu'on a recommencé : l'appelant revoit alors des items déjà vus, ce qui est sans
   *  conséquence puisque l'import est idempotent — mais il doit pouvoir le savoir. */
  reprise: number;
};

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
  #detection: Promise<Source> | null = null;

  constructor(cfg: Config) {
    this.#cfg = {
      ...DEFAUTS, ...cfg,
      attentes: [...(cfg.attentes ?? DEFAUTS.attentes)],
      // Ramené au plafond de l'API : sans ça, demander 500 en rendait 100, et le
      // client en concluait que la bibliothèque s'arrêtait là.
      lot: Math.min(Math.max(1, cfg.lot ?? DEFAUTS.lot), LOT_MAX),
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
    // Une seule sonde, même si dix parcours démarrent ensemble : sans cette mise en
    // commun, chacun lançait la sienne et le plafond de concurrence sautait avant le
    // premier item.
    this.#detection ??= this.#detecter();
    return this.#detection;
  }

  async #detecter(): Promise<Source> {
    try {
      // À travers le limiteur comme tout le reste : une requête qui le contourne n'est
      // pas comptée, et c'est toujours celle-là qui fait dépasser le plafond.
      const r = await this.#limiteur.prendre(() => fetch(
        `${this.#cfg.baseLocale}/${this.#cfg.type}/${this.#cfg.bibliotheque}/items?limit=1`,
        { headers: { "Zotero-API-Version": "3" },
          // Un autre programme peut écouter sur ce port, accepter la connexion et ne
          // jamais répondre. Sans garde, la sonde suspend la synchronisation avant
          // même qu'elle commence.
          signal: AbortSignal.timeout(this.#cfg.delai) }));
      // Toute réponse qui n'est pas un succès vaut absence : 403 quand l'API est
      // désactivée dans les préférences, mais aussi le reste. On bascule sur le web,
      // qui est toujours une voie valable — s'arrêter ne le serait pas.
      if (r.ok) return (this.#source = "local");
    } catch {
      // Zotero fermé : la connexion est refusée. Rien à signaler, on passe au web.
    }
    return (this.#source = "web");
  }

  async #requete(url: string, entetes: Record<string, string>): Promise<Response> {
    for (let essai = 0; ; essai++) {
      const r = await this.#limiteur.prendre(
        () => fetch(url, { headers: entetes, signal: AbortSignal.timeout(this.#cfg.delai) }));
      if (r.status !== 429) return r;
      const annonce = Number(r.headers.get("Retry-After")) * 1000;
      const attente = Math.min(
        annonce || this.#cfg.attentes[Math.min(essai, this.#cfg.attentes.length - 1)],
        ATTENTE_MAX);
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

    for (let reprise = 0; ; reprise++) {
      let debut = 0;
      let version = 0;
      let premiere = true;
      let aBouge = false;

      for (;;) {
        const url = `${base}/${this.#cfg.type}/${this.#cfg.bibliotheque}/items` +
                    `?limit=${this.#cfg.lot}&start=${debut}` +
                    (depuis !== undefined ? `&since=${depuis}` : "");
        const r = await this.#requete(url, entetes);

        // Rien n'a bougé depuis la dernière fois : c'est le cas nominal d'une seconde
        // exécution, et il ne coûte qu'un aller-retour.
        if (r.status === 304) return;
        if (!r.ok) throw new Error(`Zotero ${r.status} sur ${url}`);

        // La bibliothèque a-t-elle bougé PENDANT qu'on la parcourait ? Si oui, les
        // offsets ne désignent plus les mêmes items et la suite de la pagination
        // sauterait des entrées sans rien dire. L'API le dit par son en-tête ; il
        // suffit de la croire et de recommencer.
        const v = Number(r.headers.get("Last-Modified-Version"));
        if (premiere) { version = v || 0; premiere = false; }
        else if (v && v !== version) { aBouge = true; break; }

        const items = (await r.json()) as unknown[];
        // S'arrêter sur une page vide, et non sur une page « plus courte que demandé » :
        // l'API sert au plus 100 items quoi qu'on demande, et le raccourci faisait
        // conclure à tort que la bibliothèque était finie.
        if (items.length === 0) return;
        yield { items, version, reprise };
        debut += items.length;
      }

      if (!aBouge) return;
      if (reprise >= REPRISES_MAX) throw new BibliothequeMouvante(reprise + 1);
    }
  }
}
