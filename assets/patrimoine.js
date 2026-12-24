// ===== Page Comptes & livrets : gestion des comptes et valorisations =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  var CLE_COMPTES = "finances-comptes";
  var CLE_VALEURS = "finances-valeurs";

  var form = document.getElementById("form-compte");

  function comptes() { return window.financesComptes ? window.financesComptes() : []; }
  function mouvements() { return window.financesMouvements ? window.financesMouvements() : []; }
  function valeurs() { return window.financesValeurs ? window.financesValeurs() : []; }
  function titres() { return window.financesTitres ? window.financesTitres() : []; }
  function compteParId(id) {
    var res = null;
    comptes().forEach(function (c) { if (c.id === id) res = c; });
    return res;
  }
  function soldeCompte(compte) {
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
  function valeurInvest(compte) {
    // titres du portefeuille rattachés à ce compte → valeur calculée automatiquement
    var totalTitres = 0, nbTitres = 0;
    titres().forEach(function (t) {
      if (t.compte !== compte.id) return;
      totalTitres += Number(t.quantite || 0) * Number(t.cours || 0);
      nbTitres++;
    });
    if (nbTitres > 0) return { montant: Math.round(totalTitres * 100) / 100, nbTitres: nbTitres };
    var derniere = null;
    valeurs().forEach(function (v) {
      if (v.compte !== compte.id) return;
      if (!derniere || (v.date || "") > (derniere.date || "")) derniere = v;
    });
    return derniere ? { montant: Number(derniere.montant || 0), date: derniere.date } : null;
  }

  function majChampTaux() {
    var type = document.getElementById("cp-type").value;
    document.getElementById("ligne-taux").hidden = type !== "epargne";
    document.getElementById("ligne-solde").hidden = type === "investissement";
  }

  function viderFormulaire() {
    form.reset();
    document.getElementById("cp-id").value = "";
    document.getElementById("btn-annuler").hidden = true;
    document.getElementById("titre-formulaire").textContent = "Nouveau compte";
    majChampTaux();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var id = document.getElementById("cp-id").value;
    var nom = document.getElementById("cp-nom").value.trim();
    var type = document.getElementById("cp-type").value;
    var banque = document.getElementById("cp-banque").value.trim();
    var soldeInitial = window.financesParserMontant(document.getElementById("cp-solde").value) || 0;
    var taux = type === "epargne" ? (window.financesParserMontant(document.getElementById("cp-taux").value) || 0) : 0;
    if (!nom) { alert("Le nom du compte est obligatoire."); return; }
    var compte = { id: id || window.financesNouvelId(), nom: nom, type: type, banque: banque, soldeInitial: soldeInitial, taux: taux };
    var liste = comptes();
    var remplace = false;
    for (var i = 0; i < liste.length; i++) {
      if (liste[i].id === compte.id) { liste[i] = compte; remplace = true; break; }
    }
    if (!remplace) liste.push(compte);
    window.financesEnregistrer(CLE_COMPTES, liste);
    viderFormulaire();
    rendre();
  });

  document.getElementById("cp-type").addEventListener("change", majChampTaux);
  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);

  document.getElementById("tbody-comptes").addEventListener("click", function (e) {
    var bouton = e.target.closest ? e.target.closest("button[data-action]") : null;
    var tr = e.target.closest ? e.target.closest("tr[data-id]") : null;
    if (!tr || !bouton) return;
    var id = tr.getAttribute("data-id");
    if (bouton.getAttribute("data-action") === "supprimer") {
      if (!confirm("Supprimer ce compte ?\n\nSes mouvements passés restent dans l'historique mais ne seront plus comptabilisés.")) return;
      window.marquerSupprime(id);
      window.financesEnregistrer(CLE_COMPTES, comptes().filter(function (c) { return c.id !== id; }));
      rendre();
    }
  });

  function ouvrirCompte(id) {
    var c = compteParId(id);
    if (!c) return;
    document.getElementById("cp-id").value = c.id;
    document.getElementById("cp-nom").value = c.nom || "";
    document.getElementById("cp-type").value = c.type || "courant";
    document.getElementById("cp-banque").value = c.banque || "";
    document.getElementById("cp-solde").value = String(c.soldeInitial || "").replace(".", ",");
    document.getElementById("cp-taux").value = c.taux ? String(c.taux).replace(".", ",") : "";
    document.getElementById("btn-annuler").hidden = false;
    document.getElementById("titre-formulaire").textContent = "Modifier le compte";
    majChampTaux();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ----- Valorisation des investissements -----
  var formVal = document.getElementById("form-valeur");
  formVal.addEventListener("submit", function (e) {
    e.preventDefault();
    var compte = document.getElementById("val-compte").value;
    var date = document.getElementById("val-date").value;
    var montant = window.financesParserMontant(document.getElementById("val-montant").value);
    if (!compte || !date || montant == null || montant <= 0) { alert("Compte, date et montant sont obligatoires."); return; }
    var v = { id: window.financesNouvelId(), compte: compte, date: date, montant: montant };
    var liste = valeurs();
    liste.push(v);
    window.financesEnregistrer(CLE_VALEURS, liste);
    formVal.reset();
    document.getElementById("val-date").value = window.financesAujourdhui();
    rendre();
  });

  document.getElementById("tbody-valeurs").addEventListener("click", function (e) {
    var bouton = e.target.closest ? e.target.closest("button[data-action='supprimer']") : null;
    if (!bouton) return;
    var tr = bouton.closest("tr[data-id]");
    if (!tr) return;
    var id = tr.getAttribute("data-id");
    if (!confirm("Supprimer cette valorisation ?")) return;
    window.marquerSupprime(id);
    window.financesEnregistrer(CLE_VALEURS, valeurs().filter(function (v) { return v.id !== id; }));
    rendre();
  });

  function rendre() {
    // Table des comptes : par type puis alphabétique (tri partagé)
    var liste = window.financesComptesTriees ? window.financesComptesTriees() : comptes().slice().sort(function (a, b) {
      var ordre = { courant: 0, epargne: 1, investissement: 2 };
      return (ordre[a.type] || 0) - (ordre[b.type] || 0) || (a.nom < b.nom ? -1 : 1);
    });
    var tbody = document.getElementById("tbody-comptes");
    if (!liste.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="vide">Aucun compte — ajoutez votre compte courant, vos livrets et vos placements.</td></tr>';
    } else {
      tbody.innerHTML = liste.map(function (c) {
        var badge = c.type === "courant" ? ["Compte courant", "statut-attente"] : (c.type === "epargne" ? ["Livret", "statut-facture"] : ["Investissement", "statut-paye"]);
        var col;
        if (c.type === "investissement") {
          var v = valeurInvest(c);
          col = v ? fEuro(v.montant) + (v.nbTitres
            ? ' <span style="opacity:.6;font-size:.8rem">(' + v.nbTitres + ' titre' + (v.nbTitres > 1 ? "s" : "") + ' du portefeuille)</span>'
            : ' <span style="opacity:.6;font-size:.8rem">(au ' + fDate(v.date) + ')</span>') : "—";
        } else {
          col = fEuro(soldeCompte(c));
        }
        var interets = c.type === "epargne" && c.taux ? fEuro(soldeCompte(c) * Number(c.taux) / 100) : "—";
        return '<tr data-id="' + esc(c.id) + '">' +
          '<td>' + esc(c.nom) + '</td>' +
          '<td>' + esc(c.banque || "—") + '</td>' +
          '<td><span class="statut ' + badge[1] + '">' + badge[0] + '</span></td>' +
          '<td>' + (c.taux ? Number(c.taux) + " %" : "—") + '</td>' +
          '<td style="text-align:right">' + col + '</td>' +
          '<td style="text-align:right">' + interets + '</td>' +
          '<td class="actions"><button type="button" class="btn-secondaire" data-action="modifier" data-id="' + esc(c.id) + '">\u270f\ufe0f</button> ' +
          '<button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(c.id) + '">\ud83d\uddd1</button></td>' +
          '</tr>';
      }).join("");
    }
    // Table des valorisations
    var tbodyV = document.getElementById("tbody-valeurs");
    var vals = valeurs().slice().sort(function (a, b) { return (a.date < b.date ? 1 : -1); });
    tbodyV.innerHTML = vals.map(function (v) {
      var c = compteParId(v.compte);
      return '<tr data-id="' + esc(v.id) + '"><td>' + fDate(v.date) + '</td>' +
        '<td>' + esc(c ? c.nom : "—") + '</td>' +
        '<td style="text-align:right"><strong>' + fEuro(v.montant) + '</strong></td>' +
        '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer">\ud83d\uddd1</button></td></tr>';
    }).join("") || '<tr><td colspan="4" class="vide">Aucune valorisation enregistrée.</td></tr>';
    // Select du formulaire de valorisation
    var sel = document.getElementById("val-compte");
    var courant = sel.value;
    sel.innerHTML = '<option value="">— Choisir —</option>' + comptes().filter(function (c) { return c.type === "investissement"; })
      .sort(function (a, b) { var na = String(a.nom || "").toLowerCase(), nb = String(b.nom || "").toLowerCase(); return na.localeCompare ? na.localeCompare(nb, "fr") : (na < nb ? -1 : 1); })
      .map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nom) + '</option>';
    }).join("");
    if (courant) sel.value = courant;
    if (window.financesAfficherDateMaj) window.financesAfficherDateMaj();
  }

  document.getElementById("tbody-comptes").addEventListener("click", function (e) {
    var boutonMod = e.target.closest ? e.target.closest("button[data-action='modifier']") : null;
    if (!boutonMod) return;
    ouvrirCompte(boutonMod.getAttribute("data-id"));
  });

  window.demarrerApresConnexion = function () {
    var nom = document.getElementById("nom-visiteur");
    if (nom && window.financesNomConnecte && window.financesNomConnecte()) { nom.textContent = window.financesNomConnecte() + " \u00b7 "; nom.hidden = false; }
    viderFormulaire();
    document.getElementById("val-date").value = window.financesAujourdhui();
    rendre();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
