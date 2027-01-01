// ===== Page Comptes : saisie des mouvements + opérations par compte =====
(function () {
  "use strict";
  var fEuro = window.financesFormaterEuro, fDate = window.financesFormaterDate, esc = window.financesEscapeHtml;
  function fDateCourt(d) {
    var p = String(d || "").split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0].slice(2) : (d || "");
  }
  var CLE = "finances-mouvements";

  // Tri et filtres de la vue opérations (mémorisés tant que la page est ouverte)
  // Par défaut : la plus récente opération en haut.
  var tri = { cle: "date", sens: -1 };
  var filtre = { texte: "", type: "", pointe: "" };
  var triCompte = { cle: "nom", sens: 1 };
  // Sélection manuelle d'opérations (pour calculer une somme, ex. vérifier
  // un paiement différé). Mémorisée tant que le compte est ouvert, vidée au changement.
  var selection = {};
  var LIBELLES_TYPE = { depense: "Dépense", revenu: "Revenu", virement: "Virement" };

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
    // comptes groupés par type puis classés alphabétiquement
    var options = window.financesOptionsComptes ? window.financesOptionsComptes("", true) : "";
    // conserver la sélection en cours : indispensable pour la saisie enchaînée
    // (le champ Compte reste sur le compte ouvert après chaque enregistrement)
    var compteChoisi = selCompte.value || compteOuvert || "";
    selCompte.innerHTML = '<option value="">— Choisir —</option>' + options;
    selCible.innerHTML = '<option value="">— Choisir —</option>' + options;
    if (compteChoisi) selCompte.value = compteChoisi;
    remplirCategories();
  }

  // Liste déroulante Catégorie : liste fixe + catégories déjà utilisées
  // (mouvements et échéances), pour toujours pouvoir rouvrir/modifier une fiche.
  var CATEGORIES_FIXES = ["Alimentation", "Logement", "Transport", "Santé", "Enfant", "Loisirs", "Abonnements", "Impôts", "Salaire", "Remboursement", "Assurance", "Frais Carte", "Gestion compte", "Épargne", "Investissement", "Espèce", "Autre"];
  function remplirCategories() {
    var sel = document.getElementById("mv-categorie");
    if (!sel) return;
    var presentes = {};
    CATEGORIES_FIXES.forEach(function (c) { presentes[c] = true; });
    liste().forEach(function (m) { if (m.categorie) presentes[m.categorie] = true; });
    if (window.financesEcheances) window.financesEcheances().forEach(function (e2) { if (e2.categorie) presentes[e2.categorie] = true; });
    // tout classé alphabétiquement (liste unique partagée avec l'échéancier)
    var toutes = Object.keys(presentes).sort(function (a, b) { return a.localeCompare(b, "fr"); });
    var html = '<option value="">— Aucune —</option>';
    toutes.forEach(function (c) { html += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; });
    sel.innerHTML = html;
  }

  function majChampCible() {
    var type = document.getElementById("mv-type").value;
    document.getElementById("ligne-cible").hidden = type !== "virement";
    document.getElementById("ligne-date-cible").hidden = type !== "virement";
    var ld = document.getElementById("ligne-date-debit");
    if (ld) ld.hidden = type === "revenu";
    if (type === "virement") {
      document.getElementById("libelle-libelle").textContent = "Motif";
    } else {
      document.getElementById("libelle-libelle").textContent = "Libellé";
    }
  }

  function viderFormulaire() {
    form.reset();
    document.getElementById("mv-id").value = "";
    document.getElementById("mv-date").value = window.financesAujourdhui();
    document.getElementById("mv-date-cible").value = "";
    document.getElementById("mv-date-debit").value = "";
    document.getElementById("btn-annuler").hidden = true;
    document.getElementById("ligne-pointe-creation").hidden = false;
    document.getElementById("mv-pointe").checked = false;
    document.getElementById("titre-formulaire").textContent = "Nouveau mouvement";
    majChampCible();
    if (compteOuvert) {
      var selRe = document.getElementById("mv-compte");
      if (selRe) selRe.value = compteOuvert;
    }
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
    document.getElementById("mv-date-cible").value = m.dateDst || "";
    document.getElementById("mv-date-debit").value = m.dateDebit || "";
    remplirCategories(); // garantit que la catégorie de la fiche existe dans la liste
    document.getElementById("mv-categorie").value = m.categorie || "";
    document.getElementById("mv-libelle").value = m.libelle || "";
    document.getElementById("mv-montant").value = String(m.montant || "").replace(".", ",");
    document.getElementById("btn-annuler").hidden = false;
    document.getElementById("ligne-pointe-creation").hidden = true;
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
    var dateCible = type === "virement" ? (document.getElementById("mv-date-cible").value || "") : "";
    var dateDebit = document.getElementById("mv-date-debit").value || "";
    if (type === "virement" && !cible) { alert("Choisissez le compte de destination du virement."); return; }
    if (type === "virement" && cible === compte) { alert("Le compte de départ et d'arrivée doivent être différents."); return; }
    if (type === "virement" && dateCible && dateCible < date) { alert("La date d'arrivée ne peut pas être antérieure à la date du virement."); return; }
    // case « Pointer dès sa création » : seulement pour une nouvelle opération
    var pointerCreation = !idEnCours() && document.getElementById("mv-pointe").checked;
    var mv = {
      id: idEnCours() || window.financesNouvelId(),
      date: date, compte: compte, type: type,
      categorie: categorie, // y compris pour les virements (ex. Épargne)
      libelle: libelle, montant: montant,
      par: (window.financesNomConnecte && window.financesNomConnecte()) || "",
      compteCible: type === "virement" ? cible : "",
      dateDst: (type === "virement" && dateCible && dateCible !== date) ? dateCible : "",
      dateDebit: (dateDebit && dateDebit !== date) ? dateDebit : "" // CB différée : l'argent part ce jour-là
    };
    if (pointerCreation) mv.pointe = true; // les deux côtés pour un virement
    var listeLoc = liste();
    var remplace = false;
    for (var i = 0; i < listeLoc.length; i++) {
      if (listeLoc[i].id === mv.id) {
        // conserver l'état de pointage lors d'une modification
        mv.pointe = listeLoc[i].pointe;
        mv.pointeSrc = listeLoc[i].pointeSrc;
        mv.pointeDst = listeLoc[i].pointeDst;
        listeLoc[i] = mv; remplace = true; break;
      }
    }
    if (!remplace) listeLoc.push(mv);
    window.financesEnregistrer(CLE, listeLoc);
    // Virement vers un compte d'investissement : proposer d'investir le montant
    // sur les titres du portefeuille rattachés (achat au cours du jour), sinon
    // l'argent « disparaît » du patrimoine investi (le virement seul ne suffit pas).
    var cpteCible = compteParId(cible);
    if (type === "virement" && cpteCible && cpteCible.type === "investissement" && window.financesInvestirVirement) {
      var titresCibles = (window.financesTitres ? window.financesTitres() : []).filter(function (t) { return t.compte === cible; });
      if (titresCibles.length) {
        var qApprox = 0;
        titresCibles.forEach(function (t) {
          var pa = Number(t.cours || 0) > 0 ? Number(t.cours) : Number(t.pru || 0);
          if (pa > 0) qApprox += (montant / titresCibles.length) / pa;
        });
        var msgA = "Virement de " + fEuro(montant) + " vers " + cpteCible.nom + ".\n\nEnregistrer aussi l\'achat sur le portefeuille (au cours du jour) ?";
        if (qApprox > 0) msgA += "\nQuantit\u00e9 ajout\u00e9e \u2248 " + String(Math.round(qApprox * 10000) / 10000).replace(".", ",");
        if (confirm(msgA)) {
          var nbAchats = window.financesInvestirVirement(cible, montant, date);
          if (nbAchats > 0 && window.financesToast) window.financesToast("Achat enregistr\u00e9 sur le portefeuille \u2713");
        }
      }
    }
    viderFormulaire();
    rendreTable();
    if (window.financesToast) window.financesToast(remplace ? "Mouvement modifi\u00e9 \u2713" : "Mouvement enregistr\u00e9 \u2713");
    // Saisie encha\u00een\u00e9e : le champ Libell\u00e9 est res\u00e9lectionn\u00e9 pour l\u2019op\u00e9ration suivante
    var secOp = document.getElementById("section-operations");
    if (secOp && !secOp.hidden) {
      var libNext = document.getElementById("mv-libelle");
      if (libNext && libNext.focus) { libNext.focus(); if (libNext.select) libNext.select(); }
    }
  });

  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);
  document.getElementById("mv-type").addEventListener("change", majChampCible);

  function basculerPointe(id) {
    var loc = liste();
    var trouve = false;
    loc.forEach(function (m) {
      if (m.id !== id) return;
      pointerCote(m, compteOuvert, !cotePointee(m, compteOuvert));
      trouve = true;
    });
    if (trouve) {
      window.financesEnregistrer(CLE, loc);
      rendreTable();
    }
  }

  tbody.addEventListener("click", function (e) {
    var tr = e.target.closest ? e.target.closest("tr[data-id]") : null;
    if (!tr) return;
    var id = tr.getAttribute("data-id");
    if (e.target.closest && e.target.closest("input.case-selection")) {
      var caseSel = e.target.closest("input.case-selection");
      if (caseSel.checked) selection[id] = true;
      else delete selection[id];
      tr.classList.toggle("ligne-selectionnee", !!caseSel.checked);
      var caseTout2 = document.getElementById("case-tout-selectionner");
      if (caseTout2) caseTout2.checked = false; // état réévalué au prochain rendu
      majSelection();
      return;
    }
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
      if (window.financesToast) window.financesToast("Mouvement supprim\u00e9 \u2713");
      return;
    }
    if (e.target.closest("button")) return;
    rebondZone(tr);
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

  // Date à afficher pour ce mouvement vu depuis le compte idCompte :
  // côté arrivée d'un virement différé, c'est la date d'arrivée (dateDst).
  function datePour(m, idCompte) {
    if (m.type === "virement" && m.compteCible === idCompte && m.dateDst) return m.dateDst;
    // CB à débit différé : côté départ, l'argent quitte le compte à la date de débit
    if (m.dateDebit && m.compte === idCompte) return m.dateDebit;
    return m.date;
  }

  // Pointage indépendant des deux côtés d'un virement :
  // pointeSrc = côté du compte de départ, pointeDst = côté du compte d'arrivée.
  // Anciens enregistrements (une seule case « pointe ») : les deux côtés ensemble.
  function cotePointee(m, idCompte) {
    if (m.type !== "virement") return !!m.pointe;
    var src = (m.pointeSrc === undefined) ? !!m.pointe : !!m.pointeSrc;
    var dst = (m.pointeDst === undefined) ? !!m.pointe : !!m.pointeDst;
    if (m.compte === idCompte) return src;
    if (m.compteCible === idCompte) return dst;
    return !!m.pointe;
  }
  function pointerCote(m, idCompte, valeur) {
    if (m.type !== "virement") { m.pointe = valeur; return; }
    if (m.pointeSrc === undefined) m.pointeSrc = !!m.pointe;
    if (m.pointeDst === undefined) m.pointeDst = !!m.pointe;
    if (m.compte === idCompte) m.pointeSrc = valeur;
    else if (m.compteCible === idCompte) m.pointeDst = valeur;
    else m.pointe = valeur;
    m.pointe = !!(m.pointeSrc && m.pointeDst); // compat : vrai seulement quand les deux côtés sont pointés
  }

  function nonPointeDe(c) {
    var np = 0, nb = 0;
    liste().forEach(function (m) {
      if (cotePointee(m, c.id)) return;
      var e = effetCompte(m, c.id);
      if (e != null) { np += e; nb++; }
    });
    return { montant: Math.round(np * 100) / 100, nb: nb };
  }

  // Solde à date = solde initial + mouvements pointés uniquement
  function soldeADateDe(c) {
    if (c.type === "investissement") return valeurCompte(c);
    return Math.round((valeurCompte(c) - nonPointeDe(c).montant) * 100) / 100;
  }

  // Somme des mouvements non pointés dont la date est passée ou tombant avant la limite (ISO)
  function nonPointeAvant(c, isoLimite) {
    var s = 0, nb = 0;
    liste().forEach(function (m) {
      if (cotePointee(m, c.id)) return;
      if ((datePour(m, c.id) || "") > isoLimite) return;
      var e = effetCompte(m, c.id);
      if (e != null) { s += e; nb++; }
    });
    return { montant: Math.round(s * 100) / 100, nb: nb };
  }

  function finDeMoisIso() {
    var auj = new Date();
    return auj.getFullYear() + "-" + ("0" + (auj.getMonth() + 1)).slice(-2) + "-" + ("0" + new Date(auj.getFullYear(), auj.getMonth() + 1, 0).getDate()).slice(-2);
  }

  // Solde projeté à la fin du mois en cours : à date + non pointés du mois (passés et à venir)
  function finDeMoisDe(c) {
    if (c.type === "investissement") return valeurCompte(c);
    return Math.round((soldeADateDe(c) + nonPointeAvant(c, finDeMoisIso()).montant) * 100) / 100;
  }

  // Ligne d'un compte dans les listes (cliquable → opérations du compte)
  function ligneCompteMv(c) {
    var s = soldeADateDe(c);
    var np = nonPointeDe(c);
    var fdm = finDeMoisDe(c);
    var prev = Math.round((s + np.montant) * 100) / 100; // solde prévu = à date + tout ce qui reste à pointer
    return '<tr data-compte="' + esc(c.id) + '" style="cursor:pointer" title="Voir les opérations de ce compte">' +
      '<td>' + esc(c.nom) + (c.banque ? '<span class="banque-sous-nom">' + esc(c.banque) + '</span>' : '') + '</td>' +
      '<td class="num"><strong>' + fEuro(s) + '</strong></td>' +
      '<td class="num" style="color:' + (fdm < 0 ? "#f87171" : "#97a6b6") + '" title="Solde à date + opérations non pointées jusqu\'à la fin du mois en cours">' + fEuro(fdm) + '</td>' +
      '<td class="num" style="color:' + (prev < 0 ? "#f87171" : "#97a6b6") + '" title="Solde à date + toutes les opérations à pointer">' + fEuro(prev) + (np.nb ? ' <span style="font-size:.7rem">(' + np.nb + ')</span>' : '') + '</td>' +
      '</tr>';
  }

  function rendreComptes() {
    // Distinction par type de compte ; les investissements ne sont pas listés
    // ici (redondants avec la page « Portefeuille ») mais restent disponibles
    // dans les listes déroulantes du formulaire (dont les virements).
    var groupes = [
      { type: "courant", tbody: "tbody-courants", vide: "Aucun compte courant — créez-en sur la page « Comptes &amp; livrets »." },
      { type: "epargne", tbody: "tbody-epargne", vide: "Aucun livret — créez-en sur la page « Comptes &amp; livrets »." }
    ];

    var trie = comptes().slice().sort(function (a, b) {
      var va, vb;
      if (triCompte.cle === "solde") { va = soldeADateDe(a); vb = soldeADateDe(b); }
      else if (triCompte.cle === "finmois") { va = finDeMoisDe(a); vb = finDeMoisDe(b); }
      else if (triCompte.cle === "nonpointe") { va = soldeADateDe(a) + nonPointeDe(a).montant; vb = soldeADateDe(b) + nonPointeDe(b).montant; }
      else if (triCompte.cle === "banque") { va = String(a.banque || "").toLowerCase(); vb = String(b.banque || "").toLowerCase(); }
      else { va = String(a.nom || "").toLowerCase(); vb = String(b.nom || "").toLowerCase(); }
      if (va < vb) return -triCompte.sens;
      if (va > vb) return triCompte.sens;
      return 0;
    });
    groupes.forEach(function (g) {
      var corps = document.getElementById(g.tbody);
      if (!corps) return;
      var items = trie.filter(function (c) { return (c.type || "courant") === g.type; });
      corps.innerHTML = items.map(ligneCompteMv).join("") || '<tr><td colspan="4" class="vide">' + g.vide + '</td></tr>';
    });
    // Investissements : pas de tableau (redondant avec Portefeuille) mais des
    // boutons pour ouvrir leurs mouvements (virements BTC, etc.)
    var zoneI = document.getElementById("liste-investissements");
    if (zoneI) {
      var invest = trie.filter(function (c) { return (c.type || "courant") === "investissement"; });
      zoneI.innerHTML = invest.length
        ? invest.map(function (c) {
            return '<button type="button" class="btn-secondaire" data-compte-btn="' + esc(c.id) + '" style="margin:0 .5rem .5rem 0">' + esc(c.nom) + (c.banque ? ' <span style="color:#8296aa">· ' + esc(c.banque) + '</span>' : '') + '</button>';
          }).join("")
        : 'Aucun investissement — créez-en sur la page « Comptes &amp; livrets », puis rattachez-y vos titres sur la page « Portefeuille ».';
    }
    majEntetes("data-tri-compte", triCompte, { nom: "Nom", banque: "Banque", solde: "Solde", finmois: "Fin du mois", nonpointe: "Prévisionnel" });
  }

  function ouvrirCompte(id) {
    if (!compteParId(id)) return;
    compteOuvert = id;
    viderSelection();
    var sectionC = document.getElementById("section-comptes");
    var sectionO = document.getElementById("section-operations");
    if (sectionC) sectionC.hidden = true;
    if (sectionO) sectionO.hidden = false;
    try { window.history.replaceState({}, "", "comptes.html"); } catch (e) { /* fichier local : ignorer */ }
    window.scrollTo({ top: 0, behavior: "smooth" });
    rendreTable();
    // Préselectionner le compte dans le formulaire (après rendreTable, qui reconstruit les options)
    viderFormulaire();
  }

  function fermerCompte() {
    compteOuvert = null;
    viderSelection();
    var sectionC = document.getElementById("section-comptes");
    var sectionO = document.getElementById("section-operations");
    if (sectionC) sectionC.hidden = false;
    if (sectionO) sectionO.hidden = true;
    rendreTable();
    var selFc = document.getElementById("mv-compte");
    if (selFc) selFc.value = "";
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

  // Filtre (recherche / type / pointage) puis tri (colonne cliquée)
  // items = [{ m: mouvement, effet: nombre, solde: solde après l'opération }]
  // Un mouvement passe-t-il les filtres actifs (recherche / type / pointage) ?
  function passeFiltres(m) {
    if (filtre.type && m.type !== filtre.type) return false;
    if (filtre.pointe === "pointe" && !cotePointee(m, compteOuvert)) return false;
    if (filtre.pointe === "non" && cotePointee(m, compteOuvert)) return false;
    if (filtre.texte) {
      var texte = ((m.libelle || "") + " " + (m.categorie || "")).toLowerCase();
      if (texte.indexOf(filtre.texte.toLowerCase()) === -1) return false;
    }
    return true;
  }

  function trierFiltrer(items, etatTri, filtres) {
    var res = items.filter(function (it) { return passeFiltres(it.m); });
    var cle = etatTri.cle, sens = etatTri.sens;
    res.sort(function (a, b) {
      var ma = a.m, mb = b.m, va, vb;
      if (cle === "date") {
        // ordre chronologique réel du compte : la date affichée est la date de
        // débit (CB différé) ou d'arrivée (virement différé), comme la colonne Date
        var da = datePour(ma, compteOuvert), db = datePour(mb, compteOuvert);
        if (da !== db) return da < db ? -sens : sens;
        // même date : dernier mouvement saisi en premier en ordre décroissant,
        // pour que la ligne du haut montre le solde final après la dernière op du jour
        return ((a.idx || 0) - (b.idx || 0)) * sens;
      }
      if (cle === "montant") { va = a.effet; vb = b.effet; }
      else if (cle === "solde") { va = a.solde; vb = b.solde; }
      else if (cle === "type") { va = LIBELLES_TYPE[ma.type] || ""; vb = LIBELLES_TYPE[mb.type] || ""; }
      else { va = String(ma.libelle || "").toLowerCase(); vb = String(mb.libelle || "").toLowerCase(); }
      if (va < vb) return -sens;
      if (va > vb) return sens;
      // égalité sur la colonne : toujours le même ordre de secours,
      // du plus récent au plus ancien (dates réelles du compte), dernier d'abord
      var fa = datePour(ma, compteOuvert), fb = datePour(mb, compteOuvert);
      if (fa !== fb) return fa < fb ? 1 : -1;
      return (b.idx || 0) - (a.idx || 0);
    });
    return res;
  }

  function rendreOperations() {
    var c = compteParId(compteOuvert);
    var titre = document.getElementById("titre-operations");
    if (titre) titre.textContent = c ? c.nom + (c.banque ? " — " + c.banque : "") : "Opérations";
    // ordre chronologique complet : effet et solde après chaque opération
    var items = [];
    liste().forEach(function (m) {
      var e = effetCompte(m, compteOuvert);
      if (e == null) return;
      items.push({ m: m, effet: e, solde: 0, idx: items.length });
    });
    items.sort(function (a, b) {
      var da = datePour(a.m, compteOuvert), db = datePour(b.m, compteOuvert);
      if (da !== db) return da < db ? -1 : 1;
      return (a.idx || 0) - (b.idx || 0); // même date : ordre de saisie (cohérent avec l'affichage)
    });
    var cumul = Number((c && c.soldeInitial) || 0);
    items.forEach(function (it) {
      cumul = Math.round((cumul + it.effet) * 100) / 100;
      it.solde = cumul;
    });
    // réindexation : idx suit désormais l'ordre chronologique réel du compte
    // (dates de débit CB différé et d'arrivée des virements comprises),
    // pour un tri et un solde toujours cohérents avec la colonne Date
    items.forEach(function (it, i) { it.idx = i; });
    // rappel du solde du compte : à date (pointées) et prévu (tout compris)
    var infos = document.getElementById("infos-solde-compte");
    if (infos) {
      var aDate = Number((c && c.soldeInitial) || 0);
      items.forEach(function (it) { if (cotePointee(it.m, compteOuvert)) aDate = Math.round((aDate + it.effet) * 100) / 100; });
      infos.innerHTML = "Solde à date (pointées ✓) : <strong>" + fEuro(aDate) + "</strong> · Solde prévu (tout compris) : <strong>" + fEuro(cumul) + "</strong>";
    }
    items = trierFiltrer(items, tri, filtre);
    tbody.innerHTML = items.map(function (it) {
      var m = it.m, e = it.effet, solde = it.solde;
      var badge = m.type === "depense" ? ["Dépense", "badge-depense"] : (m.type === "revenu" ? ["Revenu", "badge-revenu"] : ["Virement", "badge-virement"]);
      var c2 = m.type === "virement" ? compteParId(m.compteCible) : null;
      var direction = "";
      if (m.type === "virement") {
        direction = (m.compte === compteOuvert ? " → " + esc(c2 ? c2.nom : "?") : " ← " + esc(compteParId(m.compte) ? compteParId(m.compte).nom : "?"));
        // virement différé : rappel de l'autre date
        if (m.dateDst && m.compte === compteOuvert) direction += ' <span style="opacity:.65;font-size:.78rem">(arrive le ' + fDateCourt(m.dateDst) + ')</span>';
        else if (m.dateDst && m.compteCible === compteOuvert) direction += ' <span style="opacity:.65;font-size:.78rem">(parti le ' + fDateCourt(m.date) + ')</span>';
      }
      if (m.dateDebit && m.compte === compteOuvert) direction += ' <span style="opacity:.65;font-size:.78rem">(payé le ' + fDateCourt(m.date) + ')</span>';
      var stylePointe = cotePointee(m, compteOuvert) ? 'opacity:.55;' : '';
      // le type n'a plus de colonne : la couleur de la ligne l'indique
      // sous-libellé discret : catégorie et/ou « par Prénom » (qui a créé l'opération)
      var sous = "";
      if (m.categorie) sous += esc(m.categorie);
      if (m.par) sous += (sous ? " · " : "") + "par " + esc(m.par);
      return '<tr data-id="' + esc(m.id) + '" class="ligne-type ligne-' + esc(m.type) + (selection[m.id] ? " ligne-selectionnee" : "") + '" title="' + esc(badge[0]) + (m.par ? ' · par ' + esc(m.par) : '') + '" style="cursor:pointer;">' +
        '<td style="text-align:center"><input type="checkbox" class="case-selection" data-id="' + esc(m.id) + '"' + (selection[m.id] ? ' checked' : '') + ' title="Sélectionner pour le calcul"></td>' +
        '<td style="text-align:center"><input type="checkbox" class="case-pointe" title="Pointer cette opération côté ' + esc((compteParId(compteOuvert) || {}).nom || "") + '"' + (cotePointee(m, compteOuvert) ? ' checked' : '') + '></td>' +
        '<td style="' + stylePointe + '">' + fDateCourt(datePour(m, compteOuvert)) + '</td>' +
        '<td style="' + stylePointe + '">' + esc(m.libelle || "—") + direction + (sous ? '<br><span style="opacity:.6;font-size:.8rem">' + sous + '</span>' : "") + '</td>' +
        '<td class="num" style="color:' + (e < 0 ? "#f87171" : "#49FFA5") + '"><strong>' + window.financesFormaterMontant(e) + '</strong></td>' +
        '<td class="num" style="color:' + (solde < 0 ? "#f87171" : "#49FFA5") + '"><strong>' + fEuro(solde) + '</strong></td>' +
        '<td class="actions"><button type="button" class="btn-danger" data-action="supprimer" data-id="' + esc(m.id) + '">🗑</button></td>' +
        '</tr>';
    }).join("") || '<tr><td colspan="7" class="vide">' + (filtre.texte || filtre.type || filtre.pointe ? "Aucune opération ne correspond aux filtres." : "Aucune opération sur ce compte.") + '</td></tr>';
    var compteur = document.getElementById("compteur-operations");
    if (compteur) compteur.textContent = items.length + (items.length > 1 ? " op\u00e9rations affich\u00e9es" : " op\u00e9ration affich\u00e9e");
    var caseTout = document.getElementById("case-tout-selectionner");
    if (caseTout) caseTout.checked = items.length > 0 && items.every(function (it) { return !!selection[it.m.id]; });
    majSelection();
    majEntetes("data-tri", tri, { libelle: "Libellé", montant: "Montant", solde: "Solde après" });
  }

  // Barre de synthèse : nombre d'opérations sélectionnées et somme (avec le signe)
  function majSelection() {
    var zone = document.getElementById("selection-total");
    if (!zone) return;
    var nb = 0, somme = 0;
    liste().forEach(function (m) {
      if (!selection[m.id]) return;
      var e = compteOuvert ? effetCompte(m, compteOuvert) : null;
      if (e == null) return;
      nb++; somme += e;
    });
    somme = Math.round(somme * 100) / 100;
    if (!nb) { zone.hidden = true; zone.textContent = ""; return; }
    zone.innerHTML = "🧮 <strong>" + nb + (nb > 1 ? " opérations sélectionnées" : " opération sélectionnée") +
      "</strong> · Somme : <strong style=\"color:" + (somme < 0 ? "#f87171" : "#49FFA5") + "\">" + fEuro(somme) + "</strong>";
    zone.hidden = false;
  }
  function viderSelection() { selection = {}; majSelection(); }

  function rendreTable() {
    remplirComptes();
    if (compteOuvert) { rendreOperations(); return; }
    rendreComptes();
  }

  // Rebond visuel d'une zone cliquee (ligne ou bouton) : preuve du toucher
  function rebondZone(el) {
    if (!el || !el.classList) return;
    el.classList.remove("rebond");
    void el.offsetWidth; // force le redemarrage de l'animation
    el.classList.add("rebond");
    setTimeout(function () { el.classList.remove("rebond"); }, 400);
  }

  // clic sur une ligne de compte (ou un bouton d'investissement) → vue opérations
  document.addEventListener("click", function (e) {
    var bI = e.target.closest ? e.target.closest("button[data-compte-btn]") : null;
    if (bI) { rebondZone(bI); ouvrirCompte(bI.getAttribute("data-compte-btn")); return; }
    var tr = e.target.closest ? e.target.closest("tr[data-compte]") : null;
    if (tr) { rebondZone(tr); ouvrirCompte(tr.getAttribute("data-compte")); }
  });

  var btnRetour = document.getElementById("btn-retour-comptes");
  if (btnRetour) btnRetour.addEventListener("click", fermerCompte);

  var btnToutPointer = document.getElementById("btn-tout-pointer");
  if (btnToutPointer) btnToutPointer.addEventListener("click", function () {
    if (!compteOuvert) return;
    var loc = liste();
    var nb = 0;
    loc.forEach(function (m) {
      if (cotePointee(m, compteOuvert)) return;
      if (effetCompte(m, compteOuvert) == null) return;
      pointerCote(m, compteOuvert, true);
      nb++;
    });
    if (nb) {
      window.financesEnregistrer(CLE, loc);
      rendreTable();
      if (window.financesToast) window.financesToast(nb + (nb > 1 ? " op\u00e9rations point\u00e9es \u2713" : " op\u00e9ration point\u00e9e \u2713"));
    }
  });

  // Tri : clic sur les en-têtes de colonnes
  // Case "tout sélectionner" de l'en-tête : appliquee aux opérations affichées (après filtres)
  var caseToutSel = document.getElementById("case-tout-selectionner");
  if (caseToutSel) caseToutSel.addEventListener("change", function () {
    if (!compteOuvert) return;
    var cocher = caseToutSel.checked;
    liste().forEach(function (m) {
      if (effetCompte(m, compteOuvert) == null) return;
      if (!passeFiltres(m)) return;
      if (cocher) selection[m.id] = true;
      else delete selection[m.id];
    });
    rendreTable();
  });

  var tableOps = document.getElementById("table-operations");
  if (tableOps) tableOps.addEventListener("click", function (e) {
    var th = e.target.closest ? e.target.closest("th[data-tri]") : null;
    if (!th) return;
    var cle = th.getAttribute("data-tri");
    if (tri.cle === cle) tri.sens = -tri.sens;
    else { tri.cle = cle; tri.sens = 1; }
    rendreTable();
  });
  // Tri : les en-têtes des 2 tableaux de comptes (courants / livrets)
  var sectionCpt = document.getElementById("section-comptes");
  if (sectionCpt) sectionCpt.addEventListener("click", function (e) {
    var th = e.target.closest ? e.target.closest("th[data-tri-compte]") : null;
    if (!th) return;
    var cle = th.getAttribute("data-tri-compte");
    if (triCompte.cle === cle) triCompte.sens = -triCompte.sens;
    else { triCompte.cle = cle; triCompte.sens = 1; }
    rendreTable();
  });

  // Filtres des opérations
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
  brancherFiltre("filtre-pointe", "pointe");

  // ===== Calculatrice simple =====
  var calcEcran = document.getElementById("calc-ecran");
  var calcAccum = null, calcOp = null, calcFresh = true;
  function calcAffiche(v) {
    var s = String(v);
    if (s === "Erreur") { calcEcran.value = "Erreur"; return; }
    if (s !== "" && !isNaN(Number(s))) {
      var n = Math.round(Number(s) * 1e10) / 1e10;
      s = String(n);
    }
    calcEcran.value = s.replace(".", ",");
  }
  function calcNombre() { return parseFloat(String(calcEcran.value).replace(",", ".")) || 0; }
  function calcApplique(a, op, b) {
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    if (op === "*") return a * b;
    if (op === "/") return b === 0 ? "Erreur" : a / b;
    return b;
  }
  function calculatrice(touche) {
    if (calcEcran.value === "Erreur") { calcAccum = null; calcOp = null; calcFresh = true; calcEcran.value = "0"; }
    if (touche === "C") { calcAccum = null; calcOp = null; calcFresh = true; calcEcran.value = "0"; return; }
    if (touche === "ret") {
      var t = calcEcran.value.slice(0, -1);
      if (t === "" || t === "-") t = "0";
      calcEcran.value = t; return;
    }
    if (touche === "%") { calcAffiche(calcNombre() / 100); calcFresh = false; return; }
    if (touche === "+" || touche === "-" || touche === "*" || touche === "/") {
      if (calcOp !== null && !calcFresh) {
        var r = calcApplique(calcAccum, calcOp, calcNombre());
        if (r === "Erreur") { calcAffiche("Erreur"); calcAccum = null; calcOp = null; calcFresh = true; return; }
        calcAccum = r; calcAffiche(r);
      } else {
        calcAccum = calcNombre();
      }
      calcOp = touche; calcFresh = true; return;
    }
    if (touche === "=") {
      if (calcOp !== null) {
        var r2 = calcApplique(calcAccum, calcOp, calcNombre());
        calcAffiche(r2);
        calcAccum = null; calcOp = null; calcFresh = true;
      }
      return;
    }
    // chiffres et virgule
    if (calcFresh) { calcEcran.value = "0"; calcFresh = false; }
    if (touche === ",") {
      if (calcEcran.value.indexOf(",") < 0) calcEcran.value += ",";
      return;
    }
    if (calcEcran.value === "0") calcEcran.value = touche;
    else if (calcEcran.value.length < 14) calcEcran.value += touche;
  }
  var calcTouches = document.querySelector(".calc-touches");
  if (calcTouches) calcTouches.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("button[data-calc]") : null;
    if (b) calculatrice(b.getAttribute("data-calc"));
  });
  var calcVers = document.getElementById("calc-vers-montant");
  if (calcVers) calcVers.addEventListener("click", function () {
    var champ = document.getElementById("mv-montant");
    if (champ && calcEcran.value !== "Erreur") champ.value = calcEcran.value;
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
