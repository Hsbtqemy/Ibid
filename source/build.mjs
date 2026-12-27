// node build.mjs <dépôt Ibid> <dossier de sortie>
import { build } from "esbuild";
import { readFileSync, readdirSync, cpSync, writeFileSync, rmSync, mkdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ICI = dirname(fileURLToPath(import.meta.url));
const IBID = resolve(process.argv[2]), PUB = resolve(process.argv[3]);
rmSync(PUB, { recursive: true, force: true }); mkdirSync(PUB, { recursive: true });

const vf = {};
for (const d of ["rendu/profils", "rendu/locales", "modele/migrations"])
  for (const f of readdirSync(join(IBID, "noyau", d))) vf[`/noyau/${d}/${f}`] = readFileSync(join(IBID, "noyau", d, f), "utf8");
const non = "readSync writeFileSync mkdirSync renameSync rmSync realpathSync statSync mkdtempSync copyFileSync openSync closeSync writeSync unlinkSync fsyncSync".split(" ");
const absents = {
  "node:fs": `const F=${JSON.stringify(vf)};export const existsSync=p=>p in F;export const readFileSync=p=>{if(!(p in F))throw Object.assign(new Error("absent "+p),{code:"ENOENT"});return F[p]};export const readdirSync=d=>Object.keys(F).filter(k=>k.startsWith(d+"/")).map(k=>k.slice(d.length+1));const non=()=>{throw new Error("cet essai n'a pas accès aux fichiers de l'appareil")};export{${non.map((n) => `non as ${n}`).join(",")}};export default{}`,
  "node:path": `export const sep="/";export const join=(...p)=>p.join("/").replace(/\\/+/g,"/");export const dirname=p=>p.replace(/\\/[^/]*$/,"")||"/";export const basename=p=>p.split("/").pop();export const extname=p=>(p.match(/\\.[^./]*$/)||[""])[0];export const isAbsolute=p=>p[0]==="/";export const resolve=(...p)=>join(...p);export const relative=(a,b)=>b;export const normalize=p=>p;`,
  "node:url": `export const fileURLToPath=u=>u;export const pathToFileURL=u=>u;`,
  "node:os": `export const homedir=()=>"/";export const tmpdir=()=>"/tmp";export const platform=()=>"web";export const uptime=()=>1;`,
  "node:crypto": `export {createHash} from "./shims.js"`,
};
await build({
  entryPoints: [join(ICI, "worker.ts")], bundle: true, format: "esm", outfile: join(PUB, "worker.js"), minify: true, charset: "utf8", target: "safari17", inject: [join(ICI, "inj.js")], nodePaths: [join(ICI, "node_modules")],
  plugins: [{ name: "ibid", setup(b) {
    b.onResolve({ filter: /^IBID\// }, (a) => ({ path: join(IBID, a.path.slice(5)) }));
    b.onResolve({ filter: /^node:/ }, (a) => ({ path: a.path, namespace: "absent" }));
    b.onResolve({ filter: /^citeproc$/ }, () => ({ path: join(IBID, "node_modules/citeproc/citeproc_commonjs.js") }));
    b.onLoad({ filter: /.*/, namespace: "absent" }, (a) => ({ contents: absents[a.path] ?? `module.exports=new Proxy({},{get:(_,n)=>n==="__esModule"?false:()=>{throw new Error("absent de l'essai : ${a.path}."+String(n))}})`, loader: "js", resolveDir: ICI }));
    b.onLoad({ filter: /(noyau|coques|outils)\/.*\.ts$/ }, (a) => ({ loader: "ts", contents: readFileSync(a.path, "utf8")
      .replace(/^if \(process\.argv\[1\] && .*\) \{$/gm, "if (false) {").replaceAll("import.meta.url", JSON.stringify(a.path.replace(IBID, ""))) }));
  } }],
});

// Les écrans, avec des adresses relatives : l'essai doit vivre sous un sous-dossier.
cpSync(join(IBID, "coques/web/public"), PUB, { recursive: true }); for (const f of readdirSync(PUB)) if (f.endsWith(".d.ts")) rmSync(join(PUB, f));
const tete = `<script src="./pont.js"></script><link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./icone-180.png"><meta name="apple-mobile-web-app-title" content="Ibid essai"><meta name="robots" content="noindex">`;
for (const f of readdirSync(PUB)) {
  if (!/\.(html|js)$/.test(f) || f === "worker.js") continue;
  let t = readFileSync(join(PUB, f), "utf8");
  t = t.replace(/(["'`])\/(?=[a-z]+\.(?:html|js|css)\b|\?(?:mots|edition)=)/g, "$1./").replace(/(href(?:=|: ?|\s*=\s*))"\/"/g, '$1"./"');
  if (f === "bandeau.js") t = remplacer(remplacer(t, 'location.pathname.replace(/^\\/+$/, "/")', '"./" + location.pathname.split("/").pop()'), 'onglet("/", ', 'onglet("./", ');
  if (f === "vue.js") t = remplacer(t, 'String(chemin).replace(/^\\/+/, "")', 'String(chemin).replace(/^.*\\//, "")');
  if (f.endsWith(".html")) t = remplacer(t, "<head>", "<head>" + tete);
  writeFileSync(join(PUB, f), t);
}
function remplacer(t, a, b) { if (!t.includes(a)) throw new Error("introuvable : " + a); return t.replace(a, () => b); }

for (const f of ["pont.js", "icone-180.png", "icone-512.png"]) cpSync(join(ICI, f), join(PUB, f));
cpSync(join(ICI, "node_modules/@sqlite.org/sqlite-wasm/dist/sqlite3.wasm"), join(PUB, "sqlite3.wasm"));
writeFileSync(join(PUB, "manifest.webmanifest"), JSON.stringify({ name: "Ibid (essai)", short_name: "Ibid essai", lang: "fr", start_url: "./index.html", scope: "./", display: "standalone", background_color: "#ffffff", theme_color: "#7a2e1d", icons: [{ src: "./icone-180.png", sizes: "180x180", type: "image/png" }, { src: "./icone-512.png", sizes: "512x512", type: "image/png" }] }));
writeFileSync(join(PUB, "robots.txt"), "User-agent: *\nDisallow: /\n"); writeFileSync(join(PUB, ".nojekyll"), "");

const page = readFileSync(join(ICI, "essai.html"), "utf8").replace("<head>", () => "<head>" + tete);
const h = createHash("sha256").update(page); const fichiers = readdirSync(PUB).filter((f) => !/^\.|robots/.test(f)).sort();
for (const f of fichiers) h.update(f).update(readFileSync(join(PUB, f)));
const version = h.digest("hex").slice(0, 8);
writeFileSync(join(PUB, "essai.html"), page.replace("__VERSION__", version));
// Tout est gardé dès l'installation ; ensuite le cache répond d'abord. Une nouvelle
// version change ce fichier, donc le cache.
writeFileSync(join(PUB, "sw.js"), `const V="ibid-essai-${version}",L=${JSON.stringify([...fichiers, "essai.html"].map((f) => "./" + f))};
self.addEventListener("install",e=>e.waitUntil(caches.open(V).then(c=>c.addAll(L.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("ibid-essai-")&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url),s=self.registration.scope;if(e.request.method!=="GET"||!u.href.startsWith(s))return;const cle=u.origin+u.pathname===s?s+"index.html":e.request;e.respondWith(caches.open(V).then(c=>c.match(cle,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
`);
console.log("version", version, readdirSync(PUB).reduce((n, f) => n + statSync(join(PUB, f)).size, 0), "octets");
