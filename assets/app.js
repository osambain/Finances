// ===== Page Bilan : patrimoine, soldes, évolution mensuelle =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;

  function mouvements() { return window.financesMouvements ? window.financesMouvements() : []; }
  function comptes() { return window.financesComptes ? window.financesComptes() : []; }
  function valeurs() { return window.financesValeurs ? window.financesValeurs() : []; }
  function titres() { return window.financesTitres ? window.financesTitres() : []; }

  // Effet d'un mouvement sur un compte (+ si entrant, − si sortant, null si sans effet).
  function effetCompte(m, idCompte) {
    if (m.compte === idCompte) {
      if (m.type === "depense") return -Number(m.montant || 0);
      if (m.type === "virement") return -Number(m.montant || 0); // virement sortant
      if (m.type === "revenu") return Number(m.montant || 0);
    }
    if (m.type === "virement" && m.compteCible === idCompte) return Number(m.montant || 0);
    return null;
  }

  // Solde d'un compte : pour un investissement, valeur des titres rattachés
  // (quantité × cours) ; sinon solde initial + opérations (pointées seul si pointeSeul).
  function soldeCompte(compte, pointeSeul) {
    if (compte.type === "investissement") {
      var totalTitres = 0, nbTitres = 0;
      titres().forEach(function (t) {
        if (t.compte !== compte.id) return;
        totalTitres += Number(t.quantite || 0) * Number(t.cours || 0);
        nbTitres++;
      });
      if (nbTitres > 0) return Math.round(totalTitres * 100) / 100;
      var derniere = null;
      valeurs().forEach(function (v) {
        if (v.compte !== compte.id) return;
        if (!derniere || (v.date || "") > (derniere.date || "")) derniere = v;
      });
      return derniere ? Number(derniere.montant || 0) : 0;
    }
    var s = Number(compte.soldeInitial || 0);
    mouvements().forEach(function (m) {
      var e = effetCompte(m, compte.id);
      if (e == null) return;
      if (pointeSeul && !m.pointe) return;
      s += e;
    });
    return Math.round(s * 100) / 100;
  }

  // Indicateurs = valeur à date (opérations pointées uniquement pour les comptes bancaires)
  function soldesParType(pointeSeul) {
    var res = { courant: 0, epargne: 0, investissement: 0 };
    comptes().forEach(function (c) { res[c.type] = (res[c.type] || 0) + soldeCompte(c, pointeSeul); });
    return res;
  }

  // Évolution du solde du compte courant commun, jour par jour, sur 2 mois
  // glissants : trait plein jusqu'à aujourd'hui (mouvements à date),
  // pointillés ensuite (opérations déjà saisies pour le mois à venir).
  function graphiqueMoisCourant() {
    var el = document.getElementById("graphique-mois-courant");
    if (!el) return;
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    var auj = new Date();
    var an = auj.getFullYear(), mois = auj.getMonth() + 1;
    var aujJour = auj.getDate();
    var nbJoursMois = new Date(an, mois, 0).getDate();
    // fenêtre centrée sur aujourd'hui : 1 mois avant, 1 mois après
    var debut = new Date(an, mois - 2, aujJour); // même jour le mois dernier
    var debutISO = debut.getFullYear() + "-" + pad(debut.getMonth() + 1) + "-" + pad(debut.getDate());
    // seul le compte courant commun est suivi ici
    var typesCourant = {};
    var trouve = false;
    comptes().forEach(function (c) {
      if ((c.type || "courant") === "courant" && String(c.nom || "").toLowerCase().indexOf("commun") !== -1) { typesCourant[c.id] = true; trouve = true; }
    });
    if (!trouve) comptes().forEach(function (c) { if ((c.type || "courant") === "courant") typesCourant[c.id] = true; });
    // effet d'une opération sur le compte suivi (null : sans effet)
    function effetCourant(m) {
      var e = 0, touche = false;
      if (m.type === "depense") { if (typesCourant[m.compte]) { e -= Number(m.montant || 0); touche = true; } }
      else if (m.type === "revenu") { if (typesCourant[m.compte]) { e += Number(m.montant || 0); touche = true; } }
      else if (m.type === "virement") {
        if (typesCourant[m.compte]) { e -= Number(m.montant || 0); touche = true; }
        if (typesCourant[m.compteCible]) { e += Number(m.montant || 0); touche = true; }
      }
      return touche ? e : null;
    }
    // point de départ : soldes initiaux + toutes les opérations antérieures à la fenêtre
    var base = 0;
    comptes().forEach(function (c) { if (typesCourant[c.id]) base += Number(c.soldeInitial || 0); });
    mouvements().forEach(function (m) {
      if (String(m.date || "") >= debutISO) return;
      var e = effetCourant(m);
      if (e != null) base += e;
    });
    // un point par jour, du mois dernier au mois prochain
    var jours = [], moisDesJours = [], deltas = [], indexJour = {};
    var cur = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate());
    var dernier = new Date(an, mois, aujJour); // même jour le mois prochain
    while (cur <= dernier) {
      var iso = cur.getFullYear() + "-" + pad(cur.getMonth() + 1) + "-" + pad(cur.getDate());
      indexJour[iso] = jours.length;
      jours.push(cur.getDate());
      moisDesJours.push(cur.getMonth() + 1);
      deltas.push(0);
      cur.setDate(cur.getDate() + 1);
    }
    mouvements().forEach(function (m) {
      var i = indexJour[String(m.date || "")];
      if (i == null) return;
      var e = effetCourant(m);
      if (e == null) return;
      deltas[i] += e;
    });
    var idxAuj = indexJour[an + "-" + pad(mois) + "-" + pad(aujJour)];
    if (idxAuj == null) idxAuj = jours.length - 1;
    // valeurs jour par jour
    var valeurs = [];
    var v = base;
    for (var j2 = 0; j2 < jours.length; j2++) {
      v = Math.round((v + deltas[j2]) * 100) / 100;
      valeurs.push(v);
    }
    if (!valeurs.length) { el.innerHTML = ""; return; }
    // échelle
    var vmin = Math.min.apply(null, valeurs), vmax = Math.max.apply(null, valeurs);
    var span = Math.max(vmax - vmin, Math.abs(vmax) * 0.06, 1);
    vmin = vmin - span * 0.15;
    vmax = vmax + span * 0.15;
    var W = 660, H = 260, mg = 64, md = 16, mh = 16, mb = 28;
    var lg = W - mg - md, ht = H - mh - mb;
    var nb = jours.length;
    function x(i) { return mg + (nb > 1 ? (lg * i) / (nb - 1) : lg / 2); }
    function y(v2) { return mh + ht - (ht * (v2 - vmin)) / (vmax - vmin); }
    var balises = [];
    for (var g = 0; g <= 4; g++) {
      var vv = vmin + ((vmax - vmin) * g) / 4;
      var yy = y(vv);
      balises.push('<line x1="' + mg + '" y1="' + yy + '" x2="' + (W - md) + '" y2="' + yy + '" stroke="rgba(148,163,184,.25)" stroke-width="1"/>');
      balises.push('<text x="' + (mg - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + (vv / 1000).toFixed(1).replace(".", ",") + ' k\u20ac</text>');
    }
    // aire remplie + courbe : trait plein jusqu'à aujourd'hui (mouvements à
    // date), pointillés ensuite (opérations déjà saisies pour le mois à venir)
    var chemin = "";
    for (var i = 0; i <= idxAuj; i++) chemin += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(valeurs[i]).toFixed(1) + " ";
    var aire = chemin + "L" + x(idxAuj).toFixed(1) + " " + y(vmin).toFixed(1) + " L" + x(0).toFixed(1) + " " + y(vmin).toFixed(1) + " Z";
    balises.push('<path d="' + aire + '" fill="#49FFA5" fill-opacity="0.14"/>');
    balises.push('<path d="' + chemin + '" fill="none" stroke="#49FFA5" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>');
    if (idxAuj < nb - 1) {
      var cheminFutur = "M" + x(idxAuj).toFixed(1) + " " + y(valeurs[idxAuj]).toFixed(1) + " ";
      for (var iF = idxAuj + 1; iF < nb; iF++) cheminFutur += "L" + x(iF).toFixed(1) + " " + y(valeurs[iF]).toFixed(1) + " ";
      balises.push('<path d="' + cheminFutur + '" fill="none" stroke="#49FFA5" stroke-width="2" stroke-dasharray="5 5" stroke-linejoin="round" stroke-linecap="round" opacity="0.85"/>');
    }
    // étiquettes de jours au format JJ/MM, espacées pour rester lisibles
    // (écart minimum entre deux étiquettes ; celle d'aujourd'hui est prioritaire)
    var pas = Math.max(1, Math.ceil(nb / 8));
    var ecartMin = Math.max(3, Math.ceil(nb / 16));
    var places = [idxAuj];
    function libre(iC) {
      for (var p = 0; p < places.length; p++) if (Math.abs(places[p] - iC) < ecartMin) return false;
      return true;
    }
    for (var i2 = 0; i2 < nb; i2 += pas) if (libre(i2)) places.push(i2);
    for (var iC = 0; iC < nb; iC++) if (jours[iC] === 1 && libre(iC)) places.push(iC);
    places.sort(function (a, b) { return a - b; });
    for (var iL = 0; iL < places.length; iL++) {
      var iT = places[iL];
      var etq = pad(jours[iT]) + "/" + pad(moisDesJours[iT]);
      balises.push('<text x="' + x(iT) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#94a3b8">' + etq + '</text>');
    }
    // point du jour
    balises.push('<circle cx="' + x(idxAuj).toFixed(1) + '" cy="' + y(valeurs[idxAuj]).toFixed(1) + '" r="3.4" fill="#05070a" stroke="#49FFA5" stroke-width="2"/>');
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto" role="img" aria-label="\u00c9volution du compte commun : 1 mois avant et 1 mois apr\u00e8s aujourd\u2019hui">' +
      balises.join("") + '</svg>' +
      '<div class="legende-courbes"><span class="trait" style="background:#49FFA5"></span> Compte commun \u00b7 aujourd\u2019hui ' + fEuro(valeurs[idxAuj]) +
      (idxAuj < nb - 1 ? '<span class="trait" style="background:repeating-linear-gradient(90deg,#49FFA5 0 5px,transparent 5px 9px)"></span> Pr\u00e9vision dans 1 mois ' + fEuro(valeurs[nb - 1]) : '') + '</div>' +
      '<p class="aide" style="margin-top:4px">Compte commun, centré sur aujourd\u2019hui (1 mois avant, 1 mois apr\u00e8s) \u00b7 trait plein : mouvements \u00e0 date \u00b7 pointill\u00e9s : op\u00e9rations d\u00e9j\u00e0 saisies pour le mois \u00e0 venir \u00b7 un point par jour.</p>';
  }

  var MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

  // Camemberts : répartition des dépenses par catégorie — à gauche le mois
  // choisi, à droite les 6 mois glissants jusqu’à ce mois. Les pourcentages
  // sont affichés directement sur les parts (pas de valeurs).
  function graphiqueDepensesCategories() {
    var el = document.getElementById("graphique-depenses");
    if (!el) return;
    var sel = document.getElementById("filtre-compte-depenses");
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    var auj = new Date();
    // mois choisi dans le sélecteur (par défaut : mois en cours)
    var finAn = auj.getFullYear(), finMois = auj.getMonth() + 1;
    var selMois = document.getElementById("filtre-mois-depenses");
    if (selMois) {
      if (!(selMois.options && selMois.options.length)) {
        var optsM = "", cleFin0 = finAn + "-" + pad(finMois);
        for (var k = -12; k <= 12; k++) {
          var dtM = new Date(auj.getFullYear(), auj.getMonth() + k, 1);
          var vM = dtM.getFullYear() + "-" + pad(dtM.getMonth() + 1);
          optsM += '<option value="' + vM + '"' + (vM === cleFin0 ? " selected" : "") + '>' + MOIS_LONGS[dtM.getMonth()] + " " + dtM.getFullYear() + '</option>';
        }
        selMois.innerHTML = optsM;
      }
      if (/^\d{4}-\d{2}$/.test(selMois.value || "")) {
        var pp = selMois.value.split("-");
        finAn = Number(pp[0]); finMois = Number(pp[1]);
      }
    }
    // 6 mois se terminant au mois choisi
    var moisListe = [];
    for (var i = 5; i >= 0; i--) {
      var dt = new Date(finAn, finMois - 1 - i, 1);
      moisListe.push({ cle: dt.getFullYear() + "-" + pad(dt.getMonth() + 1) });
    }
    // filtre : tous les comptes courants, ou un seul compte
    var compteChoisi = sel ? sel.value : "";
    var estCourant = {};
    comptes().forEach(function (c) { if ((c.type || "courant") === "courant") estCourant[c.id] = true; });
    if (sel) {
      var garde = sel.value;
      var opts = '<option value="">Tous les comptes courants</option>';
      comptes().forEach(function (c) { if (estCourant[c.id]) opts += '<option value="' + esc(c.id) + '">' + esc(c.nom) + '</option>'; });
      sel.innerHTML = opts;
      sel.value = garde;
      compteChoisi = sel.value || "";
    }
    // totaux par mois et par catégorie
    var parMois = {};
    moisListe.forEach(function (m) { parMois[m.cle] = {}; });
    mouvements().forEach(function (t) {
      if (t.type !== "depense") return;
      if (compteChoisi) { if (t.compte !== compteChoisi) return; }
      else if (!estCourant[t.compte]) return;
      var p = String(t.date || "").split("-");
      if (p.length !== 3) return;
      var cle = p[0] + "-" + p[1];
      if (!parMois[cle]) return;
      var cat = t.categorie || "Sans catégorie";
      parMois[cle][cat] = Math.round((Number(parMois[cle][cat] || 0) + Number(t.montant || 0)) * 100) / 100;
    });
    var totauxCat = {};
    moisListe.forEach(function (m) {
      Object.keys(parMois[m.cle]).forEach(function (cat) {
        totauxCat[cat] = Math.round((Number(totauxCat[cat] || 0) + parMois[m.cle][cat]) * 100) / 100;
      });
    });
    var cats = Object.keys(totauxCat).sort(function (a, b) { return totauxCat[b] - totauxCat[a]; });
    var PALETTE = ["#49FFA5", "#60a5fa", "#fbbf24", "#f7931a", "#a78bfa", "#f87171", "#34d399", "#38bdf8", "#fb923c", "#e879f9", "#a3e635", "#f472b6"];
    var couleurDe = {};
    cats.forEach(function (cat, idx) { couleurDe[cat] = PALETTE[idx % PALETTE.length]; });
    if (!cats.length) {
      el.innerHTML = '<p class="aide">Aucune dépense sur cette période pour ce compte.</p>';
      return;
    }
    var cleChoisi = finAn + "-" + pad(finMois);
    var repMois = cats.map(function (cat) { return { cat: cat, v: Number((parMois[cleChoisi] || {})[cat] || 0) }; }).filter(function (x) { return x.v > 0; });
    var rep6 = cats.map(function (cat) { return { cat: cat, v: Number(totauxCat[cat] || 0) }; }).filter(function (x) { return x.v > 0; });
    // dessin SVG : deux camemberts, mêmes couleurs pour une même catégorie
    function pctTxt(part) { return String(Math.round(part * 100)) + " %"; }
    function arcPart(cx, cy, r, a0, a1) {
      var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      return "M " + cx + " " + cy + " L " + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + r + " " + r + " 0 " + large + " 1 " + x1.toFixed(2) + " " + y1.toFixed(2) + " Z";
    }
    function dessinerCamembert(cx, cy, r, rep, titre) {
      var total = 0;
      rep.forEach(function (x) { total = Math.round((total + x.v) * 100) / 100; });
      var b2 = [];
      b2.push('<text x="' + cx + '" y="' + (cy - r - 34) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#e8eef4">' + esc(titre) + '</text>');
      if (!total) {
        b2.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#161e27" stroke="#223041"/>');
        b2.push('<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="11" fill="#8296aa">Aucune dépense</text>');
        return b2.join("");
      }
      var a0 = -Math.PI / 2; // premiere part a 12 h
      var etiquettes = { g: [], d: [] };
      rep.forEach(function (x) {
        var part = x.v / total;
        var a1 = a0 + part * 2 * Math.PI;
        b2.push('<path d="' + arcPart(cx, cy, r, a0, a1) + '" fill="' + couleurDe[x.cat] + '" stroke="#05070a" stroke-width="1.5"><title>' + esc(x.cat) + ' : ' + fEuro(x.v) + ' (' + pctTxt(part) + ')</title></path>');
        if (part >= 0.05) {
          var am = a0 + (a1 - a0) / 2;
          var lx = cx + r * 0.62 * Math.cos(am), ly = cy + r * 0.62 * Math.sin(am);
          b2.push('<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#05070a">' + pctTxt(part) + '</text>');
        }
        if (part >= 0.03) {
          var amm = a0 + (a1 - a0) / 2;
          var cc = Math.cos(amm), ss = Math.sin(amm);
          var nom = x.cat.length > 15 ? x.cat.slice(0, 14) + "\u2026" : x.cat;
          (cc >= 0 ? etiquettes.d : etiquettes.g).push({ c: cc, s: ss, nom: nom, pct: pctTxt(part), col: couleurDe[x.cat] });
        }
        a0 = a1;
      });
      // Etiquettes autour du camembert (nom + pourcentage), a gauche ou a droite
      // selon la place, sans chevauchement (repartition verticale par cote).
      ["g", "d"].forEach(function (cote) {
        var liste = etiquettes[cote].slice().sort(function (p, q) { return p.s - q.s; });
        var dernierY = -1e9;
        liste.forEach(function (e) {
          var rr = r + 16;
          var px = cx + rr * e.c;
          var py = cy + rr * e.s;
          if (py < dernierY + 27) py = dernierY + 27;
          dernierY = py;
          var tx = px + (cote === "d" ? 6 : -6);
          var ancre = cote === "d" ? "start" : "end";
          var x1 = cx + (r + 3) * e.c, y1 = cy + (r + 3) * e.s;
          b2.push('<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + tx.toFixed(1) + '" y2="' + (py - 4).toFixed(1) + '" stroke="' + e.col + '" stroke-width="2"/>');
          b2.push('<text x="' + tx.toFixed(1) + '" y="' + py.toFixed(1) + '" text-anchor="' + ancre + '" font-size="11" font-weight="600" fill="#e8eef4">' + esc(e.nom) + '</text>');
          b2.push('<text x="' + tx.toFixed(1) + '" y="' + (py + 12).toFixed(1) + '" text-anchor="' + ancre + '" font-size="10.5" fill="#a9b8c6">' + e.pct + '</text>');
        });
      });
      return b2.join("");

    }
    var W = 470, H = 552, R = 92, cy1 = 150, cy2 = 425; // empilés : 1 au-dessus de l’autre
    var svg =
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img" aria-label="Dépenses par catégorie : mois choisi et 6 mois glissants">' +
      dessinerCamembert(235, cy1, R, repMois, "Mois de " + MOIS_LONGS[finMois - 1] + " " + finAn) +
      dessinerCamembert(235, cy2, R, rep6, "6 mois glissants") +
      '</svg>';
    el.innerHTML = svg +
      '<p class="aide" style="margin-top:4px">Dépenses ' + (compteChoisi ? "du compte choisi" : "des comptes courants") + ' · en haut : ' + MOIS_LONGS[finMois - 1] + " " + finAn + ' · en bas : 6 mois jusqu\u2019à ' + MOIS_LONGS[finMois - 1] + " " + finAn + ' · pourcentages affichés sur les parts · survolez une part pour le détail.</p>';
  }

  function afficher() {
    // Indicateurs = valeur à date (opérations pointées uniquement)
    var s = soldesParType(true);
    var el;
    el = document.getElementById("kpi-courants"); if (el) el.textContent = fEuro(s.courant || 0);
    el = document.getElementById("kpi-epargne"); if (el) el.textContent = fEuro(s.epargne || 0);

    graphiqueMoisCourant();
    graphiqueDepensesCategories();
    if (window.rendreGraphiquePortefeuille) window.rendreGraphiquePortefeuille("graphique-portefeuille");
    if (window.financesAfficherDateMaj) window.financesAfficherDateMaj();
  }

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " \u00b7 "; nom.hidden = false; }
    afficher();
  };
  var selFiltreDepenses = document.getElementById("filtre-compte-depenses");
  if (selFiltreDepenses) selFiltreDepenses.addEventListener("change", graphiqueDepensesCategories);
  var selMoisDepenses = document.getElementById("filtre-mois-depenses");
  if (selMoisDepenses) selMoisDepenses.addEventListener("change", graphiqueDepensesCategories);

  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { if (window.financesAdminOk && window.financesAdminOk()) afficher(); });
})();
