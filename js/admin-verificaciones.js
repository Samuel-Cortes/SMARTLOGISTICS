// Superadmin · Verificación documental: ver cada documento (enlace firmado
// temporal del bucket privado), aprobarlo o rechazarlo con motivo. El sello
// de verificada lo recalcula la base de datos (admin_revisar_documento).

(async () => {
  await Admin.iniciar();

  const TIPOS = {
    RUT: "RUT",
    CAMARA_COMERCIO: "Certificado de Cámara de Comercio",
    CEDULA_REPRESENTANTE: "Cédula del representante legal"
  };
  const ORDEN = ["RUT", "CAMARA_COMERCIO", "CEDULA_REPRESENTANTE"];
  const ESTADOS = {
    PENDIENTE: '<span class="admin-tag admin-tag--warn">Por revisar</span>',
    APROBADO: '<span class="admin-tag admin-tag--ok">Aprobado</span>',
    RECHAZADO: '<span class="admin-tag admin-tag--danger">Rechazado</span>'
  };

  const lista = document.querySelector("#admin-docs-list");
  const feedback = document.querySelector("#admin-feedback");
  const filtros = [...document.querySelectorAll(".admin-filter")];
  const dialogo = document.querySelector("#admin-dialog");
  const formDialogo = document.querySelector("#admin-dialog-form");
  const motivo = document.querySelector("#admin-dialog-motivo");
  const errorDialogo = document.querySelector("#admin-dialog-error");
  const botonConfirmar = document.querySelector("#admin-dialog-confirm");

  let documentos = [];
  let filtro = "PENDIENTES";
  let pendiente = null;

  function avisar(texto, error = false) {
    feedback.textContent = texto;
    feedback.classList.toggle("admin-feedback--error", error);
    feedback.hidden = !texto;
  }

  function tamano(bytes) {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  // Días desde la expedición (para la regla de 30 días de la Cámara de Comercio)
  function diasDesde(fechaISO) {
    const hoy = new Date(`${SL.ahoraColombia().slice(0, 10)}T00:00:00`);
    return Math.round((hoy - new Date(`${fechaISO}T00:00:00`)) / 86400000);
  }

  function filaDocumento(doc) {
    let expedicion = "";
    if (doc.fecha_expedicion) {
      const dias = diasDesde(doc.fecha_expedicion);
      expedicion = ` · expedido el ${SL.fecha(doc.fecha_expedicion)} (hace ${dias} ${dias === 1 ? "día" : "días"})`
        + (dias > 30 ? ' <span class="admin-tag admin-tag--danger">Más de 30 días</span>' : "");
    }
    const acciones = [`<button type="button" class="admin-btn admin-btn--ghost" data-ver="${doc.id}">Ver documento</button>`];
    if (doc.estado !== "APROBADO") acciones.push(`<button type="button" class="admin-btn" data-revisar="aprobar" data-id="${doc.id}">Aprobar</button>`);
    if (doc.estado !== "RECHAZADO") acciones.push(`<button type="button" class="admin-btn admin-btn--danger" data-revisar="rechazar" data-id="${doc.id}">Rechazar</button>`);
    return `
      <li class="admin-doc">
        <div class="admin-doc__body">
          <strong>${TIPOS[doc.tipo]} ${ESTADOS[doc.estado]}</strong>
          <span>${SL.escapeHTML(doc.nombre_archivo)} · ${tamano(doc.tamano_bytes)} · cargado el ${SL.escapeHTML(Admin.fechaHora(doc.subido_en))}${doc.subido_por ? ` por ${SL.escapeHTML(doc.subido_por)}` : ""}${expedicion}</span>
          ${doc.estado === "RECHAZADO" && doc.motivo_rechazo ? `<span class="admin-doc__reason">Motivo: ${SL.escapeHTML(doc.motivo_rechazo)}</span>` : ""}
        </div>
        <div class="admin-doc__actions">${acciones.join("")}</div>
      </li>`;
  }

  function pintar() {
    const porEmpresa = new Map();
    documentos.forEach((doc) => {
      if (!porEmpresa.has(doc.id_empresa)) porEmpresa.set(doc.id_empresa, { empresa: doc, docs: [] });
      porEmpresa.get(doc.id_empresa).docs.push(doc);
    });
    const grupos = [...porEmpresa.values()];
    const conPendientes = grupos.filter((g) => g.docs.some((doc) => doc.estado === "PENDIENTE"));
    document.querySelector('[data-cuenta="PENDIENTES"]').textContent = conPendientes.length;
    document.querySelector('[data-cuenta="TODAS"]').textContent = grupos.length;
    filtros.forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.filtro === filtro)));

    const visibles = filtro === "PENDIENTES" ? conPendientes : grupos;
    lista.innerHTML = visibles.length
      ? visibles.map(({ empresa, docs }) => {
        const aprobados = docs.filter((doc) => doc.estado === "APROBADO").length;
        const faltan = ORDEN.filter((tipo) => !docs.some((doc) => doc.tipo === tipo)).map((tipo) => TIPOS[tipo]);
        return `
          <li class="admin-company">
            <div class="admin-company__head">
              <div>
                <h2>${SL.escapeHTML(empresa.razon_social)}</h2>
                <p>NIT ${SL.escapeHTML(empresa.nit || "sin registrar")} · ${aprobados} de 3 documentos aprobados</p>
              </div>
              <div class="admin-company__tags">${empresa.verificada ? '<span class="admin-tag admin-tag--ok">✓ Verificada</span>' : '<span class="admin-tag admin-tag--muted">Sin verificar</span>'}</div>
            </div>
            <ul class="admin-doc-list">
              ${docs.sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo)).map(filaDocumento).join("")}
            </ul>
            ${faltan.length ? `<p class="admin-doc__missing">Aún no carga: ${faltan.join(", ")}.</p>` : ""}
          </li>`;
      }).join("")
      : `<li class="sl-empty">${filtro === "PENDIENTES" ? "No hay documentos por revisar. 🎉" : "Ninguna empresa ha cargado documentos todavía."}</li>`;
  }

  async function cargar() {
    try {
      documentos = SL.datos(await sb.rpc("admin_documentos", { p_solo_pendientes: false }));
      pintar();
    } catch (error) {
      console.error(error);
      lista.innerHTML = '<li class="sl-empty">No fue posible cargar los documentos.</li>';
    }
  }

  filtros.forEach((boton) => boton.addEventListener("click", () => {
    filtro = boton.dataset.filtro;
    avisar("");
    pintar();
  }));

  lista.addEventListener("click", async (event) => {
    const ver = event.target.closest("[data-ver]");
    if (ver) {
      const doc = documentos.find((item) => String(item.id) === ver.dataset.ver);
      ver.disabled = true;
      // Enlace firmado de 5 minutos: el bucket es privado
      const { data, error } = await sb.storage.from("documentos-empresa").createSignedUrl(doc.ruta, 300);
      ver.disabled = false;
      if (error) {
        avisar(SL.mensajeError(error), true);
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener");
      return;
    }

    const boton = event.target.closest("[data-revisar]");
    if (!boton) return;
    const doc = documentos.find((item) => String(item.id) === boton.dataset.id);
    const aprobar = boton.dataset.revisar === "aprobar";
    pendiente = { doc, aprobar };
    document.querySelector("#admin-dialog-title").textContent = aprobar ? "Aprobar documento" : "Rechazar documento";
    document.querySelector("#admin-dialog-text").textContent = aprobar
      ? `Confirmas que ${TIPOS[doc.tipo]} de «${doc.razon_social}» es legible, vigente y corresponde a la empresa.`
      : `«${doc.razon_social}» verá el motivo y deberá cargar ${TIPOS[doc.tipo].toLocaleLowerCase("es")} corregido.${doc.estado === "APROBADO" ? " Si estaba verificada, perderá el sello hasta corregirlo." : ""}`;
    document.querySelector("#admin-dialog-field").hidden = aprobar;
    motivo.value = "";
    document.querySelector("#admin-dialog-count").textContent = "0";
    errorDialogo.hidden = true;
    botonConfirmar.textContent = aprobar ? "Aprobar" : "Rechazar";
    botonConfirmar.className = `admin-btn${aprobar ? "" : " admin-btn--danger"}`;
    dialogo.showModal();
    (aprobar ? botonConfirmar : motivo).focus();
  });

  motivo.addEventListener("input", () => {
    document.querySelector("#admin-dialog-count").textContent = String(motivo.value.length);
  });
  document.querySelector("#admin-dialog-cancel").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", () => { pendiente = null; });

  formDialogo.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!pendiente) return;
    const { doc, aprobar } = pendiente;
    const texto = motivo.value.trim();
    if (!aprobar && !texto) {
      errorDialogo.textContent = "Escribe el motivo del rechazo: la empresa lo verá para corregir el documento.";
      errorDialogo.hidden = false;
      motivo.focus();
      return;
    }
    botonConfirmar.disabled = true;
    try {
      const resultado = SL.datos(await sb.rpc("admin_revisar_documento", {
        p_documento: doc.id,
        p_aprobar: aprobar,
        p_motivo: aprobar ? null : texto
      }));
      dialogo.close();
      const femenino = doc.tipo === "CEDULA_REPRESENTANTE";
      avisar(`${TIPOS[doc.tipo]} de «${doc.razon_social}» ${aprobar ? "aprobad" : "rechazad"}${femenino ? "a" : "o"}.`
        + (resultado.verificada ? " La empresa ya está verificada. ✓" : ""));
      await cargar();
    } catch (error) {
      console.error(error);
      errorDialogo.textContent = SL.mensajeError(error);
      errorDialogo.hidden = false;
    } finally {
      botonConfirmar.disabled = false;
    }
  });

  await cargar();
})();
