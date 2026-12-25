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
    sel.innerHTML = '<option value="">— Aucun —</option>' + comptes().filter(function (c) { return c.type === "investissement"; })
      .sort(function (a, b) { var na = String(a.nom || "").toLowerCase(), nb = String(b.nom || "").toLowerCase(); return na.localeCompare ? na.localeCompare(nb, "fr") : (na < nb ? -1 : 1); })
      .map(function (c) {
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
    document.getElementById("ti-versement").value = t.versement ? String(t.versement).replace(".", ",") : "";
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
    var versement = window.financesParserMontant(document.getElementById("ti-versement").value);
    if (versement == null) versement = 0;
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
      versement: Math.round(versement * 100) / 100,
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

  // ----- Répartition mensuelle automatique -----
  function appliquerRepartition() {
    var cibles = liste().filter(function (t) { return Number(t.versement || 0) > 0; });
    if (!cibles.length) {
      alert("Aucun titre n'a de versement mensuel défini.\n\nOuvrez chaque support avec ✎ et indiquez sa part mensuelle (champ « Versement mensuel »).\nExemple : Actif Euro 15 · AM DYNAMIQUE 54 · etc.");
      return;
    }
    var dateS = prompt("RÉPARTITION MENSUELLE\n\nDate du versement (AAAA-MM-JJ) :", window.financesAujourdhui());
    if (dateS == null) return;
    dateS = dateS.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateS)) { alert("Date invalide (format attendu : 2026-12-25)."); return; }

    // Garde anti-doublon : un support déjà versé à cette date est ignoré
    var plan = cibles.map(function (t) {
      var deja = (t.achats || []).some(function (a) { return a.date === dateS; });
      return { t: t, deja: deja };
    });
    if (plan.every(function (p) { return p.deja; })) {
      alert("Tous les supports ont déjà reçu leur versement le " + fDate(dateS) + ".\nRien à faire (double versement évité).\n\nPour ajouter un versement supplémentaire, utilisez ✎ Acheter sur chaque support.");
      return;
    }

    // Regroupement par compte d'investissement : total à débiter de la source
    var parCompte = {};
    plan.forEach(function (p) {
      if (p.deja) return;
      var idc = p.t.compte || "";
      if (!parCompte[idc]) parCompte[idc] = 0;
      parCompte[idc] += Number(p.t.versement || 0);
    });

    // Compte à débiter : déduit du virement programmé dans l'Échéancier vers ce compte,
    // sinon demandé (nom exact). Vide = pas de virement enregistré.
    var echeances = window.financesEcheances ? window.financesEcheances() : [];
    function sourcePour(idCompte) {
      for (var i = 0; i < echeances.length; i++) {
        var e = echeances[i];
        if (e.type === "virement" && e.compteCible === idCompte && e.compte) return e.compte;
      }
      return "";
    }
    var debits = [];
    Object.keys(parCompte).forEach(function (idc) {
      if (!idc) return; // supports non rattachés : pas de virement possible
      var cible = compteParId(idc);
      var src = sourcePour(idc);
      if (!src) {
        var noms = comptes().map(function (c) { return c.nom; }).join(", ");
        var rep = prompt("COMPTE À DÉBITER pour « " + (cible ? cible.nom : idc) + " » (" + fEuro(Math.round(parCompte[idc] * 100) / 100) + ")\n\nComptes disponibles : " + noms + "\n\nTapez le nom exact du compte à débiter (vide = ne pas enregistrer de virement) :", "");
        if (rep == null) rep = "";
        rep = rep.trim().toLowerCase();
        comptes().forEach(function (c) { if (c.nom.toLowerCase() === rep) src = c.id; });
      }
      debits.push({ cible: idc, source: src, total: Math.round(parCompte[idc] * 100) / 100 });
    });

    var aFaire = plan.filter(function (p) { return !p.deja; });
    var totalGlobal = 0;
    debits.forEach(function (d) { totalGlobal += d.total; });
    var details = plan.map(function (p) {
      return "• " + p.t.nom + " : " + fEuro(Number(p.t.versement)) + (p.deja ? " (déjà versé le " + fDate(dateS) + " — ignoré)" : "");
    }).join("\n");
    var lignesVir = debits.map(function (d) {
      var cs = d.source ? compteParId(d.source) : null, cc = compteParId(d.cible);
      if (!d.source) return "⚠ " + (cc ? cc.nom : d.cible) + " : aucun compte à débiter — le virement ne sera PAS enregistré";
      return "Virement : " + (cs ? cs.nom : "?") + " → " + (cc ? cc.nom : "?") + " : " + fEuro(d.total);
    }).join("\n");
    if (!confirm("Versement de " + fEuro(totalGlobal) + " réparti sur " + aFaire.length + " support" + (aFaire.length > 1 ? "s" : "") + " :\n\n" + details + "\n\n" + lignesVir + "\n\nOK = enregistrer tout · Annuler = abandonner")) return;

    var loc = liste();
    plan.forEach(function (p) {
      if (p.deja) return;
      var t = p.t;
      var m = Number(t.versement || 0);
      if (m <= 0) return;
      var q = Number(t.quantite || 0), pru = Number(t.pru || 0), cours = Number(t.cours || 0);
      if (!t.achats) t.achats = [];
      var fonds = t.categorie === "fonds-euros";
      var prixAchat = cours > 0 ? cours : pru;
      if (fonds || prixAchat <= 0) {
        // montant versé : le total versé et la valeur augmentent du versement
        t.pru = Math.round((pru + m) * 100) / 100;
        t.cours = Math.round((cours + m) * 100) / 100;
        if (fonds) t.quantite = 1;
        t.achats.push({ date: dateS, quantite: 1, prix: m });
      } else {
        // achat de parts au cours actuel : quantité et prix de revient recalculés
        var qNew = Math.round((q + m / prixAchat) * 10000) / 10000;
        t.quantite = qNew;
        t.pru = qNew > 0 ? Math.round(((q * pru + m) / qNew) * 100) / 100 : pru;
        t.achats.push({ date: dateS, quantite: Math.round((m / prixAchat) * 10000) / 10000, prix: prixAchat });
      }
      t.dateCours = dateS;
    });

    // Virements correspondants dans les Mouvements (anti-doublon par id déterministe)
    var mvtListe = (window.financesMouvements ? window.financesMouvements() : []).slice();
    debits.forEach(function (d) {
      if (!d.source) return;
      var idFixe = "rep-" + d.cible + "-" + dateS;
      for (var i = 0; i < mvtListe.length; i++) {
        var m = mvtListe[i];
        if (m.id === idFixe) return; // déjà enregistré
        // doublon d'un autre format (ex. créé par l'Échéancier) : même jour, même sens, même montant
        if (m.type === "virement" && m.date === dateS && m.compte === d.source && m.compteCible === d.cible && Number(m.montant) === d.total) return;
      }
      var cc = compteParId(d.cible);
      mvtListe.push({
        id: idFixe,
        date: dateS,
        compte: d.source,
        type: "virement",
        categorie: "Épargne",
        libelle: "Répartition mensuelle — " + (cc ? cc.nom : ""),
        montant: d.total,
        compteCible: d.cible,
        pointe: true
      });
    });
    window.financesEnregistrer("finances-mouvements", mvtListe);

    window.financesEnregistrer(CLE, loc);
    viderFormulaire();
    rendreTable();
  }
  var btnR = document.getElementById("btn-repartition");
  if (btnR) btnR.addEventListener("click", appliquerRepartition);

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
      proposerMouvementAchat(t, dateS, montant, true);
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
    proposerMouvementAchat(t, dateS, total, false);
    viderFormulaire();
    rendreTable();
  }

  // Après un achat/versement : propose d'enregistrer la sortie d'argent
  // correspondante depuis un compte (virement vers le compte d'investissement
  // si le titre y est rattaché, sinon dépense).
  function proposerMouvementAchat(t, dateS, montant, fonds) {
    var tous = window.financesComptes ? window.financesComptes() : [];
    var comptes = tous.filter(function (c) { return c.type !== "investissement"; });
    if (!comptes.length) return;
    var choix = "";
    for (var i = 0; i < comptes.length; i++) choix += "\n  " + (i + 1) + " = " + comptes[i].nom + (comptes[i].banque ? " (" + comptes[i].banque + ")" : "");
    var rep = prompt((fonds ? "Versement" : "Achat") + " de " + fEuro(montant) + " enregistré.\n\nDepuis quel compte l'argent sort-il ?" + choix + "\n\nNuméro du compte (laisser vide = ne pas enregistrer de mouvement d'argent) :", "");
    if (rep == null || !rep.trim()) return;
    var idx = Number(rep.trim()) - 1;
    if (isNaN(idx) || idx < 0 || idx >= comptes.length) { alert("Numéro invalide : mouvement d'argent non enregistré."); return; }
    var src = comptes[idx];
    var cible = null;
    tous.forEach(function (c) { if (c.id === t.compte) cible = c; });
    var estVir = !!cible;
    var mvt = {
      id: "achat-" + t.id + "-" + dateS,
      date: dateS,
      compte: src.id,
      type: estVir ? "virement" : "depense",
      categorie: "Investissement",
      libelle: (fonds ? "Versement — " : "Achat — ") + t.nom,
      montant: montant,
      compteCible: estVir ? cible.id : ""
    };
    var ml = (window.financesMouvements ? window.financesMouvements() : []);
    for (var k = 0; k < ml.length; k++) {
      if (ml[k].id === mvt.id) { alert("Le mouvement d'argent a déjà été enregistré pour cette date."); return; }
    }
    var reste = ml.slice();
    reste.push(mvt);
    window.financesEnregistrer("finances-mouvements", reste);
    alert("Mouvement d'argent enregistré : " + fEuro(montant) + (estVir ? " virés depuis « " + src.nom + " » vers « " + cible.nom + " »." : " débités de « " + src.nom + " »."));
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
      var couleurPmv = pmv > 0 ? "#49FFA5" : (pmv < 0 ? "#f87171" : "#8296aa");
      var signePct = pmvPct > 0 ? "+" : "";
      var cat = LIBELLES_CATEGORIE[t.categorie] || t.categorie || "";
      var code = t.isin ? '<strong>' + esc(t.isin) + '</strong><br>' : '';
      var cp = t.compte ? compteParId(t.compte) : null;
      var mensuel = Number(t.versement || 0) > 0 ? '<br><span style="font-size:.68rem;color:#49FFA5">→ ' + fEuro(Number(t.versement)) + ' / mois</span>' : '';
      var rattachement = cp ? '<br><span style="font-size:.68rem;color:#49FFA5">rattaché à ' + esc(cp.nom) + '</span>' : '';
      var nbAchats = (t.achats && t.achats.length) ? '<br><span style="font-size:.68rem;color:#8296aa">' + t.achats.length + ' achat' + (t.achats.length > 1 ? "s" : "") + ' enregistré' + (t.achats.length > 1 ? "s" : "") + '</span>' : '';
      return '<tr>' +
        '<td>' + code + '<span style="color:#97a6b6">' + esc(t.nom) + '</span>' + nbAchats + mensuel + rattachement + '<br><span class="statut statut-attente" style="font-size:.68rem">' + esc(cat) + '</span></td>' +
        '<td style="text-align:right">' + String(q).replace(".", ",") + '</td>' +
        '<td style="text-align:right">' + fEuro(p) + '</td>' +
        '<td style="text-align:right">' + fEuro(v) + '<br><span style="font-size:.68rem;color:#8296aa">' + fDate(t.dateCours || "") + '</span></td>' +
        '<td style="text-align:right"><strong>' + fEuro(valeur) + '</strong></td>' +
        '<td style="text-align:right;color:' + couleurPmv + '"><strong>' + window.financesFormaterMontant(pmv) + '</strong><br><span style="font-size:.68rem">' + signePct + pmvPct.toFixed(2).replace(".", ",") + ' %</span></td>' +
        '<td class="actions"><button type="button" class="btn-secondaire" data-action="achat" data-id="' + esc(t.id) + '" title="Enregistrer un achat : quantités recalculées + sortie d’argent proposée depuis un compte">+ Achat</button> ' +
        '<button type="button" class="btn-secondaire" data-action="modifier" data-id="' + esc(t.id) + '" title="Modifier le titre">✎</button> ' +
        '<button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(t.id) + '" title="Supprimer le titre">🗑</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="7" class="vide">Aucun titre — ajoutez votre premier placement avec son code ISIN.</td></tr>';

    var pmvTotale = totalValeur - totalInvesti;
    var pmvPctTotale = totalInvesti > 0 ? (pmvTotale / totalInvesti) * 100 : 0;
    tfoot.innerHTML = listeTriee.length
      ? '<tr style="font-weight:700;background:#161e27"><td>TOTAL (' + listeTriee.length + ' titre' + (listeTriee.length > 1 ? "s" : "") + ')</td><td></td><td></td><td></td>' +
        '<td style="text-align:right">' + fEuro(totalValeur) + '</td>' +
        '<td style="text-align:right;color:' + (pmvTotale >= 0 ? "#49FFA5" : "#f87171") + '">' + window.financesFormaterMontant(pmvTotale) + '<br><span style="font-size:.68rem">' + (pmvPctTotale > 0 ? "+" : "") + pmvPctTotale.toFixed(2).replace(".", ",") + ' %</span></td>' +
        '<td></td></tr>'
      : "";
    var elValeur = document.getElementById("kpi-valeur");
    var elPmv = document.getElementById("kpi-pmv");
    var elInvesti = document.getElementById("kpi-investi");
    if (elValeur) elValeur.textContent = fEuro(totalValeur);
    if (elInvesti) elInvesti.textContent = fEuro(totalInvesti);
    // zone « répartition mensuelle »
    var totalMensuel = 0, nbMensuels = 0;
    listeTriee.forEach(function (t) { var v = Number(t.versement || 0); if (v > 0) { totalMensuel += v; nbMensuels++; } });
    var zoneR = document.getElementById("zone-repartition");
    if (zoneR) zoneR.hidden = nbMensuels === 0;
    var infoR = document.getElementById("info-repartition");
    if (infoR && nbMensuels > 0) infoR.textContent = fEuro(Math.round(totalMensuel * 100) / 100) + " / mois répartis sur " + nbMensuels + " support" + (nbMensuels > 1 ? "s" : "");
    if (elPmv) {
      elPmv.textContent = window.financesFormaterMontant(pmvTotale) + " (" + (pmvPctTotale > 0 ? "+" : "") + pmvPctTotale.toFixed(2).replace(".", ",") + " %)";
      elPmv.style.color = pmvTotale > 0 ? "#49FFA5" : (pmvTotale < 0 ? "#f87171" : "");
      var box = document.getElementById("kpi-pmv-box");
      if (box) box.className = "kpi " + (pmvTotale > 0 ? "kpi-vert" : (pmvTotale < 0 ? "kpi-attente" : ""));
    }
  }

  // ----- Évolution de la valeur du portefeuille (graphique + relevés) -----
  function historique() {
    return window.financesHistorique ? window.financesHistorique() : [];
  }

  function rendreReleves() {
    var corps = document.getElementById("tbody-releves");
    if (!corps) return;
    var manuels = historique().filter(function (h) { return h && h.source === "manuel"; });
    manuels.sort(function (a, b) { return String(b.date) > String(a.date) ? -1 : 1; });
    if (!manuels.length) {
      corps.innerHTML = '<tr><td colspan="3" class="vide">Aucun relevé saisi à la main pour l\'instant.</td></tr>';
      return;
    }
    corps.innerHTML = manuels.map(function (h) {
      return '<tr><td>' + window.financesFormaterDate(h.date) + '</td>' +
        '<td class="num">' + window.financesFormaterEuro(h.valeur) + '</td>' +
        '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer-releve" data-date="' + h.date + '" title="Supprimer ce relevé">\uD83D\uDDD1</button></td></tr>';
    }).join("");
  }

  var MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

  function rendreGraphique() {
    var zone = document.getElementById("graphique-portefeuille");
    if (!zone) return;
    var ts = titres();
    if (!ts.length) {
      zone.innerHTML = '<p class="aide">Aucun titre pour l\'instant \u2014 le graphique d\u00e9marrera avec vos premiers achats.</p>';
      return;
    }
    // Type de placement d\u2019un titre, d\u00e9duit du compte rattach\u00e9 (ou de la cat\u00e9gorie).
    function typeDe(t) {
      var n = String(nomCompte(t.compte) || "").toLowerCase();
      var cat = String(t.categorie || "").toLowerCase();
      if (cat === "crypto" || n.indexOf("bitcoin") !== -1 || n.indexOf("crypto") !== -1) return "BTC";
      if (/(^|\W)per(\W|$)/.test(n) || n.indexOf("retraite") !== -1) return "PER";
      if (n.indexOf("pea") !== -1) return "PEA";
      if (n.indexOf("assurance") !== -1 || n.indexOf(" vie") !== -1 || n.indexOf("vie ") !== -1) return "Assurance vie";
      return "Autres";
    }
    // Valeur d\u2019un titre \u00e0 une date : quantit\u00e9 d\u00e9tenue \u00e0 cette date
    // (quantit\u00e9 actuelle moins les achats post\u00e9rieurs) \u00d7 cours actuel ;
    // fonds euros : cumul des versements \u00e0 cette date.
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
    var TYPES = [
      { cle: "PER", couleur: "#49FFA5" },
      { cle: "PEA", couleur: "#60a5fa" },
      { cle: "Assurance vie", couleur: "#fbbf24" },
      { cle: "BTC", couleur: "#f7931a" },
      { cle: "Autres", couleur: "#a78bfa" }
    ];
    var auj = new Date();
    var aujISO = auj.getFullYear() + "-" + String(auj.getMonth() + 1).padStart(2, "0") + "-" + String(auj.getDate()).padStart(2, "0");
    // un point par lundi depuis le premier lundi de 2026 (05/01/2026) + aujourd\u2019hui
    var lundis = [];
    for (var d = new Date(2026, 0, 5); d <= auj; d.setDate(d.getDate() + 7)) {
      var iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      lundis.push(iso);
    }
    if (lundis[lundis.length - 1] !== aujISO) lundis.push(aujISO);
    // on retire les lundis o\u00f9 tout est encore \u00e0 z\u00e9ro (avant les premiers achats)
    while (lundis.length > 2) {
      var tot0 = 0;
      ts.forEach(function (t) { tot0 += valeurADate(t, lundis[0]); });
      if (tot0 > 0.005) break;
      lundis.shift();
    }
    // valeurs par type \u00e0 chaque date
    var series = {};
    TYPES.forEach(function (ty) { series[ty.cle] = []; });
    var totaux = [];
    lundis.forEach(function (iso) {
      var vals = {};
      var total = 0;
      ts.forEach(function (t) {
        var v = valeurADate(t, iso);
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
      zone.innerHTML = '<p class="aide">Aucune valeur sur la p\u00e9riode \u2014 le graphique appara\u00eetra d\u00e8s les premiers achats.</p>';
      return;
    }
    vmax = vmax * 1.08;
    // \u00e9chelle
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
    // aires empil\u00e9es (une par type de placement)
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
    // \u00e9tiquettes de mois
    var pas = Math.ceil(lundis.length / 12);
    lundis.forEach(function (iso, i) {
      var nom = MOIS_COURTS[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(2, 4);
      var dernier = i === lundis.length - 1;
      if (i % pas === 0 || dernier) {
        balises.push('<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#94a3b8">' + nom + '</text>');
      }
    });
    // l\u00e9gende : une pastille par type pr\u00e9sent, avec sa valeur actuelle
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
  function titres() { return liste(); }
  function nomCompte(id) { var c = compteParId(id); return c ? String(c.nom || "") : ""; }

  (function installerReleves() {
    var form = document.getElementById("form-releve");
    if (form) {
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (!window.financesAdminOk || !window.financesAdminOk()) return;
        var elDate = document.getElementById("rel-date");
        var elVal = document.getElementById("rel-valeur");
        var dateS = (elDate.value || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateS)) { alert("Merci de choisir une date valide."); return; }
        var val = window.financesParserMontant(elVal.value);
        if (!(val > 0)) { alert("Merci de saisir une valeur totale positive."); return; }
        var liste = historique().filter(function (h) { return h && h.date !== dateS; });
        liste.push({ date: dateS, valeur: Math.round(val * 100) / 100, source: "manuel" });
        liste.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
        window.financesEnregistrer("finances-historique", liste);
        elVal.value = "";
        rendreReleves();
        rendreGraphique();
      });
    }
    var corps = document.getElementById("tbody-releves");
    if (corps) {
      corps.addEventListener("click", function (ev) {
        var btn = ev.target.closest("button[data-action='supprimer-releve']");
        if (!btn) return;
        if (!window.confirm("Supprimer ce relevé ?")) return;
        var dateS = btn.getAttribute("data-date");
        var liste = historique().filter(function (h) { return h && h.date !== dateS; });
        window.financesEnregistrer("finances-historique", liste);
        rendreReleves();
        rendreGraphique();
      });
    }
  })();

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " · "; nom.hidden = false; }
    remplirComptesLies();
    viderFormulaire();
    rendreTable();
    var elDate = document.getElementById("rel-date");
    if (elDate && !elDate.value && window.financesAujourdhui) elDate.value = window.financesAujourdhui();
    rendreReleves();
    rendreGraphique();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
