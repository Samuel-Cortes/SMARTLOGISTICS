/* =========================================================
   Smart Logistics — Capa de movimiento (solo presentación)
   - Mapa de rutas: tramos que se encienden y pulsos que viajan.
   - Tarjetas con ciclo de estado ([data-cycle]) cada 3 s;
     vuelven al inicio al pasar el puntero.
   - Reflejo del vidrio que sigue al puntero.
   - Distorsión real del vidrio donde el navegador la soporta.
   - Control de pausa ([data-motion-toggle]); con movimiento
     reducido todo queda quieto en su estado final.
   No toca datos ni lógica de la aplicación.
   ========================================================= */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  // movimiento reducido del sistema o «Detener animaciones» del widget de accesibilidad
  var reduce = {
    get matches() {
      return reduceQuery.matches || root.classList.contains("a11y-motion");
    }
  };
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  var paused = false;
  var timers = [];

  /* ---------- Ciclos de estado ---------- */
  function setStep(card, index) {
    var steps = card._steps;
    var step = steps[index];
    card._index = index;

    card.querySelectorAll("[data-cycle-text]").forEach(function (el) {
      var key = el.getAttribute("data-cycle-text");
      if (step[key] === undefined || el.textContent === step[key]) return;
      el.classList.remove("is-swapping");
      void el.offsetWidth; // reinicia la transición de cambio
      el.classList.add("is-swapping");
      el.textContent = step[key];
    });

    card.querySelectorAll("[data-cycle-tone]").forEach(function (el) {
      el.className = el.className.replace(/\bchip--\w+/g, "").trim();
      if (step.tone) el.classList.add("chip--" + step.tone);
    });

    card.querySelectorAll("[data-cycle-value]").forEach(function (el) {
      el.style.setProperty("--value", step.value);
    });
  }

  function startCycle(card) {
    stopCycle(card);
    card._timer = window.setInterval(function () {
      if (paused) return;
      setStep(card, (card._index + 1) % card._steps.length);
    }, Number(card.getAttribute("data-cycle-ms")) || 3000);
    timers.push(card._timer);
  }

  function stopCycle(card) {
    if (card._timer) window.clearInterval(card._timer);
  }

  function initCycles() {
    document.querySelectorAll("[data-cycle]").forEach(function (card) {
      try {
        card._steps = JSON.parse(card.getAttribute("data-cycle"));
      } catch (e) {
        return;
      }
      if (!card._steps.length) return;

      if (reduce.matches) {
        setStep(card, card._steps.length - 1); // estado final, quieto
        return;
      }
      setStep(card, 0);
      startCycle(card);
      card.addEventListener("pointerenter", function () {
        if (paused) return;
        setStep(card, 0);
        startCycle(card);
      });
    });
  }

  /* ---------- Mapa de rutas ---------- */
  function initMaps() {
    document.querySelectorAll("[data-rmap]").forEach(function (map) {
      var svg = map.querySelector("svg");
      var routes = Array.prototype.slice.call(map.querySelectorAll(".rmap__route"));
      var tickerSel = map.getAttribute("data-rmap-ticker");
      var ticker = tickerSel ? document.querySelector(tickerSel) : null;
      if (!svg) return;

      function light(r) {
        routes.forEach(function (x) { x.classList.remove("is-hot"); });
        if (!r) return;
        r.classList.add("is-hot");
        if (ticker && r.getAttribute("data-name")) {
          ticker.classList.remove("is-swapping");
          void ticker.offsetWidth;
          ticker.classList.add("is-swapping");
          ticker.textContent = r.getAttribute("data-name");
        }
      }

      if (reduce.matches) {
        if (svg.pauseAnimations) {
          svg.pauseAnimations();
          svg.setCurrentTime(2.5);
        }
        light(routes[0]);
        return;
      }

      // un tramo encendido a la vez, como un despacho en curso
      var hot = 1;
      var order = [0, 4, 1, 6, 2, 9, 13, 7, 3, 11];
      light(routes[order[0]]);
      var t = window.setInterval(function () {
        if (paused) return;
        light(routes[order[hot % order.length]]);
        hot += 1;
      }, 2800);
      timers.push(t);

      // pausa cuando el mapa no está en pantalla
      if ("IntersectionObserver" in window && svg.pauseAnimations) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (paused) return;
            if (entry.isIntersecting) svg.unpauseAnimations();
            else svg.pauseAnimations();
          });
        }).observe(map);
      }
    });
  }

  /* ---------- Pausa global ---------- */
  function setPaused(value) {
    paused = value;
    root.classList.toggle("motion-paused", paused);
    document.querySelectorAll("[data-rmap] svg").forEach(function (svg) {
      if (!svg.pauseAnimations) return;
      if (paused) svg.pauseAnimations();
      else svg.unpauseAnimations();
    });
    document.querySelectorAll("[data-motion-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(paused));
      var label = btn.querySelector("[data-motion-label]");
      if (label) label.textContent = paused ? "Reanudar animación" : "Pausar animación";
      var use = btn.querySelector("use");
      if (use) {
        var href = use.getAttribute("href").replace(/#i-(pause|play)$/, paused ? "#i-play" : "#i-pause");
        use.setAttribute("href", href);
      }
    });
  }

  function initToggle() {
    document.querySelectorAll("[data-motion-toggle]").forEach(function (btn) {
      if (reduce.matches) {
        btn.hidden = true;
        return;
      }
      btn.addEventListener("click", function () { setPaused(!paused); });
    });
  }

  /* ---------- Vidrio ---------- */
  function initGlass() {
    var panes = document.querySelectorAll(".glass");

    // distorsión real: solo Chromium entiende url() en backdrop-filter
    var isChromium = !!(navigator.userAgentData && navigator.userAgentData.brands &&
      navigator.userAgentData.brands.some(function (b) { return /Chromium/.test(b.brand); }));
    if (isChromium && !window.matchMedia("(prefers-reduced-transparency: reduce)").matches) {
      document.querySelectorAll("[data-refract]").forEach(function (el) {
        el.classList.add("glass--refract");
      });
    }

    if (!finePointer.matches || reduce.matches) return;
    panes.forEach(function (pane) {
      var frame = 0;
      pane.addEventListener("pointermove", function (e) {
        if (frame) return;
        frame = window.requestAnimationFrame(function () {
          var box = pane.getBoundingClientRect();
          pane.style.setProperty("--mx", ((e.clientX - box.left) / box.width) * 100 + "%");
          pane.style.setProperty("--my", ((e.clientY - box.top) / box.height) * 100 + "%");
          frame = 0;
        });
      });
      pane.addEventListener("pointerleave", function () {
        pane.style.removeProperty("--mx");
        pane.style.removeProperty("--my");
      });
    });
  }

  document.addEventListener("visibilitychange", function () {
    document.querySelectorAll("[data-rmap] svg").forEach(function (svg) {
      if (!svg.pauseAnimations || paused) return;
      if (document.hidden) svg.pauseAnimations();
      else svg.unpauseAnimations();
    });
  });

  // si activan «Detener animaciones» con la página abierta, todo se pausa
  function watchA11y() {
    if (!("MutationObserver" in window)) return;
    var was = root.classList.contains("a11y-motion");
    new MutationObserver(function () {
      var now = root.classList.contains("a11y-motion");
      if (now !== was) setPaused(now);
      was = now;
    }).observe(root, { attributes: true, attributeFilter: ["class"] });
  }

  function init() {
    initCycles();
    initMaps();
    initToggle();
    initGlass();
    watchA11y();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
