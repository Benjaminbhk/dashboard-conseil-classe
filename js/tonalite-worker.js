/* Travailleur (Web Worker) du modèle de tonalité : le calcul tourne à part, la page reste réactive.
   Reçoit { modele, textes }, renvoie la progression puis un score (−1 à +1) par texte. Rien ne sort du navigateur :
   seul le modèle est téléchargé (une fois, puis cache du navigateur). */
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6";
env.allowLocalModels = false;

// étoiles (1 à 5) ramenées entre −1 et +1, ou positif / négatif / neutre selon le modèle
const valeur = lab => { lab = String(lab).toLowerCase(); const n = parseInt(lab, 10);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? (n - 3) / 2 : /pos/.test(lab) ? 1 : /neg/.test(lab) ? -1 : 0; };

let pipe = null, modeleCharge = null;
self.onmessage = async ev => {
  const { modele, textes } = ev.data;
  try {
    if (!pipe || modeleCharge !== modele) {
      const vus = {};
      pipe = await pipeline("text-classification", modele, {
        dtype: "q8", device: "wasm",
        progress_callback: p => {
          if (p.status !== "progress" || !p.total) return;
          vus[p.file] = [p.loaded, p.total];
          const [l, t] = Object.values(vus).reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
          self.postMessage({ type: "progres", msg: `Téléchargement du modèle : ${Math.round(l / 1e6)} / ${Math.round(t / 1e6)} Mo` });
        },
      });
      modeleCharge = modele;
    }
    const t0 = performance.now();
    for (let k = 0; k < textes.length; k++) {
      const r = await pipe(textes[k], { top_k: 5 }); // un texte à la fois : pas de remplissage, progression régulière
      const arr = Array.isArray(r[0]) ? r[0] : r;
      const score = Math.round(arr.reduce((a, x) => a + x.score * valeur(x.label), 0) * 100) / 100;
      const reste = Math.round((performance.now() - t0) / (k + 1) * (textes.length - k - 1) / 1000);
      self.postMessage({ type: "res", texte: textes[k], score, msg: `Analyse de la tonalité : ${k + 1} / ${textes.length} bouts de phrase${reste > 5 ? ` (encore ≈ ${reste} s)` : ""}` });
    }
    self.postMessage({ type: "fin" });
  } catch (err) {
    self.postMessage({ type: "erreur", msg: String(err && err.message || err) });
  }
};
