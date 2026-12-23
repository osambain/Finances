// ===== Page Échéancier : opérations récurrentes =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var CLE = "finances-echeances";
  var CLE_FAITES = "finances-echeance-faites"; // suivi local : {id: "AAAA-MM"}

  var form = document.getElementById("form-echeance");
  var tbody = document.getElementById("tbody-echeances");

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

  // Date ISO de l'occurrence d'un cycle (« AAAAMM » interne) avec jour borné au mois
  function dateDuCycle(cycle, jour) {
    var k = Number(cycle) || 0;
    var y = Math.floor(k / 100), m = k % 100 - 1;
    var d = Math.min(Number(jour) || 1, joursDansMois(y, m));
    return y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + d).slice(-2);
  }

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

  function joursDansMois(y, m) { return new Date(y, m + 1, 0).getDate(); }

  // Prochaine occurrence (>= aujourd'hui) d'une échéance
  function prochaineEcheance(e, auj) {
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

  var LIBELLE_PERIODE = { mensuel: "Mensuelle", trimestriel: "Tous les 3 mois", annuel: "Annuelle" };
  var FACTEUR_MOIS = { mensuel: 1, trimestriel: 3, annuel: 12 };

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
    document.getElementById("btn-annuler").hidden = true;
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
    document.getElementById("ec-categorie").value = e.categorie || "";
    document.getElementById("ec-compte").value = e.compte || "";
    document.getElementById("ec-cible").value = e.compteCible || "";
    majChampCible();
    document.getElementById("btn-annuler").hidden = false;
  }

  function remplirComptes() {
    var sel = document.getElementById("ec-compte");
    var selCible = document.getElementById("ec-cible");
    var options = (window.financesComptes ? window.financesComptes() : []).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nom) + '</option>';
    }).join("");
    sel.innerHTML = '<option value="">— Aucun —</option>' + options;
    selCible.innerHTML = '<option value="">— Choisir —</option>' + options;
  }

  function majChampCible() {
    var virement = document.getElementById("ec-type").value === "virement";
    document.getElementById("ligne-cible").hidden = !virement;
    var libCompte = document.getElementById("libelle-compte");
    if (libCompte) libCompte.textContent = virement ? "Depuis le compte" : "Compte concerné (facultatif)";
  }

  document.getElementById("ec-type").addEventListener("change", majChampCible);

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var libelle = document.getElementById("ec-libelle").value.trim();
    var type = document.getElementById("ec-type").value;
    var montant = window.financesParserMontant(document.getElementById("ec-montant").value);
    var periodicite = document.getElementById("ec-periodicite").value;
    var jour = Number(document.getElementById("ec-jour").value);
    var debut = document.getElementById("ec-debut").value;
    var categorie = document.getElementById("ec-categorie").value.trim();
    var compte = document.getElementById("ec-compte").value;
    var cible = document.getElementById("ec-cible").value;
    if (!libelle || montant == null || montant <= 0) { alert("Libellé et montant (positif) sont obligatoires."); return; }
    if (!jour || jour < 1 || jour > 31) { alert("Le jour du mois doit être entre 1 et 31."); return; }
    if (!/^\d{4}-\d{2}$/.test(debut)) { alert("Indiquez le mois de la première échéance."); return; }
    if (type === "virement") {
      if (!compte) { alert("Choisissez le compte de départ du virement."); return; }
      if (!cible) { alert("Choisissez le compte de destination du virement."); return; }
      if (cible === compte) { alert("Le compte de départ et d'arrivée doivent être différents."); return; }
    }
    var ec = {
      id: idEnCours() || window.financesNouvelId(),
      libelle: libelle, type: type, montant: montant,
      periodicite: periodicite, jour: Math.round(jour), debut: debut,
      categorie: type === "virement" ? "" : categorie,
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
    viderFormulaire();
    rendreTable();
  });

  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);

  tbody.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) return;
    var id = btn.getAttribute("data-id");
    var ec = null;
    liste().forEach(function (x) { if (x.id === id) ec = x; });
    if (!ec) return;
    var action = btn.getAttribute("data-action");
    if (action === "modifier") remplirFormulaire(ec);
    else if (action === "fait") {
      var auj = new Date();
      var cycle = cycleActuel(ec, auj);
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
    } else if (action === "supprimer") {
      if (!confirm("Supprimer « " + ec.libelle + " » de l'échéancier ?")) return;
      window.marquerSupprime(ec.id);
      viderFormulaire();
      rendreTable();
    }
  });

  function rendreTable() {
    var auj = new Date();
    var faites = lireFaites();
    var avecDates = liste().map(function (e) {
      var d = prochaineEcheance(e, auj);
      return { e: e, prochaine: d };
    });
    avecDates.sort(function (a, b) { return a.prochaine - b.prochaine; });

    var totalDep = 0, totalRev = 0, totalVir = 0;
    avecDates.forEach(function (x) {
      var eq = equivalentMensuel(x.e);
      if (x.e.type === "virement") totalVir += eq;
      else if (x.e.type === "revenu") totalRev += eq;
      else totalDep += eq;
    });

    tbody.innerHTML = avecDates.map(function (x) {
      var e = x.e, d = x.prochaine;
      var badge = e.type === "virement" ? ["Virement", "badge-virement"] : (e.type === "revenu" ? ["Revenu", "badge-revenu"] : ["Dépense", "badge-depense"]);
      var infosCompte = "";
      if (e.type === "virement") {
        var cDep = compteParId(e.compte), cArr = compteParId(e.compteCible);
        infosCompte = '<br><span style="font-size:.68rem;color:#64748b">' + esc(cDep ? cDep.nom : "?") + ' → ' + esc(cArr ? cArr.nom : "?") + '</span>';
      } else if (e.categorie) {
        infosCompte = '<br><span style="font-size:.68rem;color:#64748b">' + esc(e.categorie) + '</span>';
      }
      var joursRestants = Math.round((d - new Date(auj.getFullYear(), auj.getMonth(), auj.getDate())) / 86400000);
      var quand = fDate(d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2)) +
        (joursRestants === 0 ? " <strong>(aujourd'hui)</strong>" : " <span style=\"font-size:.68rem;color:#64748b\">dans " + joursRestants + " j</span>");
      var cycle = cycleActuel(e, auj);
      var fait = faites[e.id] === cycle;
      var etat = fait
        ? '<span class="statut statut-paye">Fait ✓</span>'
        : (joursRestants <= 0 ? '<span class="statut statut-attente">À faire</span>' : '<span class="statut statut-facture">À venir</span>');
      var btnFait = fait ? "" : ' <button type="button" class="btn-secondaire" data-action="fait" data-id="' + esc(e.id) + '" title="Marquer cette échéance comme payée/reçue">✓ Fait</button>';
      return '<tr>' +
        '<td><strong>' + esc(e.libelle) + '</strong>' + infosCompte + '</td>' +
        '<td><span class="statut ' + badge[1] + '">' + badge[0] + '</span></td>' +
        '<td style="text-align:right"><strong>' + fEuro(e.montant) + '</strong>' +
        (e.periodicite !== "mensuel" ? '<br><span style="font-size:.68rem;color:#64748b">≈ ' + fEuro(Math.round(equivalentMensuel(e) * 100) / 100) + ' / mois</span>' : "") + '</td>' +
        '<td>' + (LIBELLE_PERIODE[e.periodicite] || e.periodicite) + ' <span style="color:#64748b">le ' + e.jour + '</span></td>' +
        '<td>' + quand + '</td>' +
        '<td>' + etat + btnFait + '</td>' +
        '<td class="actions"><button type="button" class="btn-secondaire" data-action="modifier" data-id="' + esc(e.id) + '" title="Modifier">✎</button> ' +
        '<button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(e.id) + '" title="Supprimer">🗑</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="7" class="vide">Aucune opération récurrente — ajoutez votre loyer, vos abonnements, vos impôts…</td></tr>';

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
      elNet.style.color = net >= 0 ? "#0a7d51" : "#dc2626";
    }
  }

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " · "; nom.hidden = false; }
    remplirComptes();
    viderFormulaire();
    rendreTable();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
