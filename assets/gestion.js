// ===== Page MDP : gestion des codes d'accès + publication =====
(function () {
  "use strict";
  var esc = window.financesEscapeHtml;
  var CLE_VISITEURS = "finances-visiteurs";

  var form = document.getElementById("form-bo");

  function visiteurs() { return window.financesVisiteurs ? window.financesVisiteurs() : []; }

  function genererCode() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var code = "";
    for (var i = 0; i < 8; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
    return code;
  }

  function viderFormulaire() {
    form.reset();
    document.getElementById("bo-id").value = "";
    document.getElementById("bo-code").readOnly = false;
    document.getElementById("btn-annuler").hidden = true;
    document.getElementById("titre-formulaire").textContent = "Nouvel accès";
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var id = document.getElementById("bo-id").value;
    var nom = document.getElementById("bo-nom").value.trim();
    var code = document.getElementById("bo-code").value.trim();
    if (!nom) { alert("Le nom est obligatoire."); return; }
    if (!code) { alert("Générez ou saisissez un code."); return; }
    var visiteur = { nom: nom, codeHash: window.hacherCode(code) };
    var liste = visiteurs();
    var remplace = false;
    for (var i = 0; i < liste.length; i++) {
      if (window.financesSlug(liste[i].nom) === window.financesSlug(nom)) { liste[i] = visiteur; remplace = true; break; }
    }
    if (!remplace) liste.push(visiteur);
    if (id && id !== nom) window.retirerSupprime("v:" + id);
    window.retirerSupprime("v:" + nom);
    window.financesEnregistrer(CLE_VISITEURS, liste);
    alert("Code enregistré pour « " + nom + " ».\n\nCommuniquez ce code à la personne concernée : il ne pourra plus être affiché ensuite.\n\nCode : " + code);
    viderFormulaire();
    rendreTable();
  });

  document.getElementById("btn-generer").addEventListener("click", function () {
    document.getElementById("bo-code").value = genererCode();
  });
  document.getElementById("btn-annuler").addEventListener("click", viderFormulaire);

  function rendreTable() {
    var tbody = document.getElementById("tbody-visiteurs");
    var liste = visiteurs();
    if (!liste.length) {
      tbody.innerHTML = '<tr><td colspan="2" class="vide">Aucun autre accès créé — le site n\u2019est accessible qu\u2019avec votre code responsable.</td></tr>';
      return;
    }
    tbody.innerHTML = liste.map(function (v) {
      return '<tr><td>' + esc(v.nom) + '</td>' +
        '<td class="actions"><button type="button" class="btn-secondaire" data-action="changer" data-nom="' + esc(v.nom) + '">Nouveau code</button> ' +
        '<button type="button" class="btn-danger" data-action="supprimer" data-nom="' + esc(v.nom) + '">\ud83d\uddd1</button></td></tr>';
    }).join("");
  }

  document.getElementById("tbody-visiteurs").addEventListener("click", function (e) {
    var bouton = e.target.closest ? e.target.closest("button[data-action]") : null;
    if (!bouton) return;
    var nom = bouton.getAttribute("data-nom");
    if (bouton.getAttribute("data-action") === "supprimer") {
      if (!confirm("Supprimer l'accès de « " + nom + " » ?\n\nCette personne ne pourra plus se connecter.")) return;
      window.marquerSupprime("v:" + nom);
      window.financesEnregistrer(CLE_VISITEURS, visiteurs().filter(function (v) { return v.nom !== nom; }));
      rendreTable();
    } else if (bouton.getAttribute("data-action") === "changer") {
      var code = genererCode();
      var liste = visiteurs();
      for (var i = 0; i < liste.length; i++) {
        if (liste[i].nom === nom) liste[i] = { nom: nom, codeHash: window.hacherCode(code) };
      }
      window.financesEnregistrer(CLE_VISITEURS, liste);
      alert("Nouveau code généré pour « " + nom + " ».\n\nCommuniquez-le à la personne : l'ancien code ne fonctionne plus.\n\nCode : " + code);
      rendreTable();
    }
  });

  // Sauvegarde locale du data.js
  document.getElementById("btn-sauvegarde").addEventListener("click", function () {
    var blob = new Blob([window.financesConstruireContenuData()], { type: "text/javascript;charset=utf-8" });
    var lien = document.createElement("a");
    lien.href = URL.createObjectURL(blob);
    lien.download = "data.js";
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    URL.revokeObjectURL(lien.href);
    alert("Copie de secours data.js téléchargée.\n\nPour restaurer manuellement : remplacez assets/data.js sur GitHub par ce fichier.");
  });

  window.demarrerApresConnexion = function () {
    rendreTable();
  };
  if (window.financesAdminOk && window.financesAdminOk()) window.demarrerApresConnexion();
})();
