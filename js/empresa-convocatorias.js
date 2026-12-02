// Empresa · Convocatorias: gestión de las convocatorias publicadas (RF-14) y
// calificación post-servicio de los trabajadores seleccionados (RF-23).

const body = document.querySelector("#postings-body");
const notice = document.querySelector("#postings-notice");
const ratingDialog = document.querySelector("#rating-dialog");
const ratingForm = document.querySelector("#rating-form");
const workerSelect = document.querySelector("#rating-worker");
const ratingError = document.querySelector("#rating-error");
const ratingSubtitle = document.querySelector("#rating-subtitle");

let ctx = null;
let postings = [];
let ratingPosting = null;
let ratingCandidates = [];

function showNotice(title, text) {
  document.querySelector("#postings-notice-title").textContent = title;
  document.querySelector("#postings-notice-text").textContent = text;
  notice.hidden = false;
  notice.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// Una convocatoria se califica cuando ya se prestó el servicio y tiene seleccionados
const canRate = (posting) => posting.estado !== "CANCELADA"
  && SL.convocatoriaTerminada(posting) && posting.plazas_totales - posting.plazas_disponibles > 0;

function renderRows() {
  body.innerHTML = postings.map((posting) => {
    const cat = SL.categoria(posting.categoria);
    const state = SL.estadoConvocatoria(posting);
    const covered = posting.plazas_totales - posting.plazas_disponibles;
    const percent = Math.min(100, (covered / posting.plazas_totales) * 100);
    const actions = [`<a href="candidatos.html?id=${posting.id}" class="action-btn action-btn--primary">Candidatos</a>`];
    // Solo se edita antes de que empiece el servicio
    if (state.clave === "active" || state.clave === "closed") {
      actions.push(`<a href="editar-convocatoria.html?id=${posting.id}" class="action-btn action-btn--edit">Editar</a>`);
    }
    if (canRate(posting)) {
      actions.push(`<button type="button" class="action-btn action-btn--rate" data-rate="${posting.id}">Calificar</button>`);
    }
    if (SL.puedeRevocar(posting)) {
      actions.push(`<button type="button" class="action-btn action-btn--revoke" data-revoke="${posting.id}">Revocar</button>`);
    }
    const revokedReason = state.clave === "revoked" && posting.motivo_cancelacion
      ? `<small class="company-revoked-reason">${posting.revocada_por_plataforma ? "Revocada por Smart Logistics. " : ""}Motivo: ${SL.escapeHTML(posting.motivo_cancelacion)}</small>`
      : "";
    return `
      <tr data-id="${posting.id}">
        <td class="company-event-name">
          <span class="company-icon${posting.categoria === "EVENTO" ? " company-icon--event" : ""}" aria-hidden="true">${cat.icon}</span>
          <div>
            <strong>${SL.escapeHTML(posting.titulo)}</strong>
            <small>${SL.escapeHTML(posting.ubicacion)}${posting.creador ? ` · Creada por ${SL.escapeHTML(SL.nombreCompleto(posting.creador))}` : ""}</small>
            ${revokedReason}
          </div>
        </td>
        <td><span class="company-tag company-tag--soft-${cat.color}">${cat.label}</span></td>
        <td class="company-date">${SL.fecha(posting.fecha)}</td>
        <td>
          <div class="company-vacancies"><strong>${covered}</strong><span>/${posting.plazas_totales}</span></div>
          <div class="scale" aria-label="${covered} de ${posting.plazas_totales} plazas cubiertas"><span style="width: ${percent}%;"></span></div>
        </td>
        <td><a class="company-count" href="candidatos.html?id=${posting.id}"><span aria-hidden="true">👥</span>${posting.candidatos}</a></td>
        <td><span class="status-pill status-pill--${state.clave}"><span aria-hidden="true">•</span> ${state.label}</span></td>
        <td class="company-actions">${actions.join("")}</td>
      </tr>`;
  }).join("");
  document.querySelector("#postings-count").textContent =
    `${postings.length} ${postings.length === 1 ? "convocatoria publicada" : "convocatorias publicadas"}`;
  document.querySelector("#postings-empty").hidden = postings.length > 0;
}

// ---------- Calificación post-servicio (RF-23) ----------
document.querySelectorAll(".star-input").forEach((group) => {
  const criterion = group.dataset.criterion;
  const options = group.querySelector(".star-input__options");
  for (let value = 1; value <= 5; value += 1) {
    const id = `${criterion}-${value}`;
    options.insertAdjacentHTML("beforeend",
      `<input type="radio" id="${id}" name="${criterion}" value="${value}">
       <label for="${id}" title="${value} de 5"><span aria-hidden="true">★</span><span class="visually-hidden">${value} de 5</span></label>`);
  }
});

async function loadRatingCandidates(posting) {
  ratingCandidates = await sb.from("postulacion")
    .select("id, id_trabajador, trabajador(perfil(nombres, apellidos)), calificacion(id)")
    .eq("id_convocatoria", posting.id)
    .eq("estado", "SELECCIONADO")
    .order("created_at")
    .then(SL.datos);
  workerSelect.replaceChildren(new Option("Selecciona un trabajador", "", true, true));
  workerSelect.options[0].disabled = true;
  let pending = 0;
  ratingCandidates.forEach((application) => {
    const rated = Array.isArray(application.calificacion) ? application.calificacion.length > 0 : Boolean(application.calificacion);
    const name = SL.nombreCompleto(application.trabajador.perfil);
    const option = new Option(rated ? `${name} (ya calificado)` : name, application.id);
    option.disabled = rated;
    if (!rated) pending += 1;
    workerSelect.append(option);
  });
  return pending;
}

body.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-rate]");
  if (!button) return;
  ratingPosting = postings.find((posting) => String(posting.id) === button.dataset.rate);
  button.disabled = true;
  try {
    const pending = await loadRatingCandidates(ratingPosting);
    if (!pending) {
      showNotice("Servicio calificado", "Ya calificaste a todos los trabajadores seleccionados en esta convocatoria.");
      return;
    }
    ratingForm.reset();
    ratingError.hidden = true;
    ratingSubtitle.textContent = `${ratingPosting.titulo} · ${SL.fecha(ratingPosting.fecha)}`;
    ratingDialog.showModal();
  } catch (error) {
    showNotice("No se pudo abrir la calificación", SL.mensajeError(error));
  } finally {
    button.disabled = false;
  }
});

document.querySelectorAll("[data-close-rating]").forEach((button) => {
  button.addEventListener("click", () => ratingDialog.close());
});

ratingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(ratingForm);
  const missing = [];
  if (!workerSelect.value) missing.push("el trabajador");
  ["puntualidad", "eficiencia", "actitud"].forEach((criterion) => {
    if (!data.get(criterion)) missing.push(criterion);
  });
  if (missing.length) {
    ratingError.textContent = `Falta calificar: ${missing.join(", ")}. Todos los criterios son obligatorios.`;
    ratingError.hidden = false;
    return;
  }

  const submit = ratingForm.querySelector('[type="submit"]');
  submit.disabled = true;
  const workerName = workerSelect.selectedOptions[0].textContent;
  const { data: score, error } = await sb.rpc("calificar", {
    p_postulacion: Number(workerSelect.value),
    p_rol: data.get("role") === "coordinador" ? "COORDINADOR" : "LOGISTICA",
    p_puntualidad: Number(data.get("puntualidad")),
    p_eficiencia: Number(data.get("eficiencia")),
    p_actitud: Number(data.get("actitud")),
    p_comentario: document.querySelector("#rating-comment").value.trim() || null
  });
  submit.disabled = false;
  if (error) {
    ratingError.textContent = SL.mensajeError(error);
    ratingError.hidden = false;
    return;
  }
  ratingDialog.close();
  showNotice("Calificación registrada", `${workerName} recibió un puntaje de ${SL.calificacion(score)} y su reputación se actualizó.`);
});

// ---------- Revocar convocatoria ----------
const revokeDialog = document.querySelector("#revoke-dialog");
const revokeForm = document.querySelector("#revoke-form");
const revokeReason = document.querySelector("#revoke-reason");
const revokeError = document.querySelector("#revoke-error");
const revokeImpact = document.querySelector("#revoke-impact");
let revokePosting = null;

function plural(count, singular, pluralText) {
  return `${count} ${count === 1 ? singular : pluralText}`;
}

async function describeImpact(posting) {
  const applications = await sb.from("postulacion")
    .select("estado")
    .eq("id_convocatoria", posting.id)
    .in("estado", ["EN_REVISION", "SELECCIONADO"])
    .then(SL.datos);
  const selected = applications.filter((application) => application.estado === "SELECCIONADO").length;
  const inReview = applications.length - selected;
  if (!applications.length) return "Nadie se ha postulado todavía: no hay trabajadores afectados.";
  const parts = [];
  if (selected) parts.push(plural(selected, "trabajador seleccionado", "trabajadores seleccionados"));
  if (inReview) parts.push(plural(inReview, "postulación en revisión", "postulaciones en revisión"));
  return `Se notificará a ${parts.join(" y ")}. Sus postulaciones quedarán como revocadas.`;
}

body.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-revoke]");
  if (!button) return;
  revokePosting = postings.find((posting) => String(posting.id) === button.dataset.revoke);
  if (!revokePosting) return;
  revokeForm.reset();
  revokeError.hidden = true;
  document.querySelector("#revoke-name").textContent = `${revokePosting.titulo} · ${SL.fecha(revokePosting.fecha)}`;
  revokeImpact.textContent = "Calculando a quiénes afecta…";
  revokeDialog.showModal();
  revokeReason.focus();
  try {
    revokeImpact.textContent = await describeImpact(revokePosting);
  } catch (error) {
    revokeImpact.textContent = "No fue posible calcular a quiénes afecta; igual se notificará a todos los postulantes.";
  }
});

document.querySelectorAll("[data-close-revoke]").forEach((button) => {
  button.addEventListener("click", () => revokeDialog.close());
});

revokeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const reason = revokeReason.value.trim();
  if (!reason) {
    revokeError.textContent = "Escribe el motivo: los postulantes lo verán.";
    revokeError.hidden = false;
    revokeReason.focus();
    return;
  }
  const submit = document.querySelector("#revoke-submit");
  submit.disabled = true;
  const { data, error } = await sb.rpc("revocar_convocatoria", {
    p_convocatoria: revokePosting.id,
    p_motivo: reason
  });
  submit.disabled = false;
  if (error) {
    revokeError.textContent = SL.mensajeError(error);
    revokeError.hidden = false;
    return;
  }
  revokeDialog.close();
  const notified = Number(data && data.notificados) || 0;
  showNotice("Convocatoria revocada", notified
    ? `«${revokePosting.titulo}» se revocó y ${plural(notified, "trabajador fue notificado", "trabajadores fueron notificados")}.`
    : `«${revokePosting.titulo}» se revocó. No había trabajadores postulados.`);
  try {
    postings = await Empresa.convocatorias(ctx.empresa.id);
    renderRows();
  } catch (reloadError) {
    console.error(reloadError);
  }
});

// ---------- Carga inicial ----------
(async () => {
  ctx = await SL.iniciarPanel("EMPRESA");
  try {
    postings = await Empresa.convocatorias(ctx.empresa.id);
    renderRows();
    const params = new URLSearchParams(window.location.search);
    if (params.get("publicada")) {
      showNotice("Convocatoria publicada", "Los trabajadores ya pueden verla y postularse.");
    } else if (params.get("editada")) {
      showNotice("Cambios guardados", "La convocatoria se actualizó correctamente.");
    }
  } catch (error) {
    console.error("No fue posible cargar las convocatorias.", error);
    document.querySelector("#postings-count").textContent = SL.mensajeError(error);
  }
})();
