// ===== Page Bilan : patrimoine, soldes, évolution mensuelle =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var MOIS_COURTS = ["Janv", "Févr", "Mars", "Avril", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];

  function mouvements() { return window.financesMouvements ? window.financesMouvements() : []; }
  function comptes() { return window.financesComptes ? window.financesComptes() : []; }
  function valeurs() { return window.financesValeurs ? window.financesValeurs() : []; }

  function compteParId(id) {
    var res = null;
    comptes().forEach(function (c) { if (c.id === id) res = c; });
    return res;
  }

  // Solde d'un compte = solde initial + revenus − dépenses ± virements.
  // Pour un investissement : dernière valorisation saisie (repli : versements).
  function soldeCompte(compte) {
    if (compte.type === "investissement") {
      var derniere = null;
      valeurs().forEach(function (v) {
        if (v.compte !== compte.id) return;
        if (!derniere || (v.date || "") > (derniere.date || "")) derniere = v;
      });
      return derniere ? Number(derniere.montant || 0) : 0;
    }
    var s = Number(compte.soldeInitial || 0);
    mouvements().forEach(function (m) {
      if (m.compte === compte.id) {
        if (m.type === "depense") s -= Number(m.montant || 0);
        else if (m.type === "virement") s -= Number(m.montant || 0); // virement sortant
        else s += Number(m.montant || 0); // revenu
      }
      if (m.type === "virement" && m.compteCible === compte.id) s += Number(m.montant || 0);
    });
    return s;
  }

  function soldesParType() {
    var res = { courant: 0, epargne: 0, investissement: 0 };
    comptes().forEach(function (c) { res[c.type] = (res[c.type] || 0) + soldeCompte(c); });
    return res;
  }

  function dernieresMois(n) {
    var res = [], d = new Date();
    for (var i = n - 1; i >= 0; i--) {
      var dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      res.push({ an: dt.getFullYear(), mois: dt.getMonth() + 1, label: MOIS_COURTS[dt.getMonth()] });
    }
    return res;
  }

  // Dépenses / revenus par mois (virements exclus : ce ne sont ni des dépenses ni des revenus)
  function parMois(liste) {
    var mv = mouvements();
    return liste.map(function (m) {
      var dep = 0, rev = 0;
      mv.forEach(function (t) {
        if (!t.date) return;
        var p = t.date.split("-");
        if (Number(p[0]) !== m.an || Number(p[1]) !== m.mois) return;
        if (t.type === "depense") dep += Number(t.montant || 0);
        else if (t.type === "revenu") rev += Number(t.montant || 0);
      });
      return { label: m.label, dep: dep, rev: rev };
    });
  }

  function graphique(el, donnees) {
    if (!el) return;
    var maxV = 0;
    donnees.forEach(function (d) { maxV = Math.max(maxV, d.dep, d.rev); });
    if (!maxV) {
      el.innerHTML = '<p class="aide">Aucun mouvement pour l\u2019instant — enregistrez vos premières dépenses et recettes.</p>';
      return;
    }
    maxV = maxV * 1.1;
    var W = 640, H = 240, B = 210, marge = 34;
    var bande = (W - 2 * marge) / donnees.length;
    function y(v) { return H - 28 - (H - 28 - 16) * (v / maxV); }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    // grille
    for (var g = 1; g <= 4; g++) {
      var vv = maxV * g / 4, yy = y(vv).toFixed(1);
      svg += '<line x1="' + marge + '" y1="' + yy + '" x2="' + (W - marge) + '" y2="' + yy + '" stroke="#e2e8f0"></line>' +
        '<text x="' + (marge - 6) + '" y="' + (Number(yy) + 4) + '" text-anchor="end" font-size="11" fill="#64748b">' + Math.round(vv / 100) / 10 + 'k</text>';
    }
    svg += '<line x1="' + marge + '" y1="' + y(0) + '" x2="' + (W - marge) + '" y2="' + y(0) + '" stroke="#94a3b8" stroke-width="1.4"></line>';
    donnees.forEach(function (d, i) {
      var x0 = marge + i * bande;
      var bw = Math.min(20, bande / 2.6);
      var cx = x0 + bande / 2;
      if (d.rev > 0) svg += '<rect x="' + (cx - bw - 2).toFixed(1) + '" y="' + y(d.rev).toFixed(1) + '" width="' + bw + '" height="' + (y(0) - y(d.rev)).toFixed(1) + '" fill="#49FFA5" stroke="#0a7d51" stroke-width="1" opacity="0.95" rx="2"></rect>';
      if (d.dep > 0) svg += '<rect x="' + (cx + 2).toFixed(1) + '" y="' + y(d.dep).toFixed(1) + '" width="' + bw + '" height="' + (y(0) - y(d.dep)).toFixed(1) + '" fill="#dc2626" opacity="0.8" rx="2"></rect>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#64748b">' + d.label + '</text>';
    });
    svg += '</svg>';
    el.innerHTML = '<div class="legende-courbes"><span><span class="trait" style="background:#49FFA5"></span>Revenus</span>' +
      '<span><span class="trait" style="background:#dc2626"></span>Dépenses</span></div>' + svg;
  }

  function afficher() {
    var s = soldesParType();
    var el;
    el = document.getElementById("kpi-courants"); if (el) el.textContent = fEuro(s.courant || 0);
    el = document.getElementById("kpi-epargne"); if (el) el.textContent = fEuro(s.epargne || 0);
    el = document.getElementById("kpi-investissements"); if (el) el.textContent = fEuro(s.investissement || 0);
    el = document.getElementById("kpi-patrimoine"); if (el) el.textContent = fEuro((s.courant || 0) + (s.epargne || 0) + (s.investissement || 0));

    // Liste des comptes
    var corps = document.getElementById("tbody-comptes");
    if (corps) {
      var liste = comptes();
      if (!liste.length) {
        corps.innerHTML = '<tr><td colspan="4" class="vide">Aucun compte — créez vos comptes sur la page « Comptes &amp; livrets ».</td></tr>';
      } else {
        corps.innerHTML = liste.map(function (c) {
          var solde = soldeCompte(c);
          return '<tr><td>' + esc(c.nom) + '<br><span style="opacity:.6;font-size:.8rem">' + esc(c.banque || "") + '</span></td>' +
            '<td><span class="statut ' + (c.type === "courant" ? "statut-attente" : (c.type === "epargne" ? "statut-facture" : "statut-paye")) + '">' +
            (c.type === "courant" ? "Compte" : (c.type === "epargne" ? "Livret" : "Investissement")) + '</span></td>' +
            '<td>' + (c.type === "epargne" && c.taux ? Number(c.taux) + " %" : "—") + '</td>' +
            '<td style="text-align:right"><strong>' + fEuro(solde) + '</strong></td></tr>';
        }).join("");
      }
    }

    graphique(document.getElementById("graphique-mois"), parMois(dernieresMois(6)));

    // Derniers mouvements
    var corpsD = document.getElementById("tbody-derniers");
    if (corpsD) {
      var derniers = mouvements().slice().sort(function (a, b) { return (a.date < b.date ? 1 : -1); }).slice(0, 6);
      if (!derniers.length) corpsD.innerHTML = '<tr><td colspan="4" class="vide">Aucun mouvement enregistré.</td></tr>';
      else corpsD.innerHTML = derniers.map(function (m) {
        var c = compteParId(m.compte);
        var signe = m.type === "depense" ? -Number(m.montant || 0) : Number(m.montant || 0);
        return '<tr><td>' + fDate(m.date) + '</td><td>' + esc(m.libelle || (m.type === "virement" ? "Virement" : "")) + '</td>' +
          '<td>' + esc(c ? c.nom : "—") + '</td>' +
          '<td style="text-align:right;color:' + (signe < 0 ? "#dc2626" : "#0a7d51") + '"><strong>' + window.financesFormaterMontant(signe) + '</strong></td></tr>';
      }).join("");
    }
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
