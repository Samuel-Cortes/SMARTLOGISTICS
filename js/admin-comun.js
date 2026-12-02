// Superadmin · Protección de las páginas del panel.
// Exige sesión con MFA (aal2) de una cuenta superadmin, pinta el menú y
// cierra la sesión tras 15 minutos sin actividad. La autorización real la hace
// la base de datos en cada función (exigir_superadmin).

const Admin = (() => {
  const LOGIN = "login.html";
  const INACTIVIDAD_MS = 15 * 60 * 1000;

  const ACCIONES = {
    INGRESO: "Ingreso al panel",
    ALTA_SUPERADMIN: "Alta de superadmin",
    EMPRESA_APROBADA: "Empresa aprobada",
    EMPRESA_RECHAZADA: "Empresa rechazada",
    EMPRESA_SUSPENDIDA: "Empresa suspendida",
    EMPRESA_REACTIVADA: "Empresa reactivada",
    CONVOCATORIA_REVOCADA: "Convocatoria revocada",
    DOCUMENTO_APROBADO: "Documento aprobado",
    DOCUMENTO_RECHAZADO: "Documento rechazado"
  };

  // Etiqueta del estado de validación (la aprobada no se marca en listas)
  const ESTADOS_EMPRESA = {
    PENDIENTE: '<span class="admin-tag admin-tag--warn">Pendiente</span>',
    RECHAZADA: '<span class="admin-tag admin-tag--danger">Rechazada</span>',
    SUSPENDIDA: '<span class="admin-tag admin-tag--muted">Suspendida</span>'
  };

  // Si la página se carga dentro de un iframe, sale de él (anti-clickjacking)
  if (window.top !== window.self) window.top.location.replace(window.location.href);

  function irAlLogin(motivo) {
    window.location.replace(motivo ? `${LOGIN}?motivo=${encodeURIComponent(motivo)}` : LOGIN);
    return new Promise(() => {});
  }

  async function cerrarSesion(motivo) {
    await sb.auth.signOut().catch(() => {});
    return irAlLogin(motivo);
  }

  function vigilarInactividad() {
    let temporizador;
    const reiniciar = () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => cerrarSesion("inactividad"), INACTIVIDAD_MS);
    };
    ["pointerdown", "keydown", "scroll", "pointermove"].forEach((evento) => {
      document.addEventListener(evento, reiniciar, { passive: true });
    });
    reiniciar();
  }

  async function iniciar() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return irAlLogin();

    const { data: nivel } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!nivel || nivel.currentLevel !== "aal2") return irAlLogin();

    const { data: esAdmin, error } = await sb.rpc("es_superadmin");
    if (error || !esAdmin) return cerrarSesion("denegado");

    let yo = { nombre: "Superadmin", email: session.user.email };
    try {
      yo = SL.datos(await sb.rpc("admin_yo"));
    } catch (errorYo) {
      console.error("No fue posible cargar los datos del superadmin.", errorYo);
    }

    const identidad = document.querySelector(".sidebar__identity");
    if (identidad) {
      identidad.children[0].textContent = yo.nombre;
      identidad.children[1].textContent = yo.email;
    }
    document.body.classList.remove("admin-cargando");
    vigilarInactividad();
    return { session, yo };
  }

  // Fecha y hora local legibles: "1 Dic 2026 · 16:45"
  function fechaHora(iso) {
    if (!iso) return "";
    const fecha = new Date(iso);
    const hora = fecha.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: false });
    const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000).toISOString();
    return `${SL.fecha(local)} · ${hora}`;
  }

  function accion(clave) {
    return ACCIONES[clave] || clave;
  }

  function etiquetaEstado(estado) {
    return ESTADOS_EMPRESA[estado] ? ` ${ESTADOS_EMPRESA[estado]}` : "";
  }

  return { iniciar, cerrarSesion, fechaHora, accion, etiquetaEstado };
})();
