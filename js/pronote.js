/* Extraction depuis Pronote (Espace Professeurs → Bulletins → Bulletin).
   1) EXTRACTEUR : s'exécute DANS Pronote (favori « Extraire Pronote » ou console). Il parcourt tous les
      élèves de la classe affichée, lit moyennes et appréciations du bulletin (lecture seule : il ne clique
      que sur « élève suivant »), puis affiche le résultat à copier.
   2) App.importerPronote : dans l'appli, applique le texte collé aux données. */
window.App = window.App || {};

App.extracteurPronote = async function () {
  const SUBJ = new Set(["Education Physique et Sportive", "Français", "Mathématiques", "Histoire-Géographie", "EMC",
    "Physique-Chimie", "Sc.de la Vie et de la Terre", "SNT", "SES", "LVA ANGLAIS", "LVB ESPAGNOL", "LVB MANDARIN",
    "LVB ALLEMAND", "LVC ESPAGNOL", "LVC MANDARIN", "Allemand", "Arts Plastiques", "LATIN", "EURO DNL HG",
    "Brevet d'initiation aéronautique"]);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const combos = () => [...document.querySelectorAll('[role=combobox], .ocb_cont, input, .as-input')]
    .map(e => (e.innerText || e.value || "").trim()).filter(v => v && v !== "on");
  const nom = () => { const c = combos(); return c[c.length - 1]; };
  const suivant = () => [...document.querySelectorAll("button,[role=button]")].find(b => (b.getAttribute("aria-label") || "").includes("élève - Suivant"));
  const appuyer = b => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
    b.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window, button: 0 })); };
  const attendreChangement = async n => { for (let k = 0; k < 30; k++) { await sleep(300); if (nom() !== n) return true; } return false; };

  function lire(texte) {
    const t = texte;
    const a = t.indexOf("Moyenne la plus haute\nEducation"), b = t.indexOf("Bulletin de notes Trimestre"),
      c = t.indexOf("Vie scolaire"), d = t.indexOf("Appréciations\n- Barre", c);
    const L = t.slice(a > 0 ? a + 22 : 0, b > 0 ? b : undefined).split("\n").map(s => s.trim()).filter(Boolean);
    const notes = {}, appr = [];
    let i = 0;
    while (i < L.length) {
      const m = L[i]; if (!SUBJ.has(m)) { i++; continue; }
      const prof = L[i + 1]; i += 2;
      let nb = null; const nums = [], txt = [];
      while (i < L.length && !SUBJ.has(L[i])) {
        const s = L[i];
        if (/^\d+\/\d+$/.test(s)) nb = s; else if (/^(\d+,\d+|Abs|Disp|N\.Not|Inap)$/.test(s)) nums.push(s); else txt.push(s);
        i++;
      }
      const v = nb !== null && /\d/.test(nums[0] || "") ? nums[0] : null;
      if (!(m in notes) || notes[m] == null) notes[m] = v;
      if (txt.length) appr.push({ m, prof, txt: txt.join(" ") });
    }
    const vs = c >= 0 ? t.slice(c, d > 0 ? d : c + 800).split("\n").map(s => s.trim()).filter(Boolean) : [];
    const ig = vs.indexOf("Appréciation globale");
    // projets d'accompagnement affichés en tête du bulletin (selon le paramétrage de l'établissement)
    const tete = (a > 0 ? t.slice(0, a) : "").split("\n").filter(x => /accompagnement/i.test(x)).join(" ");
    const amen = [...new Set((tete.match(/\b(PAP|PAI|PPRE|PPS)\b/g) || []))];
    return { notes, appr, amen, vie: vs.slice(1, ig >= 0 ? Math.min(ig, 9) : 8).join(" · "), globale: ig >= 0 ? vs.slice(ig + 1).join(" ").trim() : "" };
  }

  // image du même site -> data URL (réduite), pour le logo et les photos
  // les photos hors écran ne sont pas encore chargées (image de remplacement) : on les charge depuis data-src
  const charger = img => new Promise(r => {
    const ds = img.dataset && img.dataset.src;
    setTimeout(() => r(null), 8000);
    if (ds && img.getAttribute("src") !== ds) { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = ds; }
    else if (img.complete && img.naturalWidth > 1) r(img);
    else { img.addEventListener("load", () => r(img)); img.addEventListener("error", () => r(null)); }
  });
  const enDataURL = async (img0, maxPx, type) => {
    const img = await charger(img0);
    if (!img || img.naturalWidth <= 1) return null;
    const k = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    try { return c.toDataURL(type || "image/jpeg", 0.85); } catch (e) { return null; }
  };
  const logoImg = document.querySelector('img[alt*="Logo"]');
  const logo = logoImg ? await enDataURL(logoImg, 600, "image/png") : null;
  // petit bandeau d'avancement (l'extraction complète prend quelques minutes)
  let bandeau;
  function etat(msg) {
    if (!bandeau) { bandeau = document.createElement("div"); bandeau.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99999;background:#1f4fd1;color:#fff;padding:8px 16px;border-radius:8px;font:14px sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3)"; document.body.appendChild(bandeau); }
    bandeau.textContent = msg; bandeau.hidden = !msg;
  }
  function afficher(res, resume) {
    const json = JSON.stringify(res);
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:5%;z-index:99999;background:#fff;border:3px solid #1f4fd1;border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:10px;font:15px sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.4)";
    box.innerHTML = `<b></b><span>Copie ce texte (il est déjà sélectionné : Ctrl+C ou Cmd+C), puis colle-le dans l'appli avec « Coller depuis Pronote ».</span>
      <textarea style="flex:1;font:12px monospace" readonly></textarea><button style="padding:8px;font:inherit">Fermer</button>`;
    box.querySelector("b").textContent = resume;
    document.body.appendChild(box);
    const ta = box.querySelector("textarea"); ta.value = json; ta.focus(); ta.select();
    navigator.clipboard.writeText(json).then(() => { box.querySelector("span").textContent = "Copié dans le presse-papiers. Colle-le dans l'appli avec « Coller depuis Pronote »."; }, () => {});
    box.querySelector("button").onclick = () => box.remove();
  }

  // Page « Trombinoscope » : photos de la classe affichée
  async function lireTrombi() {
    const portraits = [...document.querySelectorAll("img.img-portrait")];
    const photos = {};
    for (const img of portraits) {
      const n = (img.alt || "").replace(/^Photo de\s*/i, "").trim();
      const d = n && await enDataURL(img, 300);
      if (d) photos[n] = d;
    }
    return { source: "pronote-trombi", extrait_le: new Date().toISOString(), logo, photos };
  }

  // Page « Récapitulatif des absences, retards et passages à l'infirmerie » (Appel et suivi) :
  // on lit le tableau tel qu'affiché, pour les semaines sélectionnées dans le calendrier.
  // Seuls les compteurs d'absences et de retards sont gardés (ni infirmerie, ni date de naissance, régime ou bourse).
  const pageAbsences = () => !!document.querySelector('[role=treegrid]') && /absences, retards/i.test(document.title);
  async function lireAbsences() {
    const grille = document.querySelector('[role=treegrid]');
    // la liste n'affiche que les lignes visibles : on la fait défiler pour toutes les lire (repérées par aria-rowindex)
    const parIndex = {};
    const prendre = () => { for (const r of grille.querySelectorAll('[role=row]')) parIndex[r.getAttribute("aria-rowindex")] =
      (r.getAttribute("aria-owns") || "").split(/\s+/).filter(Boolean)
        .map(id => { const c = document.getElementById(id); return c ? (c.textContent || "").replace(/\s+/g, " ").trim() : ""; }); };
    prendre();
    const total = +grille.getAttribute("aria-rowcount") || 0;
    const defil = [...document.querySelectorAll("[role=presentation]")]
      .filter(e => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY))
      .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    if (defil && Object.keys(parIndex).length < total) {
      for (let passe = 0; passe < 4 && Object.keys(parIndex).length < total; passe++)
        for (let y = 0; y <= defil.scrollHeight + defil.clientHeight && Object.keys(parIndex).length < total; y += defil.clientHeight * 0.5) {
          defil.scrollTop = y; defil.dispatchEvent(new Event("scroll")); await sleep(300 + passe * 300); prendre();
        }
      defil.scrollTop = 0;
    }
    const lignes = Object.keys(parIndex).sort((a, b) => a - b).map(k => parIndex[k]);
    const entetes = lignes.filter(l => l.some(x => /^(Élèves|Nb Abs|Oui)$/.test(x)));
    const col = (re, ligne) => { for (const l of entetes.slice(ligne == null ? 0 : ligne, ligne == null ? undefined : ligne + 1)) { const i = l.findIndex(x => re.test(x)); if (i >= 0) return i; } return -1; };
    const iNom = col(/^Élèves$/), iCl = col(/^Classes$/), iTot = col(/^Total/), iJust = col(/^½ journées justifiées$/),
      iOui = col(/^Oui$/), iNon = col(/^Non$/), iRet = col(/^Retards$/, 0), iNb = col(/^Nb\.$/), iMin = col(/Retards en minutes/);
    const jOui = iOui >= 0 ? iOui : iJust, jNon = iNon >= 0 ? iNon : iJust + 1, jRet = iNb >= 0 ? iNb : iRet;
    const sem = [...document.querySelectorAll('.tableJours [role=option][aria-selected=true]')]
      .map(o => { const t = document.getElementById(o.getAttribute("aria-labelledby")); return t ? t.textContent : ""; })
      .map(t => t.match(/du (\d\d\/\d\d\/\d{4}) au (\d\d\/\d\d\/\d{4})/)).filter(Boolean);
    const res = { source: "pronote-absences", extrait_le: new Date().toISOString(),
      du: sem.length ? sem[0][1] : "", au: sem.length ? sem[sem.length - 1][2] : "", eleves: {} };
    for (const l of lignes) {
      if (entetes.includes(l) || !l[iNom] || /^\d+ élèves?$/.test(l[iNom])) continue;
      res.eleves[l[iNom]] = { classe: l[iCl] || "", demi_journees: l[iTot] || "", just: l[jOui] || "", non_just: l[jNon] || "",
        retards: l[jRet] || "", retards_min: iMin >= 0 ? l[iMin] || "" : "" }; // infirmerie non reprise (03/12)
    }
    return res;
  }
  const resumeAbs = r => `absences et retards${r.du ? ` du ${r.du} au ${r.au}` : ""} (${Object.keys(r.eleves).length} élève(s) concerné(s), toutes classes)`;

  // ouvre une page du menu Pronote (lecture seule) et attend qu'elle soit prête
  async function aller(libelle, pret, rubrique) {
    const chercher = () => [...document.querySelectorAll("[role=menuitem], [role=treeitem], li, a, div, span")]
      .filter(e => (e.innerText || e.textContent || "").trim() === libelle).pop();
    let el = chercher();
    if (!el && rubrique) { // sous-menu pas encore affiché : on ouvre d'abord la rubrique (ex. « Bulletins »)
      const r = [...document.querySelectorAll("[role=menuitem], [role=treeitem], [role=tab], li")]
        .filter(e => (e.innerText || e.textContent || "").trim().split("\n")[0].trim() === rubrique).pop();
      if (r) { appuyer(r); await sleep(1200); el = chercher(); }
    }
    if (!el) return false;
    appuyer(el);
    for (let k = 0; k < 40; k++) { await sleep(500); if (pret()) { await sleep(1500); return true; } }
    return false;
  }

  // Trombinoscope : choisit la classe du bulletin dans la liste déroulante si aucune photo n'est affichée
  async function choisirClasse(classe) {
    if (document.querySelectorAll("img.img-portrait").length || !classe) return;
    for (const cb of document.querySelectorAll("[role=combobox]")) {
      appuyer(cb); await sleep(800);
      const o = [...document.querySelectorAll("[role=option]")].filter(x => (x.innerText || "").trim() === classe).pop();
      if (o) { appuyer(o); for (let k = 0; k < 30; k++) { await sleep(500); if (document.querySelectorAll("img.img-portrait").length) { await sleep(1500); return; } } return; }
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }
  }
  // Récapitulatif : ne garde que la classe du bulletin dans le filtre « Toutes les classes » (plus rapide à lire)
  async function filtrerClasse(classe) {
    if (!classe) return;
    const lab = [...document.querySelectorAll(".sr-only")].find(e => /Sélectionner des classes/.test(e.textContent || ""));
    const btn = lab && document.querySelector(`[role=button][aria-labelledby="${lab.id}"]`);
    if (!btn) return;
    appuyer(btn);
    let d; for (let k = 0; k < 10 && !d; k++) { await sleep(400); d = [...document.querySelectorAll("[role=dialog]")].filter(x => x.offsetParent && x.querySelector("[role=treeitem]")).pop(); }
    if (!d) return;
    const items = () => [...d.querySelectorAll("[role=treeitem]")];
    for (const b of [...d.querySelectorAll("[role=button]")].filter(b => /Déployer la ligne/.test(b.getAttribute("aria-label") || b.innerText || ""))) { appuyer(b); await sleep(300); }
    const cible = () => items().find(i => (i.innerText || "").trim() === classe);
    const valider = [...d.querySelectorAll("button,[role=button]")].find(b => (b.innerText || "").trim() === "Valider");
    const annuler = [...d.querySelectorAll("button,[role=button]")].find(b => /^(Annuler|Fermer)$/.test((b.innerText || b.getAttribute("aria-label") || "").trim()));
    const tout = d.querySelector(".liste_btnentete input[type=checkbox]");
    if (!cible() || !tout || !valider) { if (annuler) appuyer(annuler); return; }
    // tout décocher (la case « Tout cocher » alterne), puis cocher la classe (barre espace, comme au clavier)
    for (let k = 0; k < 2 && items().some(i => i.getAttribute("aria-checked") !== "false"); k++) { tout.click(); await sleep(500); }
    const c = cible(); c.focus();
    for (const t of ["keydown", "keyup"]) c.dispatchEvent(new KeyboardEvent(t, { key: " ", code: "Space", keyCode: 32, which: 32, bubbles: true }));
    await sleep(500);
    if (cible().getAttribute("aria-checked") !== "true") { if (annuler) appuyer(annuler); return; }
    appuyer(valider);
    await sleep(3000);
  }
  // Récapitulatif : sélectionne toutes les semaines consultables depuis la rentrée jusqu'à la semaine en cours
  // (glisser sur le calendrier, puis Maj+clic si le glisser n'a pas pris toute la plage). Depuis que toute
  // l'année est ouverte, la première semaine consultable est celle de la rentrée (avant : fin octobre).
  const debutSemaine = o => { const t = document.getElementById(o.getAttribute("aria-labelledby")); const m = t && t.textContent.match(/du (\d\d)\/(\d\d)\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };
  async function choisirSemaines() {
    const opts = () => [...document.querySelectorAll(".tableJours [role=option]")];
    const auj = new Date(), rentree = new Date(auj.getMonth() >= 7 ? auj.getFullYear() : auj.getFullYear() - 1, 8, 1); // 1er septembre
    const ok = opts().filter(o => !/disabled/.test(o.className)).filter(o => { const d = debutSemaine(o); return !d || d >= new Date(rentree - 6 * 864e5); });
    const sel = () => opts().filter(o => o.getAttribute("aria-selected") === "true");
    // fin : semaine en cours (dernière semaine commencée), sinon dernière semaine déjà sélectionnée
    const fin = [...ok].reverse().find(o => { const d = debutSemaine(o); return d && d <= auj; }) || sel().pop();
    if (!ok.length || !fin || ok.indexOf(fin) <= 0) return;
    const ev = (el, t, up, maj) => { const r = el.getBoundingClientRect();
      el.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window, button: 0, buttons: up ? 0 : 1, shiftKey: !!maj,
        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, isPrimary: true, pointerType: "mouse" })); };
    const prise = () => { const s = sel(); return s[0] === ok[0] && s[s.length - 1] === fin; };
    ev(ok[0], "pointerdown"); ev(ok[0], "mousedown"); await sleep(100);
    for (const o of ok.slice(1, ok.indexOf(fin) + 1)) { for (const t of ["pointermove", "mousemove", "pointerover", "mouseover", "mouseenter"]) ev(o, t); await sleep(60); }
    for (const t of ["pointerup", "mouseup", "click"]) ev(fin, t, true);
    await sleep(3000);
    if (prise()) return;
    // plan B : clic sur la première semaine, Maj+clic sur la semaine en cours
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) ev(ok[0], t, /up|click/.test(t));
    await sleep(600);
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) ev(fin, t, /up|click/.test(t), true);
    await sleep(3000);
  }

  // Aménagements (PAP, PAI, PPRE, PPS…) : colonne « Projets d'accompagnement » d'une liste d'élèves de Pronote
  // (Liste des élèves), sinon pictogrammes dont l'infobulle parle de projet d'accompagnement. Lecture seule.
  const TYPES = /\b(PAP|PAI|PPRE|PPS)\b|[Tt]iers[- ]temps/g;
  const typesDe = t => [...new Set((String(t || "").match(TYPES) || []).map(x => /tiers/i.test(x) ? "Tiers-temps" : x.toUpperCase()))];
  const texteCellule = c => [c.textContent || "", ...[...c.querySelectorAll("[title],[aria-label],img[alt]")].map(x => x.getAttribute("title") || x.getAttribute("aria-label") || x.getAttribute("alt") || "")].join(" ").replace(/\s+/g, " ").trim();
  async function lireGrilleComplete(grille) {
    const parIndex = {};
    const prendre = () => { for (const r of grille.querySelectorAll("[role=row]")) parIndex[r.getAttribute("aria-rowindex")] =
      (r.getAttribute("aria-owns") || "").split(/\s+/).filter(Boolean).map(id => { const c = document.getElementById(id); return c ? texteCellule(c) : ""; }); };
    prendre();
    const total = +grille.getAttribute("aria-rowcount") || 0;
    const defil = [...document.querySelectorAll("[role=presentation]")]
      .filter(e => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    if (defil && Object.keys(parIndex).length < total)
      for (let y = 0; y <= defil.scrollHeight + defil.clientHeight && Object.keys(parIndex).length < total; y += defil.clientHeight * 0.5) {
        defil.scrollTop = y; defil.dispatchEvent(new Event("scroll")); await sleep(400); prendre();
      }
    if (defil) defil.scrollTop = 0;
    return Object.keys(parIndex).sort((a, b) => a - b).map(k => parIndex[k]);
  }
  const pageListe = () => !!document.querySelector("[role=treegrid]") && /Liste des élèves|Mes élèves|accompagnement/i.test(document.title);
  async function lireAmenagements(noms) {
    const res = {};
    const grille = document.querySelector("[role=treegrid]");
    if (grille) {
      const lignes = await lireGrilleComplete(grille);
      const ent = lignes.find(l => l.some(x => /accompagnement/i.test(x)));
      const iAcc = ent ? ent.findIndex(x => /accompagnement/i.test(x)) : -1;
      const cles = new Map(noms.map(n => [normN(n), n]));
      const eleveDe = l => { for (const x of l) { const k = normN(x); const n = cles.get(k) || [...cles.keys()].find(c => k.startsWith(c + " ") || c.startsWith(k + " ")); if (n) return cles.get(n) || n; } return null; };
      for (const l of lignes) {
        if (l === ent) continue;
        const n = eleveDe(l); if (!n) continue;
        const t = typesDe(iAcc >= 0 ? l[iAcc] : l.join(" "));
        if (t.length) res[n] = t;
      }
    }
    return res;
  }

  // Bulletins de fin de 3e : menu « Anciens bulletins ». Pour chaque élève de la classe, on prend le PDF
  // « Bulletin de notes - Trimestre 3 - 3… » le plus récent (que Pronote génère sur demande, comme le bouton
  // « Voir le PDF »). Le PDF est gardé tel quel (base64) et lu ensuite DANS l'appli.
  const normN = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
  const pageAnciens = () => /Anciens bulletins/.test(document.title) && !!document.querySelector("[role=treegrid]");
  const enBase64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).replace(/^data:[^,]*,/, "")); f.onerror = () => r(null); f.readAsDataURL(blob); });
  const boutonTexte = re => [...document.querySelectorAll("button,[role=button]")].find(b => re.test((b.innerText || b.getAttribute("aria-label") || "").trim()) && b.offsetParent);
  async function pdf3e(cellule, nomEleve) {
    await fermerFenetres(false);
    document.querySelectorAll(".titre-principal").forEach(e => { e.__vu = 1; });
    appuyer(cellule);
    let doc = null;
    for (let k = 0; k < 16 && !doc; k++) {
      await sleep(400);
      const neufs = [...document.querySelectorAll(".titre-principal")].filter(e => !e.__vu);
      if (neufs.length) { await sleep(400); doc = [...document.querySelectorAll(".titre-principal")].find(e => !e.__vu && /^Bulletin de notes - Trimestre 3 - 3/.test(e.textContent.trim())) || "aucun"; }
    }
    if (!doc || doc === "aucun") return null;
    const urls = [], o = window.open;
    window.open = u => { urls.push(String(u)); const loc = {}; Object.defineProperty(loc, "href", { set(v) { urls.push(String(v)); }, get() { return ""; } });
      return { closed: false, document: { write() {}, close() {} }, close() {}, focus() {}, location: loc }; };
    try {
      appuyer(doc.closest(".liste_contenu_ligne") || doc);
      let b; for (let k = 0; k < 20 && !b; k++) { await sleep(400); b = boutonTexte(/^Voir le PDF$/); }
      if (!b) return null;
      appuyer(b);
      let u; for (let k = 0; k < 30 && !u; k++) { await sleep(400); u = urls.find(x => /\.pdf(\?|$)/i.test(x)); }
      if (!u) return null;
      // garde-fou : le fichier porte le nom de l'élève (« NOM Prénom-Trimestre 3-3B…pdf », premier prénom seulement)
      const f = normN(decodeURIComponent(u.split("?")[0].split("/").pop()).split(/-(Trimestre|Semestre|Bilan|Bulletin)/i)[0]), n = normN(nomEleve);
      if (!(f && (n === f || n.startsWith(f + " ") || f.startsWith(n + " ")))) return null;
      const rep = await fetch(new URL(u, location.href), { credentials: "include" });
      if (!rep.ok) return null;
      return await enBase64(await rep.blob());
    } catch (e) { return null; }
    finally {
      window.open = o;
      await fermerFenetres(true);
    }
  }
  // ferme les fenêtres ouvertes (choix du PDF, puis « Ce lien est valide pendant 100 secondes »)
  async function fermerFenetres(attendre) {
    const ouvertes = () => [...document.querySelectorAll("[role=dialog],[role=alertdialog]")].filter(d => d.offsetParent);
    for (let k = 0; k < (attendre ? 12 : 4); k++) {
      await sleep(400);
      for (const d of ouvertes()) {
        const f = [...d.querySelectorAll("button,[role=button]")].find(b => /^(Fermer|Annuler)$/.test((b.innerText || b.getAttribute("aria-label") || "").trim()));
        if (f) appuyer(f);
      }
      if (!ouvertes().length && k >= 2) break;
    }
  }
  async function lireAnciens(noms) {
    const grille = document.querySelector("[role=treegrid]");
    const reste = new Map(noms.map(n => [normN(n), n])), pdfs = {};
    const visibles = () => [...grille.querySelectorAll("[role=row]")].map(r => {
      const c = (r.getAttribute("aria-owns") || "").split(/\s+/).filter(Boolean).map(id => document.getElementById(id))[0];
      return c && { c, n: normN(c.textContent) };
    }).filter(Boolean);
    const cle = n => reste.has(n) ? n : [...reste.keys()].find(k => n.startsWith(k + " ") || k.startsWith(n + " "));
    let fait = 0;
    const traiter = async () => {
      // la liste est redessinée après chaque clic : on recherche la ligne à chaque fois
      for (let v; (v = visibles().find(x => cle(x.n)));) {
        const k = cle(v.n), nomP = reste.get(k); reste.delete(k);
        etat(`Bulletins de fin de 3e : ${++fait}/${noms.length}…`);
        const p = await pdf3e(v.c, v.n); if (p) pdfs[nomP] = p;
      }
    };
    await traiter();
    // la barre de défilement de la liste est un élément à part (pas un parent de la grille) : la plus haute de la page
    const defil = [...document.querySelectorAll("[role=presentation]")]
      .filter(e => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY))
      .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    if (defil) for (let passe = 0; passe < 2 && reste.size; passe++) {
      const hLigne = defil.scrollHeight / (+grille.getAttribute("aria-rowcount") || 1);
      const pas = Math.max(defil.clientHeight * 0.8, hLigne * Math.max(5, grille.querySelectorAll("[role=row]").length - 6));
      for (let y = 0; y <= defil.scrollHeight && reste.size; y += pas) {
        defil.scrollTop = y; defil.dispatchEvent(new Event("scroll")); await sleep(700 + passe * 500); await traiter();
      }
    }
    if (defil) { defil.scrollTop = 0; defil.dispatchEvent(new Event("scroll")); }
    return pdfs;
  }

  if (document.querySelector("img.img-portrait")) {
    const r = await lireTrombi(); afficher(r, `${Object.keys(r.photos).length} photos récupérées.`); return;
  }
  if (pageAbsences()) { await choisirSemaines(); const r = await lireAbsences(); afficher(r, r.du ? resumeAbs(r) : "Aucune semaine sélectionnée dans le calendrier."); return; }

  const c0 = combos();
  const periode = c0.find(v => /Trimestre|Semestre/.test(v)) || "";
  if (!suivant()) { alert("Ouvre d'abord dans Pronote « Bilan périodique de l'élève et de la classe », choisis la classe et le trimestre, puis relance le favori."); return; }
  const res = { source: "pronote-bulletin", classe: c0[0] || "", periode, extrait_le: new Date().toISOString(), logo, eleves: {} };
  if (/De\s+la\s+classe/.test(nom())) { const n = nom(); appuyer(suivant()); await attendreChangement(n); }
  for (let i = 0; i < 60; i++) {
    etat(`Bulletin : ${Object.keys(res.eleves).length + 1} élève(s) lu(s)…`);
    await sleep(1200);
    const n = nom();
    if (!n || /De\s+la\s+classe/.test(n) || res.eleves[n]) break;
    res.eleves[n] = lire((document.querySelector("main") || document.body).innerText);
    const b = suivant(); if (!b) break;
    appuyer(b);
    if (!(await attendreChangement(n))) break;
  }
  // puis, dans la foulée : photos (Trombinoscope) et assiduité (Appel et suivi → Récapitulatif)
  const bilan = [`${Object.keys(res.eleves).length} élèves extraits du bulletin (${res.classe}, ${res.periode})`];
  etat("Photos (Trombinoscope)…");
  if (await aller("Trombinoscope", () => /Trombinoscope/.test(document.title) && document.querySelectorAll("[role=combobox]").length > 0)) {
    await choisirClasse(res.classe);
    const t = await lireTrombi(); res.photos = t.photos; bilan.push(`${Object.keys(t.photos).length} photos`);
  } else bilan.push("photos : page Trombinoscope introuvable");
  etat("Aménagements (PAP, PAI, PPRE…)…");
  {
    let vu = false;
    for (const [lib, rub] of [["Liste des élèves", "Mes données"], ["Liste des élèves", "Ressources"], ["Mes élèves", null], ["Projets d'accompagnement", null]])
      if (await aller(lib, pageListe, rub || undefined)) { vu = true; break; }
    if (vu) { await filtrerClasse(res.classe); res.amenagements = await lireAmenagements(Object.keys(res.eleves)); bilan.push(`aménagements : ${Object.keys(res.amenagements).length} élève(s)`); }
    else bilan.push("aménagements : page « Liste des élèves » introuvable");
  }
  etat("Absences et retards…");
  if (await aller("Récapitulatif des absences, retards et passages à l'infirmerie", pageAbsences)) {
    await filtrerClasse(res.classe);
    await choisirSemaines();
    const a = await lireAbsences(); res.absences = a; bilan.push(a.du ? resumeAbs(a) : "absences : aucune semaine sélectionnée");
  } else bilan.push("absences : page Récapitulatif introuvable");
  etat("Bulletins de fin de 3e…");
  if (await aller("Anciens bulletins", pageAnciens, "Bulletins")) {
    const b3 = await lireAnciens(Object.keys(res.eleves)); res.bulletins3 = b3;
    bilan.push(`${Object.keys(b3).length} bulletins de fin de 3e`);
  } else bilan.push("fin de 3e : page Anciens bulletins introuvable");
  etat("");
  afficher(res, bilan.join(" · ") + ".");
};

// lien « favori » à glisser dans la barre de favoris
App.lienExtracteur = () => "javascript:(" + encodeURIComponent(App.extracteurPronote.toString()) + ")()";

/* Applique un résultat d'extraction aux données de l'appli.
   Les moyennes collées remplacent celles de l'import (les corrections manuelles restent prioritaires) ;
   les appréciations du trimestre sont remplacées par celles de Pronote. */
App.importerPronote = function (data, texte) {
  let obj = texte;
  if (typeof texte === "string") try { obj = JSON.parse(texte.trim()); } catch (e) { throw new Error("le texte collé n'est pas celui produit par l'extracteur"); }
  if (!["pronote-bulletin", "pronote-trombi", "pronote-absences"].includes(obj.source)) throw new Error("le texte collé n'est pas celui produit par l'extracteur");
  // sans classeur importé : la classe est créée à partir des élèves extraits du bulletin
  if (!data) {
    if (obj.source !== "pronote-bulletin") throw new Error("lance le favori depuis le bulletin (Bilan périodique de l'élève et de la classe)");
    const an = new Date().getMonth() >= 7 ? new Date().getFullYear() : new Date().getFullYear() - 1;
    data = { meta: { classe: obj.classe || "Classe", periode: obj.periode || "Trimestre 1", annee: `${an}-${an + 1}`, source: "pronote", importe_le: new Date().toISOString() }, eleves: [] };
  }
  data.eleves = data.eleves.filter(e => !/^\s*</.test(e.nom)); // ancien import : ligne « < De la classe > » prise pour un élève
  if (obj.logo) data.meta.logo = obj.logo;
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
  let ok = 0; const inconnus = [];
  const trouver = nomP => { const k = norm(nomP); return data.eleves.find(e => k === norm(e.nom + " " + e.prenom) || k.startsWith(norm(e.nom + " " + e.prenom) + " ")); };
  if (obj.source === "pronote-absences") {
    // récapitulatif sur une période : un élève de la classe absent du tableau n'a rien sur cette période
    if (!data.eleves.length) throw new Error("lance le favori depuis le bulletin (Bilan périodique de l'élève et de la classe)");
    const vu = new Set();
    for (const [nomP, x] of Object.entries(obj.eleves || {})) {
      const e = trouver(nomP); if (!e) continue; // élèves des autres classes : ignorés
      e.abs2 = { demi_journees: x.demi_journees, just: x.just, non_just: x.non_just, retards: x.retards, du: obj.du, au: obj.au };
      vu.add(e.id); ok++;
    }
    data.eleves.forEach(e => { if (!vu.has(e.id)) e.abs2 = { demi_journees: "", just: "", non_just: "", retards: "", du: obj.du, au: obj.au }; });
    data.meta.absences_le = obj.extrait_le;
    return { ok, inconnus, absences: true, data };
  }
  if (obj.source === "pronote-trombi") {
    for (const [nomP, photo] of Object.entries(obj.photos || {})) { const e = trouver(nomP); if (e) { e.photo = photo; ok++; } else inconnus.push(nomP); }
    data.meta.photos_le = obj.extrait_le || new Date().toISOString();
    return { ok, inconnus, photos: true, data };
  }
  for (const [nomP, x] of Object.entries(obj.eleves || {})) {
    if (/^\s*</.test(nomP)) continue; // « < De la classe > » (moyennes de la classe), pas un élève
    let e = trouver(nomP);
    if (!e && data.meta.source === "pronote") { // classe créée depuis Pronote : on ajoute l'élève
      const mots = String(nomP).trim().split(/\s+/);
      let k = 0; while (k < mots.length - 1 && /\p{Lu}/u.test(mots[k]) && mots[k] === mots[k].toUpperCase()) k++;
      e = { id: "pronote:" + norm(nomP).toLowerCase().replace(/ /g, "_"), nom: mots.slice(0, Math.max(k, 1)).join(" "),
        prenom: mots[Math.max(k, 1)] || "", options: [], notes2: {}, notes3: {}, classe3: "", abs2: null, abs3: "",
        globale3: "", appr3: [], appr2: [] };
      data.eleves.push(e);
    }
    if (!e) { inconnus.push(nomP); continue; }
    for (const [m, v] of Object.entries(x.notes || {})) e.notes2[m] = App.num(v);
    if (data.meta.source === "pronote") { // options déduites des matières du bulletin (sans classeur)
      const op = Object.keys(x.notes || {}).filter(m => /^(LVB|LVC) |LATIN|EURO|Arts|aéronautique/i.test(m))
        .map(m => m.replace(/^EURO DNL HG$/, "Section euro (DNL HG)").replace(/^LATIN$/, "Latin").replace(/^(LV[BC]) (\S+)$/, (_, l, n) => `${l} ${n[0]}${n.slice(1).toLowerCase()}`));
      if (op.length) e.options = op;
    }
    e.appr2 = x.appr || [];
    if (x.vie) e.vie2 = x.vie;
    if (x.globale) e.globale2 = x.globale;
    if (x.amen && x.amen.length) e.amenagements = x.amen;
    ok++;
  }
  data.meta.pronote_le = obj.extrait_le;
  // extraction complète : photos et assiduité récupérées dans la foulée
  const r = { ok, inconnus, data };
  if (obj.photos) r.photos = App.importerPronote(data, { source: "pronote-trombi", photos: obj.photos }).ok;
  if (obj.absences) r.absences = App.importerPronote(data, obj.absences).ok;
  // aménagements (PAP, PAI, PPRE…) lus dans la liste des élèves ; la saisie manuelle reste prioritaire à l'affichage
  if (obj.amenagements) {
    let n = 0;
    for (const [nomP, t] of Object.entries(obj.amenagements)) { const e = trouver(nomP); if (e && t && t.length) { e.amenagements = [...new Set([...(e.amenagements || []), ...t])]; n++; } }
    data.meta.amenagements_le = obj.extrait_le; r.amenagements = n;
  }
  // fin de 3e : bulletins du 3e trimestre de 3e déjà lus dans l'appli (voir bulletin3e.js)
  if (obj.troisieme) {
    let n = 0;
    for (const [nomP, x] of Object.entries(obj.troisieme)) {
      const e = trouver(nomP); if (!e || !x) continue;
      Object.assign(e, { notes3: x.notes3 || {}, appr3: x.appr3 || [], globale3: x.globale3 || "", classe3: x.classe3 || "", abs3: x.abs3 || "" }); n++;
    }
    data.meta.troisieme_le = obj.extrait_le; r.troisieme = n;
  }
  return r;
};
