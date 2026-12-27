// ===== Graphique du portefeuille : aires empilées par type de placement =====
// Partagé entre la page État (où il est affiché) et les autres usages.
// Données : titres + comptes via l'API window.finances*.
(function () {
  "use strict";

  // Type de placement d'un titre, déduit du compte rattaché (ou de la catégorie).
  var _nomsComptes = null;
  function nomCompte(id) {
    if (!_nomsComptes) {
      _nomsComptes = {};
      (window.financesComptes ? window.financesComptes() : []).forEach(function (c) { _nomsComptes[c.id] = c.nom; });
    }
    return _nomsComptes[id] || "";
  }
  function typeDe(t) {
    var n = String(nomCompte(t.compte) || "").toLowerCase();
    var cat = String(t.categorie || "").toLowerCase();
    if (cat === "crypto" || n.indexOf("bitcoin") !== -1 || n.indexOf("crypto") !== -1) return "BTC";
    if (/(^|\W)per(\W|$)/.test(n) || n.indexOf("retraite") !== -1) return "PER";
    if (n.indexOf("pea") !== -1) return "PEA";
    if (n.indexOf("assurance") !== -1 || n.indexOf(" vie") !== -1 || n.indexOf("vie ") !== -1) return "Assurance vie";
    return "Autres";
  }
  var TYPES = [
    { cle: "PER", couleur: "#49FFA5" },
    { cle: "PEA", couleur: "#60a5fa" },
    { cle: "Assurance vie", couleur: "#fbbf24" },
    { cle: "BTC", couleur: "#f7931a" },
    { cle: "Autres", couleur: "#a78bfa" }
  ];

  function rendre(idZone) {
    var zone = document.getElementById(idZone || "graphique-portefeuille");
    if (!zone) return;
    var fEuro = window.financesFormaterEuro || function (v) { return v; };
    var ts = window.financesTitres ? window.financesTitres() : [];
    if (!ts.length) {
      zone.innerHTML = '<p class="aide">Aucun titre pour l\'instant \u2014 le graphique d\u00e9marrera avec vos premiers achats.</p>';
      return;
    }
    // Valeur d'un titre à une date : quantité détenue à cette date
    // (quantité actuelle moins les achats postérieurs) × cours actuel ;
    // fonds euros : cumul des versements à cette date.
    function valeurADate(t, iso) {
      var achats = t.achats || [];
      if (String(t.categorie || "") === "fonds-euros") {
        var cumul = Number(t.pru || 0);
        achats.forEach(function (a) { if (a && String(a.date) > iso) cumul -= Number(a.prix || 0); });
        return Math.max(0, cumul);
      }
      var q = Number(t.quantite || 0);
      achats.forEach(function (a) { if (a && String(a.date) > iso) q -= Number(a.quantite || 0); });
      if (q < 0) q = 0;
      return q * Number(t.cours || 0);
    }
    var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    var auj = new Date();
    var aujISO = auj.getFullYear() + "-" + String(auj.getMonth() + 1).padStart(2, "0") + "-" + String(auj.getDate()).padStart(2, "0");
    // un point par lundi depuis le premier lundi de 2026 (05/01/2026) + aujourd'hui
    var lundis = [];
    for (var d = new Date(2026, 0, 5); d <= auj; d.setDate(d.getDate() + 7)) {
      var iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      lundis.push(iso);
    }
    if (lundis[lundis.length - 1] !== aujISO) lundis.push(aujISO);
    // on retire les lundis où tout est encore à zéro (avant les premiers achats)
    while (lundis.length > 2) {
      var tot0 = 0;
      ts.forEach(function (t) { tot0 += valeurADate(t, lundis[0]); });
      if (tot0 > 0.005) break;
      lundis.shift();
    }
    // valeurs par type à chaque date
    var series = {};
    TYPES.forEach(function (ty) { series[ty.cle] = []; });
    var totaux = [];
    lundis.forEach(function (iso2) {
      var vals = {};
      var total = 0;
      ts.forEach(function (t) {
        var v = valeurADate(t, iso2);
        if (!v) return;
        var cle = typeDe(t);
        vals[cle] = (vals[cle] || 0) + v;
        total += v;
      });
      TYPES.forEach(function (ty) { series[ty.cle].push(Math.round((vals[ty.cle] || 0) * 100) / 100); });
      totaux.push(Math.round(total * 100) / 100);
    });
    var vmax = Math.max.apply(null, totaux.concat([0]));
    if (vmax <= 0) {
      zone.innerHTML = '<p class="aide">Aucune valeur sur la période \u2014 le graphique apparaîtra dès les premiers achats.</p>';
      return;
    }
    vmax = vmax * 1.08;
    // échelle
    var W = 660, H = 300, mg = 64, md = 16, mh = 18, mb = 30;
    var lg = W - mg - md, ht = H - mh - mb;
    function x(i) { return mg + (lg * i) / (lundis.length - 1); }
    function y(v) { return mh + ht - (ht * v) / vmax; }
    var balises = [];
    for (var g = 0; g <= 4; g++) {
      var vv = (vmax * g) / 4;
      var yy = y(vv);
      balises.push('<line x1="' + mg + '" y1="' + yy + '" x2="' + (W - md) + '" y2="' + yy + '" stroke="rgba(148,163,184,.25)" stroke-width="1"/>');
      balises.push('<text x="' + (mg - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + (vv / 1000).toFixed(1).replace(".", ",") + ' k\u20ac</text>');
    }
    // aires empilées (une par type de placement)
    var bas = lundis.map(function () { return 0; });
    TYPES.forEach(function (ty) {
      var vals = series[ty.cle];
      if (!vals.some(function (v) { return v > 0; })) return;
      var haut = vals.map(function (v, i) { return bas[i] + v; });
      var chemin = "";
      for (var i = 0; i < lundis.length; i++) chemin += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(haut[i]).toFixed(1) + " ";
      for (var j = lundis.length - 1; j >= 0; j--) chemin += "L" + x(j).toFixed(1) + " " + y(bas[j]).toFixed(1) + " ";
      chemin += "Z";
      balises.push('<path d="' + chemin + '" fill="' + ty.couleur + '" fill-opacity="0.4" stroke="' + ty.couleur + '" stroke-width="1.4" stroke-linejoin="round"/>');
      bas = haut;
    });
    // étiquettes de mois
    var pas = Math.ceil(lundis.length / 12);
    lundis.forEach(function (iso2, i) {
      var nom = MOIS[Number(iso2.slice(5, 7)) - 1] + " " + iso2.slice(2, 4);
      var dernier = i === lundis.length - 1;
      if (i % pas === 0 || dernier) {
        balises.push('<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#94a3b8">' + nom + '</text>');
      }
    });
    // légende : une pastille par type présent, avec sa valeur actuelle
    var legende = TYPES.filter(function (ty) { return series[ty.cle].some(function (v) { return v > 0; }); }).map(function (ty) {
      var dern = series[ty.cle][series[ty.cle].length - 1];
      return '<span class="trait" style="background:' + ty.couleur + '"></span> ' + ty.cle + " " + fEuro(dern);
    }).join(" \u00b7 ");
    zone.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img" aria-label="\u00c9volution du portefeuille par type de placement">' +
      balises.join("") + '</svg>' +
      '<div class="legende-courbes">' + legende + '</div>' +
      '<p class="aide" style="margin-top:4px">Valeur d\u00e9tenue \u00e0 chaque date (cours actuels appliqu\u00e9s aux quantit\u00e9s de l\u2019\u00e9poque) \u00b7 un lundi par point.</p>';
  }

  // Tableau « détail par famille » : chaque famille de placement (PER, PEA,
  // Assurance vie, BTC…) avec ses titres et un sous-total, puis le total général.
  window.rendreFamillesInvestissements = function (idZone) {
    var zone = document.getElementById(idZone || "tableau-familles");
    if (!zone) return;
    var fEuro = window.financesFormaterEuro || function (v) { return v; };
    var ts = (window.financesTitres ? window.financesTitres() : []).filter(function (t) { return t && !t._supprime; });
    var familles = {};
    var total = 0;
    ts.forEach(function (t) {
      var cle = typeDe(t);
      var v = Math.round(Number(t.quantite || 0) * Number(t.cours || 0) * 100) / 100;
      if (!familles[cle]) familles[cle] = [];
      familles[cle].push({ nom: t.nom || "Sans nom", valeur: v });
      total = Math.round((total + v) * 100) / 100;
    });
    if (!ts.length) { zone.innerHTML = '<p class="aide">Aucun titre dans le portefeuille.</p>'; return; }
    var html = '<table style="width:100%;border-collapse:collapse">';
    TYPES.forEach(function (ty) {
      var liste = familles[ty.cle];
      if (!liste || !liste.length) return;
      liste.sort(function (a, b) { return b.valeur - a.valeur; });
      var sousTotal = Math.round(liste.reduce(function (s, t) { return s + t.valeur; }, 0) * 100) / 100;
      var pct = total > 0 ? Math.round(sousTotal / total * 1000) / 10 : 0;
      html += '<tr><td colspan="2" style="padding:10px 4px 4px;border-bottom:1px solid var(--bordure)"><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:' + ty.couleur + ';margin-right:7px;vertical-align:middle"></span><strong>' + ty.cle + '</strong></td>' +
        '<td style="padding:10px 4px 4px;border-bottom:1px solid var(--bordure);text-align:right"><strong>' + fEuro(sousTotal) + '</strong> <span style="color:#8296aa;font-size:.8rem">(' + String(pct).replace(".", ",") + ' %)</span></td></tr>';
      liste.forEach(function (t) {
        html += '<tr><td style="padding:5px 4px 5px 24px;color:#c8d4df;font-size:.92rem">' + (window.financesEscapeHtml ? window.financesEscapeHtml(t.nom) : t.nom) + '</td>' +
          '<td style="padding:5px 4px;text-align:right;color:#97a6b6;font-size:.85rem">' + fEuro(t.valeur) + '</td><td></td></tr>';
      });
    });
    html += '<tr><td colspan="2" style="padding:12px 4px 2px;border-top:2px solid var(--bordure)"><strong>Total investissements</strong></td>' +
      '<td style="padding:12px 4px 2px;border-top:2px solid var(--bordure);text-align:right"><strong style="color:#49FFA5">' + fEuro(total) + '</strong></td></tr>';
    html += '</table>';
    zone.innerHTML = html;
  };

  window.rendreGraphiquePortefeuille = rendre;
})();
