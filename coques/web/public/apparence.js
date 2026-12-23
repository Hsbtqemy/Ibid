// IHM-1 — clair ou sombre, décidé avant que la page ne se peigne.
//
// Un script ordinaire et non un module, chargé dans l'en-tête : un module attend la fin de
// la lecture, et la page s'afficherait en clair avant de basculer. Il pose `data-theme` sur
// la racine ; la feuille n'a donc qu'UN bloc sombre, au lieu d'un pour le réglage du
// système et d'un second, recopié, pour le choix fait à la main.
//
// Le choix vaut pour ce navigateur, pas pour la base : la même base s'ouvre le soir sur un
// portable et le matin sur un autre écran.

(() => {
  const CLE = "ibid.apparence";
  const systeme = matchMedia("(prefers-color-scheme: dark)");
  const lire = () => {
    try { const v = localStorage.getItem(CLE); return v === "clair" || v === "sombre" ? v : "systeme"; }
    catch { return "systeme"; } // stockage refusé : on suit la machine
  };
  const poser = () => {
    const choix = lire();
    document.documentElement.dataset.theme = choix === "systeme" ? (systeme.matches ? "sombre" : "clair") : choix;
  };
  poser();
  systeme.addEventListener("change", poser);
  // Un autre onglet a changé d'avis : celui-ci suit.
  addEventListener("storage", (ev) => { if (ev.key === CLE) poser(); });

  globalThis.apparence = {
    lire,
    choisir(v) {
      try { if (v === "systeme") localStorage.removeItem(CLE); else localStorage.setItem(CLE, v); }
      catch { /* sans stockage, rien ne se retient */ }
      poser();
    },
  };
})();
