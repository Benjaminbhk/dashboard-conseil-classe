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
  /* Bout de phrase prescriptif (conseil, attente, promesse : « doit », « il faut », « je l'encourage à », « davantage »,
     « vos efforts vont payer »…) :
     un modèle d'avis le lit comme positif (ton encourageant) alors qu'il signale un manque. Si le modèle y contredit
     les règles, le mot-clé est retiré plutôt qu'inversé (un conseil n'est ni un défaut ni une qualité constatés). */
  App.PRESCRIPTIF = /(^| )(doit|doivent|devra|devrait|devront|il faut|il faudra|faudrait|ne pas hésiter|n'hésite|encourag\S*( \S+){0,2} (à|a) |invit\S*( \S+){0,2} (à|a) |(se montrer|être|etre|devenir|se rendre) plus |conseill\S* (de|d')|davantage|gagner en|veiller (à|a)|pense[rz]? (à|a)|attention (à|a)|il conviendra|il convient|à condition|reste à|attendu|souhait|espère|plus de |plus d'|vont |finira|finiront|pourra |pourront )/;
  App.scoreSegment = function (t, i) {
    const s = App.segmentsTexte(t).find(x => i >= x.debut && i < x.fin);
    const sc = s && App.tonaliteMap ? App.tonaliteMap[s.txt] ?? null : null;
    return sc == null ? null : { score: sc, conseil: App.PRESCRIPTIF.test(s.txt) };
  };

  // le modèle tourne dans un Web Worker (js/tonalite-worker.js) : la page ne se fige pas pendant l'analyse
  let worker = null;
  const SCRIPT = document.currentScript && document.currentScript.src;

  /* Analyse les bouts de phrase des appréciations du trimestre qui contiennent un mot-clé.
     Seuls les bouts pas encore analysés le sont (après un nouvel import, ou si l'analyse a été interrompue :
     les résultats sont enregistrés au fil de l'eau). */
  App.analyserTonalite = async function (data, progres, enregistrer) {
    data.tonalite = data.tonalite || {};
    const exprs = App.THEMES.flatMap(t => t[2]);
    const aFaire = new Set();
    data.eleves.forEach(e => (e.appr2 || []).forEach(a => {
      const t = App.normTexte(a.txt);
      App.segmentsTexte(t).forEach(s => { if (!(s.txt in data.tonalite) && exprs.some(x => s.txt.includes(x))) aFaire.add(s.txt); });
    }));
    const liste = [...aFaire];
    if (!liste.length) return 0;
    const w = worker ||= new Worker(new URL("tonalite-worker.js" + (SCRIPT ? new URL(SCRIPT).search : ""), SCRIPT || location.href), { type: "module" });
    await new Promise((ok, ko) => {
      let n = 0;
      w.onmessage = ev => {
        const m = ev.data;
        if (m.msg) progres && progres(m.msg);
        if (m.type === "res") { data.tonalite[m.texte] = m.score; if (++n % 25 === 0 && enregistrer) enregistrer(); }
        else if (m.type === "fin") ok();
        else if (m.type === "erreur") ko(new Error(m.msg));
      };
      w.onerror = ev => { ev.preventDefault && ev.preventDefault(); worker = null; ko(new Error(ev.message || "le calcul du modèle n'a pas pu démarrer")); };
      w.postMessage({ modele: App.TONALITE_MODELE, textes: liste });
    });
    return liste.length;
  };
})();
