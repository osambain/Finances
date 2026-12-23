// ===== Page Comptes : saisie des mouvements + opérations par compte =====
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

  // ----- Vue : liste des comptes, puis opérations d'un compte -----
  // Ouverture directe d'un compte depuis le Bilan : comptes.html?compte=ID
  var filtreInitial = "";
  try {
    var params = new URLSearchParams(window.location.search);
    filtreInitial = params.get("compte") || "";
  } catch (e) { filtreInitial = ""; }
  var compteOuvert = null;

  // Effet d'un mouvement sur le solde d'un compte (null si le mouvement ne le concerne pas)
  function effetCompte(m, idCompte) {
    if (m.compte === idCompte) {
      if (m.type === "depense") return -Number(m.montant || 0);
      if (m.type === "virement") return -Number(m.montant || 0); // virement sortant
      return Number(m.montant || 0); // revenu
    }
    if (m.type === "virement" && m.compteCible === idCompte) return Number(m.montant || 0); // virement entrant
    return null;
  }

  function valeurCompte(c) {
    // investissement : valeur des titres rattachés, sinon dernière valorisation manuelle
    if (c.type === "investissement") {
      var total = 0, nb = 0;
      (window.financesTitres ? window.financesTitres() : []).forEach(function (t) {
        if (t.compte === c.id) { total += Number(t.quantite || 0) * Number(t.cours || 0); nb++; }
      });
      if (nb > 0) return Math.round(total * 100) / 100;
      var derniere = null;
      (window.financesValeurs ? window.financesValeurs() : []).forEach(function (v) {
        if (v.compte !== c.id) return;
        if (!derniere || (v.date || "") > (derniere.date || "")) derniere = v;
      });
      return derniere ? Number(derniere.montant || 0) : 0;
    }
    var s = Number(c.soldeInitial || 0);
    liste().forEach(function (m) {
      var e = effetCompte(m, c.id);
      if (e != null) s += e;
    });
    return Math.round(s * 100) / 100;
  }

  function rendreComptes() {
    var corps = document.getElementById("tbody-comptes-mv");
    if (!corps) return;
    corps.innerHTML = comptes().map(function (c) {
      var s = valeurCompte(c);
      var np = 0, nb = 0;
      liste().forEach(function (m) {
        if (m.pointe) return;
        var e = effetCompte(m, c.id);
        if (e != null) { np += e; nb++; }
      });
      return '<tr data-compte="' + esc(c.id) + '" style="cursor:pointer" title="Voir les opérations de ce compte">' +
        '<td>' + esc(c.nom) + '</td>' +
        '<td>' + esc(c.banque || "—") + '</td>' +
        '<td style="text-align:right"><strong>' + fEuro(s) + '</strong></td>' +
        '<td style="text-align:right;color:' + (np < 0 ? "#dc2626" : "#475569") + '">' + (nb ? window.financesFormaterMontant(Math.round(np * 100) / 100) + ' <span style="font-size:.7rem">(' + nb + ')</span>' : "—") + '</td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="4" class="vide">Aucun compte — créez-en sur la page « Comptes &amp; livrets ».</td></tr>';
  }

  function ouvrirCompte(id) {
    if (!compteParId(id)) return;
    compteOuvert = id;
    var sectionC = document.getElementById("section-comptes");
    var sectionO = document.getElementById("section-operations");
    if (sectionC) sectionC.hidden = true;
    if (sectionO) sectionO.hidden = false;
    try { window.history.replaceState({}, "", "comptes.html"); } catch (e) { /* fichier local : ignorer */ }
    window.scrollTo({ top: 0, behavior: "smooth" });
    rendreTable();
  }

  function fermerCompte() {
    compteOuvert = null;
    var sectionC = document.getElementById("section-comptes");
    var sectionO = document.getElementById("section-operations");
    if (sectionC) sectionC.hidden = false;
    if (sectionO) sectionO.hidden = true;
    rendreTable();
  }

  function rendreOperations() {
    var c = compteParId(compteOuvert);
    var titre = document.getElementById("titre-operations");
    if (titre) titre.textContent = c ? c.nom + (c.banque ? " — " + c.banque : "") : "Opérations";
    var rows = liste().filter(function (m) { return effetCompte(m, compteOuvert) != null; })
      .sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1; // ordre chronologique
        return (a.id < b.id ? -1 : 1);
      });
    var cumul = Number((c && c.soldeInitial) || 0);
    var totalPointe = 0, totalNonPointe = 0;
    tbody.innerHTML = rows.map(function (m) {
      var e = effetCompte(m, compteOuvert);
      cumul = Math.round((cumul + e) * 100) / 100;
      if (m.pointe) totalPointe += e; else totalNonPointe += e;
      var badge = m.type === "depense" ? ["Dépense", "badge-depense"] : (m.type === "revenu" ? ["Revenu", "badge-revenu"] : ["Virement", "badge-virement"]);
      var c2 = m.type === "virement" ? compteParId(m.compteCible) : null;
      var direction = "";
      if (m.type === "virement") direction = (m.compte === compteOuvert ? " → " + esc(c2 ? c2.nom : "?") : " ← " + esc(compteParId(m.compte) ? compteParId(m.compte).nom : "?"));
      var stylePointe = m.pointe ? 'opacity:.55;' : '';
      return '<tr data-id="' + esc(m.id) + '" style="cursor:pointer;">' +
        '<td style="text-align:center"><input type="checkbox" class="case-pointe" title="Pointer cette opération"' + (m.pointe ? ' checked' : '') + ' style="width:18px;height:18px;cursor:pointer;"></td>' +
        '<td style="' + stylePointe + '">' + fDate(m.date) + '</td>' +
        '<td><span class="statut ' + badge[1] + '">' + badge[0] + '</span></td>' +
        '<td style="' + stylePointe + '">' + esc(m.libelle || "—") + direction + (m.categorie ? '<br><span style="opacity:.6;font-size:.8rem">' + esc(m.categorie) + '</span>' : "") + '</td>' +
        '<td style="text-align:right;color:' + (e < 0 ? "#dc2626" : "#15803d") + '"><strong>' + window.financesFormaterMontant(e) + '</strong></td>' +
        '<td style="text-align:right;color:' + (cumul < 0 ? "#dc2626" : "#0a7d51") + '"><strong>' + fEuro(cumul) + '</strong></td>' +
        '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(m.id) + '">\ud83d\uddd1</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="7" class="vide">Aucune opération sur ce compte.</td></tr>';
    var tot = document.getElementById("totaux-compte");
    if (tot) {
      var solde = Math.round((totalPointe + totalNonPointe) * 100) / 100;
      tot.innerHTML = 'Pointé : <strong style="color:#0a7d51">' + fEuro(Math.round(totalPointe * 100) / 100) + '</strong>' +
        ' · Non pointé : <strong style="color:' + (totalNonPointe < 0 ? "#dc2626" : "#475569") + '">' + window.financesFormaterMontant(Math.round(totalNonPointe * 100) / 100) + '</strong>' +
        ' · Solde (tout pointé) : <strong>' + fEuro(solde) + '</strong>' +
        ' <span style="opacity:.7">· ' + rows.length + ' opération' + (rows.length > 1 ? "s" : "") + '</span>';
    }
  }

  function rendreTable() {
    remplirComptes();
    if (compteOuvert) { rendreOperations(); return; }
    rendreComptes();
  }

  // clic sur une ligne de compte → vue opérations
  document.addEventListener("click", function (e) {
    var tr = e.target.closest ? e.target.closest("tr[data-compte]") : null;
    if (tr) ouvrirCompte(tr.getAttribute("data-compte"));
  });

  var btnRetour = document.getElementById("btn-retour-comptes");
  if (btnRetour) btnRetour.addEventListener("click", fermerCompte);

  var btnToutPointer = document.getElementById("btn-tout-pointer");
  if (btnToutPointer) btnToutPointer.addEventListener("click", function () {
    if (!compteOuvert) return;
    var loc = liste();
    var modifie = false;
    loc.forEach(function (m) {
      if (m.pointe) return;
      if (effetCompte(m, compteOuvert) == null) return;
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
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " · "; nom.hidden = false; }
    viderFormulaire();
    if (filtreInitial && compteParId(filtreInitial)) {
      var cible = filtreInitial;
      filtreInitial = "";
      ouvrirCompte(cible);
    } else {
      rendreTable();
    }
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
