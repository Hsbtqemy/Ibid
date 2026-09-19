// La seule dépendance d'exécution du projet ne publie pas de types.
//
// Déclarée ici plutôt qu'ignorée : sans ça, `import("citeproc")` entre dans le noyau
// en `any`, et tout ce qu'on en tire cesse d'être vérifié — y compris le passage de
// `citations` et de `bibliography`, qui sont exactement les endroits où une erreur
// sortirait au moment de rendre une référence.
//
// La surface décrite est celle qu'on utilise, et rien de plus. `citeproc-js` en expose
// beaucoup ; en déclarer davantage donnerait à croire qu'on l'a vérifié.
declare module "citeproc" {
  const CSL: {
    Engine: new (...a: never[]) => unknown;
    PROCESSOR_VERSION: string;
  };
  export default CSL;
}
