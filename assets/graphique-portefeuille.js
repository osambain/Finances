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
    var auj = new Date();
    var aujISO = auj.getFullYear() + "-" + String(auj.getMonth() + 1).padStart(2, "0") + "-" + String(auj.getDate()).padStart(2, "0");
    // Valeur actuelle du portefeuille (quantites x cours actuels) = point du jour
    var totalActuel = 0;
    ts.forEach(function (t) { totalActuel += Number(t.quantite || 0) * Number(t.cours || 0); });
    totalActuel = Math.round(totalActuel * 100) / 100;
    // Releves enregistres (robot chaque soir + relevés manuels) : un par date,
    // un relevé manuel prime sur celui du robot pour la même date.
    var bruts = (window.financesHistorique ? window.financesHistorique() : []).filter(function (h) {
      return h && /^\d{4}-\d{2}-\d{2}$/.test(String(h.date || "")) && String(h.date) <= aujISO;
    });
    var parDate = {};
    bruts.forEach(function (h) {
      var d = String(h.date);
      if (!parDate[d] || h.source === "manuel") parDate[d] = Number(h.valeur);
    });
    // Fenetre : depuis lundi dernier (si aujourd'hui est lundi, on remonte
    // d'une semaine pour garder au moins une semaine de comparaison).
    var dec = (auj.getDay() + 6) % 7; // 0 = lundi ... 6 = dimanche
    if (dec === 0) dec = 7;
    var debut = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - dec);
    var debutISO = debut.getFullYear() + "-" + String(debut.getMonth() + 1).padStart(2, "0") + "-" + String(debut.getDate()).padStart(2, "0");
    var dates = Object.keys(parDate).filter(function (d) { return d >= debutISO; }).sort();
    if (dates[dates.length - 1] !== aujISO && totalActuel > 0) { parDate[aujISO] = totalActuel; dates.push(aujISO); }
    if (dates.length < 2) {
      // Pas encore plusieurs releves cette semaine : on elargit a tout l'historique
      dates = Object.keys(parDate).sort();
      if (dates[dates.length - 1] !== aujISO && totalActuel > 0) dates.push(aujISO);
    }
    if (dates.length < 2) {
      zone.innerHTML = '<p class="aide">Le graphique d\u2019\u00e9volution appara\u00eetra d\u00e8s que plusieurs relev\u00e9s quotidiens seront disponibles (robot ou relev\u00e9s manuels).</p>';
      return;
    }
    var vals = dates.map(function (d) { return parDate[d]; });
    var vmin = Math.min.apply(null, vals), vmax = Math.max.apply(null, vals);
    // Echelle verticale zoomee sur la periode : la moindre variation est visible
    var amplitude = vmax - vmin;
    var marge = amplitude > 0.005 ? amplitude * 0.3 : Math.max(1, vmax * 0.002);
    var ymin = vmin - marge, ymax = vmax + marge;
    var W = 660, H = 300, mg = 76, md = 34, mh = 20, mb = 30;
    var lg = W - mg - md, ht = H - mh - mb;
    function x(i) { return mg + (lg * i) / (dates.length - 1); }
    function y(v) { return mh + ht - (ht * (v - ymin)) / (ymax - ymin); }
    function euroCourt(v) {
      var n = Math.round(v);
      var s = String(Math.abs(n)), t = "";
      while (s.length > 3) { t = " " + s.slice(-3) + t; s = s.slice(0, -3); }
      return (n < 0 ? "-" : "") + s + t + " \u20ac";
    }
    var balises = [];
    for (var g = 0; g <= 4; g++) {
      var vv = ymin + ((ymax - ymin) * g) / 4;
      var yy = y(vv);
      balises.push('<line x1="' + mg + '" y1="' + yy.toFixed(1) + '" x2="' + (W - md) + '" y2="' + yy.toFixed(1) + '" stroke="rgba(148,163,184,.25)" stroke-width="1"/>');
      balises.push('<text x="' + (mg - 8) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + euroCourt(vv) + '</text>');
    }
    // courbe + points + valeurs
    var chemin = "";
    dates.forEach(function (d, i) { chemin += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(parDate[d]).toFixed(1) + " "; });
    balises.push('<path d="' + chemin + '" fill="none" stroke="#49FFA5" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>');
    dates.forEach(function (d, i) {
      var px = x(i), py = y(parDate[d]);
      var dernier = i === dates.length - 1;
      balises.push('<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="' + (dernier ? 5 : 3.5) + '" fill="' + (dernier ? "#ffffff" : "#49FFA5") + '" stroke="#49FFA5" stroke-width="2"/>');
      balises.push('<text x="' + px.toFixed(1) + '" y="' + (py - 10).toFixed(1) + '" text-anchor="middle" font-size="10.5" fill="#e8eef4">' + euroCourt(parDate[d]) + '</text>');
      balises.push('<text x="' + px.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#94a3b8">' + d.slice(8, 10) + "/" + d.slice(5, 7) + '</text>');
    });
    // variation sur la periode
    var diff = Math.round((vals[vals.length - 1] - vals[0]) * 100) / 100;
    var pct = vals[0] !== 0 ? (diff / vals[0]) * 100 : 0;
    var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
    var nomDebut = JOURS[debut.getDay()] + " " + debutISO.slice(8, 10) + "/" + debutISO.slice(5, 7);
    var signe = diff > 0 ? "+" : "";
    var texteVariation = signe + fEuro(diff) + " (" + signe + pct.toFixed(2).replace(".", ",") + " %)";
    var coulVar = diff >= 0 ? "#49FFA5" : "#f87171";
    zone.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img" aria-label="\u00c9volution du portefeuille depuis lundi dernier">' +
      balises.join("") + '</svg>' +
      '<p class="aide" style="margin-top:4px">Depuis ' + nomDebut + ' : <strong style="color:' + coulVar + '">' + texteVariation + '</strong> \u00b7 un relev\u00e9 par jour (robot en soir\u00e9e ou relev\u00e9 manuel) \u00b7 point du jour = valeur actuelle du portefeuille.</p>';
  }

  // Famille de placement d'un titre + liste ordonnée des familles (avec
  // couleurs) : utilisés par le tableau des titres de la page Portefeuille,
  // qui regroupe ses lignes par famille avec sous-totaux.
  window.familleDeTitre = typeDe;
  window.famillesTypes = TYPES;

  window.rendreGraphiquePortefeuille = rendre;
})();
