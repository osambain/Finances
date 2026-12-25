// ===== Publication automatique =====
// Après chaque modification (mouvement, compte, code…), la publication sur
// GitHub est programmée ~20 secondes après la dernière modification.
// Pastille d'état cliquable en bas à droite (réglage mémorisé sur l'appareil).
(function () {
  var CLE_AUTO = "finances-auto-publi";
  var DELAI_MS = 20000;
  var minuterie = null;
  var enCours = false;

  function lire(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } }
  function actif() { return lire(CLE_AUTO) !== "0"; }
  function boutonPublie() { return document.getElementById("btn-export"); }
  function heure() {
    var d = new Date();
    function n(x) { return (x < 10 ? "0" : "") + x; }
    return n(d.getHours()) + ":" + n(d.getMinutes());
  }
  function pastille() { return document.getElementById("auto-publie-pastille"); }

  function majPastille(etat, detail) {
    var el = pastille();
    if (!el) return;
    el.classList.remove("ap-ok", "ap-attente", "ap-cours", "ap-erreur", "ap-jeton", "ap-off");
    var texte;
    if (etat === "off") { texte = "\u2b06 Auto : désactivé"; el.classList.add("ap-off"); }
    else if (etat === "attente") { texte = "\u23f3 Publication automatique bientôt…"; el.classList.add("ap-attente"); }
    else if (etat === "cours") { texte = "\u2b06 Publication en cours…"; el.classList.add("ap-cours"); }
    else if (etat === "ok") { texte = "\u2705 Publié à " + heure(); el.classList.add("ap-ok"); }
    else if (etat === "erreur") { texte = "\u26a0\ufe0f " + String(detail || "échec").slice(0, 60); el.classList.add("ap-erreur"); }
    else if (etat === "jeton") { texte = "\ud83d\udd11 Jeton absent — cliquez sur \u2b06 Publier"; el.classList.add("ap-jeton"); }
    else { texte = "\u2b06 Auto : activé"; }
    el.textContent = texte;
    el.title = "Publication automatique : après chaque modification, la mise à jour est publiée sur GitHub toute seule (~20 s). Cliquez ici pour activer ou désactiver.";
  }

  function creerPastille() {
    if (pastille() || !boutonPublie()) return;
    var el = document.createElement("div");
    el.id = "auto-publie-pastille";
    el.addEventListener("click", function () {
      var nouveau = actif() ? "0" : "1";
      try { localStorage.setItem(CLE_AUTO, nouveau); } catch (e) { /* ignore */ }
      if (nouveau === "0" && minuterie) { clearTimeout(minuterie); minuterie = null; }
      majPastille(nouveau === "0" ? "off" : "");
    });
    document.body.appendChild(el);
    majPastille(actif() ? "" : "off");
  }

  window.autoPublieNotifier = function () {
    if (!actif() || !window.publierPageSilencieux) return;
    if (minuterie) clearTimeout(minuterie);
    majPastille("attente");
    minuterie = setTimeout(publierMaintenant, DELAI_MS);
  };

  function publierMaintenant() {
    minuterie = null;
    if (enCours || !actif()) return;
    if (typeof window.publierPageSilencieux !== "function") return;
    enCours = true;
    majPastille("cours");
    try { window.publierPageSilencieux(); }
    catch (e) { enCours = false; majPastille("erreur", e && e.message); }
  }
  window.autoPublieTermine = function (etat, detail) {
    enCours = false;
    if (etat === "ok") majPastille("ok");
    else if (etat === "erreur") majPastille("erreur", detail);
    else if (etat === "jeton") majPastille("jeton");
    else if (etat === "ignore") majPastille(actif() ? "" : "off");
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", creerPastille);
  else creerPastille();
})();
