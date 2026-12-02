/* Mode présentation : écran classe + un écran par élève (1920×1080, mis à l'échelle). */
window.App = window.App || {};

(function () {
  const fr = v => v == null ? "—" : v.toFixed(1).replace(".", ",");
  const sg = d => (d > 0 ? "+" : d < 0 ? "−" : "±") + fr(Math.abs(d));
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  App.fr = fr; App.esc = esc;

  // point de l'élève dans la teinte du pôle : pastel soutenu pour une matière, foncé pour la moyenne du pôle
  const point = (X, cy, v, r, fill) => v == null ? "" : `<circle cx="${X(v)}" cy="${cy}" r="${r}" fill="${fill}" stroke="#fff" stroke-width="2.5"/>`;

  /* Mots-clés : on cherche dans chaque appréciation les idées de App.THEMES (dérivés, synonymes).
     Une idée « positive » niée ou réclamée (« manque de sérieux », « doit participer davantage »)
     compte pour son pendant négatif. Chiffre = nombre d'appréciations qui l'évoquent. */
  const NEG_AVANT = /(manque|manquer|pas |pas d|peu |peu d|insuffis|doit|devra|devrait|faut|davantage|plus de |plus d'|plus |trop peu|aucun|absence de|moins |faible )[^.;!?]{0,25}$/;
  // après le mot : on ne regarde que la fin de sa proposition (jusqu'à « mais », « cependant »… ou la ponctuation),
  // ex. « le travail régulier et approfondi d'assimilation n'est pas encore suffisant »
  const NEG_APRES = /(insuffisan|davantage|à améliorer|à renforcer|à développer|à consolider|fait (encore |toujours )?défaut|doit être|pas assez|pas encore|pas toujours|pas suffisa|reste (à |encore |insuffis|fragile|timide)|encore (insuffis|fragile|timide|trop))/;
  const FIN_PROP = /[.;!?,]| (mais|cependant|toutefois|néanmoins|pourtant|en revanche|par contre) /;
  const proposition = ap => { const m = ap.match(FIN_PROP); return (m ? ap.slice(0, m.index) : ap).slice(0, 70); };
  const GARDER = /(poursuiv|continu|mainten|garder|conserv|confirm)[^.;!?]{0,25}$/;
  // négation qui porte sur le résultat, pas sur l'idée : « ses efforts n'ont pas encore porté leurs fruits »,
  // « son investissement ne se traduit pas encore dans les notes » (les efforts existent, les résultats manquent)
  const NEG_RESULTAT = /(n'|ne )(ont|a|avait|avaient|ont encore|a encore) pas (encore |toujours |vraiment )?(porté|payé|abouti|permis|fructifié|été récompensé)|(ne |n')(se |s')?(tradui|reflèt|reflét|concrétis|pai|port|fructifi|récompens)\S* (pas|guère)/;
  // tournures négatives qui veulent dire du bien : « ne ménage pas ses efforts », « ne manque pas de… »
  const NEG_POSITIVE = /(de plus en plus|ne ménag\S* pas|ne manqu\S* pas d|n'économis\S* pas|ne compt\S* pas (ses|son|sa)|pas avare)[^.;!?]{0,25}$/;
  // manque réel (constat) par opposition à une simple demande (« davantage de rigueur », « doit participer ») :
  // si l'appréciation affirme aussi l'idée (« fait preuve de sérieux »), la demande ne la contredit pas
  const REEL_AVANT = /(manque|manquer|pas |pas d|peu |peu d|insuffis|trop peu|aucun|absence de|moins |faible )[^.;!?]{0,25}$/;
  const REEL_APRES = /(insuffisan|fait (encore |toujours )?défaut|pas assez|pas encore|pas toujours|pas suffisa|reste (encore |insuffis|fragile|timide)|encore (insuffis|fragile|timide|trop))/;
  // idée seulement espérée, juste avant le mot : « pourra progresser », « pour progresser », « cherche à progresser » :
  // ni constatée ni manquante, le mot n'est pas retenu
  const ESPOIR = /(pourr\S*|pour|afin de|afin d'|cherch\S* à|aider à|vise à|à) $/;
  App.normTexte = texte => " " + String(texte || "").normalize("NFC").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ") + " ";
  /* Avec le modèle de tonalité (js/tonalite.js) : si le bout de phrase où se trouve le mot est nettement
     de tonalité opposée à l'idée trouvée, le mot est retiré, ou passe au rouge s'il était vert hors conseil. */
  function selonModele(t, i, lib, ton) {
    if (App.TONALITE_FAITS.includes(lib)) return [lib, ton]; // faits (absences, retards) : jamais touchés par le modèle
    const r = App.tonaliteMap ? App.scoreSegment(t, i) : null, sc = r && r.score;
    if (sc == null || Math.abs(sc) < App.TONALITE_SEUIL || (sc > 0) === (ton === "+")) return [lib, ton];
    // le modèle ne fait jamais passer un mot du rouge au vert (un ton bienveillant n'est pas une qualité constatée) :
    // un mot rouge contredit est retiré ; un mot vert contredit passe au rouge, ou est retiré dans un conseil
    if (ton !== "+" || r.conseil) return null;
    const c = App.motContraire(lib);
    return c ? [c, "−"] : null;
  }
  App.themesTexte = function (texte) {
    const t = App.normTexte(texte);
    const trouves = new Map(); // libellé -> ton
    const demande = new Map(); // libellé négatif -> vrai s'il ne vient que de demandes
    App.THEMES.forEach(([lib, ton, exprs, libNeg]) => {
      exprs.forEach(x => {
        let i = 0;
        while ((i = t.indexOf(x, i)) >= 0) {
          const avant = t[i - 1], debut = !/[a-zàâäçéèêëîïôöùûüœ]/.test(avant);
          if (debut && !(ton === "+" && ESPOIR.test(t.slice(Math.max(0, i - 20), i)))) {
            const av = t.slice(Math.max(0, i - 40), i), ap = proposition(t.slice(i + x.length, i + x.length + 120));
            const nie = ton === "+" && !GARDER.test(av) && !NEG_POSITIVE.test(av) && (NEG_AVANT.test(av) || (NEG_APRES.test(ap) && !NEG_RESULTAT.test(ap)));
            const r = nie ? (libNeg ? [libNeg, "−"] : null) : [lib, ton];
            const m = r && selonModele(t, i, r[0], r[1]);
            if (m) {
              trouves.set(m[0], m[1]);
              if (m[0] === libNeg) demande.set(libNeg, (demande.get(libNeg) ?? true) && nie && !REEL_AVANT.test(av) && !REEL_APRES.test(ap));
            }
          }
          i += x.length;
        }
      });
    });
    // « fait preuve de sérieux… Avec davantage de rigueur » : sérieux constaté, la demande ne fait pas un manque
    App.THEMES.forEach(([lib, ton, , libNeg]) => {
      if (libNeg && trouves.get(lib) === "+" && demande.get(libNeg)) trouves.delete(libNeg);
    });
    return trouves;
  };
  App.themes = function (appr, avant) {
    const cpt = new Map();
    (appr || []).forEach(a => App.themesTexte(a.txt).forEach((ton, lib) => {
      const o = cpt.get(lib) || { lib, ton, n: 0, mats: [] }; o.n++; cpt.set(lib, o);
      const c = App.matiere(a.m).court || a.m; if (c && !o.mats.includes(c)) o.mats.push(c);
    }));
    const deja = new Set();
    (avant || []).forEach(txt => App.themesTexte(txt).forEach((ton, lib) => deja.add(lib)));
    return [...cpt.values()].map(o => ({ ...o, deja: deja.has(o.lib) })).sort((x, y) => y.n - x.n || x.lib.localeCompare(y.lib, "fr"));
  };
  /* Corrections à la main (clic droit sur un mot-clé, gardées dans e.manuel.mots) :
     « contraire » = l'idée passe à son pendant (régularité ↔ irrégularité) ; « masque » = mot retiré. */
  App.motContraire = lib => { const t = App.THEMES.find(x => x[0] === lib && x[3]) || App.THEMES.find(x => x[3] === lib); return t ? (t[0] === lib ? t[3] : t[0]) : null; };
  const tonDe = lib => { const t = App.THEMES.find(x => x[0] === lib); return t ? t[1] : "−"; };
  function corriger(th, e) {
    const man = (e.manuel && e.manuel.mots) || {}, out = new Map();
    th.forEach(x => {
      const c = man[x.lib];
      if (c === "masque") return;
      const lib = c === "contraire" && App.motContraire(x.lib) ? App.motContraire(x.lib) : x.lib;
      const y = out.get(lib) || { lib, ton: lib === x.lib ? x.ton : tonDe(lib), n: 0, mats: [], deja: false, src: [], corrige: false };
      y.n += x.n; y.deja ||= x.deja; y.src.push(x.lib); y.corrige ||= lib !== x.lib;
      x.mats.forEach(m => y.mats.includes(m) || y.mats.push(m));
      out.set(lib, y);
    });
    return [...out.values()].sort((a, b) => b.n - a.n || a.lib.localeCompare(b.lib, "fr"));
  }
  function zoneMots(e) {
    const nA = (e.appr2 || []).length;
    if (!nA) return `<div class="attente">Apparaîtront quand les appréciations du trimestre seront saisies.</div>`;
    const th = corriger(App.themes(e.appr2, [...(e.appr3 || []).map(a => a.txt), e.globale3 || ""]), e);
    if (!th.length) return `<div class="attente">Aucune idée récurrente dans les ${nA} appréciation(s).</div>`;
    const max = th[0].n;
    // survol : matières concernées ; clic : appréciations qui l'évoquent (voir App.renderAppr)
    const puce = x => `<span class="mc ${x.ton === "+" ? "pos" : "neg"}${x.corrige ? " corrige" : ""}" data-lib="${esc(x.src.join("|"))}" data-mat="${esc(x.mats.join(" · "))}" style="font-size:${Math.round(23 + 11 * (x.n - 1) / Math.max(max - 1, 1))}px">${esc(x.lib)}<b>${x.n}</b>${x.deja ? `<i title="déjà présent dans les appréciations de 3e">3e</i>` : ""}</span>`;
    // on ne garde que les plus fréquents, pour laisser la place à l'appréciation du trimestre
    const pos = th.filter(x => x.ton === "+").slice(0, 6), neg = th.filter(x => x.ton !== "+").slice(0, 5);
    const deja = th.some(x => x.deja);
    return `<div class="mots-defil">${pos.length ? `<div class="mots">${pos.map(puce).join("")}</div>` : ""}${neg.length ? `<div class="mots">${neg.map(puce).join("")}</div>` : ""}</div>
      <div class="mots-note">chiffre = nombre d'appréciations qui l'évoquent (sur ${nA}) · clic droit : corriger${deja ? ` · <i class="mc-3e">3e</i> déjà relevé dans les appréciations de 3e` : ""}</div>`;
  }

  /* Panneau des appréciations (touche A, ou clic sur un mot-clé), par-dessus l'écran élève.
     vue = { type: "poles" } : choix du pôle ; { type: "pole", id } : appréciations du pôle (id "tout" = toutes,
     "autre" = matières hors pôle ; l'EMC va avec les humanités, voir App.POLE_APPRECIATIONS) ; { type: "mot", lib } : appréciations qui évoquent ce mot-clé. */
  const poleAppr = a => App.POLE_APPRECIATIONS[a.m] || App.matiere(a.m).pole || "autre";
  const POLES_APPR = () => [...App.POLES, { id: "autre", nom: "Autres matières" }];
  // met en valeur, dans le texte, les expressions de l'idée « lib » (ou de l'idée positive dont c'est la négation)
  function surligner(txt, lib) {
    const libs = [].concat(lib), exprs = App.THEMES.filter(t => libs.includes(t[0]) || libs.includes(t[3])).flatMap(t => t[2]);
    txt = String(txt).normalize("NFC");
    const bas = txt.toLowerCase().replace(/[’]/g, "'"), zones = [];
    exprs.forEach(x => {
      let i = 0;
      while ((i = bas.indexOf(x, i)) >= 0) {
        if (!/[a-zàâäçéèêëîïôöùûüœ]/.test(bas[i - 1] || " ")) {
          let j = i + x.length; while (j < bas.length && /[a-zàâäçéèêëîïôöùûüœ]/.test(bas[j])) j++; // jusqu'à la fin du mot
          zones.push([i, j]);
        }
        i += x.length;
      }
    });
    zones.sort((a, b) => a[0] - b[0]);
    let out = "", k = 0;
    zones.forEach(([a, b]) => { if (a < k) return; out += esc(txt.slice(k, a)) + `<mark>${esc(txt.slice(a, b))}</mark>`; k = b; });
    return out + esc(txt.slice(k));
  }
  const carte = (a, lib) => {
    const p = poleAppr(a), c = App.matiere(a.m).court || a.m;
    return `<div class="ap-carte" style="border-left-color:var(--${p}-k, #8a909b)"><div class="ap-mat" style="color:var(--${p}-k, var(--ink2))">${esc(c)}${a.prof ? ` <small>${esc(a.prof)}</small>` : ""}</div><div class="ap-txt">${lib ? surligner(a.txt, lib) : esc(a.txt)}</div></div>`;
  };
  App.renderAppr = function (stage, e, vue) {
    const appr = e.appr2 || [], nom = `${esc(e.prenom)} ${esc(e.nom)}`;
    let html;
    if (vue.type === "poles") {
      const tuiles = POLES_APPR().map(p => ({ ...p, n: appr.filter(a => poleAppr(a) === p.id).length })).filter(p => p.n);
      const touches = tuiles.map((p, k) => `<button class="ap-tuile" data-vue="pole:${p.id}" style="background:var(--${p.id}, #f1f2f4);color:var(--${p.id}-k, var(--ink2));border-color:var(--${p.id}-k, #c0c4ca)"><span class="ap-num">${k + 1}</span>${esc(p.nom)}<small>${p.n} appréciation${p.n > 1 ? "s" : ""}</small></button>`).join("");
      html = `<div class="ap-tete"><h2>Appréciations par pôle <span>· ${nom}</span></h2><button class="ap-btn" data-vue="fermer">✕ fermer</button></div>
        ${appr.length ? `<div class="ap-tuiles">${touches}<button class="ap-tuile" data-vue="pole:tout"><span class="ap-num">${tuiles.length + 1}</span>Toutes les matières<small>${appr.length} appréciation${appr.length > 1 ? "s" : ""}</small></button></div>`
          : `<div class="attente">Pas encore d'appréciations saisies pour cet élève.</div>`}
        <div class="ap-aide">clic ou chiffre : choisir un pôle · A ou Échap : fermer · ← → : élève précédent / suivant</div>`;
    } else {
      let titre, liste, lib = null, couleur = "var(--ink)";
      if (vue.type === "mot") {
        // vue.lib : idée(s) détectée(s), séparées par « | » ; vue.aff / vue.ton : libellé et couleur affichés (après correction)
        const libs = vue.lib.split("|"); lib = libs;
        liste = appr.filter(a => { const f = App.themesTexte(a.txt); return libs.some(l => f.has(l)); });
        titre = `« ${esc(vue.aff || libs[0])} »`; couleur = (vue.ton || tonDe(libs[0])) === "+" ? "var(--good)" : "var(--bad)";
      } else {
        const p = POLES_APPR().find(x => x.id === vue.id);
        liste = vue.id === "tout" ? appr : appr.filter(a => poleAppr(a) === vue.id);
        titre = p ? esc(p.nom) : "Toutes les matières"; if (p) couleur = `var(--${p.id}-k, var(--ink2))`;
      }
      const globale = vue.type === "pole" && vue.id === "tout" && e.globale2 ? `<div class="ap-carte ap-glob"><div class="ap-mat">Appréciation générale</div><div class="ap-txt">${esc(e.globale2)}</div></div>` : "";
      html = `<div class="ap-tete"><button class="ap-btn" data-vue="${vue.type === "mot" ? "fermer" : "poles"}">← ${vue.type === "mot" ? "retour" : "pôles"}</button><h2 style="color:${couleur}">${titre} <span>· ${nom} · ${liste.length} appréciation${liste.length > 1 ? "s" : ""}</span></h2><button class="ap-btn" data-vue="fermer">✕</button></div>
        <div class="ap-liste${liste.length > 4 ? " deux" : ""}">${globale}${liste.map(a => carte(a, lib)).join("") || `<div class="attente">Aucune appréciation.</div>`}</div>
        <div class="ap-aide">${vue.type === "mot" ? "Retour arrière ou Échap : revenir à l'élève" : "Retour arrière : choix du pôle · A ou Échap : fermer · ← → : même pôle, autre élève"}</div>`;
    }
    let ov = stage.querySelector(".ap-ov");
    if (!ov) { ov = document.createElement("div"); ov.className = "ap-ov"; stage.appendChild(ov); }
    ov.innerHTML = html;
    ov.dataset.nb = vue.type === "poles" ? ov.querySelectorAll(".ap-tuile").length : 0;
  };

  /* Assiduité : nombre de demi-journées lu dans le texte (Pronote ou bulletin), rouge au-delà de 10 */
  const SEUIL_ABS = 10, SEUIL_RET = 5, SEUIL_INF = 5; // rouge au-delà de 10 demi-journées / de 5 retards / de 5 passages à l'infirmerie
  const lireAbs = t => {
    t = String(t || "");
    if (/aucune absence/i.test(t)) return 0;
    const m = t.match(/(\d+(?:[,.]\d+)?)\s*demi-journ/i);
    return m ? parseFloat(m[1].replace(",", ".")) : null;
  };
  const lireRet = t => { t = String(t || ""); if (/aucun retard/i.test(t)) return 0; const m = t.match(/retards?\s*:\s*(\d+)/i) || t.match(/(\d+)\s*retards?/i); return m ? +m[1] : null; };
  const lireRetNJ = t => { const m = String(t || "").match(/retards?[^·]*?dont\s*(\d+)\s*non\s*justifi/i); return m ? +m[1] : null; };
  const lireInf = t => { t = String(t || ""); if (/aucun passage/i.test(t)) return 0; const m = t.match(/infirmerie\s*:\s*(\d+)/i) || t.match(/(\d+)\s*passages?\s*(?:à|a)\s*l.infirmerie/i); return m ? +m[1] : null; };
  const pluriel = (n, mot) => `${mot}${n > 1 ? "s" : ""}`;
  /* Assiduité du T1 de 2nde : absences puis retards, chacun sur sa ligne.
     Absences : récapitulatif du classeur (avec ses dates), sinon texte « Vie scolaire » du bulletin Pronote.
     Retards et passages à l'infirmerie : même source que les absences (classeur), sinon bulletin Pronote ;
     non affichés s'ils ne sont renseignés nulle part. Rouge au-delà des seuils ci-dessus. */
  function assiduite(e) {
    const vide = x => x == null || String(x).trim() === "";
    const n = x => vide(x) ? 0 : parseFloat(String(x).replace(",", ".")) || 0;
    let d = null, nj = 0, just = null, ret = null, retNJ = null, inf = null, per = "", brut = "";
    if (e.abs2) {
      const a = e.abs2; d = n(a.demi_journees); nj = n(a.non_just);
      just = !vide(a.just) ? n(a.just) : Math.max(0, d - nj);
      // case vide avec une période renseignée = aucun retard sur la période
      ret = !vide(a.retards) ? n(a.retards) : a.du ? 0 : null;
      // infirmerie : null = onglet absent du classeur ; « - » avec une période = aucun passage
      if (a.infirmerie != null) inf = !vide(a.infirmerie) ? n(a.infirmerie) : a.du ? 0 : null;
      const court = x => String(x || "").replace(/\/20\d\d/, "");
      if (a.du && a.au) per = `du ${court(a.du)} au ${court(a.au)}`;
    } else if (e.vie2) { d = lireAbs(e.vie2); brut = e.vie2; per = "bulletin T1"; }
    if (ret == null && e.vie2) { ret = lireRet(e.vie2); retNJ = lireRetNJ(e.vie2); }
    if (inf == null && e.vie2) inf = lireInf(e.vie2);
    if (d == null && ret == null && inf == null) return `<div class="assid">${esc(brut || "Pas de récapitulatif d'absences.")}</div>`;
    d = d == null ? null : Math.round(d);
    const alerte = d != null && d > SEUIL_ABS;
    const txtAbs = d == null ? "" : d === 0 ? "Aucune absence" : `<b>${d}</b> ${pluriel(d, "demi-journée")} d'absence${just != null ? ` (${just} ${pluriel(just, "justifiée")}, ${nj} non ${pluriel(nj, "justifiée")})` : nj ? ` dont ${nj} non ${pluriel(nj, "justifiée")}` : ""}`;
    const txtRet = ret == null ? "" : ret === 0 ? "Aucun retard" : `<b>${ret}</b> ${pluriel(ret, "retard")}${retNJ != null ? ` dont ${retNJ} non ${pluriel(retNJ, "justifié")}` : ""}`;
    const txtInf = inf == null ? "" : inf === 0 ? "Aucun passage à l'infirmerie" : `<b>${inf}</b> ${pluriel(inf, "passage")} à l'infirmerie`;
    const lignes = [txtAbs && `<div class="${alerte ? "alerte" : ""}">${txtAbs}</div>`, txtRet && `<div class="${ret > SEUIL_RET ? "alerte" : ""}">${txtRet}</div>`,
      txtInf && `<div class="${inf > SEUIL_INF ? "alerte" : ""}">${txtInf}</div>`].filter(Boolean);
    return `<div class="assid">${lignes.join("")}${per ? `<div class="per">(${esc(per)})</div>` : ""}</div>`;
  }

  // lignes du graphique d'un élève : titre de chaque pôle puis ses matières
  function lignesGraphe(e) {
    const rows = [];
    e.poles.forEach(p => {
      rows.push({ kind: "pole", p: p.p, m: p.nom, v: p.v, v3: p.v3, mc: p.mc });
      const mats = e.lignes.filter(l => l.pole === p.p);
      if (!(mats.length === 1 && mats[0].m === p.nom)) mats.forEach(l => rows.push({ kind: "mat", p: p.p, m: l.m, v: l.v, v3: l.v3, mc: l.mc }));
    });
    return rows;
  }

  /* Hauteur des lignes commune à toute la classe (calculée sur l'élève qui a le plus de lignes) :
     les pôles tombent au même endroit d'une fiche à l'autre, et l'appréciation qu'on cale dessus aussi. */
  function gabaritGraphe(M) {
    let n = 1, nP = 1;
    (M.eleves || []).forEach(x => { if (!x.poles) return; n = Math.max(n, lignesGraphe(x).length); nP = Math.max(nP, x.poles.length); });
    return { n, nP };
  }

  function graphe(e, gab) {
    const W = 872, labW = 236, valW = 96, dW = 96, x0 = labW + 34, x1 = W - valW - dW - 26; // moitié gauche de l'écran
    const rows = lignesGraphe(e);
    const n = Math.max(rows.length, gab ? gab.n : 0), nP = Math.max(e.poles.length, gab ? gab.nP : 0);
    const avail = 690, gapPole = 14, top = 40;
    const hMat = Math.min(46, Math.floor((avail - top - gapPole * (nP - 1) - 12 * nP) / Math.max(n, 1)));
    const hPole = hMat + 12;
    const X = v => x0 + v / 20 * (x1 - x0);
    let y = top, body = "", first = true;
    const blocs = {};
    rows.forEach(r => {
      const isP = r.kind === "pole";
      if (isP) { if (!first) y += gapPole; first = false; }
      const h = isP ? hPole : hMat, cy = y + h / 2;
      (blocs[r.p] ||= { y0: y }).y1 = y + h;
      if (isP) blocs[r.p].hp = h;
      body += `<text x="${isP ? 24 : labW}" y="${cy + 9}" font-size="${isP ? 20 : 25}" font-weight="${isP ? 800 : 500}" fill="${isP ? `var(--${r.p}-k)` : "#2a2d33"}" text-anchor="${isP ? "start" : "end"}">${esc(isP ? r.m.toUpperCase() : r.m)}</text>`;
      // trait d'écart à la moyenne de classe : vert pastel au-dessus, rouge pastel en dessous
      if (r.mc != null && r.v != null && r.v !== r.mc) body += `<line x1="${X(r.mc)}" x2="${X(r.v)}" y1="${cy}" y2="${cy}" stroke="var(--ecart-${r.v > r.mc ? "plus" : "moins"}${isP ? "-f" : ""})" stroke-width="8"/>`;
      if (r.mc != null) body += `<line x1="${X(r.mc)}" x2="${X(r.mc)}" y1="${cy - (isP ? 20 : 16)}" y2="${cy + (isP ? 20 : 16)}" stroke="var(--moy)" stroke-width="${isP ? 4 : 3}" stroke-linecap="round"><title>moyenne de la classe : ${fr(r.mc)}</title></line>`;
      body += point(X, cy, r.v, isP ? 15 : 12, isP ? "var(--pt-pole)" : "var(--pt)");
      body += `<text x="${W - dW - 14}" y="${cy + 11}" font-size="${isP ? 36 : 31}" font-weight="${isP ? 800 : 600}" fill="#16181d" text-anchor="end">${fr(r.v)}</text>`;
      if (r.v3 != null) {
        const d = r.v - r.v3, big = Math.abs(d) >= 1.5;
        body += `<text x="${W - 14}" y="${cy + 10}" font-size="${isP ? 27 : 25}" font-weight="${big ? 800 : 500}" fill="${big ? (d > 0 ? "var(--good)" : "var(--warn)") : "#6b717c"}" text-anchor="end">${sg(d)}</text>`;
      }
      y += h;
    });
    let bg = "";
    Object.entries(blocs).forEach(([p, b]) => bg += `<rect x="0" y="${b.y0}" width="${W}" height="${b.y1 - b.y0}" rx="14" fill="var(--${p})"/><path d="M0 ${b.y0 + 14} a14 14 0 0 1 14 -14 h${W - 28} a14 14 0 0 1 14 14 v${b.hp - 14} h${-W} z" fill="var(--${p}-d, #dde3ec)"/><rect x="0" y="${b.y0}" width="6" height="${b.y1 - b.y0}" rx="3" fill="var(--${p}-k)"/>`);
    let axis = "";
    for (let t = 0; t <= 20; t += 2) {
      axis += `<line x1="${X(t)}" x2="${X(t)}" y1="${top - 4}" y2="${y}" stroke="${t === 10 ? "#c9cdd3" : "#fff"}" stroke-width="${t === 10 ? 3 : 2}"/>`;
      axis += `<text x="${X(t)}" y="${top - 14}" font-size="20" fill="#9aa0aa" text-anchor="middle">${t}</text>`;
    }
    axis += `<text x="${W - dW - 14}" y="${top - 14}" font-size="19" fill="#9aa0aa" text-anchor="end">T1</text><text x="${W - 14}" y="${top - 14}" font-size="19" fill="#9aa0aa" text-anchor="end">vs fin 3e</text>`;
    // repère pour caler l'appréciation : entre le titre du pôle humanités et sa première matière (Français)
    const lit = blocs.lit, repere = lit ? lit.y0 + lit.hp / 2 + (lit.hp + hMat) / 4 : null;
    return `<svg class="graphe"${repere != null ? ` data-repere="${repere}"` : ""} width="${W}" height="${y + 4}" viewBox="0 0 ${W} ${y + 4}">${bg}${axis}${body}</svg>`;
  }

  // un point de synthèse : texte + matière(s) entre parenthèses
  const item = x => typeof x === "string" ? `<li>${esc(x)}</li>`
    : `<li>${esc(x.txt)}${x.m ? ` <span style="color:var(--ink3)">(${esc(x.m)})</span>` : ""}</li>`;

  const initiales = e => (String(e.prenom || "")[0] || "") + (String(e.nom || "")[0] || "");
  const photoHTML = e => e.photo ? `<img class="photo" src="${e.photo}" alt="">` : `<div class="photo photo-vide">${esc(initiales(e).toUpperCase())}</div>`;
  const logoCoin = meta => meta.logo ? `<img class="logo-coin" src="${meta.logo}" alt="Logo du lycée">` : "";
  const logoHTML = meta => meta.logo ? `<img class="logo" src="${meta.logo}" alt="Logo du lycée">` : `<div class="logo-vide">logo<br>du lycée</div>`;
  const titre = meta => `${meta.classe} · ${meta.periode} · ${meta.annee}`;

  App.renderEleve = function (stage, M, e, pos) {
    const syn = e.syn || {}, meta = M.meta;
    const sous = titre(meta); // options et classe de 3e retirées de l'en-tête (02/12) : les options se lisent dans le graphique
    const forts = (syn.forts || []).map(item).join(""), vigil = (syn.vigilance || []).map(item).join("");
    const evo = e.gen3 != null ? `<div class="bloc"><div class="lab">fin de 3e</div><div class="v3">${fr(e.gen3)}</div></div><div class="fl">→</div>` : "";
    const nAppr2 = (e.appr2 || []).length;
    const synGen = syn.seconde || e.globale2 || "";
    const appr2 = (forts || vigil || synGen)
      ? `${synGen ? `<div class="quote" style="margin-bottom:8px">${esc(synGen)}</div>` : ""}${forts ? `<ul class="pts forts">${forts}</ul>` : ""}${vigil ? `<ul class="pts vigil">${vigil}</ul>` : ""}`
      : `<div class="attente">${nAppr2 ? `${nAppr2} appréciation(s) saisie(s), synthèse à faire.` : "Pas encore saisies dans Pronote."}</div>`;
    stage.innerHTML = `
    <header>
      <div class="ident">${photoHTML(e)}<div><div class="nom">${esc(e.prenom)} <small>${esc(e.nom)}</small></div><div class="sous">${esc(sous)}</div></div></div>
      <div class="kpi">${evo}<div class="bloc"><div class="lab">moyenne T1</div><div class="val">${fr(e.gen)}</div></div>${e.genHO != null ? `<div class="bloc ho"><div class="lab">hors options,<br>sections et LVC</div><div class="v3">${fr(e.genHO)}</div><div class="cl">classe : ${fr(M.classe.moyHO)}</div></div>` : ""}</div>
    </header>
    <main>
      <section class="gauche">
        <div class="legende">
          <span><svg width="30" height="30"><circle cx="15" cy="15" r="13" fill="var(--pt-pole)"/></svg>moyenne du pôle (T1)</span>
          <span><svg width="30" height="30"><circle cx="15" cy="15" r="11" fill="var(--pt)"/></svg>matière (T1)</span>
          <span><svg width="14" height="34"><line x1="7" x2="7" y1="3" y2="31" stroke="var(--moy)" stroke-width="4" stroke-linecap="round"/></svg>moyenne de la classe</span>
          <span><svg width="44" height="20"><line x1="2" x2="20" y1="10" y2="10" stroke="var(--ecart-moins)" stroke-width="8"/><line x1="24" x2="42" y1="10" y2="10" stroke="var(--ecart-plus)" stroke-width="8"/></svg>écart</span>
        </div>
        ${graphe(e, gabaritGraphe(M))}
        ${e.sansNote.length ? `<div class="sansnote">Sans note ce trimestre : ${esc(e.sansNote.join(", "))}</div>` : ""}
      </section>
      <section class="droite">
        <div class="bloc-d bloc-mots"><h3>Mots-clés des appréciations</h3>${zoneMots(e)}</div>
        <div class="bloc-d bloc-appr" style="flex:1;min-height:0;overflow:hidden"><h3>Appréciations du 1er trimestre</h3><div class="appr-centre"><div class="appr-corps">${appr2}</div></div></div>
        <div class="bloc-d assid-bloc"><div><h3>Assiduité au 1er trimestre</h3>${assiduite(e)}</div>${logoCoin(meta)}</div>
      </section>
    </main>
    <div class="nav">${pos}</div>`;
    alignerAppreciation(stage);
    ajusterMots(stage);
    ajusterAppreciation(stage);
  };

  /* Le titre « Appréciations du 1er trimestre » est calé à la hauteur du repère du graphique (entre « Pôle humanités »
     et « Français ») : la zone des mots-clés prend toute la place au-dessus. Même hauteur de lignes pour toute la classe
     (gabaritGraphe), donc même Y d'une fiche à l'autre. */
  function alignerAppreciation(stage) {
    const svg = stage.querySelector("svg.graphe[data-repere]"), mots = stage.querySelector(".bloc-mots"), h3 = stage.querySelector(".bloc-appr h3");
    if (!svg || !mots || !h3) return;
    const sr = stage.getBoundingClientRect(), k = sr.width / stage.offsetWidth; if (!k) return;
    const cible = (svg.getBoundingClientRect().top - sr.top) / k + parseFloat(svg.dataset.repere);
    const r = h3.getBoundingClientRect(), actuel = (r.top + r.height / 2 - sr.top) / k;
    const h = mots.getBoundingClientRect().height / k + cible - actuel;
    if (h < 120) return; // pas la place : on garde la mise en page libre
    mots.classList.add("calee"); mots.style.height = Math.round(h) + "px";
  }

  /* zone qui reste trop longue : on défile dedans à la molette ; un fondu en bas signale la suite tant qu'on n'est pas au bout */
  function defiler(zone) {
    const maj = () => zone.classList.toggle("suite", zone.scrollTop + zone.clientHeight < zone.scrollHeight - 2);
    maj(); zone.addEventListener("scroll", maj);
    // molette gérée à la main : le défilement natif ne répond pas toujours sur la scène agrandie en plein écran
    zone.addEventListener("wheel", ev => { if (zone.scrollHeight <= zone.clientHeight + 1) return; ev.preventDefault(); zone.scrollTop += ev.deltaMode === 1 ? ev.deltaY * 30 : ev.deltaY; }, { passive: false });
  }

  /* mots-clés trop nombreux ou trop longs pour leur hauteur : puces réduites par paliers (jusqu'à 75 %), puis défilement.
     La bulle des matières au survol est placée sur la scène, pour ne pas être coupée par la zone qui défile. */
  function ajusterMots(stage) {
    const zone = stage.querySelector(".mots-defil"); if (!zone) return;
    const puces = [...zone.querySelectorAll(".mc")], base = puces.map(el => parseFloat(el.style.fontSize));
    for (let k = 0.95; k >= 0.75 && zone.scrollHeight > zone.clientHeight + 1; k -= 0.05)
      puces.forEach((el, i) => el.style.fontSize = Math.round(base[i] * k) + "px");
    defiler(zone);
    const bulle = document.createElement("div"); bulle.className = "bulle-mat"; bulle.hidden = true; stage.appendChild(bulle);
    zone.addEventListener("mouseover", ev => {
      const mc = ev.target.closest(".mc[data-mat]");
      if (!mc || !mc.dataset.mat) { bulle.hidden = true; return; }
      const r = mc.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = sr.width / stage.offsetWidth;
      bulle.textContent = mc.dataset.mat; bulle.hidden = false;
      bulle.style.left = (r.left - sr.left) / k + "px"; bulle.style.top = (r.bottom - sr.top) / k + 10 + "px";
    });
    zone.addEventListener("mouseleave", () => bulle.hidden = true);
    zone.addEventListener("scroll", () => bulle.hidden = true);
  }

  /* appréciation trop longue : on réduit la police par paliers (jusqu'à 24 px), puis on laisse défiler la zone */
  function ajusterAppreciation(stage) {
    const zone = stage.querySelector(".appr-centre"); if (!zone) return;
    const els = [...zone.querySelectorAll(".quote, ul.pts")];
    for (let taille = 34; taille >= 24 && zone.scrollHeight > zone.clientHeight + 1; taille -= 2)
      els.forEach(el => el.style.fontSize = (el.matches("ul") ? taille - 2 : taille) + "px");
    defiler(zone);
  }
  App.renderClasse = function (stage, M, pos) {
    const C = M.classe, meta = M.meta;
    const W = 1080, labW = 270, x0 = labW + 30, x1 = W - 200, X = v => x0 + v / 20 * (x1 - x0);
    const lignes = [{ m: "Moyenne générale", pole: "gen", classe: C.gen, moy: C.moy }, ...C.matieres];
    let y = 40, s = "", prev = null;
    lignes.forEach(l => {
      if (prev && l.pole !== prev) y += 12; prev = l.pole;
      const h = lignes.length > 14 ? 42 : 48, cy = y + h / 2;
      if (l.pole !== "gen") s += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="var(--${l.pole})"/>`;
      s += `<text x="${labW}" y="${cy + 9}" font-size="26" font-weight="${l.pole === "gen" ? 800 : 500}" text-anchor="end" fill="#2a2d33">${esc(l.m)}</text>`;
      l.classe.forEach(v => s += `<circle cx="${X(v)}" cy="${cy}" r="7" fill="${l.pole === "gen" ? "#b7bdc7" : `var(--${l.pole}-p)`}" opacity=".85"/>`);
      s += `<line x1="${X(l.moy)}" x2="${X(l.moy)}" y1="${cy - 17}" y2="${cy + 17}" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>`;
      s += `<text x="${W - 90}" y="${cy + 10}" font-size="30" font-weight="700" text-anchor="end">${fr(l.moy)}</text><text x="${W - 10}" y="${cy + 9}" font-size="21" fill="#6b717c" text-anchor="end">${l.classe.length} él.</text>`;
      y += h;
    });
    let ax = `<line x1="${X(10)}" x2="${X(10)}" y1="34" y2="${y}" stroke="#c9cdd3" stroke-width="3"/>`;
    for (let t = 0; t <= 20; t += 2) ax += `<text x="${X(t)}" y="26" font-size="20" fill="#9aa0aa" text-anchor="middle">${t}</text>`;
    const poles = App.POLES.filter(p => C.poles[p.id] != null).map(p => `<div class="bloc-d"><h3 style="color:var(--${p.id}-k)">${esc(p.nom)}</h3><div style="font-size:64px;font-weight:800">${fr(C.poles[p.id])}</div></div>`).join("");
    const d = meta.importe_le ? new Date(meta.importe_le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "";
    stage.innerHTML = `
    <header>
      <div class="ident">${logoHTML(meta)}<div><div class="nom">${esc(meta.classe)}</div><div class="sous">${esc(meta.periode)} · ${esc(meta.annee)} · ${M.eleves.filter(e => e.gen != null).length} élèves · vue d'ensemble</div></div></div>
      <div class="kpi"><div class="bloc"><div class="lab">moyenne de classe</div><div class="val">${fr(C.moy)}</div></div>${C.moyHO != null ? `<div class="bloc ho"><div class="lab">hors options,<br>sections et LVC</div><div class="v3">${fr(C.moyHO)}</div></div>` : ""}</div>
    </header>
    <main><section class="gauche" style="flex-basis:1080px">
      <div class="legende"><span><svg width="22" height="22"><circle cx="11" cy="11" r="7" fill="#b7bdc7"/></svg>un élève</span><span><svg width="14" height="34"><line x1="7" x2="7" y1="3" y2="31" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/></svg>moyenne de la classe</span></div>
      <svg width="${W}" height="${y + 4}">${ax}${s}</svg></section>
      <section class="droite">${poles}<div class="pied">Moyennes non pondérées${d ? ` · données importées le ${esc(d)}` : ""}</div></section></main>
    <div class="nav">${pos}</div>`;
  };
})();
