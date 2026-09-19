// Le jeton arrive par l'adresse, une seule fois, et n'y reste pas : il passe ensuite par
// un en-tête, ce qui rend chaque appel non simple — donc hors de portée d'une page
// tierce, qui ne saurait pas le poser.
const jeton = new URL(location.href).searchParams.get("jeton") ?? "";
history.replaceState(null, "", location.pathname);

const appeler = async (chemin, parametres = {}) => {
  const url = new URL(chemin, location.origin);
  for (const [cle, valeur] of Object.entries(parametres))
    for (const v of [valeur].flat()) if (v) url.searchParams.append(cle, v);
  const r = await fetch(url, { headers: { "Sitacion-Jeton": jeton } });
  const corps = await r.json();
  if (!r.ok) throw new Error(corps.erreur ?? `erreur ${r.status}`);
  return corps;
};

const $ = (id) => document.getElementById(id);

appeler("/api/etat").then((e) => {
  $("etat").textContent =
    `${e.concepts} tag(s), ${e.collections} collection(s).` +
    (e.perimees ? `\n${e.perimees} citation(s) ont une clé périmée et n'apparaissent dans AUCUN résultat.` : "");
}).catch((e) => { $("etat").textContent = e.message; });

$("recherche").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("alerte").hidden = true;
  $("resultats").replaceChildren();
  $("compte").textContent = "…";
  try {
    const r = await appeler("/api/chercher", { texte: $("mots").value, langue: $("langue").value });
    // L'invariant 7 est une affaire d'écran autant que de requête : le total s'affiche
    // TOUJOURS, et une page bornée dit qu'elle l'est.
    $("compte").textContent = `${r.total} citation(s)` +
      (r.tronquee ? ` — cette page en montre ${r.trouvailles.length}` : "");
    if (r.avertissement) { $("alerte").textContent = r.avertissement; $("alerte").hidden = false; }
    for (const t of r.trouvailles) {
      const li = document.createElement("li");
      const p = document.createElement("p");
      // `lang` porté par l'élément : c'est lui qui décide du sens d'écriture et de la
      // coupure des mots, et le noyau ne peut pas le faire à la place du navigateur.
      p.lang = t.langue;
      p.textContent = t.texte;
      const marge = document.createElement("p");
      marge.className = "marge";
      marge.textContent = [t.source ?? "source non identifiée", t.adresse, t.locator,
                           t.versions > 1 ? `${t.versions} versions répondent` : null]
        .filter(Boolean).join(" · ");
      li.append(p, marge);
      $("resultats").append(li);
    }
  } catch (e) {
    $("compte").textContent = "";
    $("alerte").textContent = e.message; $("alerte").hidden = false;
  }
});
