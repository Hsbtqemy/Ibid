// MEM-1 / IHM-1 — « Apprendre » : créer des cartes de révision sans terminal.
//
// Un seul panneau, posé sur la fiche d'une citation et au reçu de la saisie. Ce qui a un
// sens pour cette citation, ce qui existe déjà, les mots qu'on peut masquer et ceux qu'on
// propose : tout vient du noyau. Le masque PROPOSÉ se confirme toujours — il est montré,
// et l'on clique les mots pour les ajouter ou les rendre.

import { appeler } from "./appel.js";
import { phraseDeLExercice, exercicePropose, boutonApprendre, phraseDesCartesCreees, nomDeLangue, libelleDuRole } from "./vue.js";

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "texte") e.textContent = v;
    else if (k === "classe") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...enfants.flat().filter((x) => x !== null && x !== undefined));
  return e;
}

/** Le texte, chaque mot un bouton qu'on masque ou qu'on rend. Les bornes sont en points de
 *  code, comme le noyau les donne : le texte se découpe donc en points de code aussi. */
function texteAMasquer(etat, masques, quandChange) {
  const points = [...etat.texte];
  const p = element("p", { classe: "citation mots", lang: etat.langue, dir: etat.sens });
  let curseur = 0;
  for (const m of etat.mots) {
    if (m.debut > curseur) p.append(points.slice(curseur, m.debut).join(""));
    const b = element("button", { type: "button", classe: "mot", "aria-pressed": String(masques.has(m.debut)),
      texte: points.slice(m.debut, m.fin).join("") });
    b.addEventListener("click", () => {
      if (masques.has(m.debut)) masques.delete(m.debut); else masques.set(m.debut, m);
      b.setAttribute("aria-pressed", String(masques.has(m.debut)));
      quandChange();
    });
    p.append(b);
    curseur = m.fin;
  }
  if (curseur < points.length) p.append(points.slice(curseur).join(""));
  return p;
}

/** Le panneau. Replié, il ne demande rien au service. */
export function panneauApprendre(versions, depart) {
  let version = depart;
  const corps = element("div", { classe: "apprendre" });
  const panneau = element("details", { classe: "geste-fiche" }, element("summary", { texte: "Apprendre" }), corps);
  panneau.addEventListener("toggle", () => { if (panneau.open && !corps.childElementCount) void dessiner(); });

  async function dessiner(mot = "") {
    let etat;
    try { etat = await appeler("/api/memo/exercices", { version }); }
    catch (e) { corps.replaceChildren(element("p", { classe: "alerte", role: "alert", texte: e.message })); return; }

    const choisis = new Set([exercicePropose(etat.exercices)].filter(Boolean));
    const masques = new Map(etat.proposes.map((t) => [t.debut, t]));
    const dit = element("p", { classe: "fait", role: "status", texte: mot });
    const bouton = element("button", { type: "submit", classe: "plein" });
    const trous = element("div", {},
      element("p", { classe: "discret", texte: "Cliquer les mots à masquer :" }),
      texteAMasquer(etat, masques, () => majour()));
    const majour = () => {
      trous.hidden = !choisis.has("cloze");
      bouton.textContent = boutonApprendre(choisis.size);
      bouton.disabled = !choisis.size || (choisis.has("cloze") && !masques.size);
    };

    const deCote = async (carte, oui) => {
      try {
        const r = await appeler("/api/memo/cote", {}, { carte, oui });
        document.dispatchEvent(new CustomEvent("ibid:dues", { detail: r.total }));
        await dessiner(oui ? "Carte mise de côté : elle ne se révise plus." : "Carte reprise.");
      } catch (e) { dit.textContent = e.message; }
    };
    const laCarte = (c) => element("li", { classe: "discret" },
      c.suspendue === "mask_stale" ? "carte à refaire : le texte a changé"
        : c.suspendue ? ["carte mise de côté ", element("button", { type: "button", classe: "lien", texte: "reprendre", onclick: () => void deCote(c.id, false) })]
        : ["une carte existe ", element("button", { type: "button", classe: "lien", texte: "mettre de côté", onclick: () => void deCote(c.id, true) })]);

    const exercice = (e) => {
      // Un exercice déjà posé ne se repose pas ; le texte à trous, lui, en accepte
      // d'autres, sur d'autres mots.
      const fait = e.cartes.length > 0 && e.mode !== "cloze";
      const c = element("input", { type: "checkbox", checked: choisis.has(e.cle), disabled: fait,
        onchange: () => { if (c.checked) choisis.add(e.cle); else choisis.delete(e.cle); majour(); } });
      return element("li", {},
        element("label", {}, c, " ", e.libelle, element("span", { classe: "discret", texte: ` — ${phraseDeLExercice(e)}` })),
        e.cartes.length ? element("ul", {}, ...e.cartes.map(laCarte)) : null);
    };

    const choixVersion = versions.length < 2 ? null : element("label", {}, "texte ",
      element("select", { onchange: (ev) => { version = ev.target.value; void dessiner(); } },
        ...versions.map((v) => new Option([nomDeLangue(v.langue), v.role ? libelleDuRole(v.role) : ""].filter(Boolean).join(" · "),
          v.version, false, v.version === version))));

    corps.replaceChildren(element("form", { onsubmit: async (ev) => {
      ev.preventDefault();
      bouton.disabled = true;
      try {
        const r = await appeler("/api/memo/apprendre", {}, {
          version, exercices: [...choisis],
          ...(choisis.has("cloze") ? { trous: [...masques.values()].map(({ debut, fin }) => ({ debut, fin })) } : {}),
        });
        document.dispatchEvent(new CustomEvent("ibid:dues", { detail: r.total }));
        await dessiner(phraseDesCartesCreees(r));
      } catch (e) { dit.textContent = e.message; bouton.disabled = false; }
    } }, ...[choixVersion, element("ul", { classe: "exercices" }, ...etat.exercices.map(exercice)), trous,
      element("p", { classe: "gestes" }, bouton, " ", element("a", { href: "./reviser.html", texte: "réviser" })), dit].filter(Boolean)));
    majour();
  }
  return panneau;
}
