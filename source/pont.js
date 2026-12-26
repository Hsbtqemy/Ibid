// La page parle au worker au lieu du service local, et rien d'autre ne change pour elle.
(() => {
  const ici = new URL("./", document.currentScript.src);
  const w = new Worker(new URL("worker.js", ici), { type: "module" });
  let n = 0; const attente = new Map();
  w.onmessage = (e) => { attente.get(e.data.id)?.(e.data); attente.delete(e.data.id); };
  w.onerror = (e) => { for (const f of attente.values()) f({ statut: 500, corps: { erreur: "le noyau n'a pas démarré : " + (e.message || "raison inconnue") } }); attente.clear(); };
  const reseau = window.fetch.bind(window);
  window.fetch = async (u, o = {}) => {
    const x = new URL(u instanceof Request ? u.url : u, location);
    if (x.origin !== location.origin || !(x.pathname.startsWith("/api/") || x.pathname === "/__pret")) return reseau(u, o);
    let corps;
    if (typeof o.body === "string") corps = JSON.parse(o.body);
    else if (o.body) corps = new Uint8Array(await new Response(o.body).arrayBuffer());
    const r = await new Promise((ok) => { const id = ++n; attente.set(id, ok); w.postMessage({ id, methode: o.method || "GET", url: x.pathname + x.search, corps }); });
    return new Response(JSON.stringify(r.corps), { status: r.statut, headers: { "Content-Type": "application/json" } });
  };
  // Rendre le fichier à la page suivante ; et une page que Safari ressort de sa mémoire
  // n'a plus de worker : elle se recharge.
  addEventListener("pagehide", () => w.terminate());
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("sw.js", ici)).catch((e) => console.error("service worker", e));

  addEventListener("DOMContentLoaded", () => {
    // iPadOS floute le haut d'une web app, sous la barre d'état, tant qu'aucun élément fixe
    // et opaque ne touche ce bord. Cette bande donne sa couleur au système sans rien peindre.
    // 100dvh : dans une web app installée, 100vh peut compter aussi la barre d'état.
    const s = document.createElement("style");
    s.textContent = "#bande-haut{position:fixed;top:0;left:0;right:0;height:12px;z-index:2147483647;pointer-events:none;background-color:var(--surface,Canvas);-webkit-background-clip:text;background-clip:text}body.coque{height:100dvh}";
    const bande = document.createElement("div"); bande.id = "bande-haut"; bande.setAttribute("aria-hidden", "true");
    document.head.append(s); document.body.append(bande);
    if (/essai\.html$/.test(location.pathname)) return;
    const a = document.createElement("a");
    a.href = new URL("essai.html", ici); a.textContent = "Essai"; a.id = "pastille-essai";
    a.style.cssText = "position:fixed;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:9999;padding:10px 14px;border-radius:999px;background:#7a2e1d;color:#fff;font:600 15px system-ui;text-decoration:none";
    // Au téléphone, au-dessus de la barre d'enregistrement et des onglets.
    if (matchMedia("(max-width: 640px)").matches) a.style.bottom = "calc(136px + env(safe-area-inset-bottom))";
    document.body.append(a);
  });
})();
