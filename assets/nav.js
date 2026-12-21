// ===== Barre de navigation unifiée =====
// Injectée à l'identique sur toutes les pages ; la page courante est surlignée.
// Les boutons d'action de la page (Publier…) sont remontés dans la barre.
(function () {
  var PAGES = [
    { href: "index.html", label: "Bilan" },
    { href: "comptes.html", label: "Mouvements" },
    { href: "patrimoine.html", label: "Comptes & livrets" },
    { href: "portefeuille.html", label: "Portefeuille" },
    { href: "echeancier.html", label: "Échéancier" },
    { href: "gestion.html", label: "MDP" }
  ];
  var BOUTONS_ACTIONS = ["btn-export", "btn-sauvegarde"];

  function pageCourante() {
    var p = String(location.pathname.split("/").pop() || "");
    return p === "" ? "index.html" : p;
  }
  function adminOkNav() {
    try {
      var h = (window.FINANCES && window.FINANCES.codeAdminHash) || "";
      var flag = localStorage.getItem("finances-admin") || "";
      if (h) return flag === h;
      return !!flag;
    } catch (e) { return false; }
  }

  function construire() {
    var courante = pageCourante();
    var nav = document.createElement("nav");
    nav.className = "nav-unifie";
    var html = '<button type="button" class="nav-burger" aria-label="Ouvrir le menu" aria-expanded="false">\u2630</button>';
    html += '<div class="nav-liens">';
    PAGES.forEach(function (p) {
      if (p.href === "gestion.html" && !adminOkNav()) return; // réservé au responsable
      html += '<a href="' + p.href + '"' + (p.href === courante ? ' class="actif" aria-current="page"' : "") + '>' + p.label + '</a>';
    });
    html += '</div><div class="nav-actions"></div>';
    nav.innerHTML = html;
    return nav;
  }

  window.navInjecter = function () {
    try {
      var main = document.querySelector("main");
      if (!main || main.querySelector(".nav-unifie")) return;
      var nav = construire();
      main.insertBefore(nav, main.firstChild);
      var burger = nav.querySelector(".nav-burger");
      if (burger) {
        burger.addEventListener("click", function () {
          var ouvert = nav.classList.toggle("nav-ouvert");
          burger.textContent = ouvert ? "\u2715" : "\u2630";
          burger.setAttribute("aria-expanded", ouvert ? "true" : "false");
        });
      }
      var actions = nav.querySelector(".nav-actions");
      if (actions) {
        BOUTONS_ACTIONS.forEach(function (id) {
          var el = document.getElementById(id);
          if (el) actions.appendChild(el);
        });
      }
    } catch (e) {
      if (window.console && console.warn) console.warn("Navigation non injectée :", e);
    }
  };

  function auDemarrage() {
    window.navInjecter();
    if ("serviceWorker" in navigator) {
      try { navigator.serviceWorker.register("/sw.js"); } catch (e) { /* ignore */ }
    }
    try {
      var VERSION_SITE = "2026.12.21-A";
      var pied = document.querySelector("footer") || document.body;
      var span = document.createElement("span");
      span.style.cssText = "opacity:.55;font-size:.72rem;margin-left:8px;";
      span.textContent = "\u00b7 version " + VERSION_SITE;
      pied.appendChild(span);
    } catch (e) { /* ignore */ }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auDemarrage);
  else auDemarrage();
})();
