// ===== Page Échéancier : opérations récurrentes =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var CLE = "finances-echeances";
  var CLE_FAITES = "finances-echeance-faites"; // suivi local : {id: "AAAA-MM"}

  var form = document.getElementById("form-echeance");
  var tbody = document.getElementById("tbody-echeances");

  // Tri et filtres de la liste des échéances
  var LIBELLES_TYPE = { depense: "Dépense", revenu: "Revenu", virement: "Virement" };
  var tri = { cle: "prochaine", sens: 1 };
  var filtre = { texte: "", type: "", compte: "" };

  function compteLabel(e) {
    if (e.type === "virement") {
      var cDep = compteParId(e.compte), cArr = compteParId(e.compteCible);
      return (cDep ? cDep.nom : "?") + " → " + (cArr ? cArr.nom : "?");
    }
    var c = compteParId(e.compte);
    return c ? c.nom : "—";
  }

  // En-têtes de colonnes : flèche de tri sur la colonne active
  function majEntetes(attr, etat, libelles) {
    var ths = document.querySelectorAll("th[" + attr + "]");
    Array.prototype.forEach.call(ths, function (th) {
      var cle = th.getAttribute(attr);
      var texte = libelles[cle] || "";
      if (etat.cle === cle) texte += etat.sens === 1 ? " ▲" : " ▼";
      th.textContent = texte;
    });
  }

  // Filtre (recherche / type / compte) puis tri (colonne cliquée)
  // items = [{ e: échéance, prochaine: Date, compte: libellé du compte }]
  function trierFiltrerEcheances(items, etatTri, filtres) {
    var res = items.filter(function (it) {
      var e = it.e;
      if (filtres.type && e.type !== filtres.type) return false;
      if (filtres.compte && e.compte !== filtres.compte && e.compteCible !== filtres.compte) return false;
      if (filtres.texte) {
        var texte = ((e.libelle || "") + " " + (e.categorie || "") + " " + it.compte).toLowerCase();
        if (texte.indexOf(filtres.texte.toLowerCase()) === -1) return false;
      }
      return true;
    });
    var cle = etatTri.cle, sens = etatTri.sens;
    res.sort(function (a, b) {
      var va, vb;
      if (cle === "montant") { va = Number(a.e.montant || 0); vb = Number(b.e.montant || 0); }
      else if (cle === "prochaine") { va = a.prochaine.getTime(); vb = b.prochaine.getTime(); }
      else if (cle === "type") { va = LIBELLES_TYPE[a.e.type] || ""; vb = LIBELLES_TYPE[b.e.type] || ""; }
      else if (cle === "periodicite") { va = LIBELLE_PERIODE[a.e.periodicite] || ""; vb = LIBELLE_PERIODE[b.e.periodicite] || ""; }
      else if (cle === "compte") { va = String(a.compte).toLowerCase(); vb = String(b.compte).toLowerCase(); }
      else { va = String(a.e.libelle || "").toLowerCase(); vb = String(b.e.libelle || "").toLowerCase(); }
      if (va < vb) return -sens;
      if (va > vb) return sens;
      return 0;
    });
    return res;
  }

  function liste() { return window.financesEcheances ? window.financesEcheances() : []; }
  function compteParId(id) {
    var res = null;
    (window.financesComptes ? window.financesComptes() : []).forEach(function (c) { if (c.id === id) res = c; });
    return res;
  }
  function idEnCours() { return document.getElementById("ec-id").value; }

  function lireFaites() {
    try { return JSON.parse(localStorage.getItem(CLE_FAITES) || "{}") || {}; } catch (e) { return {}; }
  }
  function marquerFait(id, cycle) {
    var f = lireFaites();
    f[id] = cycle;
    try { localStorage.setItem(CLE_FAITES, JSON.stringify(f)); } catch (e) { /* stockage plein : ignorer */ }
  }

  // Date ISO de l'occurrence d'un cycle (« AAAAMM » interne, ou « S… » hebdomadaire)
  function dateDuCycle(cycle, jour) {
    var c = String(cycle);
    if (c.charAt(0) === "S") return c.slice(1); // hebdomadaire : date ISO directe
    var k = Number(cycle) || 0;
    var y = Math.floor(k / 100), m = k % 100 - 1;
    var d = Math.min(Number(jour) || 1, joursDansMois(y, m));
    return y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + d).slice(-2);
  }

  // CB à débit différé : la dépense du jour J est débitée le dernier jour
  // ouvré (lun-ven) du mois de J si J <= 20, sinon du mois suivant.
  function dernierJourOuvre(annee, mois) { // mois 0-11
    var d = new Date(annee, mois + 1, 0); // dernier jour du mois
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return d;
  }
  function dateDebitDiffere(dateISO) {
    var annee = Number(dateISO.slice(0, 4)), mois = Number(dateISO.slice(5, 7)) - 1, jour = Number(dateISO.slice(8, 10));
    var cible = dernierJourOuvre(annee, jour > 20 ? mois + 1 : mois);
    return cible.getFullYear() + "-" + ("0" + (cible.getMonth() + 1)).slice(-2) + "-" + ("0" + cible.getDate()).slice(-2);
  }
  window.financesDateDebitDiffere = dateDebitDiffere; // pour les tests

  // Enregistre l'opération (dépense, revenu ou virement) dans la page Mouvements.
  // Identifiant déterministe « ec-<échéance>-<cycle> » : un re-clic ne crée jamais de doublon.
  function creerMouvementEcheance(ec, cycle) {
    var idFixe = "ec-" + ec.id + "-" + cycle;
    var mvtListe = (window.financesMouvements ? window.financesMouvements() : []).slice();
    var prefixe = ec.type === "virement" ? "Virement programmé — " : "Récurrent — ";
    for (var i = 0; i < mvtListe.length; i++) {
      var m = mvtListe[i];
      // déjà enregistrée (identifiant déterministe, ou doublon d'un ancien format)
      if (m.id === idFixe) return null;
      if (m.type === ec.type && m.date === dateDuCycle(cycle, ec.jour) && Number(m.montant) === Number(ec.montant) &&
          String(m.libelle || "") === prefixe + ec.libelle) return null;
    }
    var estVirement = ec.type === "virement" && ec.compte && ec.compteCible;
    var mvt = {
      id: idFixe,
      date: dateDuCycle(cycle, ec.jour),
      compte: ec.compte,
      type: estVirement ? "virement" : ec.type,
      categorie: ec.categorie || "",
      libelle: (estVirement ? "Virement programmé — " : "Récurrent — ") + ec.libelle,
      montant: Number(ec.montant || 0),
      compteCible: estVirement ? ec.compteCible : ""
    };
    if (ec.debitDiffere) mvt.dateDebit = dateDebitDiffere(mvt.date); // l'argent part en fin de mois (CB différée)
    mvtListe.push(mvt);
    window.financesEnregistrer("finances-mouvements", mvtListe);
    return mvt;
  }

  // Répartit le montant d'un virement « Fait » sur les supports du portefeuille
  // rattachés au compte de destination, au prorata de leur versement mensuel.
  function repartirVirement(ec, cycle) {
    if (!window.financesTitres) return 0;
    var cibles = [];
    var totalRep = 0;
    (window.financesTitres() || []).forEach(function (t) {
      var v = Number(t.versement || 0);
      if (t.compte === ec.compteCible && v > 0) { cibles.push({ t: t, v: v }); totalRep += v; }
    });
    if (!cibles.length) {
      // Repli : aucun versement mensuel déclaré → répartition à parts égales
      // sur les supports simplement rattachés au compte de destination
      // (ex. virement hebdo vers le compte Bitcoin : 100 % sur le titre Bitcoin).
      (window.financesTitres() || []).forEach(function (t) {
        if (t.compte === ec.compteCible) { cibles.push({ t: t, v: 1 }); totalRep += 1; }
      });
    }
    if (!cibles.length) return 0;
    var dateS = dateDuCycle(cycle, ec.jour);
    var titres = window.financesTitres().slice();
    cibles.forEach(function (c) {
      var part = totalRep > 0 ? Math.round(Number(ec.montant || 0) * (c.v / totalRep) * 100) / 100 : 0;
      if (part <= 0) return;
      titres.forEach(function (t) {
        if (t.id !== c.t.id) return;
        var q = Number(t.quantite || 0), pru = Number(t.pru || 0), cours = Number(t.cours || 0);
        if (!t.achats) t.achats = [];
        var fonds = t.categorie === "fonds-euros";
        var prixAchat = cours > 0 ? cours : pru;
        if (fonds || prixAchat <= 0) {
          t.pru = Math.round((pru + part) * 100) / 100;
          t.cours = Math.round((cours + part) * 100) / 100;
          if (fonds) t.quantite = 1;
          t.achats.push({ date: dateS, quantite: 1, prix: part });
        } else {
          var qNew = Math.round((q + part / prixAchat) * 10000) / 10000;
          t.quantite = qNew;
          t.pru = qNew > 0 ? Math.round(((q * pru + part) / qNew) * 100) / 100 : pru;
          t.achats.push({ date: dateS, quantite: Math.round((part / prixAchat) * 10000) / 10000, prix: prixAchat });
        }
        t.dateCours = dateS;
      });
    });
    window.financesEnregistrer("finances-titres", titres);
    return cibles.length;
  }

  // Annule la répartition d'un virement validé par erreur : retire l'achat du
  // cycle sur chaque support rattaché et recalcule quantité / PRU.
  function annulerRepartition(ec, dateCycle) {
    if (!window.financesTitres) return;
    var titres = window.financesTitres().slice();
    var touche = false;
    titres.forEach(function (t) {
      if (t.compte !== ec.compteCible || Number(t.versement || 0) <= 0) return;
      var achats = t.achats || [];
      var idx = -1;
      achats.forEach(function (a, i) { if (a.date === dateCycle) idx = i; });
      if (idx < 0) return;
      var a = achats[idx];
      var part = Math.round(Number(a.prix || 0) * Number(a.quantite || 0) * 100) / 100;
      if (t.categorie === "fonds-euros") {
        t.pru = Math.round((Number(t.pru || 0) - part) * 100) / 100;
        t.cours = Math.round((Number(t.cours || 0) - part) * 100) / 100;
        t.quantite = 1;
      } else {
        var qNew = Number(t.quantite || 0);
        var pruNew = Number(t.pru || 0);
        var qOld = Math.round((qNew - Number(a.quantite || 0)) * 10000) / 10000;
        t.quantite = qOld;
        t.pru = qOld > 0 ? Math.round(((qNew * pruNew - part) / qOld) * 100) / 100 : 0;
      }
      achats.splice(idx, 1);
      t.achats = achats;
      touche = true;
    });
    if (touche) window.financesEnregistrer("finances-titres", titres);
  }

  function joursDansMois(y, m) { return new Date(y, m + 1, 0).getDate(); }

  // ===== Hebdomadaire =====
  // e.jourSemaine : 1 = lundi … 7 = dimanche
  function jourSemaineDe(e) { return Math.min(7, Math.max(1, Number(e.jourSemaine) || 1)) - 1; } // 0 = lundi
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  // Jour en repérage Date.getDay() (0 = dimanche) à partir de notre index (0 = lundi)
  function jourGetDay(e) { return (jourSemaineDe(e) + 1) % 7; }
  // Première occurrence du jour-semaine choisi dans le mois de la date donnée
  function premierJourSemaine(e, mois) {
    var d = new Date(mois.getFullYear(), mois.getMonth(), 1);
    d.setDate(d.getDate() + ((jourGetDay(e) - d.getDay() + 7) % 7));
    return d;
  }
  // Prochaine occurrence (>= aujourd'hui, sans dépasser le mois de début)
  function prochaineHebdo(e, auj) {
    var aujJour = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate());
    var d = new Date(aujJour);
    d.setDate(d.getDate() + ((jourGetDay(e) - d.getDay() + 7) % 7));
    var debut = e.debut;
    if (debut) {
      var y0 = Number(debut.slice(0, 4)), m0 = Number(debut.slice(5, 7)) - 1;
      if (!isNaN(y0) && !isNaN(m0)) {
        var prem = premierJourSemaine(e, new Date(y0, m0, 1));
        if (prem.getTime() > d.getTime()) d = prem;
      }
    }
    return d;
  }
  // Cycle hebdomadaire en cours : la semaine commencée (occurrence la plus récente
  // déjà atteinte) — c'est celle que l'on veut cocher « Fait »
  function cleCycleHebdo(e, auj) {
    var aujJour = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate());
    var dNext = prochaineHebdo(e, auj);
    if (dNext.getTime() <= aujJour.getTime()) return "S" + iso(dNext);
    var dPrec = new Date(dNext);
    dPrec.setDate(dPrec.getDate() - 7);
    var debut = e.debut;
    if (debut) {
      var y0 = Number(debut.slice(0, 4)), m0 = Number(debut.slice(5, 7)) - 1;
      if (!isNaN(y0) && !isNaN(m0)) {
        var prem = premierJourSemaine(e, new Date(y0, m0, 1));
        if (dPrec.getTime() < prem.getTime()) return "S" + iso(dNext); // pas encore d'occurrence échue
      }
    }
    return "S" + iso(dPrec);
  }

  // Prochaine occurrence (>= aujourd'hui) d'une échéance
  function prochaineEcheance(e, auj) {
    if (e.periodicite === "hebdomadaire") return prochaineHebdo(e, auj);
    var debut = e.debut || (auj.getFullYear() + "-" + ("0" + (auj.getMonth() + 1)).slice(-2));
    var y0 = Number(debut.slice(0, 4)), m0 = Number(debut.slice(5, 7)) - 1;
    if (isNaN(y0) || isNaN(m0)) { y0 = auj.getFullYear(); m0 = auj.getMonth(); }
    var idx0 = y0 * 12 + m0;
    var idxAuj = auj.getFullYear() * 12 + auj.getMonth();
    var pas = e.periodicite === "trimestriel" ? 3 : (e.periodicite === "annuel" ? 12 : 1);
    var k = Math.max(0, Math.ceil((idxAuj - idx0) / pas));
    var aujJour = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate());
    for (var garde = 0; garde < 1200; garde++) {
      var idx = idx0 + k * pas;
      var y = Math.floor(idx / 12), m = idx - y * 12;
      var j = Math.min(Number(e.jour) || 1, joursDansMois(y, m));
      var d = new Date(y, m, j);
      if (d.getTime() >= aujJour.getTime()) return d;
      k++;
    }
    return aujJour;
  }

  // Occurrence en cours : l'échéance imminente de ce mois-ci si elle existe,
  // sinon la plus récente déjà échue (c'est celle que l'on veut cocher « Fait »)
  function cleCycle(d) { return String(d.getFullYear() * 100 + d.getMonth() + 1); }
  function cycleActuel(e, auj) {
    if (e.periodicite === "hebdomadaire") return cleCycleHebdo(e, auj);
    var dNext = prochaineEcheance(e, auj);
    if (dNext.getMonth() === auj.getMonth() && dNext.getFullYear() === auj.getFullYear()) return cleCycle(dNext);
    var debut = e.debut || (auj.getFullYear() + "-" + ("0" + (auj.getMonth() + 1)).slice(-2));
    var y0 = Number(debut.slice(0, 4)), m0 = Number(debut.slice(5, 7)) - 1;
    if (isNaN(y0) || isNaN(m0)) { y0 = auj.getFullYear(); m0 = auj.getMonth(); }
    var idx0 = y0 * 12 + m0;
    var idxAuj = auj.getFullYear() * 12 + auj.getMonth();
    var pas = e.periodicite === "trimestriel" ? 3 : (e.periodicite === "annuel" ? 12 : 1);
    var k = Math.max(0, Math.floor((idxAuj - idx0) / pas));
    var aujJour = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate());
    for (var garde = 0; garde < 2400; garde++) {
      var idx = idx0 + k * pas;
      var y = Math.floor(idx / 12), m = idx - y * 12;
      var j = Math.min(Number(e.jour) || 1, joursDansMois(y, m));
      var d = new Date(y, m, j);
      if (d.getTime() <= aujJour.getTime()) return cleCycle(d);
      k--;
      if (k < 0) return cleCycle(dNext); // pas encore d'occurrence échue
    }
    return cleCycle(dNext);
  }

  // Occurrence suivant strictement une date donnée (même périodicité)
  function occurrenceApres(e, d) {
    if (e.periodicite === "hebdomadaire") {
      var d2 = new Date(d.getTime());
      d2.setDate(d2.getDate() + 7);
      return d2;
    }
    var pas = e.periodicite === "trimestriel" ? 3 : (e.periodicite === "annuel" ? 12 : 1);
    var m = d.getMonth() + pas;
    var y = d.getFullYear() + Math.floor(m / 12);
    m = m % 12;
    var j = Math.min(Number(e.jour) || 1, joursDansMois(y, m));
    return new Date(y, m, j);
  }

  // Cycle à valider : le cycle courant s'il n'est pas encore fait, sinon le cycle
  // suivant — permet d'anticiper (valider le mois d'avant, ou la semaine d'avant).
  // Retourne null si l'échéance a une date de fin dépassée : plus rien à valider.
  // (le dernier cycle « Fait » fait foi, même validé en avance : l'ancien cycle
  // déjà traité ne réapparaît pas comme à faire)
  function cycleAValider(e, auj, faites) {
    var cycle = cycleActuel(e, auj);
    var f = faites[e.id];
    var dejaFait = !!f && (f === cycle || dateDuCycle(f, e.jour) >= dateDuCycle(cycle, e.jour));
    if (!dejaFait) {
      if (e.dateFin && dateDuCycle(cycle, e.jour) > e.dateFin) return null;
      return cycle;
    }
    var s = dateDuCycle(f, e.jour); // chaîne ISO « AAAA-MM-JJ » du dernier cycle fait
    var dRef = new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
    var dSuiv = occurrenceApres(e, dRef);
    var suivant = e.periodicite === "hebdomadaire" ? "S" + iso(dSuiv) : cleCycle(dSuiv);
    if (e.dateFin && dateDuCycle(suivant, e.jour) > e.dateFin) return null;
    return suivant;
  }

  var LIBELLE_PERIODE = { mensuel: "Mensuelle", hebdomadaire: "Chaque semaine", trimestriel: "Tous les 3 mois", annuel: "Annuelle" };
  var FACTEUR_MOIS = { mensuel: 1, hebdomadaire: 12 / 52, trimestriel: 3, annuel: 12 };
  var LIBELLES_JOURS = { 1: "lundi", 2: "mardi", 3: "mercredi", 4: "jeudi", 5: "vendredi", 6: "samedi", 7: "dimanche" };

  function equivalentMensuel(e) {
    return Number(e.montant || 0) / (FACTEUR_MOIS[e.periodicite] || 1);
  }

  function viderFormulaire() {
    document.getElementById("titre-formulaire").textContent = "Nouvelle opération récurrente";
    form.reset();
    document.getElementById("ec-id").value = "";
    document.getElementById("ec-cible").value = "";
    majChampCible();
    var auj = new Date();
    document.getElementById("ec-debut").value = auj.getFullYear() + "-" + ("0" + (auj.getMonth() + 1)).slice(-2);
    document.getElementById("ec-fin").value = "";
    document.getElementById("btn-annuler").hidden = true;
    majChampPeriode();
  }

  function remplirFormulaire(e) {
    document.getElementById("titre-formulaire").textContent = "Modifier — " + e.libelle;
    document.getElementById("ec-id").value = e.id;
    document.getElementById("ec-libelle").value = e.libelle || "";
    document.getElementById("ec-type").value = e.type || "depense";
    document.getElementById("ec-montant").value = String(e.montant).replace(".", ",");
    document.getElementById("ec-periodicite").value = e.periodicite || "mensuel";
    document.getElementById("ec-jour").value = e.jour || "";
    document.getElementById("ec-debut").value = e.debut || "";
    document.getElementById("ec-fin").value = e.dateFin || "";
    document.getElementById("ec-jour-semaine").value = String(Number(e.jourSemaine) || 1);
    majChampPeriode();
    document.getElementById("ec-categorie").value = e.categorie || "";
    document.getElementById("ec-compte").value = e.compte || "";
    document.getElementById("ec-cible").value = e.compteCible || "";
    document.getElementById("ec-differe").checked = !!e.debitDiffere;
    majChampCible();
    document.getElementById("btn-annuler").hidden = false;
  }

  function remplirComptes() {
    var sel = document.getElementById("ec-compte");
    var selCible = document.getElementById("ec-cible");
    // comptes groupés par type puis classés alphabétiquement
    var options = window.financesOptionsComptes ? window.financesOptionsComptes("", false) : "";
    sel.innerHTML = '<option value="">— Aucun —</option>' + options;
    selCible.innerHTML = '<option value="">— Choisir —</option>' + options;
    var selFiltre = document.getElementById("filtre-compte");
    if (selFiltre) {
      var garde = selFiltre.value;
      selFiltre.innerHTML = '<option value="">Tous les comptes</option>' + options;
      selFiltre.value = garde;
    }
  }

  function majChampCible() {
    var virement = document.getElementById("ec-type").value === "virement";
    document.getElementById("ligne-cible").hidden = !virement;
    var libCompte = document.getElementById("libelle-compte");
    if (libCompte) libCompte.textContent = virement ? "Depuis le compte" : "Compte concerné (facultatif)";
  }

  // Hebdomadaire : jour de la semaine au lieu du jour du mois
  function majChampPeriode() {
    var hebdo = document.getElementById("ec-periodicite").value === "hebdomadaire";
    document.getElementById("ligne-jour-semaine").hidden = !hebdo;
    var jour = document.getElementById("ec-jour"), js = document.getElementById("ec-jour-semaine");
    jour.disabled = hebdo;   // désactivé = exclu de la validation du formulaire
    js.disabled = !hebdo;
  }

  document.getElementById("ec-type").addEventListener("change", majChampCible);
  document.getElementById("ec-periodicite").addEventListener("change", majChampPeriode);

  // ===== Liste déroulante Catégorie : identique à la page Opérations =====
  // Liste fixe + catégories déjà utilisées (échéances et mouvements),
  // le tout classé alphabétiquement.
  var CATEGORIES_FIXES_EC = ["Alimentation", "Logement", "Transport", "Santé", "Enfant", "Loisirs", "Abonnements", "Impôts", "Salaire", "Remboursement", "Assurance", "Frais Carte", "Gestion compte", "Épargne", "Investissement", "Espèce", "Autre"];
  function remplirCategories() {
    var sel = document.getElementById("ec-categorie");
    if (!sel) return;
    var presentes = {};
    CATEGORIES_FIXES_EC.forEach(function (c) { presentes[c] = true; });
    liste().forEach(function (e2) { if (e2 && e2.categorie) presentes[e2.categorie] = true; });
    (window.financesMouvements ? window.financesMouvements() : []).forEach(function (m2) { if (m2 && m2.categorie) presentes[m2.categorie] = true; });
    var toutes = Object.keys(presentes).sort(function (a, b) { return a.localeCompare(b, "fr"); });
    var html = '<option value="">— Aucune —</option>';
    toutes.forEach(function (c) { html += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; });
    sel.innerHTML = html;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var libelle = document.getElementById("ec-libelle").value.trim();
    var type = document.getElementById("ec-type").value;
    var montant = window.financesParserMontant(document.getElementById("ec-montant").value);
    var periodicite = document.getElementById("ec-periodicite").value;
    var jour = Number(document.getElementById("ec-jour").value);
    var jourSemaine = Number(document.getElementById("ec-jour-semaine").value) || 1;
    var debut = document.getElementById("ec-debut").value;
    var fin = document.getElementById("ec-fin").value;
    if (fin && !/^\d{4}-\d{2}-\d{2}$/.test(fin)) { alert("La date de fin est invalide."); return; }
    var categorie = document.getElementById("ec-categorie").value.trim();
    var differe = document.getElementById("ec-differe").checked;
    var compte = document.getElementById("ec-compte").value;
    var cible = document.getElementById("ec-cible").value;
    if (!libelle || montant == null || montant <= 0) { alert("Libellé et montant (positif) sont obligatoires."); return; }
    if (periodicite !== "hebdomadaire" && (!jour || jour < 1 || jour > 31)) { alert("Le jour du mois doit être entre 1 et 31."); return; }
    if (!/^\d{4}-\d{2}$/.test(debut)) { alert("Indiquez le mois de la première échéance."); return; }
    if (type === "virement") {
      if (!compte) { alert("Choisissez le compte de départ du virement."); return; }
      if (!cible) { alert("Choisissez le compte de destination du virement."); return; }
      if (cible === compte) { alert("Le compte de départ et d'arrivée doivent être différents."); return; }
    }
    var ec = {
      id: idEnCours() || window.financesNouvelId(),
      libelle: libelle, type: type, montant: montant,
      periodicite: periodicite,
      jour: periodicite === "hebdomadaire" ? 1 : Math.round(jour),
      jourSemaine: periodicite === "hebdomadaire" ? jourSemaine : "",
      debut: debut,
      dateFin: fin || "",
      categorie: categorie, // y compris pour les virements (ex. Epargne)
      debitDiffere: differe, // CB à paiement différé : débit en fin de mois
      compte: compte,
      compteCible: type === "virement" ? cible : ""
    };
    var listeLoc = liste().slice();
    var remplace = false;
    for (var i = 0; i < listeLoc.length; i++) {
      if (listeLoc[i].id === ec.id) { listeLoc[i] = ec; remplace = true; break; }
    }
    if (!remplace) listeLoc.push(ec);
    window.financesEnregistrer(CLE, listeLoc);
    remplirCategories();
    viderFormulaire();
    rendreTable();
  });

  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);

  tbody.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) {
      // ligne cliquable : charge l'echeance dans le formulaire (modification)
      var trL = e.target.closest ? e.target.closest("tr[data-ec]") : null;
      if (trL) {
        // rebond visuel : la ligne plonge puis remonte, preuve du clic
        if (trL.classList) {
          trL.classList.remove("rebond");
          void trL.offsetWidth; // force le redemarrage de l'animation
          trL.classList.add("rebond");
          setTimeout(function () { trL.classList.remove("rebond"); }, 400);
        }
        var idL = trL.getAttribute("data-ec");
        var ecL = null;
        liste().forEach(function (x) { if (x.id === idL) ecL = x; });
        if (ecL) remplirFormulaire(ecL);
      }
      return;
    }
    var id = btn.getAttribute("data-id");
    var ec = null;
    liste().forEach(function (x) { if (x.id === id) ec = x; });
    if (!ec) return;
    var action = btn.getAttribute("data-action");
    if (action === "fait") {
      var auj = new Date();
      var cycle = cycleAValider(ec, auj, lireFaites());
      if (!cycle) { rendreTable(); return; } // échéance terminée (date de fin dépassée)
      var possible = ec.compte && (ec.type !== "virement" || ec.compteCible);
      if (!possible) {
        marquerFait(ec.id, cycle);
        rendreTable();
        return;
      }
      // supports du portefeuille rattachés au compte de destination (répartition mensuelle)
      var nbCibles = 0;
      if (ec.type === "virement" && window.financesTitres) {
        (window.financesTitres() || []).forEach(function (t) {
          if (t.compte === ec.compteCible && Number(t.versement || 0) > 0) nbCibles++;
        });
      }
      var mot = ec.type === "virement" ? "le virement" : (ec.type === "revenu" ? "le revenu" : "la dépense");
      var msg = "« " + ec.libelle + " » — " + fEuro(ec.montant);
      if (nbCibles > 0) msg += "\n\nLa répartition mensuelle sera versée automatiquement sur " + nbCibles + " support(s) du portefeuille rattaché(s) au compte de destination.";
      msg += "\n\nOK = cocher Fait ET enregistrer " + mot + " dans les Mouvements";
      if (nbCibles > 0) msg += " + répartir le versement";
      msg += "\nAnnuler = cocher Fait uniquement";
      var enregistrer = confirm(msg);
      marquerFait(ec.id, cycle);
      if (enregistrer) {
        var mvtCree = creerMouvementEcheance(ec, cycle);
        if (mvtCree && nbCibles > 0) repartirVirement(ec, cycle);
      }
      rendreTable();
    } else if (action === "annuler-fait") {
      var f0 = lireFaites();
      var cycleFait = f0[ec.id];
      if (!cycleFait) { rendreTable(); return; }
      var dateF = dateDuCycle(cycleFait, ec.jour);
      var idFixe = "ec-" + ec.id + "-" + cycleFait;
      var prefixeF = ec.type === "virement" ? "Virement programmé — " : "Récurrent — ";
      var mvtTrouve = null;
      (window.financesMouvements ? window.financesMouvements() : []).forEach(function (m) {
        if (m.id === idFixe) mvtTrouve = m;
        else if (!mvtTrouve && m.type === ec.type && m.date === dateF && Number(m.montant) === Number(ec.montant) && String(m.libelle || "") === prefixeF + ec.libelle) mvtTrouve = m;
      });
      var nbRep = 0;
      if (ec.type === "virement" && window.financesTitres) {
        (window.financesTitres() || []).forEach(function (t) {
          if (t.compte === ec.compteCible && Number(t.versement || 0) > 0) nbRep++;
        });
      }
      var msgA = "Annuler la validation de « " + ec.libelle + " » du " + fDate(dateF) + " ?\n\nL'échéance redevient « À venir » à cette date.";
      if (mvtTrouve) msgA += "\n\nLe mouvement correspondant (" + fDate(mvtTrouve.date) + ") sera également supprimé.";
      if (nbRep > 0) msgA += "\nLa répartition du versement sur le portefeuille sera annulée.";
      if (!confirm(msgA)) return;
      delete f0[ec.id];
      try { localStorage.setItem(CLE_FAITES, JSON.stringify(f0)); } catch (err) { /* stockage plein : ignorer */ }
      if (mvtTrouve) {
        var resteM = (window.financesMouvements ? window.financesMouvements() : []).filter(function (m) { return m.id !== mvtTrouve.id; });
        window.marquerSupprime(mvtTrouve.id); // pierre tombale : ne ressuscitera pas à la fusion
        window.financesEnregistrer("finances-mouvements", resteM);
      }
      if (nbRep > 0) annulerRepartition(ec, dateF);
      rendreTable();
    } else if (action === "supprimer") {
      if (!confirm("Supprimer « " + ec.libelle + " » de l'échéancier ?")) return;
      window.marquerSupprime(ec.id);
      viderFormulaire();
      rendreTable();
    }
  });

  // Bouton « Tout valider » : coche Fait toutes les échéances d'un coup.
  // Cycle courant pas encore fait → on le coche ; déjà fait → on anticipe le
  // cycle suivant (le mois d'avant). Même choix OK/Annuler que pour une échance seule.
  var btnToutFait = document.getElementById("btn-tout-fait");
  if (btnToutFait) btnToutFait.addEventListener("click", function () {
    var auj = new Date();
    var faites = lireFaites();
    var aValider = [];
    liste().forEach(function (ec) {
      var cycle = cycleAValider(ec, auj, faites);
      if (cycle) aValider.push({ ec: ec, cycle: cycle });
    });
    if (!aValider.length) { alert("Rien à valider : toutes les échéances sont déjà à jour."); return; }
    var total = 0, nbVir = 0;
    aValider.forEach(function (x) {
      total += Number(x.ec.montant || 0);
      if (x.ec.type === "virement") nbVir++;
    });
    var msg = "Valider " + aValider.length + " échéance(s) pour un total de " + fEuro(Math.round(total * 100) / 100) + " ?";
    if (nbVir > 0) msg += "\n\nDont " + nbVir + " virement(s) programmé(s).";
    msg += "\n\nOK = cocher Fait ET enregistrer les opérations dans les Mouvements (+ répartition des virements du portefeuille)";
    msg += "\nAnnuler = cocher Fait uniquement";
    var enregistrer = confirm(msg);
    aValider.forEach(function (x) {
      marquerFait(x.ec.id, x.cycle);
      if (enregistrer) {
        var mvt = creerMouvementEcheance(x.ec, x.cycle);
        if (mvt && x.ec.type === "virement" && window.financesTitres) {
          var nbCibles = 0;
          (window.financesTitres() || []).forEach(function (t) {
            if (t.compte === x.ec.compteCible && Number(t.versement || 0) > 0) nbCibles++;
          });
          if (nbCibles > 0) repartirVirement(x.ec, x.cycle);
        }
      }
    });
    rendreTable();
  });

  function rendreTable() {
    var auj = new Date();
    var faites = lireFaites();
    var items = liste().map(function (e) {
      // Date affichée = celle du prochain cycle à valider : une fois « Fait »
      // enregistré, la ligne se réactive et la date passe au mois suivant.
      var d = prochaineEcheance(e, auj);
      var cycle0 = cycleAValider(e, auj, faites);
      if (cycle0) {
        var iso0 = dateDuCycle(cycle0, e.jour);
        d = new Date(Number(iso0.slice(0, 4)), Number(iso0.slice(5, 7)) - 1, Number(iso0.slice(8, 10)));
      }
      // échéance bornée par une date de fin dépassée : plus rien à valider
      var terminee = !cycle0 && !!e.dateFin;
      if (terminee) d = new Date(Number(e.dateFin.slice(0, 4)), Number(e.dateFin.slice(5, 7)) - 1, Number(e.dateFin.slice(8, 10)));
      return { e: e, prochaine: d, compte: compteLabel(e), terminee: terminee };
    });

    var totalDep = 0, totalRev = 0, totalVir = 0;
    items.forEach(function (x) {
      if (x.terminee) return; // une échéance terminée ne compte plus dans les totaux
      var eq = equivalentMensuel(x.e);
      if (x.e.type === "virement") totalVir += eq;
      else if (x.e.type === "revenu") totalRev += eq;
      else totalDep += eq;
    });

    var vue = trierFiltrerEcheances(items, tri, filtre);
    tbody.innerHTML = vue.map(function (x) {
      var e = x.e, d = x.prochaine;
      var badge = e.type === "virement" ? ["Virement", "badge-virement"] : (e.type === "revenu" ? ["Revenu", "badge-revenu"] : ["Dépense", "badge-depense"]);
      var infosLibelle = e.categorie ? '<br><span style="font-size:.68rem;color:#8296aa">' + esc(e.categorie) + '</span>' : "";
      var joursRestants = Math.round((d - new Date(auj.getFullYear(), auj.getMonth(), auj.getDate())) / 86400000);
      var quand = fDate(d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2)) +
        (joursRestants === 0 ? " <strong>(aujourd'hui)</strong>" : ' <span style="font-size:.68rem;color:#8296aa">dans ' + joursRestants + ' j</span>');
      var mentionFin = e.dateFin ? '<br><span style="font-size:.68rem;color:#8296aa">jusqu\'au ' + fDate(e.dateFin) + '</span>' : "";
      var cycle = cycleAValider(e, auj, faites);
      var periodeSousNom = '<br><span style="font-size:.68rem;color:#8296aa">' + (LIBELLE_PERIODE[e.periodicite] || e.periodicite) + ' · le ' + (e.periodicite === "hebdomadaire" ? (LIBELLES_JOURS[Number(e.jourSemaine)] || "?") : e.jour) + (e.debitDiffere ? ' · CB différé' : '') + '</span>';
      if (x.terminee) {
        return '<tr data-ec="' + esc(e.id) + '" class="ligne-type ligne-' + esc(e.type) + '" title="' + esc(badge[0]) + ' · cliquez pour modifier" style="cursor:pointer;opacity:.55">' +
          '<td><strong>' + esc(e.libelle) + '</strong>' + infosLibelle + periodeSousNom + '</td>' +
          '<td style="font-size:.85rem">' + esc(x.compte) + '</td>' +
          '<td class="num"><strong>' + fEuro(e.montant) + '</strong></td>' +
          '<td>terminée le ' + fDate(e.dateFin) + '</td>' +
          '<td><span class="statut" style="opacity:.7">Terminée</span>' + (faites[e.id] ? ' <button type="button" class="btn-secondaire" data-action="annuler-fait" data-id="' + esc(e.id) + '" title="Annuler la dernière validation : réactive l\'échéance (et retire le mouvement créé)">↺ Annuler</button>' : "") + '</td>' +
          '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(e.id) + '" title="Supprimer">🗑</button></td>' +
          '</tr>';
      }
      var etat = joursRestants <= 0
        ? '<span class="statut statut-attente">À faire</span>'
        : '<span class="statut statut-facture">À venir</span>';
      var btnFait = ' <button type="button" class="btn-secondaire" data-action="fait" data-id="' + esc(e.id) + '" title="Valider cette échéance : crée le mouvement à cette date">✓ Fait</button>';
      var btnAnnuler = faites[e.id] ? ' <button type="button" class="btn-secondaire" data-action="annuler-fait" data-id="' + esc(e.id) + '" title="Annuler la dernière validation : réactive l\'échéance (et retire le mouvement créé)">↺ Annuler</button>' : "";
      return '<tr data-ec="' + esc(e.id) + '" class="ligne-type ligne-' + esc(e.type) + '" title="' + esc(badge[0]) + ' · cliquez pour modifier" style="cursor:pointer">' +
        '<td><strong>' + esc(e.libelle) + '</strong>' + infosLibelle + periodeSousNom + '</td>' +
        '<td style="font-size:.85rem">' + esc(x.compte) + '</td>' +
        '<td class="num"><strong>' + fEuro(e.montant) + '</strong>' +
        (e.periodicite !== "mensuel" ? '<br><span style="font-size:.68rem;color:#8296aa">≈ ' + fEuro(Math.round(equivalentMensuel(e) * 100) / 100) + ' / mois</span>' : "") + '</td>' +
        '<td>' + quand + mentionFin + '</td>' +
        '<td>' + etat + btnFait + btnAnnuler + '</td>' +
        '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(e.id) + '" title="Supprimer">🗑</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="6" class="vide">' + (filtre.texte || filtre.type || filtre.compte ? "Aucune échéance ne correspond aux filtres." : "Aucune opération récurrente — ajoutez votre loyer, vos abonnements, vos impôts…") + '</td></tr>';
    majEntetes("data-tri", tri, { libelle: "Libellé", compte: "Compte", montant: "Montant", prochaine: "Prochaine échéance" });

    var elDep = document.getElementById("kpi-charges");
    var elRev = document.getElementById("kpi-revenus");
    var elVir = document.getElementById("kpi-virements");
    var elNet = document.getElementById("kpi-net");
    if (elDep) elDep.textContent = fEuro(Math.round(totalDep * 100) / 100);
    if (elRev) elRev.textContent = fEuro(Math.round(totalRev * 100) / 100);
    if (elVir) elVir.textContent = fEuro(Math.round(totalVir * 100) / 100);
    if (elNet) {
      var net = Math.round((totalRev - totalDep) * 100) / 100;
      elNet.textContent = window.financesFormaterMontant(net);
      elNet.style.color = net >= 0 ? "#49FFA5" : "#f87171";
    }
  }

  // Tri : clic sur les en-têtes de colonnes
  var tableEc = document.getElementById("table-echeances");
  if (tableEc) tableEc.addEventListener("click", function (e) {
    var th = e.target.closest ? e.target.closest("th[data-tri]") : null;
    if (!th) return;
    var cle = th.getAttribute("data-tri");
    if (tri.cle === cle) tri.sens = -tri.sens;
    else { tri.cle = cle; tri.sens = 1; }
    rendreTable();
  });

  // Filtres des échéances
  function brancherFiltre(id, prop) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.tagName === "INPUT" ? "input" : "change", function () {
      filtre[prop] = el.value;
      rendreTable();
    });
  }
  brancherFiltre("filtre-recherche", "texte");
  brancherFiltre("filtre-type", "type");
  brancherFiltre("filtre-compte", "compte");

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " · "; nom.hidden = false; }
    remplirComptes();
    remplirCategories();
    viderFormulaire();
    rendreTable();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
