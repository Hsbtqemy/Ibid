// IHM-1 — la mise en forme d'une citation, à l'écran.
//
// Le noyau donne et reçoit des intervalles en POINTS DE CODE ; le navigateur, lui, compte
// en unités UTF-16. Entre les deux, on tient un masque par unité : insérer, couper et
// basculer deviennent des gestes de tableau, sans bornes à recalculer.

/** Un bit par genre. Les noms sont ceux du noyau. */
export const BITS = { italic: 1, bold: 2, emphasis_added: 4, highlight: 8 };

/** Les masques d'un texte, une case par unité UTF-16. */
export function masquesDe(texte, marques = []) {
  const masques = new Array(texte.length).fill(0);
  const ou = [];
  let u = 0;
  for (const c of texte) { ou.push(u); u += c.length; }
  ou.push(u);
  for (const m of marques)
    for (let i = ou[m.debut] ?? u; i < (ou[m.fin] ?? u); i++) masques[i] |= BITS[m.kind];
  return masques;
}

/** Le retour : les intervalles que le noyau attend, genre par genre. */
export function marquesDepuis(texte, masques) {
  const marques = [];
  for (const [kind, bit] of Object.entries(BITS)) {
    let u = 0, i = 0, debut = null;
    for (const c of texte) {
      const pose = (masques[u] & bit) !== 0;
      if (pose && debut === null) debut = i;
      if (!pose && debut !== null) { marques.push({ kind, debut, fin: i }); debut = null; }
      u += c.length;
      i++;
    }
    if (debut !== null) marques.push({ kind, debut, fin: i });
  }
  return marques;
}

/** Le texte en morceaux d'un seul masque. */
export function morceaux(texte, masques) {
  const sortis = [];
  for (let i = 0; i < texte.length; i++) {
    const d = sortis[sortis.length - 1];
    if (d && d.masque === masques[i]) d.texte += texte[i];
    else sortis.push({ texte: texte[i], masque: masques[i] });
  }
  return sortis;
}

/** Pose un genre sur une étendue, ou le retire s'il y est déjà partout. L'italique de
 *  l'auteur et « je souligne » s'excluent : c'est l'un ou l'autre qui a voulu ce mot. */
export function basculer(texte, masques, debut, fin, kind) {
  const bit = BITS[kind];
  const lettres = [];
  for (let i = debut; i < fin; i++) if (texte[i].trim()) lettres.push(i);
  const partout = lettres.length > 0 && lettres.every((i) => masques[i] & bit);
  const autre = kind === "italic" ? BITS.emphasis_added : kind === "emphasis_added" ? BITS.italic : 0;
  return masques.map((m, i) => i < debut || i >= fin ? m : partout ? m & ~bit : (m | bit) & ~autre);
}

/** Un morceau en nœuds : `i`, `b`, `mark`, et rien d'autre. */
function noeudDe({ texte, masque }) {
  let n = document.createTextNode(texte);
  const dans = (nom, classe) => {
    const e = document.createElement(nom);
    if (classe) e.className = classe;
    e.append(n);
    n = e;
  };
  if (masque & BITS.bold) dans("b");
  if (masque & BITS.italic) dans("i");
  if (masque & BITS.emphasis_added) dans("i", "je-souligne");
  if (masque & BITS.highlight) dans("mark");
  return n;
}

export const noeudsDe = (texte, masques) => morceaux(texte, masques).map(noeudDe);

/** Le texte d'une citation dans un élément, avec sa mise en forme. */
export function poserLeTexte(element, texte, marques = [], avant = "", apres = "") {
  element.replaceChildren(avant, ...noeudsDe(texte, masquesDe(texte, marques)), apres);
  return element;
}

/** Le début d'un texte, mis en forme de même. Le masque se coupe avec lui. */
export function poserLExtrait(element, texte, marques, longueur) {
  if (texte.length <= longueur) return poserLeTexte(element, texte, marques);
  element.replaceChildren(...noeudsDe(texte.slice(0, longueur), masquesDe(texte, marques)), "…");
  return element;
}

// LE SURLIGNAGE NE SORT JAMAIS D'IBID, et une copie faite à la main est une sortie : le
// navigateur mettrait le fond jaune dans le presse-papier, et Word le garderait.
if (typeof document !== "undefined")
  document.addEventListener("copy", (ev) => {
    const s = document.getSelection();
    if (ev.defaultPrevented || !s || s.isCollapsed) return;
    const boite = document.createElement("div");
    for (let i = 0; i < s.rangeCount; i++) boite.append(s.getRangeAt(i).cloneContents());
    const surlignes = boite.querySelectorAll("mark");
    if (!surlignes.length) {
      // La sélection peut tenir tout entière DANS un surlignage : il n'est alors pas copié.
      const dedans = s.anchorNode?.parentElement?.closest("mark");
      if (!dedans) return;
    }
    for (const m of surlignes) m.replaceWith(...m.childNodes);
    ev.clipboardData.setData("text/plain", s.toString());
    ev.clipboardData.setData("text/html", boite.innerHTML.replace(/\n/g, "<br>"));
    ev.preventDefault();
  });
