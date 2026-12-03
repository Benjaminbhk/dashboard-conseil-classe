/* Contrôleur : mode admin (import, corrections, synthèses) et mode présentation. */
(function () {
  const $ = s => document.querySelector(s);
  const esc = App.esc, fr = App.fr;
  let DATA = null, M = null, sel = null, idx = 0;

  const toast = msg => { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); };

  async function sauver() { await App.store.enregistrer(DATA); }
  function recalc() {
    App.tonaliteMap = DATA && DATA.meta && DATA.meta.tonaliteActive ? (DATA.tonalite || {}) : null;
    M = DATA ? App.calculer(DATA) : null;
  }

  /* ---------- rendu admin ---------- */
  function renderAdmin() {
    recalc(); majBoutons();
    $("#vide").hidden = !!DATA; $("#contenu").hidden = !DATA;
    if (!DATA) { $("#meta-titre").textContent = ""; return; }
    $("#meta-titre").textContent = `${DATA.meta.classe} · ${DATA.meta.periode} · ${DATA.meta.annee}`;
    renderTableau(); renderEditeur(); renderApercu();
  }

  function colonnes() {
    const set = new Set();
    DATA.eleves.forEach(e => Object.keys(App.notes2(e)).forEach(m => set.add(m)));
    return [...set].sort((a, b) => App.matiere(a).ordre - App.matiere(b).ordre);
  }

  function renderTableau() {
    const cols = colonnes();
    let h = `<thead><tr><th class="nomcol">Élève</th><th>Moy.</th>${cols.map(m => `<th title="${esc(m)}">${esc(App.matiere(m).court)}</th>`).join("")}</tr></thead><tbody>`;
    M.eleves.forEach(e => {
      const n2 = App.notes2(e), man = (e.manuel && e.manuel.notes2) || {};
      h += `<tr data-id="${esc(e.id)}" class="${e.id === sel ? "sel" : ""}"><td class="nm">${esc(e.nom)} ${esc(e.prenom)}</td><td class="moy">${fr(e.gen)}</td>`;
      cols.forEach(m => {
        const has = m in n2, v = n2[m];
        h += `<td class="${m in man ? "manuel" : ""}">${has || m in man ? `<input data-m="${esc(m)}" value="${v == null ? "" : String(v).replace(".", ",")}" inputmode="decimal">` : ""}</td>`;
      });
      h += `</tr>`;
    });
    $("#tableau").innerHTML = h + "</tbody>";
  }

  $("#tableau").addEventListener("click", ev => {
    const tr = ev.target.closest("tr[data-id]");
    if (tr && ev.target.closest("td.nm")) { sel = tr.dataset.id; renderAdmin(); }
  });
  $("#tableau").addEventListener("focusin", ev => {
    const tr = ev.target.closest("tr[data-id]");
    if (tr && tr.dataset.id !== sel) { sel = tr.dataset.id; document.querySelectorAll("#tableau tr.sel").forEach(r => r.classList.remove("sel")); tr.classList.add("sel"); renderEditeur(); renderApercu(); }
  });
  $("#tableau").addEventListener("change", async ev => {
    const inp = ev.target.closest("input[data-m]"); if (!inp) return;
    const e = DATA.eleves.find(x => x.id === inp.closest("tr").dataset.id);
    const raw = inp.value.trim(), v = raw === "" ? null : App.num(raw);
    if (raw !== "" && (v == null || v < 0 || v > 20)) { toast("Note invalide (0 à 20)"); inp.value = ""; return; }
    e.manuel = e.manuel || {}; e.manuel.notes2 = e.manuel.notes2 || {};
    if (e.notes2[inp.dataset.m] === v) delete e.manuel.notes2[inp.dataset.m];
    else e.manuel.notes2[inp.dataset.m] = v;
    await sauver(); recalc();
    inp.parentElement.classList.toggle("manuel", inp.dataset.m in e.manuel.notes2);
    const me = M.eleves.find(x => x.id === e.id);
    inp.closest("tr").querySelector(".moy").textContent = fr(me.gen);
    renderApercu(); toast("Moyenne mise à jour");
  });

  /* ---------- éditeur de synthèse ---------- */
  // « texte (matière) » <-> {txt, m}
  const versTexte = arr => (arr || []).map(x => typeof x === "string" ? x : x.txt + (x.m ? ` (${x.m})` : "")).join("\n");
  const depuisTexte = s => s.split("\n").map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    return m ? { txt: m[1], m: m[2] } : { txt: l };
  });

  function renderEditeur() {
    const ed = $("#editeur");
    const e = DATA.eleves.find(x => x.id === sel);
    if (!e) { ed.innerHTML = `<p style="color:#8a909b">Clique sur un nom pour voir l'aperçu de son écran et rédiger sa synthèse.</p>`; return; }
    const syn = e.syn || {};
    const appr = (list, titre) => list && list.length ? `<details><summary>${titre} (${list.length})</summary>${list.map(a => `<p><b>${esc(a.m || "Appréciation globale")}</b> — ${esc(a.txt)}</p>`).join("")}</details>` : "";
    ed.innerHTML = `
      <h3>${esc(e.prenom)} ${esc(e.nom)}</h3>
      <p style="font-size:13px;color:#6b717c;margin:4px 0 0">Synthèse des appréciations du bulletin du T1 : une ligne par point, la matière entre parenthèses à la fin.</p>
      <div class="ligne-btn"><button class="btn sec petit" id="b-prefill" ${(e.appr2 || []).length ? "" : "disabled"}>Pré-remplir avec la 1re phrase de chaque appréciation</button></div>
      <label>Aménagements <small>(affichés en haut de la fiche, entre le prénom et la moyenne)</small></label>
      <div class="ligne-btn amen-choix">${App.TYPES_AMEN.map(t => `<label class="amen-case"><input type="checkbox" data-amen="${t}" ${App.amenagements(e).some(x => String(x).toUpperCase().startsWith(t)) ? "checked" : ""}> ${t}</label>`).join("")}
        <input id="amen-autre" placeholder="autre (ex. tiers-temps)" value="${esc(App.amenagements(e).filter(x => !App.TYPES_AMEN.some(t => String(x).toUpperCase().startsWith(t))).join(", "))}"></div>
      ${e.amenagements && e.amenagements.length ? `<p style="font-size:13px;color:#6b717c;margin:2px 0 0">Trouvé dans Pronote : ${esc(e.amenagements.join(", "))}${e.manuel && e.manuel.amenagements ? " · <button class=\"lienbtn\" id=\"b-reset-amen\">revenir à Pronote</button>" : ""}</p>` : ""}
      <label>Points forts</label>
      <textarea data-k="forts" placeholder="Excellent niveau en sciences (maths, PC)">${esc(versTexte(syn.forts))}</textarea>
      <label>Points de vigilance</label>
      <textarea data-k="vigilance" placeholder="S'est économisé en cours d'année (français)">${esc(versTexte(syn.vigilance))}</textarea>
      <label>Phrase de synthèse générale <small>(facultatif, ex. appréciation du PP)</small></label>
      <textarea data-k="seconde">${esc(syn.seconde || "")}</textarea>
      <div class="ligne-btn">
        <label class="btn sec petit">Photo<input type="file" id="f-photo" accept="image/*" hidden></label>
        ${e.photo ? `<button class="btn sec petit" id="b-nophoto">Retirer la photo</button>` : ""}
        ${e.manuel && Object.keys(e.manuel.notes2 || {}).length ? `<button class="btn sec petit" id="b-reset">Annuler mes corrections de notes</button>` : ""}
        ${e.manuel && Object.keys(e.manuel.mots || {}).length ? `<button class="btn sec petit" id="b-reset-mots">Annuler mes corrections de mots-clés</button>` : ""}
        <button class="btn go petit" id="b-present-e">▶ Présenter à partir de cet élève</button>
      </div>
      ${appr(e.appr2, "Appréciations de 2nde saisies")}
      ${appr(e.appr3, "Appréciations de 3e (T3)")}
      ${e.globale3 ? `<details><summary>Appréciation globale de 3e</summary><p>${esc(e.globale3)}</p></details>` : ""}`;
    ed.querySelectorAll("textarea").forEach(t => t.addEventListener("input", async () => {
      e.syn = e.syn || {};
      const k = t.dataset.k;
      e.syn[k] = (k === "forts" || k === "vigilance") ? depuisTexte(t.value) : t.value.trim();
      await sauver(); recalc(); renderApercu();
    }));
    const majAmen = async () => {
      const coches = [...ed.querySelectorAll("input[data-amen]")].filter(c => c.checked).map(c => c.dataset.amen);
      const autres = $("#amen-autre").value.split(",").map(x => x.trim()).filter(Boolean);
      e.manuel = e.manuel || {}; e.manuel.amenagements = [...coches, ...autres];
      await sauver(); recalc(); renderApercu();
    };
    ed.querySelectorAll("input[data-amen]").forEach(c => c.addEventListener("change", majAmen));
    $("#amen-autre").addEventListener("change", majAmen);
    if ($("#b-reset-amen")) $("#b-reset-amen").onclick = async () => { delete e.manuel.amenagements; await sauver(); renderAdmin(); };
    $("#b-prefill").onclick = async () => {
      const premiere = t => (String(t).match(/^.*?[.!?](\s|$)/) || [t])[0].trim();
      const lignes = (e.appr2 || []).map(a => `${premiere(a.txt)} (${App.matiere(a.m).court || a.m})`).join("\n");
      const ta = ed.querySelector('textarea[data-k="forts"]');
      ta.value = (ta.value ? ta.value + "\n" : "") + lignes; ta.dispatchEvent(new Event("input"));
      toast("À trier entre points forts et vigilance, et à raccourcir");
    };
    $("#f-photo").onchange = async ev => { const f = ev.target.files[0]; if (!f) return; e.photo = await imageEnDataURL(f, 400); await sauver(); renderAdmin(); };
    if ($("#b-nophoto")) $("#b-nophoto").onclick = async () => { delete e.photo; await sauver(); renderAdmin(); };
    if ($("#b-reset-mots")) $("#b-reset-mots").onclick = async () => { delete e.manuel.mots; await sauver(); renderAdmin(); toast("Mots-clés détectés rétablis"); };
    if ($("#b-reset")) $("#b-reset").onclick = async () => { delete e.manuel.notes2; await sauver(); renderAdmin(); toast("Notes de l'import rétablies"); };
    $("#b-present-e").onclick = () => presenter(1 + M.eleves.filter(x => x.gen != null).findIndex(x => x.id === sel));
  }

  function renderApercu() {
    const ap = $("#apercu");
    if (!M) return;
    const i = M.eleves.findIndex(x => x.id === sel);
    if (i < 0) App.renderClasse(ap, M, "");
    else App.renderEleve(ap, M, M.eleves[i], "");
  }

  /* ---------- fichiers ---------- */
  function imageEnDataURL(file, maxPx) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => {
        if (!maxPx || file.type === "image/svg+xml") return res(r.result);
        const img = new Image();
        img.onload = () => {
          const k = Math.min(1, maxPx / Math.max(img.width, img.height));
          const c = document.createElement("canvas"); c.width = img.width * k; c.height = img.height * k;
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.88));
        };
        img.onerror = rej; img.src = r.result;
      };
      r.onerror = rej; r.readAsDataURL(file);
    });
  }

  async function importerJson(file) {
    try {
      const obj = JSON.parse(await file.text());
      if (obj.eleves && obj.meta) { DATA = obj; toast("Sauvegarde restaurée"); }
      else if (DATA) { // fichier de synthèses { id: {forts, vigilance, ...} }
        let n = 0;
        DATA.eleves.forEach(e => { if (obj[e.id]) { e.syn = Object.assign({}, e.syn, obj[e.id]); n++; } });
        toast(`${n} synthèse(s) importée(s)`);
      } else throw new Error("commence par « Importer depuis Pronote »");
      await sauver(); renderAdmin();
    } catch (err) { toast("Fichier non reconnu : " + err.message); }
  }

  $("#f-json").onchange = ev => { if (ev.target.files[0]) importerJson(ev.target.files[0]); ev.target.value = ""; };
  /* Photos en lot : chaque fichier est rattaché à l'élève dont le nom et le prénom figurent dans le nom du fichier
     (« BARDES Quentin.jpg », « quentin_bardes.png »…). Les photos restent dans le navigateur. */
  const normNom = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z]+/g, " ").trim();
  async function importerPhotos(files) {
    if (!DATA) { toast("Commence par « Importer depuis Pronote »"); return; }
    let ok = 0; const inconnus = [];
    for (const f of files) {
      const mots = new Set(normNom(f.name.replace(/\.[^.]+$/, "")).split(" "));
      const cand = DATA.eleves.filter(e => normNom(e.nom).split(" ").every(w => mots.has(w)) && mots.has(normNom(e.prenom).split(" ")[0]));
      if (cand.length !== 1) { inconnus.push(f.name); continue; }
      cand[0].photo = await imageEnDataURL(f, 400); ok++;
    }
    await sauver(); renderAdmin();
    toast(`${ok} photo(s) ajoutée(s)` + (inconnus.length ? ` · non reconnues : ${inconnus.slice(0, 5).join(", ")}${inconnus.length > 5 ? "…" : ""}` : ""));
  }

  /* ---------- coller depuis Pronote ---------- */
  $("#lien-extracteur").href = App.lienExtracteur();
  $("#lien-extracteur").onclick = ev => { ev.preventDefault(); toast("Glisse ce bouton dans ta barre de favoris, puis utilise-le dans Pronote"); };
  // bouton bleu tant que rien n'a été importé de Pronote, blanc ensuite (comme les autres)
  function majBoutons() {
    $("#b-pronote").classList.toggle("sec", !!DATA?.meta?.pronote_le);
  }
  $("#b-pronote").onclick = () => { $("#modal-pronote").hidden = false; $("#ta-pronote").focus(); };
  $("#b-effacer").onclick = async () => {
    if (!confirm("Effacer toutes les données gardées dans ce navigateur (notes, appréciations, photos, absences, synthèses) ? Pense à « Sauvegarder (.json) » avant si tu veux les garder.")) return;
    await App.store.effacer(); DATA = null; sel = null; renderAdmin(); toast("Toutes les données ont été effacées de ce navigateur");
  };
  $("#b-fermer").onclick = () => { $("#modal-pronote").hidden = true; };
  $("#b-copier-script").onclick = async () => {
    const code = "(" + App.extracteurPronote.toString() + ")()";
    try { await navigator.clipboard.writeText(code); toast("Script copié"); }
    catch (e) { $("#ta-pronote").value = code; $("#ta-pronote").select(); toast("Copie le script sélectionné (Ctrl+C), puis efface la zone"); }
  };
  // bulletins de fin de 3e (PDF Pronote) : lus ici, avec pdf.js, avant d'appliquer le reste
  async function lire3e(obj) {
    if (!obj || !obj.bulletins3) return;
    const t = {}; let n = 0; const total = Object.keys(obj.bulletins3).length;
    for (const [nomP, b64] of Object.entries(obj.bulletins3)) {
      toast(`Lecture des bulletins de 3e : ${++n}/${total}…`);
      try {
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        t[nomP] = await App.lireBulletin3e(bytes);
      } catch (e) { console.warn("bulletin de 3e illisible", e); }
    }
    obj.troisieme = t; delete obj.bulletins3;
  }
  $("#b-appliquer").onclick = async () => {
    try {
      let obj;
      try { obj = JSON.parse($("#ta-pronote").value.trim()); } catch (e) { throw new Error("le texte collé n'est pas celui produit par l'extracteur"); }
      await lire3e(obj);
      const r = App.importerPronote(DATA, obj);
      DATA = r.data; // créé à partir du bulletin si aucun classeur n'était importé
      await sauver(); renderAdmin();
      $("#modal-pronote").hidden = true; $("#ta-pronote").value = "";
      if (DATA.meta.tonaliteActive) setTimeout(() => analyser(false), 2800); // nouvelles appréciations : tonalité à jour
      toast(r.absences === true ? `Absences et retards mis à jour (${r.ok} élève(s) avec au moins un évènement)` : r.photos === true ? `${r.ok} photo(s) ajoutée(s)` : `${r.ok} élève(s) mis à jour depuis Pronote` + (r.photos != null ? `, ${r.photos} photo(s)` : "") + (r.absences != null ? ", assiduité mise à jour" : "") + (r.troisieme != null ? `, fin de 3e pour ${r.troisieme} élève(s)` : "") + (r.amenagements != null ? `, aménagements pour ${r.amenagements} élève(s)` : "") + (r.inconnus.length ? ` · non reconnus : ${r.inconnus.join(", ")}` : ""));
    } catch (err) { toast("Impossible : " + err.message); }
  };

  /* ---------- tonalité des mots-clés (modèle local, js/tonalite.js) ---------- */
  // différences entre les mots-clés des règles seules et ceux corrigés par le modèle, appréciation par appréciation
  function diffTonalite() {
    const lignes = [], doutes = [], carte = DATA.tonalite || {}, actif = !!DATA.meta.tonaliteActive;
    DATA.eleves.forEach(e => (e.appr2 || []).forEach(a => {
      App.tonaliteMap = null; const r = App.themesTexte(a.txt);
      App.tonaliteMap = carte; const m = App.themesTexte(a.txt);
      // à vérifier : une idée et son contraire retenus dans la même appréciation (« sérieux » et « manque de sérieux »)
      const f = actif ? m : r, contra = [...f.keys()].filter(x => f.get(x) === "+" && f.has(App.motContraire(x)));
      if (contra.length) doutes.push(`<tr><td>${esc(e.prenom)} ${esc(e.nom)}<br><small>${esc(App.matiere(a.m).court)}</small></td><td>${contra.map(x => `<span class="t-pos">${esc(x)}</span> / <span class="t-neg">${esc(App.motContraire(x))}</span>`).join("<br>")}</td><td class="t-txt">${esc(a.txt)}</td></tr>`);
      const fmt = (mp, x) => `<span class="${mp.get(x) === "+" ? "t-pos" : "t-neg"}">${esc(x)}</span>`;
      const avant = [...r.keys()].filter(x => !m.has(x)), apres = [...m.keys()].filter(x => !r.has(x));
      if (avant.length || apres.length) lignes.push(`<tr><td>${esc(e.prenom)} ${esc(e.nom)}<br><small>${esc(App.matiere(a.m).court)}</small></td><td>${avant.map(x => fmt(r, x)).join(", ") || "—"}</td><td>${apres.map(x => fmt(m, x)).join(", ") || "<i>retiré</i>"}</td><td class="t-txt">${esc(a.txt)}</td></tr>`);
    }));
    recalc();
    const aVerifier = doutes.length ? `<h3 class="t-titre">À vérifier : une idée et son contraire dans la même appréciation (${doutes.length})</h3><p class="aide"><small>Souvent légitime (« sérieux mais manque de rigueur ») ; sinon, clic droit sur le mot en présentation.</small></p><table class="t-diff"><tr><th>Élève</th><th>Mots</th><th>Appréciation</th></tr>${doutes.join("")}</table>` : "";
    return aVerifier + (lignes.length ? `<h3 class="t-titre">Différences entre les règles et le modèle (${lignes.length})</h3><table class="t-diff"><tr><th>Élève</th><th>Règles seules</th><th>Avec le modèle</th><th>Appréciation</th></tr>${lignes.join("")}</table>`
      : `<p class="aide">Aucune différence entre les règles et le modèle${Object.keys(carte).length ? "" : " (pas encore d'analyse)"}.</p>`);
  }
  function majTonalite() {
    if (!DATA) return;
    const n = Object.keys(DATA.tonalite || {}).length;
    $("#c-tonalite").checked = !!DATA.meta.tonaliteActive; $("#c-tonalite").disabled = !n;
    $("#tonalite-etat").textContent = n ? `${n} bouts de phrase analysés. ${DATA.meta.tonaliteActive ? "Couleurs : modèle + règles." : "Couleurs : règles seules."}` : "Pas encore d'analyse.";
    $("#tonalite-diff").innerHTML = diffTonalite();
  }
  let enCours = false;
  async function analyser(manuel) {
    if (!DATA || enCours) return;
    enCours = true; $("#b-analyser").disabled = true;
    const etat = msg => { $("#tonalite-etat").textContent = msg; if (!manuel) toast(msg); };
    try {
      const n = await App.analyserTonalite(DATA, etat, () => sauver());
      if (manuel && n) DATA.meta.tonaliteActive = true; // 1re analyse : on l'active, la case permet de comparer
      await sauver(); recalc(); renderAdmin(); majTonalite();
      if (!manuel && n) toast(`Tonalité : ${n} nouveau(x) bout(s) de phrase analysé(s)`);
    } catch (err) {
      console.warn(err); etat("Analyse impossible : " + (err.message || err) + ". Vérifie la connexion (téléchargement du modèle) puis réessaie.");
    } finally { enCours = false; $("#b-analyser").disabled = false; }
  }
  $("#b-tonalite").onclick = () => { if (!DATA) return toast("Importe d'abord les données"); $("#modal-tonalite").hidden = false; majTonalite(); };
  $("#b-fermer-tonalite").onclick = () => { $("#modal-tonalite").hidden = true; };
  $("#b-analyser").onclick = () => analyser(true);
  $("#c-tonalite").onchange = async ev => { DATA.meta.tonaliteActive = ev.target.checked; await sauver(); recalc(); renderAdmin(); majTonalite(); };

  $("#b-export").onclick = () => {
    if (!DATA) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(DATA)], { type: "application/json" }));
    a.download = `conseil-${DATA.meta.classe.replace(/\s+/g, "")}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  // glisser-déposer n'importe où
  addEventListener("dragover", ev => { ev.preventDefault(); $("#admin").classList.add("survol"); });
  addEventListener("dragleave", ev => { if (!ev.relatedTarget) $("#admin").classList.remove("survol"); });
  addEventListener("drop", ev => {
    ev.preventDefault(); $("#admin").classList.remove("survol");
    const images = [...ev.dataTransfer.files].filter(f => f.type.startsWith("image/"));
    if (images.length) importerPhotos(images);
    for (const f of ev.dataTransfer.files) {
      if (f.type.startsWith("image/")) continue;
      if (/\.json$/i.test(f.name)) importerJson(f);
      else toast("Format non pris en charge : " + f.name);
    }
  });

  /* ---------- présentation ---------- */
  // les élèves sans aucune note sur la période (départ, arrivée tardive) ne sont pas présentés
  const slides = () => [{ type: "classe" }, ...M.eleves.filter(e => e.gen != null).map(e => ({ type: "eleve", e }))];
  function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); $("#stage").style.transform = `translate(-50%,-50%) scale(${s})`; }
  // panneau des appréciations ouvert par-dessus l'écran élève (null = fermé) ; voir App.renderAppr
  let vueAppr = null;
  function show(i) {
    const S = slides(), avant = idx; idx = Math.max(0, Math.min(S.length - 1, i));
    const s = S[idx], pos = `${idx}/${S.length - 1} · ← → · L : liste · A : appréciations · Échap : admin`;
    s.type === "classe" ? App.renderClasse($("#stage"), M, pos) : App.renderEleve($("#stage"), M, s.e, pos);
    // en changeant d'élève, on garde le choix du pôle ; un mot-clé est propre à l'élève, on le referme
    if (vueAppr && vueAppr.type === "mot" && idx !== avant) vueAppr = null;
    if (vueAppr && s.type !== "eleve") vueAppr = null;
    if (vueAppr) App.renderAppr($("#stage"), s.e, vueAppr);
  }
  function appr(vue) { vueAppr = vue; show(idx); }
  function presenter(i) {
    if (!DATA) return;
    recalc();
    $("#admin").hidden = true; $("#present").hidden = false;
    $("#liste div").innerHTML = slides().map((s, k) => `<button data-i="${k}">${s.type === "classe" ? "Vue classe" : esc(s.e.nom + " " + s.e.prenom)}</button>`).join("");
    fit(); show(i || 0);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function quitter() {
    $("#present").hidden = true; $("#admin").hidden = false;
    if (document.fullscreenElement) document.exitFullscreen?.();
    const s = slides()[idx]; if (s && s.e) sel = s.e.id;
    renderAdmin();
  }
  $("#b-present").onclick = () => presenter(0);
  $("#liste").onclick = ev => { const b = ev.target.closest("button"); if (b) { show(+b.dataset.i); $("#liste").classList.remove("on"); } };
  $("#stage").onclick = ev => {
    const s = slides()[idx]; if (!s || s.type !== "eleve") return;
    const b = ev.target.closest("[data-vue]");
    if (b) { const v = b.dataset.vue; appr(v === "fermer" ? null : v === "poles" ? { type: "poles" } : { type: "pole", id: v.slice(5) }); return; }
    const mc = ev.target.closest(".mc[data-lib]");
    if (mc) appr({ type: "mot", lib: mc.dataset.lib, aff: mc.firstChild.textContent, ton: mc.classList.contains("pos") ? "+" : "−" });
  };
  /* clic droit sur un mot-clé : idée détectée → son contraire → masquée → idée détectée (enregistré avec les données) */
  $("#stage").oncontextmenu = async ev => {
    const mc = ev.target.closest(".mc[data-lib]"), s = slides()[idx];
    if (!mc || !s || s.type !== "eleve") return;
    ev.preventDefault();
    const e = DATA.eleves.find(x => x.id === s.e.id); if (!e) return;
    const mots = ((e.manuel ||= {}).mots ||= {});
    mc.dataset.lib.split("|").forEach(lib => {
      const c = mots[lib];
      if (!c) mots[lib] = App.motContraire(lib) ? "contraire" : "masque";
      else if (c === "contraire") mots[lib] = "masque";
      else delete mots[lib];
    });
    await sauver(); recalc(); show(idx);
  };
  addEventListener("resize", fit);
  addEventListener("keydown", ev => {
    if ($("#present").hidden) return;
    const L = $("#liste");
    if (["ArrowRight", "PageDown", " "].includes(ev.key)) { ev.preventDefault(); show(idx + 1); }
    else if (["ArrowLeft", "PageUp"].includes(ev.key)) show(idx - 1);
    else if (ev.key === "Home") show(0);
    else if (ev.key.toLowerCase() === "l") L.classList.toggle("on");
    else if (ev.key.toLowerCase() === "a") { if (slides()[idx].type === "eleve") appr(vueAppr ? null : { type: "poles" }); }
    else if (ev.key === "Backspace" && vueAppr) { ev.preventDefault(); appr(vueAppr.type === "pole" ? { type: "poles" } : null); }
    else if (vueAppr && vueAppr.type === "poles" && /^[1-9]$/.test(ev.key)) { const t = $("#stage .ap-tuile:nth-child(" + ev.key + ")"); if (t) t.click(); }
    else if (ev.key === "Escape") { if (L.classList.contains("on")) L.classList.remove("on"); else if (vueAppr) appr(null); else quitter(); }
  });
  // si les données changent dans un autre onglet (admin ouvert à côté), la présentation suit
  addEventListener("focus", async () => { const d = await App.store.charger(); if (d && JSON.stringify(d) !== JSON.stringify(DATA)) { DATA = d; recalc(); $("#present").hidden ? renderAdmin() : show(idx); } });

  (async () => { DATA = await App.store.charger(); renderAdmin(); })();
})();
