// IHM-1 — le choix de la base, dans le bandeau de chaque écran.
//
// Tranché le 15 décembre : le service change de base SUR PLACE — même adresse, même jeton.
// L'écran ne fait que demander ; le verrou, l'ouverture et la migration se font dans le
// service. Une fois la base changée, la page se recharge : tout ce qu'elle affichait
// appartenait à l'autre base, et la recharger est la seule façon sûre de n'en rien garder.
//
// Un navigateur ne donne pas le chemin d'un fichier qu'on choisit : « Ouvrir une autre
// base » prend un chemin écrit ou collé, et les bases récentes évitent de le retaper.

import { appeler } from "/appel.js";
import { libelleDeLaBase, ligneDeBaseRecente } from "/vue.js";

const place = document.getElementById("choix-base");

function element(nom, attributs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs)) {
    if (k === "texte") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...enfants);
  return e;
}

async function changer(route, chemin, dit) {
  dit.textContent = "…";
  try {
    await appeler(`/api/bases/${route}`, {}, { chemin });
    // L'adresse sans paramètre : une recherche de l'autre base n'a rien à faire ici.
    location.assign(location.pathname);
  } catch (e) {
    dit.textContent = e.message;
  }
}

function formulaire(invite, bouton, route, dit) {
  const champ = element("input", { type: "text", size: "34", placeholder: invite, "aria-label": invite });
  return element("form", {
    class: "geste",
    onsubmit: (ev) => { ev.preventDefault(); if (champ.value.trim()) void changer(route, champ.value, dit); },
  }, champ, element("button", { texte: bouton }));
}

async function poser() {
  if (!place) return;
  let etat;
  try { etat = await appeler("/api/bases"); }
  catch { return; } // un service sans changement de base : le bandeau reste muet
  const dit = element("p", { class: "fait", role: "status" });
  const liste = element("ul", { class: "recentes" });
  for (const b of etat.recentes) {
    const ouvrir = element("button", {
      type: "button", texte: ligneDeBaseRecente(b), title: b.chemin,
      onclick: () => void changer("ouvrir", b.chemin, dit),
    });
    if (!b.existe) ouvrir.disabled = true;
    const oublier = element("button", {
      type: "button", class: "oublier", texte: "×", title: "la retirer de la liste — le fichier ne bouge pas",
      "aria-label": `retirer ${b.nom} de la liste`,
      onclick: async () => {
        try { await appeler("/api/bases/oublier", {}, { chemin: b.chemin }); li.remove(); }
        catch (e) { dit.textContent = e.message; }
      },
    });
    const li = element("li", {}, ouvrir, oublier);
    liste.append(li);
  }
  const menu = element("div", { class: "menu" },
    element("p", { class: "ouverte", title: etat.ouverte.chemin },
      element("strong", { texte: etat.ouverte.nom }), ` — ${etat.ouverte.chemin}`),
    ...(etat.recentes.length ? [element("p", { class: "marge", texte: "Bases récentes" }), liste] : []),
    element("p", { class: "marge", texte: "Ouvrir une autre base…" }),
    formulaire("chemin du fichier : ~/Recherche/these.ibid.db", "Ouvrir", "ouvrir", dit),
    element("p", { class: "marge", texte: "Nouvelle base…" }),
    formulaire("nom ou chemin : cours-2027", "Créer", "creer", dit),
    dit);
  place.replaceChildren(element("details", { class: "choix-base" },
    element("summary", {}, ...libelleDeLaBase(etat.ouverte).map((m, i) =>
      i === 1 ? element("strong", { texte: m }) : m)),
    menu));
}

void poser();
