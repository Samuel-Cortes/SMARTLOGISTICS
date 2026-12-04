// Superadmin · Inicio: indicadores de la plataforma, empresas recientes y
// bitácora de auditoría.

(async () => {
  await Admin.iniciar();

  const listaEmpresas = document.querySelector("#admin-empresas");
  const listaAuditoria = document.querySelector("#admin-auditoria");

  const [resumen, empresas, auditoria] = await Promise.allSettled([
    sb.rpc("admin_resumen").then(SL.datos),
    sb.rpc("admin_empresas_recientes", { p_limite: 8 }).then(SL.datos),
    sb.from("auditoria_admin").select("id, accion, entidad, id_entidad, detalle, created_at")
      .order("created_at", { ascending: false }).limit(12).then(SL.datos)
  ]);

  if (resumen.status === "fulfilled") {
    const valores = {};
    Object.entries(resumen.value).forEach(([clave, valor]) => {
      valores[clave] = Number(valor).toLocaleString("es-CO");
    });
    SL.llenarCampos(valores);
    document.querySelector("#admin-pendientes").hidden = !Number(resumen.value.empresas_pendientes);
    document.querySelector("#admin-documentos").hidden = !Number(resumen.value.documentos_pendientes);
  } else {
    console.error(resumen.reason);
    SL.mostrarErrorGlobal("No fue posible cargar los indicadores.");
  }

  if (empresas.status === "fulfilled") {
    listaEmpresas.innerHTML = empresas.value.length
      ? empresas.value.map((empresa) => `
        <li class="admin-item">
          <span class="admin-item__icon" aria-hidden="true">${SL.icono("building-2")}</span>
          <div class="admin-item__body">
            <strong>${SL.escapeHTML(empresa.razon_social)}${Admin.etiquetaEstado(empresa.estado_validacion)}${empresa.verificada ? ' <span class="admin-tag admin-tag--ok">Verificada</span>' : ""}</strong>
            <span>${SL.escapeHTML([empresa.sector, empresa.ciudad].filter(Boolean).join(", "))}</span>
            <span>${SL.escapeHTML(empresa.correo || "Sin correo")}</span>
          </div>
          <div class="admin-item__meta">
            <span>${SL.fecha(empresa.created_at)}</span>
            <span>${empresa.coordinadores} coord., ${empresa.convocatorias} conv.</span>
          </div>
        </li>`).join("")
      : '<li class="sl-empty">Aún no hay empresas registradas.</li>';
  } else {
    console.error(empresas.reason);
    listaEmpresas.innerHTML = '<li class="sl-empty">No fue posible cargar las empresas.</li>';
  }

  if (auditoria.status === "fulfilled") {
    listaAuditoria.innerHTML = auditoria.value.length
      ? auditoria.value.map((registro) => `
        <li class="admin-item">
          <div class="admin-item__body">
            <strong>${SL.escapeHTML(Admin.accion(registro.accion))}</strong>
            ${registro.detalle && registro.detalle.razon_social ? `<span>${SL.escapeHTML(registro.detalle.razon_social)}</span>` : ""}
            <span>${SL.escapeHTML(Admin.fechaHora(registro.created_at))}</span>
          </div>
        </li>`).join("")
      : '<li class="sl-empty">Sin registros todavía.</li>';
  } else {
    console.error(auditoria.reason);
    listaAuditoria.innerHTML = '<li class="sl-empty">No fue posible cargar la bitácora.</li>';
  }
})();
