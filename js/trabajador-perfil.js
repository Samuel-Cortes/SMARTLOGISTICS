// Trabajador · Mi perfil: consulta (RF-08), edición de datos y habilidades
// (RF-09), certificaciones, reputación por rol (RF-24) y experiencia reciente.

const profileEditorDialog = document.querySelector("#profile-editor-dialog");
const profileEditorForm = document.querySelector("#profile-editor-form");
const profileEditorError = document.querySelector("#profile-editor-error");
const profileFields = {
  firstName: document.querySelector("#edit-first-name"),
  lastName: document.querySelector("#edit-last-name"),
  role: document.querySelector("#edit-role"),
  location: document.querySelector("#edit-location"),
  phone: document.querySelector("#edit-phone")
};
const skillsEditorDialog = document.querySelector("#skills-editor-dialog");
const skillsEditorList = document.querySelector("#skills-editor-list");
const skillsEditorError = document.querySelector("#skills-editor-error");
const newSkillInput = document.querySelector("#new-skill");
const profileSkillList = document.querySelector("#profile-skill-list");
const reputationDetailsDialog = document.querySelector("#reputation-details-dialog");

let ctx = null;
let contact = {};
let savedSkills = [];
let editedSkills = [];
let certificaciones = [];
let catalogo = [];

// ---------- Pintar el perfil ----------
function renderProfile() {
  const { perfil, trabajador } = ctx;
  const values = SL.indicadores(trabajador);
  document.querySelector("#profile-full-name").textContent = SL.nombreCompleto(perfil);
  SL.pintarAvatar(document.querySelector("#profile-avatar"), perfil);
  SL.llenarCampos({
    ...values,
    cargo: trabajador.cargo,
    ubicacion: trabajador.ubicacion || "Sin ubicación",
    email: contact.email || ctx.user.email,
    celular: contact.celular || "Sin número"
  });
  document.querySelector("#reputation-score-badge").setAttribute("aria-label", `${values.global} de 5`);

  // Barras de indicadores (escala relativa para el diseño)
  const bars = {
    puntualidad: Number(trabajador.puntualidad_pct) || 0,
    trabajos: Math.min(100, (trabajador.trabajos_realizados || 0)),
    empresas: Math.min(100, (trabajador.empresas_colaboradoras || 0) * 3),
    anios: Math.min(100, (trabajador.anios_experiencia || 0) * 10)
  };
  document.querySelectorAll("[data-barra]").forEach((bar) => {
    bar.style.width = `${bars[bar.dataset.barra]}%`;
  });

  // Nombre y cargo también en el menú lateral
  const identity = document.querySelector(".sidebar__identity");
  if (identity) {
    identity.children[0].textContent = SL.nombreCompleto(perfil);
    identity.children[1].textContent = trabajador.cargo;
  }
}

function renderSkills(list, skills, removable) {
  list.replaceChildren();
  if (!skills.length && !removable) {
    const empty = document.createElement("li");
    empty.textContent = "Aún no agregas habilidades.";
    list.append(empty);
    return;
  }
  skills.forEach((skill, index) => {
    const item = document.createElement("li");
    item.textContent = skill;
    if (removable) {
      const removeButton = document.createElement("button");
      removeButton.className = "skills-editor__remove";
      removeButton.type = "button";
      removeButton.setAttribute("aria-label", `Quitar ${skill}`);
      removeButton.textContent = "×";
      removeButton.addEventListener("click", () => {
        editedSkills.splice(index, 1);
        renderSkills(skillsEditorList, editedSkills, true);
      });
      item.append(removeButton);
    }
    list.append(item);
  });
}

function renderRecentJobs(jobs) {
  const list = document.querySelector("#recent-job-list");
  if (!jobs.length) {
    list.innerHTML = '<li class="sl-empty">Tu experiencia aparecerá aquí cuando una empresa califique tu servicio.</li>';
    return;
  }
  list.innerHTML = jobs.map((job) => {
    const cat = SL.categoria(job.categoria);
    const rating = job.calificacion == null ? "—" : SL.calificacion(job.calificacion);
    return `
      <li>
        <span class="recent-job__icon" aria-hidden="true">${cat.icon}</span>
        <div><strong>${SL.escapeHTML(job.evento)}</strong><span>${SL.escapeHTML(job.empresa)} · ${SL.fecha(job.fecha)}</span></div>
        <span class="recent-job__rating" aria-label="Calificación ${rating} de 5"><span aria-hidden="true">★★★★★</span> <span class="recent-job__rating-value">${rating}</span></span>
      </li>`;
  }).join("");
}

// ---------- Editar habilidades ----------
document.querySelector("#open-skills-editor").addEventListener("click", () => {
  editedSkills = [...savedSkills];
  renderSkills(skillsEditorList, editedSkills, true);
  skillsEditorError.hidden = true;
  newSkillInput.value = "";
  skillsEditorDialog.showModal();
  newSkillInput.focus();
});

document.querySelector("#skills-add-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const skill = newSkillInput.value.trim();
  if (!skill) {
    newSkillInput.focus();
    return;
  }
  if (editedSkills.some((existing) => existing.toLocaleLowerCase("es") === skill.toLocaleLowerCase("es"))) {
    skillsEditorError.textContent = "Esa habilidad ya está en la lista.";
    skillsEditorError.hidden = false;
    newSkillInput.focus();
    return;
  }
  editedSkills.push(skill);
  renderSkills(skillsEditorList, editedSkills, true);
  skillsEditorError.hidden = true;
  newSkillInput.value = "";
  newSkillInput.focus();
});

[document.querySelector("#close-skills-editor"), document.querySelector("#cancel-skills-edit")].forEach((button) => {
  button.addEventListener("click", () => skillsEditorDialog.close());
});

document.querySelector("#save-skills").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  const { error } = await sb.rpc("guardar_habilidades", { p_habilidades: editedSkills });
  button.disabled = false;
  if (error) {
    skillsEditorError.textContent = SL.mensajeError(error);
    skillsEditorError.hidden = false;
    return;
  }
  savedSkills = [...editedSkills];
  renderSkills(profileSkillList, savedSkills, false);
  skillsEditorDialog.close();
});

// ---------- Certificaciones ----------
const TIPOS_ARCHIVO = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
const certList = document.querySelector("#cert-list");
const certError = document.querySelector("#certs-error");
const certNotice = document.querySelector("#certs-notice");
const certDialog = document.querySelector("#cert-editor-dialog");
const certForm = document.querySelector("#cert-editor-form");
const certFormError = document.querySelector("#cert-editor-error");
const certFields = {
  type: document.querySelector("#cert-type"),
  name: document.querySelector("#cert-name"),
  entity: document.querySelector("#cert-entity"),
  issued: document.querySelector("#cert-issued"),
  expires: document.querySelector("#cert-expires"),
  file: document.querySelector("#cert-file")
};
const hoyColombia = () => SL.ahoraColombia().slice(0, 10);

function mostrarErrorCert(texto) {
  certError.textContent = texto || "";
  certError.hidden = !texto;
}

function avisoCert(titulo, texto) {
  document.querySelector("#certs-notice-title").textContent = titulo;
  document.querySelector("#certs-notice-text").textContent = texto;
  certNotice.hidden = false;
}

function estadoCert(cert) {
  if (!SL.certificacionVigente(cert)) return { clave: "expired", label: "Vencida" };
  if (cert.fecha_vencimiento) {
    const limite = new Date(`${hoyColombia()}T00:00:00`);
    limite.setDate(limite.getDate() + 30);
    if (new Date(`${cert.fecha_vencimiento}T00:00:00`) <= limite) return { clave: "soon", label: "Vence pronto" };
  }
  return { clave: "valid", label: "Vigente" };
}

function renderCertificaciones() {
  document.querySelector("#profile-cert-badge").hidden = SL.certificacionesVigentes(certificaciones).length === 0;
  if (!certificaciones.length) {
    certList.innerHTML = '<li class="sl-empty">Aún no agregas certificaciones. Súbelas para destacar ante las empresas.</li>';
    return;
  }
  const iconos = Object.fromEntries(catalogo.map((tipo) => [tipo.codigo, tipo.icono]));
  certList.innerHTML = certificaciones.map((cert) => {
    const estado = estadoCert(cert);
    const vence = cert.fecha_vencimiento ? `Vence: ${SL.fecha(cert.fecha_vencimiento)}` : "Sin vencimiento";
    return `
      <li class="cert-item cert-item--${estado.clave}">
        <span class="cert-item__icon" aria-hidden="true">${iconos[cert.tipo] || "🎓"}</span>
        <div class="cert-item__body">
          <strong>${SL.escapeHTML(cert.nombre)}</strong>
          <span>${SL.escapeHTML(cert.entidad)}</span>
          <span>Expedida: ${SL.fecha(cert.fecha_expedicion)} · ${vence}</span>
          <span class="cert-tag cert-tag--${estado.clave}">${estado.label}</span>
          <div class="cert-item__actions">
            <button type="button" data-ver-cert="${cert.id}">Ver archivo</button>
            <button class="cert-item__delete" type="button" data-borrar-cert="${cert.id}">Eliminar</button>
          </div>
        </div>
      </li>`;
  }).join("");
}

async function cargarCertificaciones() {
  certificaciones = await sb.from("certificacion").select("*").eq("id_trabajador", ctx.uid)
    .order("created_at", { ascending: false }).then(SL.datos);
  // Primero las vigentes
  certificaciones.sort((a, b) => Number(SL.certificacionVigente(b)) - Number(SL.certificacionVigente(a)));
  renderCertificaciones();
}

function actualizarPistaNombre() {
  const esOtra = certFields.type.value === "OTRA";
  certFields.name.required = esOtra;
  document.querySelector("#cert-name-hint").textContent = esOtra
    ? "(obligatorio)"
    : "(opcional: por ejemplo «Licencia C2» o «Curso avanzado»)";
}

document.querySelector("#open-cert-editor").addEventListener("click", () => {
  certForm.reset();
  certFields.type.replaceChildren(new Option("Selecciona el tipo", ""),
    ...catalogo.map((tipo) => new Option(`${tipo.icono} ${tipo.nombre}`, tipo.codigo)));
  certFields.type.options[0].disabled = true;
  certFields.type.options[0].selected = true;
  certFields.issued.max = hoyColombia();
  certFields.expires.min = hoyColombia();
  actualizarPistaNombre();
  certFormError.hidden = true;
  certDialog.showModal();
  certFields.type.focus();
});

certFields.type.addEventListener("change", actualizarPistaNombre);
certDialog.querySelectorAll("[data-close-cert]").forEach((button) => {
  button.addEventListener("click", () => certDialog.close());
});

function validarCertificacion() {
  const hoy = hoyColombia();
  const archivo = certFields.file.files[0];
  if (!certFields.type.value) return [certFields.type, "Elige el tipo de certificación."];
  if (certFields.type.value === "OTRA" && certFields.name.value.trim().length < 3) return [certFields.name, "Escribe el nombre de la certificación."];
  if (certFields.entity.value.trim().length < 2) return [certFields.entity, "Indica la entidad que expidió la certificación."];
  if (!certFields.issued.value) return [certFields.issued, "Indica la fecha de expedición."];
  if (certFields.issued.value > hoy) return [certFields.issued, "La fecha de expedición no puede ser futura."];
  if (certFields.expires.value && certFields.expires.value < hoy) return [certFields.expires, "Esta certificación ya está vencida: carga una vigente."];
  if (certFields.expires.value && certFields.expires.value < certFields.issued.value) return [certFields.expires, "La fecha de vencimiento no puede ser anterior a la de expedición."];
  if (!archivo) return [certFields.file, "Adjunta el archivo del certificado."];
  if (!TIPOS_ARCHIVO[archivo.type]) return [certFields.file, "Formato no válido: carga el certificado en PDF, JPG o PNG."];
  if (archivo.size > 5 * 1024 * 1024) return [certFields.file, "El archivo supera el tamaño máximo de 5 MB."];
  return null;
}

certForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const invalido = validarCertificacion();
  if (invalido) {
    certFormError.textContent = invalido[1];
    certFormError.hidden = false;
    invalido[0].focus();
    return;
  }
  certFormError.hidden = true;
  const archivo = certFields.file.files[0];
  const ruta = `${ctx.uid}/${certFields.type.value.toLowerCase()}-${Date.now()}.${TIPOS_ARCHIVO[archivo.type]}`;
  const submit = certForm.querySelector('[type="submit"]');
  submit.disabled = true;
  submit.textContent = "Subiendo…";
  try {
    const { error: errorSubida } = await sb.storage.from("certificaciones").upload(ruta, archivo, { contentType: archivo.type });
    if (errorSubida) throw errorSubida;
    const { error } = await sb.rpc("registrar_certificacion", {
      p_tipo: certFields.type.value,
      p_nombre: certFields.name.value.trim(),
      p_entidad: certFields.entity.value.trim(),
      p_fecha_expedicion: certFields.issued.value,
      p_fecha_vencimiento: certFields.expires.value || null,
      p_ruta: ruta,
      p_nombre_archivo: archivo.name,
      p_tamano_bytes: archivo.size
    });
    if (error) {
      // Si la base de datos la rechaza, el archivo no queda huérfano
      await sb.storage.from("certificaciones").remove([ruta]);
      throw error;
    }
    certDialog.close();
    mostrarErrorCert("");
    await cargarCertificaciones();
    avisoCert("Certificación agregada", "Las empresas ya la ven en tu perfil de candidato.");
  } catch (error) {
    console.error(error);
    certFormError.textContent = SL.mensajeError(error);
    certFormError.hidden = false;
  } finally {
    submit.disabled = false;
    submit.textContent = "Guardar certificación";
  }
});

certList.addEventListener("click", async (event) => {
  const ver = event.target.closest("[data-ver-cert]");
  const borrar = event.target.closest("[data-borrar-cert]");
  if (!ver && !borrar) return;
  mostrarErrorCert("");
  certNotice.hidden = true;
  const id = ver ? ver.dataset.verCert : borrar.dataset.borrarCert;
  const cert = certificaciones.find((item) => String(item.id) === id);
  if (!cert) return;

  if (ver) {
    // Enlace firmado de 5 minutos (el bucket es privado)
    const { data, error } = await sb.storage.from("certificaciones").createSignedUrl(cert.ruta, 300);
    if (error) {
      mostrarErrorCert(SL.mensajeError(error));
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener");
    return;
  }

  if (!window.confirm(`¿Eliminar la certificación «${cert.nombre}»? Las empresas dejarán de verla.`)) return;
  borrar.disabled = true;
  const { data: ruta, error } = await sb.rpc("eliminar_certificacion", { p_id: cert.id });
  if (error) {
    borrar.disabled = false;
    mostrarErrorCert(SL.mensajeError(error));
    return;
  }
  const { error: errorArchivo } = await sb.storage.from("certificaciones").remove([ruta]);
  if (errorArchivo) console.warn("No se pudo borrar el archivo de la certificación.", errorArchivo);
  await cargarCertificaciones();
  avisoCert("Certificación eliminada", `«${cert.nombre}» ya no aparece en tu perfil.`);
});

// ---------- Detalle de reputación ----------
document.querySelector("#open-reputation-details").addEventListener("click", () => reputationDetailsDialog.showModal());
document.querySelector("#close-reputation-details").addEventListener("click", () => reputationDetailsDialog.close());

// ---------- Editar perfil ----------
document.querySelector("#open-profile-editor").addEventListener("click", () => {
  profileFields.firstName.value = ctx.perfil.nombres;
  profileFields.lastName.value = ctx.perfil.apellidos;
  profileFields.role.value = ctx.trabajador.cargo;
  profileFields.location.value = ctx.trabajador.ubicacion || "";
  profileFields.phone.value = contact.celular || "";
  profileEditorError.hidden = true;
  profileEditorDialog.showModal();
  profileFields.firstName.focus();
});

[document.querySelector("#close-profile-editor"), document.querySelector("#cancel-profile-edit")].forEach((button) => {
  button.addEventListener("click", () => profileEditorDialog.close());
});

profileEditorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!profileEditorForm.reportValidity()) return;
  const values = Object.fromEntries(Object.entries(profileFields).map(([key, input]) => [key, input.value.trim()]));
  if (Object.values(values).some((value) => !value)) return;

  const submit = profileEditorForm.querySelector('[type="submit"]');
  submit.disabled = true;
  const { error } = await sb.rpc("actualizar_perfil_trabajador", {
    p_nombres: values.firstName,
    p_apellidos: values.lastName,
    p_cargo: values.role,
    p_ubicacion: values.location,
    p_celular: values.phone
  });
  submit.disabled = false;
  if (error) {
    profileEditorError.textContent = SL.mensajeError(error);
    profileEditorError.hidden = false;
    return;
  }
  ctx.perfil.nombres = values.firstName;
  ctx.perfil.apellidos = values.lastName;
  ctx.trabajador.cargo = values.role;
  ctx.trabajador.ubicacion = values.location;
  contact.celular = values.phone;
  renderProfile();
  profileEditorDialog.close();
});

// ---------- Carga inicial ----------
(async () => {
  ctx = await SL.iniciarPanel("TRABAJADOR");
  try {
    const [contactRow, skills, jobs, tipos] = await Promise.all([
      sb.from("contacto").select("*").eq("id", ctx.uid).maybeSingle().then(SL.datos),
      sb.from("trabajador_habilidad").select("orden, habilidad(nombre)").eq("id_trabajador", ctx.uid).then(SL.datos),
      sb.from("historial_laboral").select("*").eq("id_trabajador", ctx.uid)
        .order("fecha", { ascending: false }).limit(3).then(SL.datos),
      SL.catalogoCertificaciones()
    ]);
    catalogo = tipos;
    contact = contactRow || {};
    savedSkills = SL.ordenar(skills).map((row) => row.habilidad.nombre);
    renderProfile();
    renderSkills(profileSkillList, savedSkills, false);
    renderRecentJobs(jobs);
    await cargarCertificaciones();
  } catch (error) {
    console.error("No fue posible cargar el perfil.", error);
    SL.mostrarErrorGlobal(SL.mensajeError(error));
  }
})();
