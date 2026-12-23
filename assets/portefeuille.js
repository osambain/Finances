// ===== Page Portefeuille : titres financiers avec codes ISIN =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var CLE = "finances-titres";

  var form = document.getElementById("form-titre");
  var tbody = document.getElementById("tbody-titres");
  var tfoot = document.getElementById("tfoot-titres");

  function liste() { return window.financesTitres ? window.financesTitres() : []; }
  function comptes() { return window.financesComptes ? window.financesComptes() : []; }
  function compteParId(id) {
    var res = null;
    comptes().forEach(function (c) { if (c.id === id) res = c; });
    return res;
  }
  function idEnCours() { return document.getElementById("ti-id").value; }

  function remplirComptesLies() {
    var sel = document.getElementById("ti-compte");
    if (!sel) return;
    var courant = sel.value;
    sel.innerHTML = '<option value="">— Aucun —</option>' + comptes().filter(function (c) { return c.type === "investissement"; }).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nom) + '</option>';
    }).join("");
    if (courant) sel.value = courant;
  }

  var LIBELLES_CATEGORIE = {
    etf: "ETF / Indiciel", action: "Action", opcvm: "Fonds / OPCVM",
    "fonds-euros": "Fonds euros", scpi: "SCPI", obligation: "Obligation",
    crypto: "Crypto", autre: "Autre"
  };

  function validerCode(categorie, code) {
    if (categorie === "crypto") return /^[A-Z0-9]{2,10}$/.test(code); // ex. BTC, ETH, SOL
    if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(code)) return false;
    // clé de contrôle : algorithme de Luhn étendu (norme ISO 6166)
    var chiffres = [];
    for (var i = 0; i < code.length; i++) {
      var c = code.charAt(i);
      var v = c >= "0" && c <= "9" ? Number(c) : (c.charCodeAt(0) - 55); // A=10…Z=35
      var s = String(v);
      for (var j = 0; j < s.length; j++) chiffres.push(Number(s.charAt(j)));
    }
    var somme = 0;
    for (var k = chiffres.length - 1, rang = 0; k >= 0; k--, rang++) {
      var d = chiffres[k];
      if (rang % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      somme += d;
    }
    return somme % 10 === 0;
  }

  function viderFormulaire() {
    document.getElementById("titre-formulaire").textContent = "Nouveau titre";
    form.reset();
    document.getElementById("ti-id").value = "";
    document.getElementById("ti-date").value = window.financesAujourdhui();
    document.getElementById("btn-annuler").hidden = true;
    majChampsSaisie();
  }

  function remplirFormulaire(t) {
    document.getElementById("titre-formulaire").textContent = "Modifier le titre — " + t.nom;
    document.getElementById("ti-id").value = t.id;
    document.getElementById("ti-isin").value = t.isin || "";
    document.getElementById("ti-nom").value = t.nom || "";
    document.getElementById("ti-categorie").value = t.categorie || "autre";
    majChampsSaisie();
    remplirComptesLies();
    document.getElementById("ti-compte").value = t.compte || "";
    document.getElementById("ti-quantite").value = String(t.quantite).replace(".", ",");
    document.getElementById("ti-pru").value = String(t.pru).replace(".", ",");
    document.getElementById("ti-cours").value = String(t.cours).replace(".", ",");
    document.getElementById("ti-date").value = t.dateCours || window.financesAujourdhui();
    document.getElementById("btn-annuler").hidden = false;
  }

  function majChampsSaisie() {
    var cat = document.getElementById("ti-categorie").value;
    var crypto = cat === "crypto";
    var fonds = cat === "fonds-euros";
    var libelle = document.getElementById("libelle-isin");
    var champ = document.getElementById("ti-isin");
    if (libelle) libelle.textContent = crypto ? "Code crypto (optionnel)" : "Code ISIN (optionnel)";
    if (champ) champ.placeholder = crypto ? "Ex. BTC (Bitcoin)" : (fonds ? "Code du fonds si vous le connaissez" : "Laisser vide si inconnu");
    // fonds euros : pas de parts cotées — on saisit un montant total
    var ligneQ = document.getElementById("ligne-quantite");
    if (ligneQ) ligneQ.hidden = fonds;
    var champQ = document.getElementById("ti-quantite");
    if (champQ) {
      champQ.required = !fonds;   // un champ « required » caché bloque l'envoi du formulaire
      if (fonds) champQ.value = "";
    }
    var labPru = document.getElementById("libelle-pru");
    var labCours = document.getElementById("libelle-cours");
    var champPru = document.getElementById("ti-pru");
    var champCours = document.getElementById("ti-cours");
    if (labPru) labPru.textContent = fonds ? "Montant versé (€)" : "Prix de revient unitaire (€)";
    if (labCours) labCours.textContent = fonds ? "Valeur actuelle (€)" : "Dernier cours (€)";
    if (champPru) champPru.placeholder = fonds ? "Total de vos versements" : "Prix d'achat par part";
    if (champCours) champCours.placeholder = fonds ? "Valeur totale du fonds" : "Cours actuel par part";
  }
  document.getElementById("ti-categorie").addEventListener("change", majChampsSaisie);

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var isin = document.getElementById("ti-isin").value.trim().toUpperCase();
    var nom = document.getElementById("ti-nom").value.trim();
    var categorie = document.getElementById("ti-categorie").value;
    var compteLie = document.getElementById("ti-compte") ? document.getElementById("ti-compte").value : "";
    // fonds euros : pas de parts — la « quantité » vaut 1, pru = montant versé, cours = valeur actuelle
    var quantite = categorie === "fonds-euros" ? 1 : window.financesParserMontant(document.getElementById("ti-quantite").value);
    var pru = window.financesParserMontant(document.getElementById("ti-pru").value);
    var cours = window.financesParserMontant(document.getElementById("ti-cours").value);
    var dateCours = document.getElementById("ti-date").value;
    if (!nom || quantite == null || quantite <= 0 || pru == null || pru <= 0 || cours == null || cours < 0) {
      alert("Nom, quantité (positive), prix de revient et cours sont obligatoires.");
      return;
    }
    if (!dateCours) { alert("Indiquez la date du dernier cours."); return; }
    if (isin && !validerCode(categorie, isin)) {
      alert(categorie === "crypto"
        ? "Le code crypto « " + isin + " » semble incorrect.\n\nSaisissez le symbole de la crypto (2 à 10 caractères).\nExemples : BTC (Bitcoin), ETH (Ethereum), SOL (Solana), XRP (Ripple).\n\nOK = corriger le code."
        : "Le code ISIN « " + isin + " » semble incorrect.\n\nUn code ISIN comporte 12 caractères : 2 lettres du pays + 10 caractères, avec une clé de contrôle valide.\nExemples : FR0000120271 (TotalEnergies), IE00B4L5Y983 (iShares MSCI World).\n\nOK = corriger le code.");
      return;
    }
    var t = {
      id: idEnCours() || window.financesNouvelId(),
      isin: isin, nom: nom, categorie: categorie,
      compte: compteLie,
      quantite: quantite, pru: pru, cours: cours, dateCours: dateCours
    };
    if (idEnCours()) {
      // préserver l'historique des achats et le symbole Yahoo du titre modifié
      liste().forEach(function (x) {
        if (x.id !== t.id) return;
        if (x.achats) t.achats = x.achats;
        if (x.symboleYahoo) t.symboleYahoo = x.symboleYahoo;
      });
    }
    var listeLoc = [];
    var bruts = window.financesTitres ? liste() : [];
    listeLoc = bruts.slice();
    var remplace = false;
    for (var i = 0; i < listeLoc.length; i++) {
      if (listeLoc[i].id === t.id) { listeLoc[i] = t; remplace = true; break; }
    }
    if (!remplace) listeLoc.push(t);
    window.financesEnregistrer(CLE, listeLoc);
    viderFormulaire();
    rendreTable();
  });

  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);

  tbody.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) return;
    var id = btn.getAttribute("data-id");
    var t = null;
    liste().forEach(function (x) { if (x.id === id) t = x; });
    if (!t) return;
    var action = btn.getAttribute("data-action");
    if (action === "modifier") remplirFormulaire(t);
    else if (action === "achat") enregistrerAchat(t);
    else if (action === "supprimer") {
      if (!confirm("Supprimer « " + t.nom + " » du portefeuille ?")) return;
      window.marquerSupprime(t.id);
      viderFormulaire();
      rendreTable();
    }
  });

  function enregistrerAchat(t) {
    var fonds = t.categorie === "fonds-euros";
    var dateS = prompt((fonds ? "VERSEMENT" : "ACHAT") + " — « " + t.nom + " »\n\nDate (AAAA-MM-JJ) :", window.financesAujourdhui());
    if (dateS == null) return;
    dateS = dateS.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateS)) { alert("Date invalide (format attendu : 2026-12-25)."); return; }
    if (fonds) {
      // fonds euros : versement en euros — le total versé et la valeur augmentent
      var mS = prompt("Montant du versement (€) :", "");
      if (mS == null) return;
      var montant = window.financesParserMontant(mS);
      if (montant == null || montant <= 0) { alert("Montant invalide."); return; }
      var versé = Number(t.pru || 0), valeur = Number(t.cours || 0);
      if (!confirm("Versement de " + fEuro(montant) + "\n\nTotal versé : " + fEuro(versé) + " → " + fEuro(Math.round((versé + montant) * 100) / 100) + "\nValeur actuelle : " + fEuro(valeur) + " → " + fEuro(Math.round((valeur + montant) * 100) / 100) + "\n\n(La valeur pourra être ajustée à la hausse avec ✎ quand l'assureur créditera les intérêts.)\n\nOK = confirmer · Annuler = abandonner")) return;
      var l = liste();
      for (var j = 0; j < l.length; j++) {
        if (l[j].id !== t.id) continue;
        l[j].pru = Math.round((Number(l[j].pru || 0) + montant) * 100) / 100;
        l[j].cours = Math.round((Number(l[j].cours || 0) + montant) * 100) / 100;
        l[j].dateCours = dateS;
        if (!l[j].achats) l[j].achats = [];
        l[j].achats.push({ date: dateS, quantite: 1, prix: montant });
        break;
      }
      window.financesEnregistrer(CLE, l);
      viderFormulaire();
      rendreTable();
      return;
    }
    var qS = prompt("Quantité achetée :", "");
    if (qS == null) return;
    var qAchat = window.financesParserMontant(qS);
    if (qAchat == null || qAchat <= 0) { alert("Quantité invalide."); return; }
    var pS = prompt("Prix d'achat unitaire (€) :", "");
    if (pS == null) return;
    var prixAchat = window.financesParserMontant(pS);
    if (prixAchat == null || prixAchat <= 0) { alert("Prix unitaire invalide."); return; }
    var q = Number(t.quantite || 0), pru = Number(t.pru || 0);
    var nouveauPru = Math.round(((q * pru + qAchat * prixAchat) / (q + qAchat)) * 100) / 100;
    var total = Math.round(qAchat * prixAchat * 100) / 100;
    if (!confirm("Achat de " + String(qAchat).replace(".", ",") + " × " + fEuro(prixAchat) + " = " + fEuro(total) + "\n\nQuantité : " + String(q).replace(".", ",") + " → " + String(Math.round((q + qAchat) * 10000) / 10000).replace(".", ",") + "\nPrix de revient : " + fEuro(pru) + " → " + fEuro(nouveauPru) + "\n\nOK = confirmer · Annuler = abandonner")) return;
    var nouvelleListe = liste();
    for (var i = 0; i < nouvelleListe.length; i++) {
      if (nouvelleListe[i].id !== t.id) continue;
      nouvelleListe[i].quantite = Math.round((q + qAchat) * 10000) / 10000;
      nouvelleListe[i].pru = nouveauPru;
      if (!nouvelleListe[i].achats) nouvelleListe[i].achats = [];
      nouvelleListe[i].achats.push({ date: dateS, quantite: qAchat, prix: prixAchat });
      break;
    }
    window.financesEnregistrer(CLE, nouvelleListe);
    viderFormulaire();
    rendreTable();
  }

  function rendreTable() {
    var listeTriee = liste().slice().sort(function (a, b) {
      return (a.categorie || "").localeCompare(b.categorie || "") || (a.nom || "").localeCompare(b.nom || "");
    });
    var totalValeur = 0, totalInvesti = 0;
    tbody.innerHTML = listeTriee.map(function (t) {
      var q = Number(t.quantite || 0), v = Number(t.cours || 0), p = Number(t.pru || 0);
      var valeur = q * v, investi = q * p, pmv = valeur - investi;
      totalValeur += valeur; totalInvesti += investi;
      var pmvPct = investi > 0 ? (pmv / investi) * 100 : 0;
      var couleurPmv = pmv > 0 ? "#15803d" : (pmv < 0 ? "#dc2626" : "#64748b");
      var signePct = pmvPct > 0 ? "+" : "";
      var cat = LIBELLES_CATEGORIE[t.categorie] || t.categorie || "";
      var code = t.isin ? '<strong>' + esc(t.isin) + '</strong><br>' : '';
      var cp = t.compte ? compteParId(t.compte) : null;
      var rattachement = cp ? '<br><span style="font-size:.68rem;color:#0a7d51">rattaché à ' + esc(cp.nom) + '</span>' : '';
      var nbAchats = (t.achats && t.achats.length) ? '<br><span style="font-size:.68rem;color:#64748b">' + t.achats.length + ' achat' + (t.achats.length > 1 ? "s" : "") + ' enregistré' + (t.achats.length > 1 ? "s" : "") + '</span>' : '';
      return '<tr>' +
        '<td>' + code + '<span style="color:#475569">' + esc(t.nom) + '</span>' + nbAchats + rattachement + '<br><span class="statut statut-attente" style="font-size:.68rem">' + esc(cat) + '</span></td>' +
        '<td style="text-align:right">' + String(q).replace(".", ",") + '</td>' +
        '<td style="text-align:right">' + fEuro(p) + '</td>' +
        '<td style="text-align:right">' + fEuro(v) + '<br><span style="font-size:.68rem;color:#64748b">' + fDate(t.dateCours || "") + '</span></td>' +
        '<td style="text-align:right"><strong>' + fEuro(valeur) + '</strong></td>' +
        '<td style="text-align:right;color:' + couleurPmv + '"><strong>' + window.financesFormaterMontant(pmv) + '</strong><br><span style="font-size:.68rem">' + signePct + pmvPct.toFixed(2).replace(".", ",") + ' %</span></td>' +
        '<td class="actions"><button type="button" class="btn-secondaire" data-action="achat" data-id="' + esc(t.id) + '" title="Enregistrer un achat (quantité et prix de revient recalculés)">+ Achat</button> ' +
        '<button type="button" class="btn-secondaire" data-action="modifier" data-id="' + esc(t.id) + '" title="Modifier le titre">✎</button> ' +
        '<button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(t.id) + '" title="Supprimer le titre">🗑</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="7" class="vide">Aucun titre — ajoutez votre premier placement avec son code ISIN.</td></tr>';

    var pmvTotale = totalValeur - totalInvesti;
    var pmvPctTotale = totalInvesti > 0 ? (pmvTotale / totalInvesti) * 100 : 0;
    tfoot.innerHTML = listeTriee.length
      ? '<tr style="font-weight:700;background:#f8fafc"><td>TOTAL (' + listeTriee.length + ' titre' + (listeTriee.length > 1 ? "s" : "") + ')</td><td></td><td></td><td></td>' +
        '<td style="text-align:right">' + fEuro(totalValeur) + '</td>' +
        '<td style="text-align:right;color:' + (pmvTotale >= 0 ? "#15803d" : "#dc2626") + '">' + window.financesFormaterMontant(pmvTotale) + '<br><span style="font-size:.68rem">' + (pmvPctTotale > 0 ? "+" : "") + pmvPctTotale.toFixed(2).replace(".", ",") + ' %</span></td>' +
        '<td></td></tr>'
      : "";
    var elValeur = document.getElementById("kpi-valeur");
    var elPmv = document.getElementById("kpi-pmv");
    var elInvesti = document.getElementById("kpi-investi");
    if (elValeur) elValeur.textContent = fEuro(totalValeur);
    if (elInvesti) elInvesti.textContent = fEuro(totalInvesti);
    if (elPmv) {
      elPmv.textContent = window.financesFormaterMontant(pmvTotale) + " (" + (pmvPctTotale > 0 ? "+" : "") + pmvPctTotale.toFixed(2).replace(".", ",") + " %)";
      elPmv.style.color = pmvTotale > 0 ? "#15803d" : (pmvTotale < 0 ? "#dc2626" : "");
      var box = document.getElementById("kpi-pmv-box");
      if (box) box.className = "kpi " + (pmvTotale > 0 ? "kpi-vert" : (pmvTotale < 0 ? "kpi-attente" : ""));
    }
  }

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " · "; nom.hidden = false; }
    remplirComptesLies();
    viderFormulaire();
    rendreTable();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
