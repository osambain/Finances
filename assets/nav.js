// ===== Barre de navigation unifiée =====
// Injectée à l'identique sur toutes les pages ; la page courante est surlignée.
// Les boutons d'action de la page (Publier…) sont remontés dans la barre.
(function () {
  var PAGES = [
    { href: "comptes.html", label: "Opérations" },
    { href: "echeancier.html", label: "Échéancier" },
    { href: "patrimoine.html", label: "Comptes & livrets" },
    { href: "index.html", label: "État" },
    { href: "portefeuille.html", label: "Portefeuille" },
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
      try { navigator.serviceWorker.register("sw.js"); } catch (e) { /* ignore */ }
    }
    try {
      var VERSION_SITE = "2026.12.24-V";
      var pied = document.querySelector("footer") || document.body;
      var span = document.createElement("span");
      span.style.cssText = "opacity:.55;font-size:.72rem;margin-left:8px;";
      span.textContent = "\u00b7 version " + VERSION_SITE;
      pied.appendChild(span);
      surveillerMiseAJour(VERSION_SITE);
    } catch (e) { /* ignore */ }
  }

  // ===== Mise à jour automatique =====
  // iPhone garde l'application en mémoire et réaffiche l'ancienne page sans
  // la recharger. On vérifie donc, à chaque retour sur l'app, la version
  // publiée en ligne ; si elle a changé, on recharge la page immédiatement.
  function surveillerMiseAJour(version) {
    var CLE = "finances-version-site";
    try {
      var connue = localStorage.getItem(CLE);
      if (connue && connue !== version) {
        localStorage.setItem(CLE, version);
        location.reload();
        return;
      }
      localStorage.setItem(CLE, version);
    } catch (e) { /* stockage indisponible : ignorer */ }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible") return;
      try {
        fetch(location.pathname + "?maj=" + Date.now(), { cache: "no-store" }).then(function (r) {
          return r.ok ? r.text() : null;
        }).then(function (t) {
          if (!t) return;
          var m = t.match(/version\s+(\d{4}\.\d{2}\.\d{2}-[A-Z])/);
          if (m && m[1] !== version) {
            try { localStorage.setItem(CLE, m[1]); } catch (e2) { /* ignore */ }
            location.reload();
          }
        }).catch(function () { /* hors ligne : ignorer */ });
      } catch (e3) { /* ignore */ }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auDemarrage);
  else auDemarrage();
})();
