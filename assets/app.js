// ===== Page Bilan : patrimoine, soldes, évolution mensuelle =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var MOIS_COURTS = ["Janv", "Févr", "Mars", "Avril", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];

  function mouvements() { return window.financesMouvements ? window.financesMouvements() : []; }
  function comptes() { return window.financesComptes ? window.financesComptes() : []; }
  function valeurs() { return window.financesValeurs ? window.financesValeurs() : []; }
  function titres() { return window.financesTitres ? window.financesTitres() : []; }

  function compteParId(id) {
    var res = null;
    comptes().forEach(function (c) { if (c.id === id) res = c; });
    return res;
  }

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

  // Solde d'un compte = solde initial + revenus − dépenses ± virements.
  // pointeSeul = vrai → ne compter que les opérations pointées (solde à date,
  // comme sur le relevé bancaire) ; sinon toutes les opérations (solde prévu).
  // Pour un investissement : si des titres du portefeuille lui sont rattachés,
  // la valeur = somme (quantité × cours) de ces titres ; sinon dernière valorisation saisie.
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

  function soldesParType(pointeSeul) {
    var res = { courant: 0, epargne: 0, investissement: 0 };
    comptes().forEach(function (c) { res[c.type] = (res[c.type] || 0) + soldeCompte(c, pointeSeul); });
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
      svg += '<line x1="' + marge + '" y1="' + yy + '" x2="' + (W - marge) + '" y2="' + yy + '" stroke="#223041"></line>' +
        '<text x="' + (marge - 6) + '" y="' + (Number(yy) + 4) + '" text-anchor="end" font-size="11" fill="#8296aa">' + Math.round(vv / 100) / 10 + 'k</text>';
    }
    svg += '<line x1="' + marge + '" y1="' + y(0) + '" x2="' + (W - marge) + '" y2="' + y(0) + '" stroke="#94a3b8" stroke-width="1.4"></line>';
    donnees.forEach(function (d, i) {
      var x0 = marge + i * bande;
      var bw = Math.min(20, bande / 2.6);
      var cx = x0 + bande / 2;
      if (d.rev > 0) svg += '<rect x="' + (cx - bw - 2).toFixed(1) + '" y="' + y(d.rev).toFixed(1) + '" width="' + bw + '" height="' + (y(0) - y(d.rev)).toFixed(1) + '" fill="#49FFA5" stroke="#0a7d51" stroke-width="1" opacity="0.95" rx="2"></rect>';
      if (d.dep > 0) svg += '<rect x="' + (cx + 2).toFixed(1) + '" y="' + y(d.dep).toFixed(1) + '" width="' + bw + '" height="' + (y(0) - y(d.dep)).toFixed(1) + '" fill="#dc2626" opacity="0.8" rx="2"></rect>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#8296aa">' + d.label + '</text>';
    });
    svg += '</svg>';
    el.innerHTML = '<div class="legende-courbes"><span><span class="trait" style="background:#49FFA5"></span>Revenus</span>' +
      '<span><span class="trait" style="background:#dc2626"></span>Dépenses</span></div>' + svg;
  }

  function afficher() {
    // Indicateurs = valeur à date (opérations pointées uniquement)
    var s = soldesParType(true);
    var el;
    el = document.getElementById("kpi-courants"); if (el) el.textContent = fEuro(s.courant || 0);
    el = document.getElementById("kpi-epargne"); if (el) el.textContent = fEuro(s.epargne || 0);
    el = document.getElementById("kpi-investissements"); if (el) el.textContent = fEuro(s.investissement || 0);
    el = document.getElementById("kpi-patrimoine"); if (el) el.textContent = fEuro((s.courant || 0) + (s.epargne || 0) + (s.investissement || 0));

    // Listes de comptes par famille (courants / livrets / investissements), alphabétique
    var liste = window.financesComptesTriees ? window.financesComptesTriees() : comptes();
    function ligneCompte(c, avecTaux, cliquable, deuxSoldes) {
      var solde = soldeCompte(c);
      var aDate = deuxSoldes ? soldeCompte(c, true) : null;
      var interets = avecTaux && c.taux ? Math.round(solde * Number(c.taux) / 100 * 100) / 100 : null;
      var attributs = cliquable ? ' data-compte="' + esc(c.id) + '" title="Voir les mouvements de ce compte" style="cursor:pointer"' : '';
      return '<tr' + attributs + '><td>' + esc(c.nom) + '</td><td>' + esc(c.banque || "—") + '</td>' +
        (avecTaux ? '<td style="text-align:right">' + (c.taux ? Number(c.taux) + " %" : "—") + '</td>' : "") +
        (avecTaux ? '<td style="text-align:right;color:#49FFA5">' + (interets != null ? fEuro(interets) : "—") + '</td>' : "") +
        (deuxSoldes
          ? '<td style="text-align:right"><strong>' + fEuro(aDate) + '</strong></td>' +
            '<td style="text-align:right">' + fEuro(solde) + '</td></tr>'
          : '<td style="text-align:right"><strong>' + fEuro(solde) + '</strong></td></tr>');
    }
    function remplirTbody(id, sousListe, colonnes, avecTaux, messageVide, cliquable, deuxSoldes) {
      var corps = document.getElementById(id);
      if (!corps) return;
      if (!sousListe.length) {
        corps.innerHTML = '<tr><td colspan="' + colonnes + '" class="vide">' + messageVide + '</td></tr>';
        return;
      }
      corps.innerHTML = sousListe.map(function (c) { return ligneCompte(c, avecTaux, cliquable, deuxSoldes); }).join("");
    }
    var courants = liste.filter(function (c) { return c.type === "courant"; });
    var epargne = liste.filter(function (c) { return c.type === "epargne"; });
    var investissements = liste.filter(function (c) { return c.type === "investissement"; });
    remplirTbody("tbody-courants", courants, 4, false, "Aucun compte courant — créez-le sur la page « Comptes &amp; livrets ».", true, true);
    remplirTbody("tbody-epargne", epargne, 6, true, "Aucun livret — créez-le sur la page « Comptes &amp; livrets ».", true, true);
    remplirTbody("tbody-investissements", investissements, 3, false, "Aucun investissement — créez-le sur la page « Comptes &amp; livrets », puis rattachez-y vos titres sur la page « Portefeuille ».");

    graphique(document.getElementById("graphique-mois"), parMois(dernieresMois(6)));
    if (window.financesAfficherDateMaj) window.financesAfficherDateMaj();
  }

  // Cliquer une ligne « Comptes courants » ou « Livrets » ouvre les Mouvements filtrés sur le compte
  document.addEventListener("click", function (e) {
    var tr = e.target.closest ? e.target.closest("tr[data-compte]") : null;
    if (tr) window.location.href = "comptes.html?compte=" + encodeURIComponent(tr.getAttribute("data-compte"));
  });

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " \u00b7 "; nom.hidden = false; }
    afficher();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { if (window.financesAdminOk && window.financesAdminOk()) afficher(); });
})();
