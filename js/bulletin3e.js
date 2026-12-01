/* Lecture locale des bulletins de 3e (PDF Pronote « Anciens bulletins », 3e trimestre).
   Le PDF est lu dans le navigateur avec pdf.js (copie dans vendor/pdfjs) : rien n'est envoyé ailleurs.
   Résultat : { classe3, notes3: { matière: { annee, t:[T1,T2,T3] } }, appr3: [{m, prof, txt}], globale3, abs3 } */
window.App = window.App || {};

App.chargerPdfjs = async function () {
  if (App._pdfjs) return App._pdfjs;
  const base = new URL("vendor/pdfjs/", document.baseURI).href;
  const pdfjs = await import(base + "pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
  return (App._pdfjs = pdfjs);
};

// Texte positionné de chaque page : [{ s, x, y, p }]
App.textePdf = async function (bytes, pdfjs) {
  pdfjs = pdfjs || await App.chargerPdfjs();
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
  const items = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    for (const i of tc.items) if (i.str && i.str.trim())
      items.push({ s: i.str.trim(), x: Math.round(i.transform[4]), y: Math.round(i.transform[5]), p });
  }
  await doc.destroy();
  return items;
};

App.lireBulletin3e = async function (bytes, pdfjs) {
  return App.analyserBulletin3e(await App.textePdf(bytes, pdfjs));
};

// Analyse de la mise en page (bulletin de notes Pronote, colonnes T1 | T2 | T3 élève | classe | min | max)
App.analyserBulletin3e = function (items) {
  const COLS = [175, 193, 218, 237, 255, 274];
  const VAL = /^(\d{1,2},\d{1,2}|Disp\.?|Abs\.?|N\.?\s?Not\.?|N\.?\s?Rdu\.?|Inap\.?|-)$/i;
  const num = s => /^\d{1,2},\d{1,2}$/.test(s) ? parseFloat(s.replace(",", ".")) : null;
  // lignes : regroupées par page et ordonnée (à 1 point près)
  const lignes = [];
  const pages = [...new Set(items.map(i => i.p))].sort((a, b) => a - b);
  for (const p of pages) {
    const its = items.filter(i => i.p === p).sort((a, b) => b.y - a.y || a.x - b.x);
    for (const i of its) {
      let l = lignes.find(l => l.p === p && Math.abs(l.y - i.y) <= 1);
      if (!l) lignes.push(l = { p, y: i.y, its: [] });
      l.its.push(i);
    }
  }
  lignes.forEach(l => l.its.sort((a, b) => a.x - b.x));
  const res = { classe3: "", notes3: {}, appr3: [], globale3: "", abs3: "" };

  // classe : « 3A BPR » (page 1, à côté de l'effectif) ou « 3A BPR » en tête de page 2
  const cl = items.find(i => /^3\s?[A-Z0-9]/.test(i.s) && i.y > 700 && i.s.length < 30);
  if (cl) res.classe3 = cl.s.replace(/\s*\|.*$/, "").trim();

  const etiquette = l => l.its.find(i => i.x >= 37 && i.x <= 41);
  const estProf = s => /^(M\.|Mme|Mlle|Mr|MM\.|Mmes)\s/.test(s);
  const rangs = lignes.map((l, k) => ({ l, k, e: etiquette(l) }));
  // haut du tableau de chaque page : ligne d'en-tête « Matières »
  const haut = {};
  for (const i of items) if (/^Matières$/.test(i.s)) haut[i.p] = Math.max(haut[i.p] || 0, i.y);
  const dansTableau = i => i.y < (haut[i.p] || 720) - 8;
  const etiq = rangs.filter(r => r.e && dansTableau(r.e) && r.l.y > 80);

  // valeurs d'une ligne : morceaux entre x 160 et 292, découpés, placés dans la colonne la plus proche
  function valeurs(l) {
    const v = Array(6).fill(null); let reste = [];
    for (const i of l.its) {
      if (i.x < 160 || i.x >= 292) continue;
      const mots = i.s.split(/\s+/);
      let c = COLS.reduce((b, x, k) => Math.abs(x - i.x) < Math.abs(COLS[b] - i.x) ? k : b, 0);
      let k = 0;
      for (; k < mots.length && VAL.test(mots[k]); k++) { if (c < 6) v[c] = mots[k]; c++; }
      if (k < mots.length) reste.push(mots.slice(k).join(" "));
    }
    return { v, reste };
  }

  etiq.forEach((r, n) => {
    const nom = r.e.s;
    if (estProf(nom) || /^PÔLE\b/i.test(nom)) return;
    const suiv = etiq[n + 1];
    if (!suiv || !estProf(suiv.e.s)) return; // ligne de regroupement (pôle, HG + HG SIA…)
    const { v, reste } = valeurs(r.l);
    const t = v.slice(0, 3).map(num);
    const tt = t.filter(x => x != null);
    if (!(nom in res.notes3) && tt.length)
      res.notes3[nom] = { annee: Math.round(tt.reduce((a, b) => a + b, 0) / tt.length * 100) / 100, t };
    // appréciation : fin de la ligne + lignes suivantes à droite (x ≥ 290) jusqu'à la matière suivante
    const txt = [...reste];
    const fin = etiq.slice(n + 2).find(q => !estProf(q.e.s));
    for (let k = r.k; k < lignes.length; k++) {
      const l = lignes[k];
      if (k > r.k && fin && l === fin.l) break;
      if (l.p !== r.l.p) break;
      if (k > r.k && l.its.some(i => i.x < 33)) break; // fin du tableau (Absences, orientation…)
      if (k > r.k && l.its.some(i => i.x < 37) && !l.its.some(i => i.x >= 290)) continue;
      for (const i of l.its) if (i.x >= 290 && dansTableau(i)) txt.push(i.s);
      if (l.y < 80) break;
    }
    const prof = suiv.e.s;
    const a = txt.join(" ").replace(/\s+/g, " ").trim();
    if (a) res.appr3.push({ m: nom, prof, txt: a });
  });

  // absences et appréciation globale (bas de la dernière page)
  const absL = lignes.find(l => l.its.some(i => /^Absences\s*:/.test(i.s)));
  if (absL) res.abs3 = absL.its.map(i => i.s).join(" ").replace(/\s+/g, " ").trim();
  const gk = lignes.findIndex(l => l.its.some(i => /^Appréciation globale/.test(i.s)));
  if (gk >= 0) {
    const g = [];
    for (let k = gk; k < lignes.length; k++) {
      const l = lignes[k];
      if (l.p !== lignes[gk].p || l.y < 80) break;
      const its = l.its.filter(i => !/^Appréciation globale/.test(i.s));
      if (k > gk && (its.some(i => i.x > 450) && !its.some(i => i.x < 200))) break; // signature
      g.push(...its.filter(i => i.x < 450).map(i => i.s));
    }
    res.globale3 = g.join(" ").replace(/\s+/g, " ").trim();
  }
  return res;
};
