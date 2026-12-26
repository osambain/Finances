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

  // Évolution du solde total des comptes courants, jour par jour, sur le mois en cours.
  function graphiqueMoisCourant() {
    var el = document.getElementById("graphique-mois-courant");
    if (!el) return;
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    var auj = new Date();
    var an = auj.getFullYear(), mois = auj.getMonth() + 1;
    var aujJour = auj.getDate();
    var nbJoursMois = new Date(an, mois, 0).getDate();
    var debutISO = an + "-" + pad(mois) + "-01";
    var typesCourant = {};
    comptes().forEach(function (c) { if ((c.type || "courant") === "courant") typesCourant[c.id] = true; });
    // effet d'une opération sur le TOTAL des comptes courants (null : sans effet)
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
    // point de départ : soldes initiaux + toutes les opérations antérieures au mois
    var base = 0;
    comptes().forEach(function (c) { if (typesCourant[c.id]) base += Number(c.soldeInitial || 0); });
    mouvements().forEach(function (m) {
      if (String(m.date || "") >= debutISO) return;
      var e = effetCourant(m);
      if (e != null) base += e;
    });
    // variation par jour du mois
    var deltas = [];
    for (var j = 1; j <= nbJoursMois; j++) deltas.push(0);
    mouvements().forEach(function (m) {
      var p = String(m.date || "").split("-");
      if (p.length !== 3) return;
      if (Number(p[0]) !== an || Number(p[1]) !== mois) return;
      var e = effetCourant(m);
      if (e == null) return;
      deltas[Number(p[2]) - 1] += e;
    });
    // points du 1er au jour actuel
    var jours = [], valeurs = [];
    var v = base;
    for (var j2 = 1; j2 <= aujJour; j2++) {
      v = Math.round((v + deltas[j2 - 1]) * 100) / 100;
      jours.push(j2);
      valeurs.push(v);
    }
    if (!jours.length) { el.innerHTML = ""; return; }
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
    // aire remplie + courbe
    var chemin = "";
    for (var i = 0; i < nb; i++) chemin += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(valeurs[i]).toFixed(1) + " ";
    var aire = chemin + "L" + x(nb - 1).toFixed(1) + " " + y(vmin).toFixed(1) + " L" + x(0).toFixed(1) + " " + y(vmin).toFixed(1) + " Z";
    balises.push('<path d="' + aire + '" fill="#49FFA5" fill-opacity="0.14"/>');
    balises.push('<path d="' + chemin + '" fill="none" stroke="#49FFA5" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>');
    // étiquettes de jours + point du jour
    var pas = Math.max(1, Math.ceil(nb / 10));
    for (var i2 = 0; i2 < nb; i2++) {
      if (i2 % pas === 0 || i2 === nb - 1) {
        balises.push('<text x="' + x(i2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#94a3b8">' + pad(jours[i2]) + '</text>');
      }
      if (i2 === nb - 1) {
        balises.push('<circle cx="' + x(i2).toFixed(1) + '" cy="' + y(valeurs[i2]).toFixed(1) + '" r="3.4" fill="#05070a" stroke="#49FFA5" stroke-width="2"/>');
      }
    }
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto" role="img" aria-label="\u00c9volution des comptes courants ce mois-ci">' +
      balises.join("") + '</svg>' +
      '<div class="legende-courbes"><span class="trait" style="background:#49FFA5"></span> Solde total des comptes courants \u00b7 aujourd\'hui ' + fEuro(valeurs[nb - 1]) + '</div>' +
      '<p class="aide" style="margin-top:4px">Toutes les op\u00e9rations enregistr\u00e9es (point\u00e9es et non point\u00e9es) \u00b7 un point par jour.</p>';
  }

  function afficher() {
    // Indicateurs = valeur à date (opérations pointées uniquement)
    var s = soldesParType(true);
    var el;
    el = document.getElementById("kpi-courants"); if (el) el.textContent = fEuro(s.courant || 0);
    el = document.getElementById("kpi-epargne"); if (el) el.textContent = fEuro(s.epargne || 0);
    el = document.getElementById("kpi-investissements"); if (el) el.textContent = fEuro(s.investissement || 0);
    el = document.getElementById("kpi-patrimoine"); if (el) el.textContent = fEuro((s.courant || 0) + (s.epargne || 0) + (s.investissement || 0));

    graphiqueMoisCourant();
    if (window.rendreGraphiquePortefeuille) window.rendreGraphiquePortefeuille("graphique-portefeuille");
    if (window.financesAfficherDateMaj) window.financesAfficherDateMaj();
  }

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " \u00b7 "; nom.hidden = false; }
    afficher();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { if (window.financesAdminOk && window.financesAdminOk()) afficher(); });
})();
