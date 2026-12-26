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
    if (/essai\.html$/.test(location.pathname)) return;
    const a = document.createElement("a");
    a.href = new URL("essai.html", ici); a.textContent = "Essai"; a.id = "pastille-essai";
    a.style.cssText = "position:fixed;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:9999;padding:10px 14px;border-radius:999px;background:#7a2e1d;color:#fff;font:600 15px system-ui;text-decoration:none";
    document.body.append(a);
  });
})();
