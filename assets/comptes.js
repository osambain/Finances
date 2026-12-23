// ===== Page Mouvements : dépenses, revenus, virements =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var CLE = "finances-mouvements";

  var form = document.getElementById("form-mouvement");
  var tbody = document.getElementById("tbody-mouvements");

  function liste() { return window.financesMouvements ? window.financesMouvements() : []; }
  function comptes() { return window.financesComptes ? window.financesComptes() : []; }
  function compteParId(id) {
    var res = null;
    comptes().forEach(function (c) { if (c.id === id) res = c; });
    return res;
  }
  function idEnCours() { return document.getElementById("mv-id").value; }

  function remplirComptes() {
    var selCompte = document.getElementById("mv-compte");
    var selCible = document.getElementById("mv-cible");
    var options = comptes().map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nom) + (c.banque ? " (" + esc(c.banque) + ")" : "") + '</option>';
    }).join("");
    selCompte.innerHTML = '<option value="">— Choisir —</option>' + options;
    selCible.innerHTML = '<option value="">— Choisir —</option>' + options;
  }

  function majChampCible() {
    var type = document.getElementById("mv-type").value;
    document.getElementById("ligne-cible").hidden = type !== "virement";
    if (type === "virement") {
      document.getElementById("mv-categorie").parentElement.hidden = true;
      document.getElementById("libelle-libelle").textContent = "Motif";
    } else {
      document.getElementById("mv-categorie").parentElement.hidden = false;
      document.getElementById("libelle-libelle").textContent = "Libellé";
    }
  }

  function viderFormulaire() {
    form.reset();
    document.getElementById("mv-id").value = "";
    document.getElementById("mv-date").value = window.financesAujourdhui();
    document.getElementById("btn-annuler").hidden = true;
    document.getElementById("titre-formulaire").textContent = "Nouveau mouvement";
    majChampCible();
  }

  function ouvrirFiche(id) {
    var m = null;
    liste().forEach(function (x) { if (x.id === id) m = x; });
    if (!m) return false;
    document.getElementById("mv-id").value = m.id;
    document.getElementById("mv-type").value = m.type;
    document.getElementById("mv-date").value = m.date || "";
    document.getElementById("mv-compte").value = m.compte || "";
    document.getElementById("mv-cible").value = m.compteCible || "";
    document.getElementById("mv-categorie").value = m.categorie || "";
    document.getElementById("mv-libelle").value = m.libelle || "";
    document.getElementById("mv-montant").value = String(m.montant || "").replace(".", ",");
    document.getElementById("btn-annuler").hidden = false;
    document.getElementById("titre-formulaire").textContent = "Modifier le mouvement";
    majChampCible();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var type = document.getElementById("mv-type").value;
    var date = document.getElementById("mv-date").value;
    var compte = document.getElementById("mv-compte").value;
    var cible = document.getElementById("mv-cible").value;
    var categorie = document.getElementById("mv-categorie").value.trim();
    var libelle = document.getElementById("mv-libelle").value.trim();
    var montant = window.financesParserMontant(document.getElementById("mv-montant").value);
    if (!date || !compte || montant == null || montant <= 0) { alert("Date, compte et montant (positif) sont obligatoires."); return; }
    if (type === "virement" && !cible) { alert("Choisissez le compte de destination du virement."); return; }
    if (type === "virement" && cible === compte) { alert("Le compte de départ et d'arrivée doivent être différents."); return; }
    var mv = {
      id: idEnCours() || window.financesNouvelId(),
      date: date, compte: compte, type: type,
      categorie: type === "virement" ? "" : categorie,
      libelle: libelle, montant: montant,
      compteCible: type === "virement" ? cible : ""
    };
    var listeLoc = liste();
    var remplace = false;
    for (var i = 0; i < listeLoc.length; i++) {
      if (listeLoc[i].id === mv.id) { listeLoc[i] = mv; remplace = true; break; }
    }
    if (!remplace) listeLoc.push(mv);
    window.financesEnregistrer(CLE, listeLoc);
    viderFormulaire();
    rendreTable();
  });

  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);
  document.getElementById("mv-type").addEventListener("change", majChampCible);

  function basculerPointe(id) {
    var loc = liste();
    var trouve = false;
    loc.forEach(function (m) { if (m.id === id) { m.pointe = !m.pointe; trouve = true; } });
    if (trouve) {
      window.financesEnregistrer(CLE, loc);
      rendreTable();
    }
  }

  tbody.addEventListener("click", function (e) {
    var tr = e.target.closest ? e.target.closest("tr[data-id]") : null;
    if (!tr) return;
    var id = tr.getAttribute("data-id");
    if (e.target.closest && e.target.closest("input.case-pointe")) {
      basculerPointe(id);
      return;
    }
    var bouton = e.target.closest ? e.target.closest("button[data-action]") : null;
    if (bouton && bouton.getAttribute("data-action") === "supprimer") {
      if (!confirm("Supprimer ce mouvement ?")) return;
      var reste = liste().filter(function (m) { return m.id !== id; });
      window.marquerSupprime(id); // pierre tombale : ne pourra pas ressusciter
      window.financesEnregistrer(CLE, reste);
      rendreTable();
      return;
    }
    if (e.target.closest("button")) return;
    ouvrirFiche(id);
  });

  // ----- Filtres (compte + pointage) -----
  // filtre initial depuis l'URL (ligne cliquée sur le Bilan) : comptes.html?compte=ID
  var filtreInitial = "";
  try {
    var params = new URLSearchParams(window.location.search);
    filtreInitial = params.get("compte") || "";
  } catch (e) { filtreInitial = ""; }

  function filtre() {
    return {
      compte: document.getElementById("filtre-compte").value,
      pointe: document.getElementById("filtre-pointe").value
    };
  }

  function remplirFiltres() {
    var selC = document.getElementById("filtre-compte");
    var courant = selC.value || filtreInitial;
    filtreInitial = "";
    selC.innerHTML = '<option value="">Tous les comptes</option>' + comptes().map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nom) + '</option>';
    }).join("");
    if (courant) selC.value = courant;
  }

  function rendreTable() {
    remplirComptes();
    remplirFiltres();
    var f = filtre();
    var rows = liste().filter(function (m) {
      if (f.compte && m.compte !== f.compte && m.compteCible !== f.compte) return false;
      if (f.pointe === "oui" && !m.pointe) return false;
      if (f.pointe === "non" && m.pointe) return false;
      return true;
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (a.id < b.id ? 1 : -1);
    });
    var total = 0;
    tbody.innerHTML = rows.map(function (m) {
      var c = compteParId(m.compte);
      var c2 = m.compteCible ? compteParId(m.compteCible) : null;
      var badge = m.type === "depense" ? ["Dépense", "badge-depense"] : (m.type === "revenu" ? ["Revenu", "badge-revenu"] : ["Virement", "badge-virement"]);
      var signe = m.type === "depense" ? -Number(m.montant || 0) : Number(m.montant || 0);
      if (f.compte) {
        // dans le filtre d'un compte : le virement sortant est négatif, entrant positif
        if (m.type === "virement") signe = (m.compte === f.compte ? -1 : 1) * Number(m.montant || 0);
        if (m.compte !== f.compte && m.compteCible !== f.compte) return; // sécurité
      }
      total += signe;
      return '<tr data-id="' + esc(m.id) + '" style="cursor:pointer;">' +
        '<td style="text-align:center"><input type="checkbox" class="case-pointe" title="Pointer cette opération"' + (m.pointe ? ' checked' : '') + ' style="width:18px;height:18px;cursor:pointer;"></td>' +
        '<td style="' + (m.pointe ? 'opacity:.55;' : '') + '">' + fDate(m.date) + '</td>' +
        '<td><span class="statut ' + badge[1] + '">' + badge[0] + '</span></td>' +
        '<td style="' + (m.pointe ? 'opacity:.55;' : '') + '">' + esc(m.libelle || "—") + (m.categorie ? '<br><span style="opacity:.6;font-size:.8rem">' + esc(m.categorie) + '</span>' : "") + '</td>' +
        '<td style="' + (m.pointe ? 'opacity:.55;' : '') + '">' + esc(c ? c.nom : "—") + (m.type === "virement" && c2 ? ' \u2192 ' + esc(c2.nom) : "") + '</td>' +
        '<td style="text-align:right;color:' + (signe < 0 ? "#dc2626" : (m.type === "virement" ? "#64748b" : "#15803d")) + '"><strong>' + window.financesFormaterMontant(signe) + '</strong></td>' +
        '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(m.id) + '">\ud83d\uddd1</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="7" class="vide">Aucun mouvement pour ce filtre.</td></tr>';
    var elTotal = document.getElementById("total-filtre");
    if (elTotal) elTotal.textContent = fEuro(total);
    var elCompteur = document.getElementById("compteur");
    var nonPointes = rows.filter(function (m) { return !m.pointe; }).length;
    if (elCompteur) elCompteur.textContent = rows.length + " mouvement" + (rows.length > 1 ? "s" : "") + " · " + nonPointes + " non pointé" + (nonPointes > 1 ? "s" : "");
  }

  ["filtre-compte", "filtre-pointe"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("change", rendreTable);
  });

  var btnToutPointer = document.getElementById("btn-tout-pointer");
  if (btnToutPointer) btnToutPointer.addEventListener("click", function () {
    var f = filtre();
    var loc = liste();
    var modifie = false;
    loc.forEach(function (m) {
      if (m.pointe) return;
      if (f.compte && m.compte !== f.compte && m.compteCible !== f.compte) return;
      if (f.pointe === "oui" && !m.pointe) return;
      if (f.pointe === "non" && m.pointe) return;
      m.pointe = true;
      modifie = true;
    });
    if (modifie) {
      window.financesEnregistrer(CLE, loc);
      rendreTable();
    }
  });

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " \u00b7 "; nom.hidden = false; }
    viderFormulaire();
    rendreTable();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
