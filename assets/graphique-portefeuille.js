// ===== Graphique du portefeuille : aires empil\u00e9es par famille =====
// PER, PEA, Assurance vie, BTC, Autres. Partag\u00e9 entre la page \u00c9tat (o\u00f9 il
// est affich\u00e9) et les autres usages. Donn\u00e9es : titres + comptes via l'API
// window.finances* ; relev\u00e9s quotidiens (robot) + point du jour.
(function () {
  "use strict";

  // Type de placement d'un titre, d\u00e9duit du compte rattach\u00e9 (ou de la cat\u00e9gorie).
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
    // Valeur actuelle du portefeuille, d\u00e9taill\u00e9e par famille = point du jour
    var famActuel = {};
    TYPES.forEach(function (ty) { famActuel[ty.cle] = 0; });
    var totalActuel = 0;
    ts.forEach(function (t) {
      var v = Number(t.quantite || 0) * Number(t.cours || 0);
      var f = typeDe(t);
      famActuel[f] = (famActuel[f] || 0) + v;
      totalActuel += v;
    });
    totalActuel = Math.round(totalActuel * 100) / 100;
    // Relev\u00e9s enregistr\u00e9s (robot chaque soir + relev\u00e9s manuels) : un par date,
    // un relev\u00e9 manuel prime sur celui du robot pour la m\u00eame date.
    var bruts = (window.financesHistorique ? window.financesHistorique() : []).filter(function (h) {
      return h && /^\d{4}-\d{2}-\d{2}$/.test(String(h.date || "")) && String(h.date) <= aujISO;
    });
    var parDate = {};
    bruts.forEach(function (h) {
      var d = String(h.date);
      if (!parDate[d] || h.source === "manuel") parDate[d] = { valeur: Number(h.valeur), repartition: h.repartition || null };
    });
    // Fenetre glissante : 1 mois avant aujourd'hui (reglage simple a faire
    // evoluer plus tard : changer le -1 ci-dessous).
    var debut = new Date(auj.getFullYear(), auj.getMonth() - 1, auj.getDate());
    var debutISO = debut.getFullYear() + "-" + String(debut.getMonth() + 1).padStart(2, "0") + "-" + String(debut.getDate()).padStart(2, "0");
    var dates = Object.keys(parDate).filter(function (d) { return d >= debutISO; }).sort();
    if (dates[dates.length - 1] !== aujISO && totalActuel > 0) { parDate[aujISO] = { valeur: totalActuel, repartition: famActuel }; dates.push(aujISO); }
    if (dates.length < 2) {
      // Pas encore plusieurs releves cette semaine : on elargit a tout l'historique
      dates = Object.keys(parDate).sort();
      if (dates[dates.length - 1] !== aujISO && totalActuel > 0) { parDate[aujISO] = { valeur: totalActuel, repartition: famActuel }; dates.push(aujISO); }
    }
    if (dates.length < 2) {
      zone.innerHTML = '<p class="aide">Le graphique d\u2019\u00e9volution appara\u00eetra d\u00e8s que plusieurs relev\u00e9s quotidiens seront disponibles (robot ou relev\u00e9s manuels).</p>';
      return;
    }
    var vals = dates.map(function (d) { return parDate[d].valeur; });
    var vmin = Math.min.apply(null, vals), vmax = Math.max.apply(null, vals);
    // Echelle verticale zoomee sur la periode : la moindre variation est visible
    var amplitude = vmax - vmin;
    var marge = amplitude > 0.005 ? amplitude * 0.3 : Math.max(1, vmax * 0.002);
    var ymin = vmin - marge, ymax = vmax + marge;
    var W = 660, H = 300, mg = 76, md = 34, mh = 20, mb = 30;
    var lg = W - mg - md, ht = H - mh - mb;
    function x(i) { return mg + (lg * i) / (dates.length - 1); }
    function y(v) { return mh + ht - (ht * (v - ymin)) / (ymax - ymin); }
    // Les aires sont empilees a partir du bas de l'echelle zoomee (ymin) :
    // l'epaisseur de chaque bande = valeur de la famille, le haut de la pile
    // = total du portefeuille.
    function yCum(c) { return y(vmin + c); }
    // Repartition par famille a chaque date : reelle quand le releve la
    // contient (robot depuis l'ajout), sinon reconstituee au prorata des
    // valeurs actuelles (anciens releves sans detail).
    var reps = dates.map(function (d) {
      var e = parDate[d], out = [];
      if (e.repartition) {
        TYPES.forEach(function (ty) { out.push(Math.round(Number(e.repartition[ty.cle] || 0) * 100) / 100); });
      } else if (totalActuel > 0) {
        TYPES.forEach(function (ty) { out.push(Math.round(famActuel[ty.cle] * e.valeur / totalActuel * 100) / 100); });
      } else {
        TYPES.forEach(function () { out.push(0); });
      }
      return out;
    });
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
    // Aires empilees : une bande par famille (de la plus basse a la plus haute)
    var cum = dates.map(function () { return 0; });
    TYPES.forEach(function (ty, k) {
      var haut = "", bas = "", i, c;
      for (i = 0; i < dates.length; i++) {
        c = cum[i] + reps[i][k];
        haut += (i ? "L" : "M") + x(i).toFixed(1) + " " + yCum(c).toFixed(1) + " ";
      }
      for (i = dates.length - 1; i >= 0; i--) bas += "L" + x(i).toFixed(1) + " " + yCum(cum[i]).toFixed(1) + " ";
      balises.push('<path d="' + haut + bas + 'Z" fill="' + ty.couleur + '" fill-opacity="0.5" stroke="' + ty.couleur + '" stroke-width="1" stroke-opacity="0.9"/>');
      for (i = 0; i < dates.length; i++) cum[i] += reps[i][k];
    });
    // Ligne du total (haut de la pile) + point du jour
    var chemin = "";
    dates.forEach(function (d, i) { chemin += (i ? "L" : "M") + x(i).toFixed(1) + " " + yCum(cum[i]).toFixed(1) + " "; });
    balises.push('<path d="' + chemin + '" fill="none" stroke="#e8eef4" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>');
    var iDer = dates.length - 1;
    balises.push('<circle cx="' + x(iDer).toFixed(1) + '" cy="' + yCum(cum[iDer]).toFixed(1) + '" r="4" fill="#ffffff" stroke="#e8eef4" stroke-width="2"/>');
    // Etiquettes aerees : au maximum ~8 dates affichees, plus la derniere ;
    // ecart minimum horizontal pour ne jamais se chevaucher.
    var pas = Math.ceil(dates.length / 8);
    var ECART = 38;
    var places = [iDer];
    function libre(iL) {
      for (var p = 0; p < places.length; p++) if (Math.abs(x(iL) - x(places[p])) < ECART) return false;
      return true;
    }
    var iL;
    for (iL = 0; iL < dates.length; iL += pas) if (libre(iL)) places.push(iL);
    for (iL = 0; iL < dates.length; iL++) if (String(dates[iL]).slice(8, 10) === "01" && libre(iL)) places.push(iL);
    places.sort(function (a, b) { return a - b; });
    places.forEach(function (ip) {
      balises.push('<text x="' + x(ip).toFixed(1) + '" y="' + (yCum(cum[ip]) - 8).toFixed(1) + '" text-anchor="middle" font-size="10.5" fill="#e8eef4">' + euroCourt(vals[ip]) + '</text>');
      balises.push('<text x="' + x(ip).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#94a3b8">' + dates[ip].slice(8, 10) + "/" + dates[ip].slice(5, 7) + '</text>');
    });
    // variation sur la periode
    var diff = Math.round((vals[vals.length - 1] - vals[0]) * 100) / 100;
    var pct = vals[0] !== 0 ? (diff / vals[0]) * 100 : 0;
    var nomDebut = "le " + debutISO.slice(8, 10) + "/" + debutISO.slice(5, 7);
    var signe = diff > 0 ? "+" : "";
    var texteVariation = signe + fEuro(diff) + " (" + signe + pct.toFixed(2).replace(".", ",") + " %)";
    var coulVar = diff >= 0 ? "#49FFA5" : "#f87171";
    var legende = TYPES.filter(function (ty) { return famActuel[ty.cle] > 0; }).map(function (ty) {
      return '<span class="trait" style="background:' + ty.couleur + '"></span> ' + ty.cle + " " + fEuro(famActuel[ty.cle]);
    }).join("");
    zone.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img" aria-label="\u00c9volution du portefeuille : aires empil\u00e9es par famille (PER, PEA, Assurance vie, BTC, Autres), mois glissant">' +
      balises.join("") + '</svg>' +
      '<div class="legende-courbes">' + legende + '</div>' +
      '<p class="aide" style="margin-top:4px">Depuis ' + nomDebut + ' : <strong style="color:' + coulVar + '">' + texteVariation + '</strong> \u00b7 aires empil\u00e9es par famille \u00b7 un relev\u00e9 par jour (robot en soir\u00e9e ou relev\u00e9 manuel) \u00b7 les relev\u00e9s ant\u00e9rieurs sans d\u00e9tail sont r\u00e9partis au prorata des valeurs actuelles \u00b7 point du jour = valeur actuelle du portefeuille.</p>';
  }

  // Famille de placement d'un titre + liste ordonn\u00e9e des familles (avec
  // couleurs) : utilis\u00e9s par le tableau des titres de la page Portefeuille,
  // qui regroupe ses lignes par famille avec sous-totaux.
  window.familleDeTitre = typeDe;
  window.famillesTypes = TYPES;

  window.rendreGraphiquePortefeuille = rendre;
})();
