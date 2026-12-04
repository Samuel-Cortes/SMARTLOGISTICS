// Utilidades compartidas por las páginas con sesión: protección de rutas,
// datos del menú lateral, cierre de sesión y formato de fechas, dinero y
// categorías.

const SL = (() => {
  const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  // Ícono del sprite (assets/icons/sprite.svg) como marcado SVG
  function icono(nombre, clase = "") {
    return `<svg class="icon${clase ? ` ${clase}` : ""}" aria-hidden="true" focusable="false"><use href="../assets/icons/sprite.svg#i-${nombre}"/></svg>`;
  }

  const CATEGORIAS = {
    EVENTO: { label: "Evento", icon: icono("tent"), color: "purple", filtro: "evento" },
    ALMACEN: { label: "Almacén", icon: icono("package"), color: "green", filtro: "almacen" },
    MONTAJE: { label: "Montaje", icon: icono("wrench"), color: "blue", filtro: "montaje" },
    REPARTO: { label: "Reparto", icon: icono("truck"), color: "orange", filtro: "reparto" }
  };

  const COLORES_AVATAR = ["purple", "pink", "indigo", "violet", "green", "blue"];

  // ---------- Formato ----------
  function fecha(iso) {
    if (!iso) return "";
    const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
    return `${day} ${MESES[month - 1]} ${year}`;
  }

  function hora(valor) {
    return valor ? valor.slice(0, 5) : "";
  }

  function horario(convocatoria) {
    return `${hora(convocatoria.hora_inicio)} – ${hora(convocatoria.hora_fin)}`;
  }

  function dinero(valor) {
    return `$${Math.round(Number(valor) || 0).toLocaleString("es-CO")}`;
  }

  function hoyISO() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function calificacion(valor) {
    return Number(valor || 0).toFixed(1);
  }

  function porcentaje(valor) {
    return `${Math.round(Number(valor) || 0)}%`;
  }

  function nombreCompleto(perfil) {
    return perfil ? `${perfil.nombres} ${perfil.apellidos || ""}`.trim() : "";
  }

  function iniciales(perfil) {
    if (!perfil) return "?";
    const letras = `${(perfil.nombres || "").charAt(0)}${(perfil.apellidos || "").charAt(0)}`;
    return (letras || "?").toLocaleUpperCase("es");
  }

  function colorAvatar(id) {
    const texto = String(id || "");
    let suma = 0;
    for (const letra of texto) suma += letra.charCodeAt(0);
    return COLORES_AVATAR[suma % COLORES_AVATAR.length];
  }

  function categoria(valor) {
    return CATEGORIAS[valor] || { label: valor, icon: icono("megaphone"), color: "blue", filtro: "" };
  }

  function escapeHTML(texto) {
    const span = document.createElement("span");
    span.textContent = texto == null ? "" : String(texto);
    return span.innerHTML;
  }

  // Ordena una lista embebida (requisitos, habilidades) por su campo "orden"
  function ordenar(lista) {
    return [...(lista || [])].sort((a, b) => (a.orden || 0) - (b.orden || 0));
  }

  // Estado visible de una convocatoria según su fecha y plazas
  // Momento actual en Colombia como "AAAA-MM-DD HH:MM" (igual que la base de
  // datos, sin importar la zona horaria del equipo del usuario)
  function ahoraColombia() {
    return new Date().toLocaleString("sv-SE", { timeZone: "America/Bogota", hour12: false }).slice(0, 16);
  }

  // ¿El servicio ya empezó / ya terminó? (fecha + hora de inicio / de fin)
  function convocatoriaIniciada(convocatoria) {
    return `${convocatoria.fecha} ${hora(convocatoria.hora_inicio)}` <= ahoraColombia();
  }

  function convocatoriaTerminada(convocatoria) {
    return `${convocatoria.fecha} ${hora(convocatoria.hora_fin)}` <= ahoraColombia();
  }

  // ---------- Certificaciones del auxiliar ----------
  // Una certificación cuenta si no ha vencido en la fecha indicada (por
  // defecto, hoy en Colombia). Sin fecha de vencimiento no vence.
  function certificacionVigente(certificacion, enFecha) {
    const dia = enFecha || ahoraColombia().slice(0, 10);
    return !certificacion.fecha_vencimiento || certificacion.fecha_vencimiento >= dia;
  }

  function certificacionesVigentes(lista, enFecha) {
    return (lista || []).filter((item) => certificacionVigente(item, enFecha));
  }

  // Catálogo de tipos (alturas, alimentos…), cargado una sola vez
  let catalogoCertificacionesPromesa = null;
  function catalogoCertificaciones() {
    if (!catalogoCertificacionesPromesa) {
      catalogoCertificacionesPromesa = sb.from("catalogo_certificacion").select("*").order("orden").then(datos)
        .catch((error) => {
          catalogoCertificacionesPromesa = null;
          throw error;
        });
    }
    return catalogoCertificacionesPromesa;
  }

  // Casillas para que la empresa elija las certificaciones exigidas
  // ("Otra" no se puede exigir: no hay forma de compararla).
  function pintarSelectorCertificaciones(contenedor, catalogo, seleccionadas = []) {
    contenedor.innerHTML = catalogo.filter((tipo) => tipo.codigo !== "OTRA").map((tipo) => `
      <label>
        <input type="checkbox" value="${tipo.codigo}"${seleccionadas.includes(tipo.codigo) ? " checked" : ""}>
        <span>${tipo.icono} ${escapeHTML(tipo.nombre)}</span>
      </label>`).join("");
  }

  function certificacionesElegidas(contenedor) {
    return [...contenedor.querySelectorAll("input:checked")].map((input) => input.value);
  }

  // Estado visible de una convocatoria según su estado, fecha, hora y plazas.
  // La base de datos pasa a FINALIZADA cada 5 minutos las que ya terminaron;
  // aquí se calcula al instante para no esperar a esa tarea.
  function estadoConvocatoria(convocatoria) {
    if (convocatoria.estado === "CANCELADA") return { clave: "revoked", label: "Revocada" };
    if (convocatoria.estado === "FINALIZADA" || convocatoriaTerminada(convocatoria)) {
      return { clave: "finished", label: "Finalizada" };
    }
    if (convocatoriaIniciada(convocatoria)) return { clave: "ongoing", label: "En curso" };
    if (convocatoria.estado === "CERRADA" || convocatoria.plazas_disponibles === 0) {
      return { clave: "closed", label: "Completa" };
    }
    return { clave: "active", label: "Activa" };
  }

  // ¿Se puede revocar? Hasta que empiece el servicio (la base de datos lo
  // vuelve a validar con la hora de Colombia).
  function puedeRevocar(convocatoria) {
    if (convocatoria.estado === "CANCELADA" || convocatoria.estado === "FINALIZADA") return false;
    return !convocatoriaIniciada(convocatoria);
  }

  // Quién revocó una convocatoria, para mostrarlo con el motivo
  function textoRevocacion(convocatoria, empresa) {
    const quien = convocatoria.revocada_por_plataforma ? "Smart Logistics" : (empresa || "La empresa");
    return `${quien} revocó esta convocatoria${convocatoria.motivo_cancelacion ? `. Motivo: ${convocatoria.motivo_cancelacion}` : "."}`;
  }

  // Indicadores del trabajador ya formateados para mostrar
  function indicadores(trabajador) {
    const sinTrabajos = !trabajador.trabajos_realizados;
    return {
      global: sinTrabajos ? "—" : calificacion(trabajador.calificacion_global),
      logistica: trabajador.calificaciones_logistica ? calificacion(trabajador.reputacion_logistica) : "—",
      coordinador: trabajador.calificaciones_coordinador ? calificacion(trabajador.reputacion_coordinador) : "—",
      puntualidad: sinTrabajos ? "—" : porcentaje(trabajador.puntualidad_pct),
      trabajos: String(trabajador.trabajos_realizados || 0),
      empresas: String(trabajador.empresas_colaboradoras || 0),
      anios: String(trabajador.anios_experiencia || 0)
    };
  }

  // Rellena todos los [data-campo] de un contenedor con los valores dados
  function llenarCampos(valores, raiz = document) {
    raiz.querySelectorAll("[data-campo]").forEach((nodo) => {
      const valor = valores[nodo.dataset.campo];
      if (valor !== undefined && valor !== null) nodo.textContent = `${valor}${nodo.dataset.sufijo || ""}`;
    });
  }

  // Avatar: fotografía si existe, si no las iniciales (o el icono dado)
  function pintarAvatar(nodo, perfil, textoAlternativo) {
    if (!nodo) return;
    if (perfil && perfil.avatar_url) {
      const img = document.createElement("img");
      img.src = perfil.avatar_url;
      img.alt = "";
      img.className = "sl-avatar-img";
      nodo.replaceChildren(img);
    } else {
      nodo.textContent = textoAlternativo ?? iniciales(perfil);
    }
  }

  // Convierte un error de Supabase en un mensaje para el usuario
  function mensajeError(error) {
    if (!error) return "";
    const mensaje = error.message || String(error);
    const traducciones = {
      "Invalid login credentials": "Correo o contraseña incorrectos.",
      "Email not confirmed": "Debes confirmar tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.",
      "User already registered": "Ya existe una cuenta con este correo. Inicia sesión.",
      "Database error saving new user": "No pudimos crear la cuenta. Si te registras por invitación, es posible que el enlace ya se haya usado o vencido.",
      "Failed to fetch": "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo."
    };
    for (const [original, traducido] of Object.entries(traducciones)) {
      if (mensaje.includes(original)) return traducido;
    }
    if (/rate limit/i.test(mensaje)) return "Hiciste demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.";
    if (/Password should be/i.test(mensaje)) return "La contraseña debe tener mínimo 8 caracteres.";
    return mensaje;
  }

  // Lanza el error de una respuesta de Supabase o devuelve sus datos
  function datos({ data, error }) {
    if (error) throw error;
    return data;
  }

  // ---------- Sesión ----------
  const LOGIN = {
    TRABAJADOR: "../auth/login-trabajador.html",
    EMPRESA: "../auth/login-empresa.html"
  };

  function redirigir(url) {
    window.location.replace(url);
    return new Promise(() => {});
  }

  // Exige sesión del modo indicado; devuelve el contexto del usuario.
  // Una empresa que el superadmin aún no aprueba (o que rechazó o suspendió)
  // solo puede ver la pantalla "en revisión" (opciones.permitirNoAprobada).
  async function iniciarPanel(modo, opciones = {}) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return redirigir(LOGIN[modo]);

    const uid = session.user.id;
    const contexto = { uid, user: session.user };
    try {
      contexto.perfil = datos(await sb.from("perfil").select("*").eq("id", uid).single());
      if (modo === "TRABAJADOR") {
        contexto.trabajador = datos(await sb.from("trabajador").select("*").eq("id", uid).maybeSingle());
        if (!contexto.trabajador) {
          await sb.auth.signOut();
          return redirigir(LOGIN.TRABAJADOR);
        }
      } else {
        const coordinador = datos(await sb.from("coordinador").select("*, empresa(*)").eq("id", uid).maybeSingle());
        if (!coordinador || !coordinador.activo) {
          await sb.auth.signOut();
          return redirigir(LOGIN.EMPRESA);
        }
        contexto.coordinador = coordinador;
        contexto.empresa = coordinador.empresa;
        if (contexto.empresa.estado_validacion !== "APROBADA" && !opciones.permitirNoAprobada) {
          return redirigir("../empresa/en-revision.html");
        }
      }
    } catch (error) {
      console.error("No fue posible cargar la sesión.", error);
      mostrarErrorGlobal("No pudimos cargar tu cuenta. Recarga la página.");
      throw error;
    }

    pintarMenu(contexto, modo);
    return contexto;
  }

  function pintarMenu(contexto, modo) {
    const identidad = document.querySelector(".sidebar__identity");
    if (identidad) {
      const [nombre, detalle] = identidad.children;
      if (modo === "EMPRESA") {
        nombre.textContent = contexto.empresa.razon_social;
        // Con varios coordinadores importa saber quién tiene la sesión abierta
        detalle.textContent = [nombreCompleto(contexto.perfil), contexto.coordinador.rol === "TITULAR" ? "Titular" : contexto.coordinador.cargo]
          .filter(Boolean).join(" · ");
      } else {
        nombre.textContent = nombreCompleto(contexto.perfil);
        detalle.textContent = contexto.trabajador.cargo;
      }
    }
    if (modo === "TRABAJADOR") {
      pintarAvatar(document.querySelector(".sidebar__avatar"), contexto.perfil, "👤");
    } else if (contexto.empresa.logo_url) {
      pintarAvatar(document.querySelector(".sidebar__avatar"), { avatar_url: contexto.empresa.logo_url }, "🏢");
    }
  }

  function mostrarErrorGlobal(texto) {
    const main = document.querySelector("main");
    if (!main) return;
    const aviso = document.createElement("p");
    aviso.className = "sl-global-error";
    aviso.setAttribute("role", "alert");
    aviso.textContent = texto;
    main.prepend(aviso);
  }

  // Cerrar sesión (RF-07): invalida el token y vuelve al inicio de sesión
  document.addEventListener("click", async (event) => {
    const enlace = event.target.closest(".sidebar__logout");
    if (!enlace || !window.sb) return;
    event.preventDefault();
    try {
      await sb.auth.signOut();
    } finally {
      window.location.href = enlace.href;
    }
  });

  return {
    fecha, hora, horario, dinero, hoyISO, calificacion, porcentaje, nombreCompleto, iniciales,
    colorAvatar, categoria, escapeHTML, ordenar, estadoConvocatoria, puedeRevocar, textoRevocacion,
    ahoraColombia, convocatoriaIniciada, convocatoriaTerminada, indicadores, llenarCampos,
    pintarAvatar, mensajeError, datos, iniciarPanel, mostrarErrorGlobal, CATEGORIAS,
    certificacionVigente, certificacionesVigentes, catalogoCertificaciones,
    pintarSelectorCertificaciones, certificacionesElegidas, icono
  };
})();
