// Superadmin · Moderación de convocatorias: listado de todas las empresas y
// revocación con motivo (public.admin_revocar_convocatoria, que además audita).

(async () => {
  await Admin.iniciar();

  const lista = document.querySelector("#admin-posting-list");
  const feedback = document.querySelector("#admin-feedback");
  const buscador = document.querySelector("#admin-search");
  const filtros = [...document.querySelectorAll(".admin-filter")];
  const dialogo = document.querySelector("#admin-dialog");
  const formDialogo = document.querySelector("#admin-dialog-form");
  const motivo = document.querySelector("#admin-dialog-motivo");
  const errorDialogo = document.querySelector("#admin-dialog-error");
  const botonConfirmar = document.querySelector("#admin-dialog-confirm");

  let convocatorias = [];
  let filtro = new URLSearchParams(window.location.search).get("estado") || "VIGENTES";
  let pendiente = null;

  function grupo(convocatoria) {
    if (convocatoria.estado === "CANCELADA") return "REVOCADAS";
    if (convocatoria.estado === "FINALIZADA" || SL.convocatoriaTerminada(convocatoria)) return "FINALIZADAS";
    return "VIGENTES";
  }

  function avisar(texto, error = false) {
    feedback.textContent = texto;
    feedback.classList.toggle("admin-feedback--error", error);
    feedback.hidden = !texto;
  }

  function tarjeta(convocatoria) {
    const estado = SL.estadoConvocatoria(convocatoria);
    const empresa = convocatoria.empresa || {};
    const cubiertas = convocatoria.plazas_totales - convocatoria.plazas_disponibles;
    const etiqueta = {
      active: '<span class="admin-tag admin-tag--ok">Activa</span>',
      ongoing: '<span class="admin-tag admin-tag--warn">En curso</span>',
      closed: '<span class="admin-tag admin-tag--muted">Completa</span>',
      finished: '<span class="admin-tag admin-tag--muted">Finalizada</span>',
      revoked: '<span class="admin-tag admin-tag--danger">Revocada</span>'
    }[estado.clave] || "";
    const motivoHTML = estado.clave === "revoked"
      ? `<p class="admin-company__reason"><strong>${convocatoria.revocada_por_plataforma ? "Revocada por Smart Logistics" : "Revocada por la empresa"}${convocatoria.cancelada_en ? ` el ${SL.escapeHTML(Admin.fechaHora(convocatoria.cancelada_en))}` : ""}.</strong> ${SL.escapeHTML(convocatoria.motivo_cancelacion || "")}</p>`
      : "";
    const accion = SL.puedeRevocar(convocatoria)
      ? `<div class="admin-company__actions"><button type="button" class="admin-btn admin-btn--danger" data-revocar="${convocatoria.id}">Revocar</button></div>`
      : "";

    return `
      <li class="admin-company">
        <div class="admin-company__head">
          <div>
            <h2>${SL.escapeHTML(convocatoria.titulo)}</h2>
            <p>${SL.escapeHTML(empresa.razon_social || "Empresa")} · publicada el ${SL.escapeHTML(SL.fecha(convocatoria.created_at))}</p>
          </div>
          <div class="admin-company__tags">${etiqueta}${Admin.etiquetaEstado(empresa.estado_validacion)}</div>
        </div>
        <dl class="admin-company__data">
          <div><dt>Categoría</dt><dd>${SL.escapeHTML(SL.categoria(convocatoria.categoria).label)}</dd></div>
          <div><dt>Fecha y horario</dt><dd>${SL.escapeHTML(`${SL.fecha(convocatoria.fecha)} · ${SL.horario(convocatoria)}`)}</dd></div>
          <div><dt>Ubicación</dt><dd>${SL.escapeHTML(convocatoria.ubicacion)}</dd></div>
          <div><dt>Remuneración</dt><dd>${SL.escapeHTML(`${SL.dinero(convocatoria.remuneracion)} COP`)}</dd></div>
          <div><dt>Plazas cubiertas</dt><dd>${cubiertas}/${convocatoria.plazas_totales}</dd></div>
          <div><dt>Candidatos</dt><dd>${convocatoria.candidatos}</dd></div>
        </dl>
        ${motivoHTML}
        ${accion}
      </li>`;
  }

  function pintar() {
    const cuentas = { VIGENTES: 0, REVOCADAS: 0, FINALIZADAS: 0, TODAS: convocatorias.length };
    convocatorias.forEach((convocatoria) => { cuentas[grupo(convocatoria)] += 1; });
    document.querySelectorAll("[data-cuenta]").forEach((nodo) => { nodo.textContent = cuentas[nodo.dataset.cuenta]; });
    if (!(filtro in cuentas)) filtro = "VIGENTES";
    filtros.forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.estado === filtro)));

    const termino = buscador.value.trim().toLocaleLowerCase("es");
    const visibles = convocatorias.filter((convocatoria) =>
      (filtro === "TODAS" || grupo(convocatoria) === filtro)
      && (!termino || `${convocatoria.titulo} ${convocatoria.empresa ? convocatoria.empresa.razon_social : ""}`
        .toLocaleLowerCase("es").includes(termino)));
    lista.innerHTML = visibles.length
      ? visibles.map(tarjeta).join("")
      : '<li class="sl-empty">No hay convocatorias que coincidan.</li>';
  }

  async function cargar() {
    try {
      convocatorias = SL.datos(await sb.from("convocatoria")
        .select("id, titulo, categoria, ubicacion, fecha, hora_inicio, hora_fin, remuneracion, estado, plazas_totales, plazas_disponibles, candidatos, motivo_cancelacion, revocada_por_plataforma, cancelada_en, created_at, empresa(razon_social, estado_validacion)")
        .order("fecha", { ascending: false })
        .limit(300));
      pintar();
    } catch (error) {
      console.error(error);
      lista.innerHTML = '<li class="sl-empty">No fue posible cargar las convocatorias.</li>';
    }
  }

  filtros.forEach((boton) => boton.addEventListener("click", () => {
    filtro = boton.dataset.estado;
    const url = new URL(window.location.href);
    url.searchParams.set("estado", filtro);
    window.history.replaceState(null, "", url);
    avisar("");
    pintar();
  }));
  buscador.addEventListener("input", pintar);

  // ---------- Revocar ----------
  lista.addEventListener("click", (event) => {
    const boton = event.target.closest("[data-revocar]");
    if (!boton) return;
    pendiente = convocatorias.find((item) => String(item.id) === boton.dataset.revocar);
    if (!pendiente) return;
    document.querySelector("#admin-dialog-title").textContent = "Revocar convocatoria";
    document.querySelector("#admin-dialog-text").textContent =
      `«${pendiente.titulo}» de ${pendiente.empresa ? pendiente.empresa.razon_social : "la empresa"} dejará de estar disponible. `
      + "Se notificará a los postulantes, a los seleccionados y a la empresa. Esta acción no se puede deshacer.";
    motivo.value = "";
    document.querySelector("#admin-dialog-count").textContent = "0";
    errorDialogo.hidden = true;
    botonConfirmar.textContent = "Revocar";
    botonConfirmar.className = "admin-btn admin-btn--danger";
    dialogo.showModal();
    motivo.focus();
  });

  motivo.addEventListener("input", () => {
    document.querySelector("#admin-dialog-count").textContent = String(motivo.value.length);
  });
  document.querySelector("#admin-dialog-cancel").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", () => { pendiente = null; });

  formDialogo.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!pendiente) return;
    const convocatoria = pendiente;
    const texto = motivo.value.trim();
    if (!texto) {
      errorDialogo.textContent = "Escribe el motivo: los postulantes y la empresa lo verán.";
      errorDialogo.hidden = false;
      motivo.focus();
      return;
    }
    botonConfirmar.disabled = true;
    try {
      const resultado = SL.datos(await sb.rpc("admin_revocar_convocatoria", {
        p_convocatoria: convocatoria.id,
        p_motivo: texto
      }));
      dialogo.close();
      avisar(`«${convocatoria.titulo}» quedó revocada. Trabajadores notificados: ${resultado.notificados}.`);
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
