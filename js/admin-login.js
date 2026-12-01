// Superadmin · Ingreso en dos pasos: contraseña y código TOTP (MFA).
// La base de datos solo concede permisos de administración a una sesión con
// nivel aal2 cuya cuenta esté en public.superadmin (ver migración 03); esta
// página solo guía el proceso.

(() => {
  const ERROR_GENERICO = "Correo o contraseña incorrectos.";
  const PASOS = ["paso-clave", "paso-enrolar", "paso-codigo"].map((id) => document.getElementById(id));
  const [formClave, formEnrolar, formCodigo] = PASOS;
  const aviso = document.getElementById("admin-aviso");
  let factorId = null;

  // Si la página se carga dentro de un iframe, sale de él (anti-clickjacking)
  if (window.top !== window.self) window.top.location.replace(window.location.href);

  // ---------- Utilidades de la vista ----------
  function mostrarPaso(form) {
    PASOS.forEach((paso) => { paso.hidden = paso !== form; });
    const primerCampo = form.querySelector("input");
    if (primerCampo) primerCampo.focus();
  }

  function estado(form, mensaje) {
    const nodo = form.querySelector(".form__status");
    nodo.textContent = mensaje || "";
    nodo.hidden = !mensaje;
  }

  function ocupado(form, activo) {
    form.querySelectorAll("button, input").forEach((control) => { control.disabled = activo; });
  }

  function mostrarAviso(texto) {
    aviso.textContent = texto;
    aviso.hidden = !texto;
  }

  async function cancelar() {
    await sb.auth.signOut().catch(() => {});
    factorId = null;
    formClave.reset();
    PASOS.forEach((paso) => estado(paso, ""));
    mostrarPaso(formClave);
  }

  // Mostrar / ocultar contraseña
  formClave.querySelector(".input-group__btn").addEventListener("click", (event) => {
    const boton = event.currentTarget;
    const input = formClave.querySelector("#password");
    const mostrar = input.type === "password";
    input.type = mostrar ? "text" : "password";
    boton.setAttribute("aria-pressed", String(mostrar));
    boton.setAttribute("aria-label", mostrar ? "Ocultar contraseña" : "Mostrar contraseña");
    boton.textContent = mostrar ? "🙈" : "👁";
  });

  document.querySelectorAll("[data-cancelar]").forEach((boton) => boton.addEventListener("click", cancelar));

  // Los campos de código solo aceptan dígitos
  document.querySelectorAll(".admin-code").forEach((input) => {
    input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, 6); });
  });

  // ---------- Flujo ----------
  // Con la contraseña ya validada: decide si pedir el código o registrar la app
  async function despuesDeLaClave() {
    const { data: esCuentaAdmin, error } = await sb.rpc("cuenta_superadmin");
    if (error) throw error;
    if (!esCuentaAdmin) {
      await sb.auth.signOut();
      throw new Error(ERROR_GENERICO);
    }

    const { data: nivel, error: errorNivel } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (errorNivel) throw errorNivel;
    if (nivel.currentLevel === "aal2") return entrar();

    const { data: factores, error: errorFactores } = await sb.auth.mfa.listFactors();
    if (errorFactores) throw errorFactores;
    const verificado = factores.totp.find((factor) => factor.status === "verified");
    if (verificado) {
      factorId = verificado.id;
      mostrarPaso(formCodigo);
      return;
    }
    await prepararEnrolamiento(factores.all.filter((factor) => factor.status === "unverified"));
  }

  // Primera vez: genera el QR de la app de autenticación
  async function prepararEnrolamiento(pendientes) {
    // Un intento anterior sin terminar deja un factor sin verificar: se elimina
    for (const factor of pendientes) {
      const { error } = await sb.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
    }
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Smart Logistics · Superadmin" });
    if (error) throw error;
    factorId = data.id;
    document.getElementById("mfa-qr").src = data.totp.qr_code;
    document.getElementById("mfa-secreto").textContent = data.totp.secret;
    mostrarPaso(formEnrolar);
  }

  async function verificarCodigo(form) {
    const codigo = form.querySelector(".admin-code").value.trim();
    if (!/^\d{6}$/.test(codigo)) throw new Error("Ingresa los 6 dígitos que muestra tu app.");
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: codigo });
    if (error) {
      form.querySelector(".admin-code").value = "";
      throw new Error(/invalid|expired/i.test(error.message)
        ? "El código no es válido o ya expiró. Intenta con el código actual."
        : SL.mensajeError(error));
    }
    await entrar();
  }

  async function entrar() {
    const { error } = await sb.rpc("admin_registrar_ingreso");
    if (error) throw error;
    window.location.replace("inicio.html");
  }

  function manejar(form, accion) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      estado(form, "");
      ocupado(form, true);
      try {
        await accion(form);
      } catch (error) {
        console.error(error);
        estado(form, SL.mensajeError(error) || "No fue posible continuar. Inténtalo de nuevo.");
      } finally {
        ocupado(form, false);
      }
    });
  }

  manejar(formClave, async () => {
    const email = formClave.querySelector("#email").value.trim();
    const password = formClave.querySelector("#password").value;
    if (!email || !password) throw new Error("Ingresa tu correo y tu contraseña.");
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(/Invalid login credentials/i.test(error.message) ? ERROR_GENERICO : SL.mensajeError(error));
    formClave.querySelector("#password").value = "";
    await despuesDeLaClave();
  });
  manejar(formEnrolar, verificarCodigo);
  manejar(formCodigo, verificarCodigo);

  // ---------- Al abrir la página ----------
  const motivo = new URLSearchParams(window.location.search).get("motivo");
  if (motivo === "inactividad") mostrarAviso("Tu sesión se cerró por inactividad. Ingresa de nuevo.");
  if (motivo === "denegado") mostrarAviso("Tu sesión no tiene permisos de administración.");

  // Si ya hay una sesión en esta pestaña, retoma el flujo donde quedó
  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;
    try {
      await despuesDeLaClave();
    } catch (error) {
      await cancelar();
    }
  })();
})();
