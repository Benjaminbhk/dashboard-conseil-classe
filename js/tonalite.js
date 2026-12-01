/* Tonalité des appréciations par un modèle local d'analyse de sentiment (transformers.js).
   Le modèle (App.TONALITE_MODELE) est téléchargé une fois depuis Hugging Face puis gardé en cache par le navigateur ;
   les appréciations sont analysées dans ce navigateur et ne sont envoyées nulle part.
   Résultat : DATA.tonalite = { « bout de phrase en minuscules » : score de −1 (négatif) à +1 (positif) },
   lu par App.themesTexte (js/present.js) quand « utiliser le modèle » est coché. */
window.App = window.App || {};

(function () {
  // bouts de phrase : coupure à la ponctuation, aux virgules et devant « mais », « cependant », « malgré »…
  // (un mot isolé est recollé à son voisin s'ils ne sont séparés que par une virgule)
  const COUPE = /[.;!?,:()]+| (?=(?:mais|cependant|toutefois|néanmoins|pourtant|en revanche|par contre|même si|bien que|malgré) )/g;
  App.segmentsTexte = function (t) {
    const segs = []; let d = 0, m, virgule = false;
    COUPE.lastIndex = 0;
    const bornes = [];
    while ((m = COUPE.exec(t))) { bornes.push([m.index, m.index + m[0].length, m[0].includes(",")]); if (!m[0].length) COUPE.lastIndex++; }
    bornes.push([t.length, t.length, false]);
    bornes.forEach(([a, b, v]) => {
      const txt = t.slice(d, a).trim();
      if (txt) {
        const prec = segs[segs.length - 1];
        if (prec && virgule && (txt.split(" ").length < 2 || prec.txt.split(" ").length < 2)) { prec.txt = t.slice(prec.debut, a).trim(); prec.fin = a; }
        else segs.push({ debut: d, fin: a, txt });
      }
      d = b; virgule = v;
    });
    return segs;
  };
  App.scoreSegment = function (t, i) {
    const s = App.segmentsTexte(t).find(x => i >= x.debut && i < x.fin);
    return s && App.tonaliteMap ? App.tonaliteMap[s.txt] ?? null : null;
  };

  // score : étoiles (1 à 5) ramenées entre −1 et +1, ou positif / négatif / neutre selon le modèle
  const valeur = lab => { lab = String(lab).toLowerCase(); const n = parseInt(lab, 10);
    return Number.isFinite(n) && n >= 1 && n <= 5 ? (n - 3) / 2 : /pos/.test(lab) ? 1 : /neg/.test(lab) ? -1 : 0; };
  let pipe = null;
  async function charger(progres) {
    if (pipe) return pipe;
    const { pipeline, env } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6");
    env.allowLocalModels = false;
    const vus = {};
    pipe = await pipeline("text-classification", App.TONALITE_MODELE, {
      dtype: "q8",
      progress_callback: p => {
        if (p.status !== "progress" || !p.total) return;
        vus[p.file] = [p.loaded, p.total];
        const [l, tt] = Object.values(vus).reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
        progres && progres(`Téléchargement du modèle : ${Math.round(l / 1e6)} / ${Math.round(tt / 1e6)} Mo`);
      },
    });
    return pipe;
  }

  /* Analyse les bouts de phrase des appréciations du trimestre qui contiennent un mot-clé.
     Seuls les bouts pas encore analysés le sont (après un nouvel import, c'est rapide). */
  App.analyserTonalite = async function (data, progres) {
    data.tonalite = data.tonalite || {};
    const exprs = App.THEMES.flatMap(t => t[2]);
    const aFaire = new Set();
    data.eleves.forEach(e => (e.appr2 || []).forEach(a => {
      const t = App.normTexte(a.txt);
      App.segmentsTexte(t).forEach(s => { if (!(s.txt in data.tonalite) && exprs.some(x => s.txt.includes(x))) aFaire.add(s.txt); });
    }));
    const liste = [...aFaire];
    if (!liste.length) return 0;
    const clf = await charger(progres);
    const LOT = 16;
    for (let k = 0; k < liste.length; k += LOT) {
      progres && progres(`Analyse de la tonalité : ${Math.min(k + LOT, liste.length)} / ${liste.length} bouts de phrase`);
      const lot = liste.slice(k, k + LOT);
      let res = await clf(lot, { top_k: null });
      if (lot.length === 1 && res.length && !Array.isArray(res[0])) res = [res];
      res.forEach((r, j) => {
        const arr = Array.isArray(r) ? r : [r];
        data.tonalite[lot[j]] = Math.round(arr.reduce((acc, x) => acc + x.score * valeur(x.label), 0) * 100) / 100;
      });
    }
    return liste.length;
  };
})();
