// Superadmin · Validación de empresas: aprobar, rechazar, suspender y
// reactivar. Las reglas (transiciones y motivo obligatorio) las valida
// public.admin_cambiar_estado_empresa en la base de datos.

(async () => {
  await Admin.iniciar();

  const lista = document.querySelector("#admin-company-list");
  const feedback = document.querySelector("#admin-feedback");
  const filtros = [...document.querySelectorAll(".admin-filter")];
  const dialogo = document.querySelector("#admin-dialog");
  const formDialogo = document.querySelector("#admin-dialog-form");
  const motivo = document.querySelector("#admin-dialog-motivo");
  const errorDialogo = document.querySelector("#admin-dialog-error");
  const botonConfirmar = document.querySelector("#admin-dialog-confirm");

  // Acciones posibles según el estado actual (deben coincidir con la base de datos)
  const ACCIONES = {
    aprobar: { estado: "APROBADA", etiqueta: "Aprobar", clase: "", titulo: "Aprobar empresa", motivo: false,
      texto: (e) => `«${e.razon_social}» podrá publicar convocatorias y será visible para los auxiliares logísticos.` },
    rechazar: { estado: "RECHAZADA", etiqueta: "Rechazar", clase: "admin-btn--danger", titulo: "Rechazar registro", motivo: true,
      texto: (e) => `«${e.razon_social}» no podrá operar. Explica el motivo: la empresa lo verá al iniciar sesión.` },
    suspender: { estado: "SUSPENDIDA", etiqueta: "Suspender", clase: "admin-btn--danger", titulo: "Suspender empresa", motivo: true,
      texto: (e) => `«${e.razon_social}» dejará de operar y sus convocatorias se ocultarán a los auxiliares nuevos. Los trabajadores que ya se postularon conservan su historial.` },
    reactivar: { estado: "APROBADA", etiqueta: "Reactivar", clase: "", titulo: "Reactivar empresa", motivo: false,
      texto: (e) => `«${e.razon_social}» volverá a operar con normalidad.` }
  };
  const ACCIONES_POR_ESTADO = {
    PENDIENTE: ["aprobar", "rechazar"],
    RECHAZADA: ["aprobar"],
    APROBADA: ["suspender"],
    SUSPENDIDA: ["reactivar"]
  };
  const ESTADOS = {
    PENDIENTE: { label: "Pendiente", clase: "admin-tag--warn" },
    APROBADA: { label: "Aprobada", clase: "admin-tag--ok" },
    RECHAZADA: { label: "Rechazada", clase: "admin-tag--danger" },
    SUSPENDIDA: { label: "Suspendida", clase: "admin-tag--muted" }
  };

  let empresas = [];
  let filtro = new URLSearchParams(window.location.search).get("estado");
  let pendiente = null; // { empresa, accion } que se está confirmando

  function avisar(texto, error = false) {
    feedback.textContent = texto;
    feedback.classList.toggle("admin-feedback--error", error);
    feedback.hidden = !texto;
  }

  function dato(etiqueta, valor) {
    return `<div><dt>${etiqueta}</dt><dd>${SL.escapeHTML(valor || "—")}</dd></div>`;
  }

  function tarjeta(empresa) {
    const estado = ESTADOS[empresa.estado_validacion];
    const acciones = (ACCIONES_POR_ESTADO[empresa.estado_validacion] || []).map((clave) => {
      const accion = ACCIONES[clave];
      return `<button type="button" class="admin-btn ${accion.clase}" data-accion="${clave}" data-id="${empresa.id}">${accion.etiqueta}</button>`;
    }).join("");
    const motivoHTML = empresa.motivo_validacion
      ? `<p class="admin-company__reason"><strong>Motivo:</strong> ${SL.escapeHTML(empresa.motivo_validacion)}</p>`
      : "";
    const decision = empresa.validada_en && empresa.estado_validacion !== "PENDIENTE"
      ? ` · Última decisión: ${SL.escapeHTML(Admin.fechaHora(empresa.validada_en))}`
      : "";

    return `
      <li class="admin-company">
        <div class="admin-company__head">
          <div>
            <h2>${SL.escapeHTML(empresa.razon_social)}</h2>
            <p>Registrada el ${SL.escapeHTML(Admin.fechaHora(empresa.created_at))}${decision}</p>
          </div>
          <div class="admin-company__tags">
            <span class="admin-tag ${estado.clase}">${estado.label}</span>
            ${empresa.verificada ? '<span class="admin-tag admin-tag--ok">✓ Verificada</span>' : ""}
          </div>
        </div>
        <dl class="admin-company__data">
          ${dato("NIT", empresa.nit || "Sin NIT")}
          ${dato("Sector", empresa.sector)}
          ${dato("Ubicación", [empresa.ciudad, empresa.pais].filter(Boolean).join(", "))}
          ${dato("Teléfono", empresa.telefono)}
          ${dato("Correo de la empresa", empresa.correo)}
          ${dato("Responsable", empresa.responsable)}
          ${dato("Correo del responsable", empresa.correo_responsable)}
          ${dato("Actividad", `${empresa.coordinadores} coordinador(es) · ${empresa.convocatorias} convocatoria(s)`)}
        </dl>
        ${motivoHTML}
        ${acciones ? `<div class="admin-company__actions">${acciones}</div>` : ""}
      </li>`;
  }

  function pintar() {
    const cuentas = { TODAS: empresas.length, PENDIENTE: 0, APROBADA: 0, RECHAZADA: 0, SUSPENDIDA: 0 };
    empresas.forEach((empresa) => { cuentas[empresa.estado_validacion] += 1; });
    document.querySelectorAll("[data-cuenta]").forEach((nodo) => { nodo.textContent = cuentas[nodo.dataset.cuenta]; });

    if (!filtro || !(filtro in cuentas)) filtro = cuentas.PENDIENTE ? "PENDIENTE" : "TODAS";
    filtros.forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.estado === filtro)));

    const visibles = filtro === "TODAS" ? empresas : empresas.filter((empresa) => empresa.estado_validacion === filtro);
    lista.innerHTML = visibles.length
      ? visibles.map(tarjeta).join("")
      : `<li class="sl-empty">${filtro === "PENDIENTE" ? "No hay empresas pendientes de validación. 🎉" : "No hay empresas en este estado."}</li>`;
  }

  async function cargar() {
    try {
      empresas = SL.datos(await sb.rpc("admin_empresas"));
      pintar();
    } catch (error) {
      console.error(error);
      lista.innerHTML = '<li class="sl-empty">No fue posible cargar las empresas.</li>';
    }
  }

  // ---------- Filtros ----------
  filtros.forEach((boton) => boton.addEventListener("click", () => {
    filtro = boton.dataset.estado;
    const url = new URL(window.location.href);
    url.searchParams.set("estado", filtro);
    window.history.replaceState(null, "", url);
    avisar("");
    pintar();
  }));

  // ---------- Confirmación de acciones ----------
  lista.addEventListener("click", (event) => {
    const boton = event.target.closest("[data-accion]");
    if (!boton) return;
    const empresa = empresas.find((item) => String(item.id) === boton.dataset.id);
    const accion = ACCIONES[boton.dataset.accion];
    if (!empresa || !accion) return;

    pendiente = { empresa, accion };
    document.querySelector("#admin-dialog-title").textContent = accion.titulo;
    document.querySelector("#admin-dialog-text").textContent = accion.texto(empresa);
    document.querySelector("#admin-dialog-field").hidden = !accion.motivo;
    motivo.value = "";
    document.querySelector("#admin-dialog-count").textContent = "0";
    errorDialogo.hidden = true;
    botonConfirmar.textContent = accion.etiqueta;
    botonConfirmar.className = `admin-btn ${accion.clase}`;
    dialogo.showModal();
    (accion.motivo ? motivo : botonConfirmar).focus();
  });

  motivo.addEventListener("input", () => {
    document.querySelector("#admin-dialog-count").textContent = String(motivo.value.length);
  });

  document.querySelector("#admin-dialog-cancel").addEventListener("click", () => dialogo.close());

  formDialogo.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!pendiente) return;
    const { empresa, accion } = pendiente;
    const texto = motivo.value.trim();
    if (accion.motivo && !texto) {
      errorDialogo.textContent = "Escribe el motivo: la empresa lo verá en su cuenta.";
      errorDialogo.hidden = false;
      motivo.focus();
      return;
    }

    botonConfirmar.disabled = true;
    try {
      const { error } = await sb.rpc("admin_cambiar_estado_empresa", {
        p_empresa: empresa.id,
        p_estado: accion.estado,
        p_motivo: accion.motivo ? texto : null
      });
      if (error) throw error;
      dialogo.close();
      avisar(`${accion.titulo}: «${empresa.razon_social}» quedó como ${ESTADOS[accion.estado].label.toLowerCase()}.`);
      await cargar();
    } catch (error) {
      console.error(error);
      errorDialogo.textContent = SL.mensajeError(error);
      errorDialogo.hidden = false;
    } finally {
      botonConfirmar.disabled = false;
    }
  });

  dialogo.addEventListener("close", () => { pendiente = null; });

  await cargar();
})();
