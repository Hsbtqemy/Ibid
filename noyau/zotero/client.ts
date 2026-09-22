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
  // 127.0.0.1 et non « localhost » : sur Windows, « localhost » se résout d'abord en
  // ::1, Node ne réordonne plus vers IPv4 depuis la v17, et le serveur local de Zotero
  // n'écoute pas forcément en IPv6. On perdait alors l'API locale sans savoir pourquoi.
  baseLocale: "http://127.0.0.1:23119/api",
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

/** Le compteur de version local est reparti en arrière.
 *
 *  Observé sur une bibliothèque réelle : 8030, puis 24 après une mise à jour majeure
 *  de Zotero — la base locale est migrée et le compteur redémarre. Ce n'est donc pas
 *  une anomalie mais un événement de la vie normale, que tout utilisateur rencontrera.
 *
 *  La conséquence, elle, est grave : une requête `since=8030` contre une bibliothèque
 *  en version 24 ne rend plus jamais rien, et se tait là-dessus. D'où la reprise
 *  complète — muette pour la correction, mais annoncée à qui veut la voir. */
export type Recul = { stocke: number; annonce: number };

/** La bibliothèque a changé pendant qu'on la parcourait, plusieurs fois de suite. */
import { Refusable } from "../refus.ts";

export class BibliothequeMouvante extends Refusable {
  constructor(reprises: number) {
    super(`la bibliothèque a changé pendant la lecture ${reprises} fois de suite : ` +
          `réessayer quand Zotero aura fini de synchroniser`);
    this.name = "BibliothequeMouvante";
  }
}

/** Pourquoi l'API locale n'a pas été retenue. Un message qui AFFIRME une cause qu'il
 *  n'a pas constatée envoie chercher au mauvais endroit : « Zotero est fermé » quand
 *  l'API est simplement désactivée, ou quand c'est l'identifiant qui est faux. */
export type RaisonBascule =
  | { type: "refus" }
  | { type: "delai" }
  | { type: "statut"; code: number }
  | { type: "reseau"; detail: string };

/** Descend la chaîne des causes jusqu'au premier code système. */
function codeDErreur(e: unknown): string | undefined {
  for (let n = 0, c: unknown = e; c && n < 5; n++, c = (c as { cause?: unknown }).cause) {
    const code = (c as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/** L'identifiant d'une bibliothèque est un nombre, et rien d'autre : l'API le met
 *  dans le chemin, `users/12345`. Le vérifier ici plutôt que de laisser partir la
 *  requête change le diagnostic du tout au tout — l'API locale répond 400, ce qui
 *  ressemble à une API indisponible, et l'utilisateur part créer une clé web dont il
 *  n'a pas besoin.
 *
 *  `0` est refusé pour une bibliothèque personnelle, bien que l'API locale n'accepte
 *  que lui : c'est un nom LOCAL, que `zotero.org` ignore. Le poser ici marcherait tant
 *  que Zotero est ouvert et casserait la bascule web sans prévenir. L'identité qu'on
 *  garde en base doit valoir des deux côtés ; la traduction pour l'API locale est
 *  faite par le client.
 *
 *  Rend la plainte, ou `null` si l'identifiant est recevable. */
export function verifierBibliotheque(id: string, type: "users" | "groups" = "users"): string | null {
  if (!/^[0-9]+$/.test(id))
    return `identifiant de bibliothèque invalide : « ${id} ».\n` +
      "C'est un nombre. Il se lit sur zotero.org/settings/keys.";
  if (type === "users" && id === "0")
    return "0 est un nom que l'API LOCALE accepte pour la bibliothèque personnelle, " +
      "et que zotero.org ne connaît pas.\n" +
      "Poser ici le numéro de compte, lisible sur zotero.org/settings/keys : il vaut " +
      "des deux côtés, et c'est lui que l'API locale vérifie.";
  return null;
}

export class BibliothequeInvalide extends Refusable {}

/** Ce qu'on demandait, quand on l'a sous la main : un 400 de l'API locale ne se
 *  diagnostique pas sans savoir quelle bibliothèque était visée. */
export type Cible = { type: "users" | "groups"; bibliotheque: string };

export function expliquer(r: RaisonBascule | null, base: string, cible?: Cible): string {
  switch (r?.type) {
    case "refus":
      return `rien n'écoute sur ${base} : Zotero n'est pas lancé`;
    case "delai":
      return `${base} accepte la connexion mais ne répond pas : un autre programme occupe ce port`;
    case "statut":
      return r.code === 403
        ? `${base} répond 403 : l'API locale est désactivée — Paramètres → Avancé, ` +
          "« Autoriser les autres applications de cet ordinateur à communiquer avec Zotero »"
        : r.code === 404
        ? `${base} répond 404 : l'identifiant de bibliothèque est probablement erroné`
        // 400 n'est pas une absence : l'API locale a répondu, et c'est notre requête
        // qu'elle refuse.
        //
        // La cause est presque toujours la même, et elle n'a rien d'évident : les deux
        // API n'appellent pas la bibliothèque personnelle par le même nom. Sur
        // zotero.org c'est le numéro du compte ; en local c'est 0, quel que soit le
        // compte. Poser le numéro de compte sur l'API locale donne ce 400 — et
        // basculer sur le web n'y changerait rien, puisque c'est la même requête.
        // L'API locale ne sert qu'une bibliothèque : celle qui est ouverte. Un 400
        // dit qu'on lui en a demandé une autre — c'est un contrôle, pas une panne, et
        // c'est le seul endroit où une faute de frappe dans le numéro se voit.
        : r.code === 400
        ? `${base} répond 400 : l'API locale fonctionne, et refuse cette bibliothèque.` +
          (cible
            ? `\n${cible.bibliotheque} n'est pas celle que ce Zotero a ouverte. ` +
              "Le bon numéro se lit sur zotero.org/settings/keys."
            : "\nCe n'est pas la connexion qu'il faut regarder, c'est l'identifiant.")
        : `${base} répond ${r.code}`;
    case "reseau":
      return `${base} injoignable — ${r.detail}`;
    default:
      return `${base} n'a pas été sondée`;
  }
}

/** Absence de clé : ce n'est pas une panne, c'est une manœuvre à faire. Le message dit
 *  ce qui a été CONSTATÉ, puis la manœuvre — plutôt qu'une trace d'exception. */
/** Le nom de la variable d'environnement qui porte la clé Zotero.
 *
 *  Lu à quatre endroits avant ce jour, chacun écrivant le nom à la main. Le projet a
 *  changé de nom, et quatre copies d'un nom sont quatre occasions d'en oublier une —
 *  celle qu'on oublie ne se plaint pas, elle lit une variable vide et annonce que la clé
 *  manque. */
export const NOM_DE_LA_CLE = "IBID_ZOTERO_KEY";
const ANCIEN_NOM_DE_LA_CLE = "SITACION_ZOTERO_KEY";

/** La clé, sous son nom d'aujourd'hui ou sous celui d'hier.
 *
 *  L'ancien nom reste accepté : une variable posée dans un `.bashrc` ou dans les réglages
 *  d'un système ne se renomme pas parce qu'un projet a changé de nom, et la panne qu'on
 *  éviterait ainsi — « clé absente » alors qu'elle est là — se cherche longtemps. */
export function cleZotero(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env[NOM_DE_LA_CLE] ?? env[ANCIEN_NOM_DE_LA_CLE];
}

export class CleAbsente extends Refusable {
  constructor(constat: string) {
    super(
      `${constat}.\n\n` +
      "La lecture passe donc par zotero.org, qui demande une clé : en créer une en " +
      "lecture seule sur zotero.org/settings/keys, puis la poser dans " +
      `${NOM_DE_LA_CLE} — jamais dans la base, qui doit rester copiable sans danger.`,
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
  /** Vrai quand la lecture ignore le curseur incrémental et reprend tout, parce que
   *  le compteur de la bibliothèque avait reculé. */
  integral: boolean;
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
  /** Délai de garde par requête. Présent dans `DEFAUTS` depuis le début, et oublié ici :
   *  la valeur était donc juste et le type muet, ce qui est la dérive exacte qu'un
   *  contrôle de types attrape et qu'une suite de tests ne voit pas. */
  delai: number;
  dormir: (ms: number) => Promise<void>;
};

export class ClientZotero {
  #cfg: ConfigResolue;
  #limiteur: Limiteur;
  #source: Source | null = null;
  #detection: Promise<Source> | null = null;
  #raison: RaisonBascule | null = null;
  #recul: Recul | null = null;
  #inchangee = false;

  constructor(cfg: Config) {
    const plainte = verifierBibliotheque(cfg.bibliotheque, cfg.type ?? "users");
    if (plainte) throw new BibliothequeInvalide(plainte);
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
  /** Ce qu'on vise, pour que l'explication d'un refus puisse le nommer. */
  get cible(): Cible { return { type: this.#cfg.type, bibliotheque: this.#cfg.bibliotheque }; }

  /** Le nom de la bibliothèque dans l'URL : celui qu'on nous a donné, des deux côtés.
   *
   *  Il a été traduit un moment — `users/0` en local, où l'API accepte ce nom pour la
   *  bibliothèque personnelle. C'était une faute. L'API locale accepte AUSSI le vrai
   *  numéro de compte, et refuse tout autre : elle VALIDE donc l'identifiant, et lui
   *  envoyer `0` quoi qu'on lui demande revenait à lui retirer cette vérification.
   *  Une faute de frappe dans le numéro passait alors sans bruit, et la base se
   *  remplissait sous une identité qui n'existe nulle part.
   *
   *  Un contrôle gratuit rendu par celui qui sait, c'est ce qu'on garde en dernier. */
  #nom(_source: Source): string {
    return this.#cfg.bibliotheque;
  }
  /** Ce qui a été constaté sur l'API locale. Non nul dès qu'on a basculé sur le web. */
  get raison(): RaisonBascule | null { return this.#raison; }
  get baseLocale(): string { return this.#cfg.baseLocale; }
  /** Non nul quand le compteur a reculé et qu'on a donc tout relu. */
  get recul(): Recul | null { return this.#recul; }

  /** Vrai quand l'API a répondu « rien n'a bougé » et n'a donc rien servi.
   *
   *  À distinguer d'une lecture qui ne rend rien : les deux donnent zéro page, et elles
   *  ne veulent pas du tout dire la même chose. Sans cette distinction, l'appelant qui
   *  compare sa base à ce qu'il vient de lire ne peut pas savoir s'il a le droit de
   *  conclure que ce qu'il ne revoit pas a disparu. */
  get inchangee(): boolean { return this.#inchangee; }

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
        `${this.#cfg.baseLocale}/${this.#cfg.type}/${this.#nom("local")}/items?limit=1`,
        { headers: { "Zotero-API-Version": "3" },
          // Un autre programme peut écouter sur ce port, accepter la connexion et ne
          // jamais répondre. Sans garde, la sonde suspend la synchronisation avant
          // même qu'elle commence.
          signal: AbortSignal.timeout(this.#cfg.delai) }));
      // Toute réponse qui n'est pas un succès vaut absence : 403 quand l'API est
      // désactivée dans les préférences, mais aussi le reste. On bascule sur le web,
      // qui est toujours une voie valable — s'arrêter ne le serait pas. Mais on note
      // ce qu'on a vu, sinon l'utilisateur cherche au mauvais endroit.
      if (r.ok) return (this.#source = "local");
      this.#raison = { type: "statut", code: r.status };
    } catch (e) {
      const err = e as Error;
      // `fetch` enveloppe la vraie cause, parfois sur deux niveaux : sans descendre la
      // chaîne, le constat se réduit à « fetch failed », qui n'oriente vers rien.
      const code = codeDErreur(err);
      this.#raison = err.name === "TimeoutError" ? { type: "delai" }
        : code === "ECONNREFUSED" ? { type: "refus" }
        : { type: "reseau", detail: code ?? err.message };
    }
    return (this.#source = "web");
  }

  async #requete(url: string, entetes: Record<string, string>): Promise<Response> {
    for (let essai = 0; ; essai++) {
      const r = await this.#limiteur.prendre(
        () => fetch(url, { headers: entetes, signal: AbortSignal.timeout(this.#cfg.delai) }));
      if (r.status !== 429) return r;
      // Le renoncement AVANT le calcul : c'est lui qui rend l'accès au tableau sûr, et
      // le lire après obligeait à démontrer que `attentes[-1]` ne servait jamais. Une
      // liste d'attentes vide ne retente donc rien, ce qui est le sens qu'on veut.
      if (essai >= this.#cfg.attentes.length) return r;
      const annonce = Number(r.headers.get("Retry-After")) * 1000;
      const attente = Math.min(annonce || this.#cfg.attentes[essai]!, ATTENTE_MAX);
      await this.#cfg.dormir(attente);
    }
  }

  /** Une requête quelconque sur la bibliothèque, rendue telle quelle.
   *
   *  Existe pour les formats que l'API sait produire et que nous ne modélisons pas
   *  encore — `format=csljson` en premier. Passer par ici plutôt que par `fetch` garde
   *  le limiteur, la temporisation, le délai de garde et le choix de la source : une
   *  requête qui contourne tout ça est toujours celle qui fait dépasser le plafond. */
  async brut(chemin: string, parametres: Record<string, string> = {}): Promise<unknown> {
    const source = await this.source();
    const base = source === "local" ? this.#cfg.baseLocale : this.#cfg.baseWeb;
    const entetes: Record<string, string> = { "Zotero-API-Version": "3" };
    if (source === "web") {
      if (!this.#cfg.cle) throw new CleAbsente(expliquer(this.#raison, this.#cfg.baseLocale, this.cible));
      entetes["Zotero-API-Key"] = this.#cfg.cle;
    }
    const q = new URLSearchParams(parametres);
    const url = `${base}/${this.#cfg.type}/${this.#nom(source)}/${chemin}` +
                (q.toString() ? `?${q}` : "");
    const r = await this.#requete(url, entetes);
    if (!r.ok) throw new Error(`Zotero ${r.status} sur ${url}`);
    return r.json();
  }

  /** Un item précis, par sa clé. */
  async item(cle: string): Promise<unknown> {
    const source = await this.source();
    const base = source === "local" ? this.#cfg.baseLocale : this.#cfg.baseWeb;
    const entetes: Record<string, string> = { "Zotero-API-Version": "3" };
    if (source === "web") {
      if (!this.#cfg.cle) throw new CleAbsente(expliquer(this.#raison, this.#cfg.baseLocale, this.cible));
      entetes["Zotero-API-Key"] = this.#cfg.cle;
    }
    // `include=data,csljson` : une seule requête rend les deux formes. Le CSL-JSON
    // arrive à côté de la réponse normale, donc la clé de l'item reste disponible pour
    // le rattacher — ce que `format=csljson`, qui REMPLACE la réponse, ne permet pas.
    // Mesuré : sur l'API locale, `format=csljson` rend un tableau vide, `include`
    // fonctionne.
    const url = `${base}/${this.#cfg.type}/${this.#nom(source)}/items/${encodeURIComponent(cle)}` +
                "?include=data,csljson";
    const r = await this.#requete(url, entetes);
    if (r.status === 404) throw new Error(`aucun item ${cle} dans cette bibliothèque`);
    if (!r.ok) throw new Error(`Zotero ${r.status} sur ${url}`);
    return r.json();
  }

  /** Le nombre d'items que l'API DÉCLARE, pour un filtre donné.
   *
   *  Une réponse de l'API vaut mieux qu'une déduction de notre parcours : elle
   *  distingue « la bibliothèque n'en contient pas » de « notre lecture n'en voit
   *  pas », et les deux se ressemblent trop pour qu'on les confonde. Elle vérifie du
   *  même coup que la pagination n'a rien laissé derrière elle. */
  async compter(filtre: Record<string, string> = {}): Promise<number | null> {
    const source = await this.source();
    const base = source === "local" ? this.#cfg.baseLocale : this.#cfg.baseWeb;
    const entetes: Record<string, string> = { "Zotero-API-Version": "3" };
    if (source === "web") {
      if (!this.#cfg.cle) throw new CleAbsente(expliquer(this.#raison, this.#cfg.baseLocale, this.cible));
      entetes["Zotero-API-Key"] = this.#cfg.cle;
    }
    const q = new URLSearchParams({ limit: "1", ...filtre });
    const r = await this.#requete(
      `${base}/${this.#cfg.type}/${this.#nom(source)}/items?${q}`, entetes);
    if (!r.ok) return null;
    await r.text();
    const total = r.headers.get("Total-Results");
    return total === null ? null : Number(total);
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
      if (!this.#cfg.cle) throw new CleAbsente(expliquer(this.#raison, this.#cfg.baseLocale, this.cible));
      entetes["Zotero-API-Key"] = this.#cfg.cle;
    }
    if (depuis !== undefined) entetes["If-Modified-Since-Version"] = String(depuis);

    // Le curseur incrémental, que la découverte d'un compteur reculé fait abandonner.
    let curseur = depuis;

    for (let reprise = 0; ; reprise++) {
      let debut = 0;
      let version = 0;
      let premiere = true;
      let aBouge = false;

      for (;;) {
        const url = `${base}/${this.#cfg.type}/${this.#nom(source)}/items` +
                    `?limit=${this.#cfg.lot}&start=${debut}` +
                    (curseur !== undefined ? `&since=${curseur}` : "");
        const r = await this.#requete(url, entetes);

        // Rien n'a bougé depuis la dernière fois : c'est le cas nominal d'une seconde
        // exécution, et il ne coûte qu'un aller-retour. On le NOTE, parce qu'une lecture
        // qui ne sert rien parce que rien n'a changé ne se confond pas avec une lecture
        // qui ne sert rien parce qu'elle a échoué.
        if (r.status === 304) { this.#inchangee = true; return; }
        if (!r.ok) throw new Error(`Zotero ${r.status} sur ${url}`);

        // La bibliothèque a-t-elle bougé PENDANT qu'on la parcourait ? Si oui, les
        // offsets ne désignent plus les mêmes items et la suite de la pagination
        // sauterait des entrées sans rien dire. L'API le dit par son en-tête ; il
        // suffit de la croire et de recommencer.
        const v = Number(r.headers.get("Last-Modified-Version"));
        // Un compteur qui RECULE n'est pas un compteur qui n'a pas bougé : la lecture
        // incrémentale devient muette au lieu d'être vide, et les deux se ressemblent.
        // On abandonne le curseur et on relit tout — l'import étant idempotent, la
        // seule dépense est du temps, là où s'arrêter coûterait des citations.
        if (premiere && curseur !== undefined && v && v < curseur) {
          this.#recul = { stocke: curseur, annonce: v };
          curseur = undefined;
          delete entetes["If-Modified-Since-Version"];
          continue;
        }
        if (premiere) { version = v || 0; premiere = false; }
        else if (v && v !== version) { aBouge = true; break; }

        const items = (await r.json()) as unknown[];
        // S'arrêter sur une page vide, et non sur une page « plus courte que demandé » :
        // l'API sert au plus 100 items quoi qu'on demande, et le raccourci faisait
        // conclure à tort que la bibliothèque était finie.
        if (items.length === 0) return;
        yield { items, version, reprise, integral: curseur === undefined };
        debut += items.length;
      }

      if (!aBouge) return;
      if (reprise >= REPRISES_MAX) throw new BibliothequeMouvante(reprise + 1);
    }
  }
}
