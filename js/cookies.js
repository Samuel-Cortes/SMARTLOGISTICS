// Banner de cookies y almacenamiento local (Ley 1581 de 2012).
// Flota con la API nativa "popover", igual que el widget de accesibilidad, así
// no se necesita "position" en el CSS.
// · Aceptar: se recuerda y el banner no vuelve a aparecer.
// · Rechazar: no aparece al moverse dentro del sitio, pero sí en cada nuevo
//   ingreso (abrir el sitio de nuevo o recargar la página).
// Si cambia lo que se guarda, sube VERSION para volver a preguntar.

(() => {
  const STORAGE_KEY = "smart-logistics:cookies";
  const REJECTED_KEY = "smart-logistics:cookies-rechazadas";
  const VERSION = 2;
  const script = document.currentScript;

  function wasAccepted() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Boolean(saved) && saved.version === VERSION && saved.decision === "aceptada";
    } catch (error) {
      return false;
    }
  }

  function accept() {
    try {
      sessionStorage.removeItem(REJECTED_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: VERSION,
        decision: "aceptada",
        fecha: new Date().toISOString()
      }));
    } catch (error) {
      // Sin almacenamiento disponible: el aviso se cierra solo en esta página.
    }
  }

  function reject() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.setItem(REJECTED_KEY, "1");
    } catch (error) {
      // Sin almacenamiento disponible: el aviso se cierra solo en esta página.
    }
  }

  // Llegar desde otra página del sitio (o con atrás/adelante) no es un nuevo ingreso
  function isNewEntry() {
    const navigation = performance.getEntriesByType("navigation")[0];
    if (!navigation || navigation.type === "reload") return true;
    if (navigation.type === "back_forward") return false;
    try {
      return new URL(document.referrer).origin !== window.location.origin;
    } catch (error) {
      return true;
    }
  }

  function rejectedInThisVisit() {
    try {
      if (isNewEntry()) {
        sessionStorage.removeItem(REJECTED_KEY);
        return false;
      }
      return sessionStorage.getItem(REJECTED_KEY) === "1";
    } catch (error) {
      return false;
    }
  }

  function show() {
    const supportsPopover = "popover" in HTMLElement.prototype;
    const banner = document.createElement("section");
    banner.className = "cookie-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-labelledby", "cookie-banner-title");
    banner.innerHTML = `
      <div class="cookie-banner__main">
        <span class="cookie-banner__icon" aria-hidden="true">🍪</span>
        <div class="cookie-banner__text">
          <h2 id="cookie-banner-title">Cookies y privacidad</h2>
          <p>Smart Logistics no usa cookies de publicidad ni de analítica. Solo guardamos en tu navegador lo necesario para que la plataforma funcione. Si rechazas, podrás seguir usándola y te preguntaremos de nuevo en tu próximo ingreso.</p>
        </div>
        <div class="cookie-banner__actions">
          <button type="button" class="btn btn--outline" data-cookie-reject>Rechazar</button>
          <button type="button" class="btn btn--primary" data-cookie-accept>Aceptar</button>
        </div>
      </div>
      <details class="cookie-banner__details">
        <summary>Ver qué se guarda</summary>
        <ul>
          <li><strong>Sesión:</strong> mantiene tu cuenta iniciada hasta que cierres sesión.</li>
          <li><strong>Accesibilidad:</strong> recuerda las opciones que elijas en el botón ♿.</li>
          <li><strong>Recuperación de contraseña:</strong> guarda tu correo solo mientras la pestaña esté abierta.</li>
          <li><strong>Servicios externos:</strong> Google Fonts, jsDelivr y Supabase reciben tu dirección IP al cargar la tipografía, la librería y tus datos.</li>
        </ul>
      </details>`;

    if (supportsPopover) banner.popover = "manual";
    document.body.append(banner);
    if (supportsPopover) banner.showPopover();

    banner.querySelector("[data-cookie-accept]").addEventListener("click", () => {
      accept();
      banner.remove();
    });
    banner.querySelector("[data-cookie-reject]").addEventListener("click", () => {
      reject();
      banner.remove();
    });
  }

  function start() {
    if (wasAccepted() || rejectedInThisVisit()) return;
    const styles = document.createElement("link");
    styles.rel = "stylesheet";
    styles.href = new URL("../css/cookies.css", script.src).href;
    // El banner aparece cuando sus estilos ya cargaron, para evitar un parpadeo.
    styles.addEventListener("load", show, { once: true });
    styles.addEventListener("error", show, { once: true });
    document.head.append(styles);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
