/* ============================================================
   app.js — Controlador principal de Sorteo Pro
   Orquesta estado, navegación entre vistas, formularios,
   importación/exportación y el flujo de sorteo. No contiene
   lógica de persistencia ni del algoritmo: delega en storage.js,
   excel.js, raffle.js y charts.js (separación de responsabilidades).
   ============================================================ */

/* Títulos del topbar según la vista activa */
const VIEW_TITLES = {
  dashboard: ['Dashboard', 'Resumen general del sorteo'],
  participants: ['Participantes', 'Administra a las personas inscritas'],
  raffle: ['Sorteo', 'Selecciona al ganador de forma ponderada'],
  history: ['Historial', 'Sorteos realizados anteriormente'],
  stats: ['Estadísticas', 'Análisis visual de los datos del sorteo'],
};

const App = {
  state: {
    participants: [],
    history: [],
    currentView: 'dashboard',
    search: '',
    sortBy: 'fecha_desc',
    editingId: null,
    pendingImport: [], // filas válidas listas para confirmar importación
    isDrawing: false,
  },

  /* ====================== INICIALIZACIÓN ====================== */

  init() {
    this.loadData();
    this.applyStoredTheme();
    this.bindNavigation();
    this.bindThemeToggle();
    this.bindMobileMenu();
    this.bindGlobalSearch();
    this.bindParticipantModal();
    this.bindImportModal();
    this.bindExportButtons();
    this.bindRaffleView();
    this.bindHistoryView();

    this.renderAll();
    this.hideLoader();
  },

  hideLoader() {
    const loader = document.getElementById('app-loader');
    if (loader) setTimeout(() => loader.classList.add('hidden'), 350);
  },

  loadData() {
    this.state.participants = Storage.getParticipants();
    this.state.history = Storage.getHistory();
  },

  renderAll() {
    this.renderDashboard();
    this.renderParticipants();
    this.renderHistory();
    this.renderStats();
  },

  /* ====================== TEMA (claro/oscuro) ====================== */

  applyStoredTheme() {
    const { theme } = Storage.getSettings();
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    this.updateThemeToggleLabel(resolved);
  },

  updateThemeToggleLabel(theme) {
    const label = document.getElementById('theme-toggle-label');
    const icon = document.getElementById('theme-toggle-icon');
    if (!label) return;
    label.textContent = theme === 'light' ? 'Modo claro' : 'Modo oscuro';
    icon.setAttribute('data-lucide', theme === 'light' ? 'sun' : 'moon');
    if (window.lucide) lucide.createIcons();
  },

  bindThemeToggle() {
    const toggle = document.getElementById('theme-toggle');
    toggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      Storage.saveSettings({ theme: next });
      this.updateThemeToggleLabel(next);
      // Los gráficos leen colores de las variables CSS, hay que redibujarlos
      ChartsModule.refreshTheme(this.state.participants, this.state.history);
    });
  },

  /* ====================== NAVEGACIÓN ====================== */

  bindNavigation() {
    document.querySelectorAll('.nav-item[data-view]').forEach((item) => {
      item.addEventListener('click', () => {
        this.switchView(item.dataset.view);
        this.closeMobileSidebar();
      });
    });
  },

  switchView(view) {
    this.state.currentView = view;
    document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach((el) => {
      el.classList.toggle('active', el.id === `view-${view}`);
    });

    const [title, sub] = VIEW_TITLES[view] || ['Sorteo Pro', ''];
    document.getElementById('topbar-title').textContent = title;
    document.querySelector('.topbar-sub').textContent = sub;

    if (view === 'stats') this.renderStats(); // asegura tamaños correctos de canvas al mostrarse
    if (view === 'raffle') this.resetRaffleStage();
  },

  bindMobileMenu() {
    const toggle = document.getElementById('menu-toggle');
    const overlay = document.getElementById('sidebar-overlay');
    toggle.addEventListener('click', () => {
      document.querySelector('.sidebar').classList.add('open');
      overlay.classList.add('show');
    });
    overlay.addEventListener('click', () => this.closeMobileSidebar());
  },

  closeMobileSidebar() {
    document.querySelector('.sidebar').classList.remove('open');
    document.getElementById('sidebar-overlay').classList.remove('show');
  },

  /* ====================== BÚSQUEDA GLOBAL ====================== */

  bindGlobalSearch() {
    // El buscador del topbar y el de la vista de participantes comparten estado.
    const inputs = [document.getElementById('global-search'), document.getElementById('global-search-2')];
    const handler = debounce((value) => {
      this.state.search = value.trim().toLowerCase();
      if (this.state.currentView !== 'participants') this.switchView('participants');
      this.renderParticipants();
    }, 220);

    inputs.forEach((input) => {
      input.addEventListener('input', () => {
        // Mantiene ambos campos sincronizados visualmente
        inputs.forEach((other) => { if (other !== input) other.value = input.value; });
        handler(input.value);
      });
    });
  },

  /* ====================== DASHBOARD ====================== */

  renderDashboard() {
    const { participants, history } = this.state;
    const totalTickets = participants.reduce((s, p) => s + p.tickets, 0);
    const lastWinner = history[0];

    document.getElementById('stat-total-participants').textContent = participants.length;
    document.getElementById('stat-total-tickets').textContent = totalTickets.toLocaleString('es-PE');
    document.getElementById('stat-total-draws').textContent = history.length;
    document.getElementById('stat-last-date').textContent = lastWinner
      ? formatDate(lastWinner.fecha, true)
      : 'Sin sorteos aún';

    const spotlight = document.getElementById('dashboard-winner-spotlight');
    if (lastWinner) {
      spotlight.innerHTML = `
        <div class="trophy">${ICONS.trophy}</div>
        <div>
          <div class="w-name">${escapeHtml(lastWinner.nombre)}</div>
          <div class="w-meta">${lastWinner.tickets} tickets · ${formatDate(lastWinner.fecha, true)}</div>
        </div>`;
    } else {
      spotlight.innerHTML = `<div class="empty-mini">Aún no se ha realizado ningún sorteo.</div>`;
    }

    // Mini ranking de los 5 participantes con más tickets (barra simple, sin Chart.js)
    const rankingEl = document.getElementById('dashboard-ranking');
    const top5 = [...participants].sort((a, b) => b.tickets - a.tickets).slice(0, 5);
    const maxTickets = top5[0]?.tickets || 1;
    if (top5.length === 0) {
      rankingEl.innerHTML = `<div class="empty-mini">Agrega participantes para ver el ranking.</div>`;
    } else {
      rankingEl.innerHTML = top5
        .map((p) => {
          const pct = Math.max(6, Math.round((p.tickets / maxTickets) * 100));
          return `
          <div style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;">
              <span style="font-weight:600;">${escapeHtml(p.nombre)}</span>
              <span style="color:var(--c-text-faint);font-family:var(--f-mono);">${p.tickets} tickets</span>
            </div>
            <div style="height:7px;border-radius:6px;background:var(--c-surface-3);overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:var(--gradient-brand);border-radius:6px;"></div>
            </div>
          </div>`;
        })
        .join('');
    }
  },

  /* ====================== PARTICIPANTES (CRUD) ====================== */

  getFilteredParticipants() {
    let list = [...this.state.participants];
    if (this.state.search) {
      list = list.filter(
        (p) =>
          p.nombre.toLowerCase().includes(this.state.search) ||
          p.codigo.toLowerCase().includes(this.state.search) ||
          (p.observaciones || '').toLowerCase().includes(this.state.search)
      );
    }
    switch (this.state.sortBy) {
      case 'tickets_desc': list.sort((a, b) => b.tickets - a.tickets); break;
      case 'tickets_asc': list.sort((a, b) => a.tickets - b.tickets); break;
      case 'nombre_asc': list.sort((a, b) => a.nombre.localeCompare(b.nombre)); break;
      case 'fecha_desc':
      default: list.sort((a, b) => new Date(b.fechaRegistro) - new Date(a.fechaRegistro));
    }
    return list;
  },

  renderParticipants() {
    const list = this.getFilteredParticipants();
    const container = document.getElementById('participants-list');
    const countEl = document.getElementById('participants-count');
    countEl.textContent = `${list.length} de ${this.state.participants.length} participante(s)`;

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          ${ICONS.ticketEmpty}
          <h4>${this.state.participants.length === 0 ? 'Aún no hay participantes' : 'Sin resultados'}</h4>
          <p>${this.state.participants.length === 0
            ? 'Agrega participantes manualmente o impórtalos desde un archivo Excel/CSV.'
            : 'Prueba con otro término de búsqueda o ajusta el orden.'}</p>
        </div>`;
      return;
    }

    container.innerHTML = list.map((p) => this.ticketTemplate(p)).join('');

    container.querySelectorAll('[data-action="edit"]').forEach((btn) => {
      btn.addEventListener('click', () => this.openParticipantModal(btn.dataset.id));
    });
    container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
      btn.addEventListener('click', () => this.confirmDeleteParticipant(btn.dataset.id));
    });
  },

  ticketTemplate(p) {
    return `
      <div class="ticket">
        <div class="ticket-stub">
          <span class="t-count">${p.tickets}</span>
          <span class="t-count-label">${p.tickets === 1 ? 'ticket' : 'tickets'}</span>
        </div>
        <div class="ticket-body">
          <div class="ticket-info">
            <div class="ticket-name">${escapeHtml(p.nombre)} <span class="ticket-code">${p.codigo}</span></div>
            ${p.observaciones ? `<div class="ticket-notes">${escapeHtml(p.observaciones)}</div>` : ''}
          </div>
          <div class="ticket-date">${formatDate(p.fechaRegistro)}</div>
          <div class="ticket-actions">
            <button class="btn btn-ghost btn-icon btn-sm" data-action="edit" data-id="${p.id}" title="Editar">${ICONS.edit}</button>
            <button class="btn btn-ghost btn-icon btn-sm" data-action="delete" data-id="${p.id}" title="Eliminar">${ICONS.trash}</button>
          </div>
        </div>
      </div>`;
  },

  bindParticipantModal() {
    document.getElementById('btn-new-participant').addEventListener('click', () => this.openParticipantModal());
    document.getElementById('btn-new-participant-2').addEventListener('click', () => this.openParticipantModal());
    document.getElementById('modal-participant-close').addEventListener('click', () => this.closeParticipantModal());
    document.getElementById('modal-participant-cancel').addEventListener('click', () => this.closeParticipantModal());
    document.getElementById('modal-participant-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'modal-participant-overlay') this.closeParticipantModal();
    });
    document.getElementById('form-participant').addEventListener('submit', (e) => this.submitParticipantForm(e));

    document.getElementById('sort-select').addEventListener('change', (e) => {
      this.state.sortBy = e.target.value;
      this.renderParticipants();
    });
  },

  openParticipantModal(id = null) {
    this.state.editingId = id;
    const form = document.getElementById('form-participant');
    form.reset();
    this.clearFieldErrors();

    const title = document.getElementById('modal-participant-title');
    if (id) {
      const p = this.state.participants.find((x) => x.id === id);
      title.textContent = 'Editar participante';
      document.getElementById('field-nombre').value = p.nombre;
      document.getElementById('field-tickets').value = p.tickets;
      document.getElementById('field-observaciones').value = p.observaciones;
    } else {
      title.textContent = 'Nuevo participante';
    }
    document.getElementById('modal-participant-overlay').classList.add('open');
    document.getElementById('field-nombre').focus();
  },

  closeParticipantModal() {
    document.getElementById('modal-participant-overlay').classList.remove('open');
    this.state.editingId = null;
  },

  clearFieldErrors() {
    document.querySelectorAll('#form-participant .field-error').forEach((el) => (el.textContent = ''));
    document.querySelectorAll('#form-participant input, #form-participant textarea').forEach((el) => el.classList.remove('invalid'));
  },

  /** Valida nombre y tickets; devuelve true si todo es válido. */
  validateParticipantForm(nombre, ticketsRaw) {
    this.clearFieldErrors();
    let valid = true;

    if (!nombre.trim()) {
      this.setFieldError('field-nombre', 'El nombre no puede estar vacío.');
      valid = false;
    }

    const tickets = Number(ticketsRaw);
    if (ticketsRaw === '' || Number.isNaN(tickets)) {
      this.setFieldError('field-tickets', 'Ingresa una cantidad válida de tickets.');
      valid = false;
    } else if (tickets <= 0) {
      this.setFieldError('field-tickets', 'Los tickets deben ser mayores a 0.');
      valid = false;
    } else if (!Number.isInteger(tickets)) {
      this.setFieldError('field-tickets', 'Los tickets deben ser un número entero.');
      valid = false;
    }

    return valid;
  },

  setFieldError(fieldId, message) {
    const input = document.getElementById(fieldId);
    input.classList.add('invalid');
    document.getElementById(`${fieldId}-error`).textContent = message;
  },

  submitParticipantForm(e) {
    e.preventDefault();
    const nombre = document.getElementById('field-nombre').value;
    const tickets = document.getElementById('field-tickets').value;
    const observaciones = document.getElementById('field-observaciones').value;

    if (!this.validateParticipantForm(nombre, tickets)) return;

    if (this.state.editingId) {
      Storage.updateParticipant(this.state.editingId, {
        nombre: nombre.trim(),
        tickets: Number(tickets),
        observaciones: observaciones.trim(),
      });
      Swal.fire({ icon: 'success', title: 'Participante actualizado', timer: 1400, showConfirmButton: false });
    } else {
      Storage.addParticipant({ nombre, tickets, observaciones });
      Swal.fire({ icon: 'success', title: 'Participante agregado', timer: 1400, showConfirmButton: false });
    }

    this.loadData();
    this.closeParticipantModal();
    this.renderAll();
  },

  confirmDeleteParticipant(id) {
    const p = this.state.participants.find((x) => x.id === id);
    Swal.fire({
      icon: 'warning',
      title: '¿Eliminar participante?',
      html: `Se eliminará a <b>${escapeHtml(p.nombre)}</b> con sus <b>${p.tickets}</b> tickets. Esta acción no se puede deshacer.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#ff5d77',
    }).then((result) => {
      if (result.isConfirmed) {
        Storage.deleteParticipant(id);
        this.loadData();
        this.renderAll();
        Swal.fire({ icon: 'success', title: 'Participante eliminado', timer: 1300, showConfirmButton: false });
      }
    });
  },

  /* ====================== IMPORTACIÓN EXCEL/CSV ====================== */

  bindImportModal() {
    const overlay = document.getElementById('modal-import-overlay');
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');

    document.getElementById('btn-import').addEventListener('click', () => {
      this.resetImportModal();
      overlay.classList.add('open');
    });
    document.getElementById('modal-import-close').addEventListener('click', () => overlay.classList.remove('open'));
    overlay.addEventListener('click', (e) => {
      if (e.target.id === 'modal-import-overlay') overlay.classList.remove('open');
    });
    document.getElementById('btn-download-template').addEventListener('click', () => ExcelModule.downloadTemplate());

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag');
      if (e.dataTransfer.files.length) this.handleImportFile(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files.length) this.handleImportFile(fileInput.files[0]);
    });

    document.getElementById('btn-confirm-import').addEventListener('click', () => this.confirmImport());
  },

  resetImportModal() {
    document.getElementById('file-input').value = '';
    document.getElementById('import-progress').classList.remove('show');
    document.getElementById('import-progress-bar').style.width = '0%';
    document.getElementById('import-summary').innerHTML = '';
    document.getElementById('btn-confirm-import').disabled = true;
    this.state.pendingImport = [];
  },

  async handleImportFile(file) {
    const validExt = /\.(xlsx|xls|csv)$/i.test(file.name);
    if (!validExt) {
      Swal.fire({ icon: 'error', title: 'Archivo no soportado', text: 'Solo se aceptan archivos .xlsx, .xls o .csv' });
      return;
    }

    const progressWrap = document.getElementById('import-progress');
    const progressBar = document.getElementById('import-progress-bar');
    progressWrap.classList.add('show');
    progressBar.style.width = '20%';

    try {
      const rows = await ExcelModule.parseFile(file);
      progressBar.style.width = '65%';

      const { validRows, errors, totalRows } = ExcelModule.validateRows(rows);
      progressBar.style.width = '100%';

      this.state.pendingImport = validRows;

      const summary = document.getElementById('import-summary');
      summary.innerHTML = `
        <div><b>${validRows.length}</b> de <b>${totalRows}</b> filas listas para importar.</div>
        ${errors.length
          ? `<div class="err" style="margin-top:6px;">${errors.length} advertencia(s):</div>
             <ul style="margin:4px 0 0 18px;" class="err">${errors.slice(0, 8).map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>
             ${errors.length > 8 ? `<div class="err">...y ${errors.length - 8} más.</div>` : ''}`
          : '<div style="color:var(--c-success);margin-top:6px;">Sin errores detectados.</div>'}
      `;

      document.getElementById('btn-confirm-import').disabled = validRows.length === 0;
    } catch (err) {
      console.error(err);
      Swal.fire({ icon: 'error', title: 'Error al leer el archivo', text: 'Verifica que el archivo no esté dañado o protegido.' });
      progressWrap.classList.remove('show');
    }
  },

  confirmImport() {
    if (this.state.pendingImport.length === 0) return;
    const added = Storage.bulkAddParticipants(this.state.pendingImport);
    this.loadData();
    this.renderAll();
    document.getElementById('modal-import-overlay').classList.remove('open');
    Swal.fire({ icon: 'success', title: 'Importación completada', text: `Se agregaron ${added.length} participante(s).`, timer: 2200, showConfirmButton: false });
  },

  /* ====================== EXPORTACIÓN ====================== */

  bindExportButtons() {
    document.getElementById('btn-export-excel').addEventListener('click', () => {
      if (this.guardNoParticipants()) return;
      ExcelModule.exportToExcel(this.state.participants);
    });
    document.getElementById('btn-export-csv').addEventListener('click', () => {
      if (this.guardNoParticipants()) return;
      ExcelModule.exportToCSV(this.state.participants);
    });
    document.getElementById('btn-export-pdf').addEventListener('click', () => {
      if (this.guardNoParticipants()) return;
      ExcelModule.exportToPDF(this.state.participants);
    });
    document.getElementById('btn-export-history-pdf').addEventListener('click', () => {
      if (this.state.history.length === 0) {
        Swal.fire({ icon: 'info', title: 'Sin historial', text: 'Aún no hay sorteos registrados.' });
        return;
      }
      ExcelModule.exportHistoryToPDF(this.state.history);
    });
  },

  guardNoParticipants() {
    if (this.state.participants.length === 0) {
      Swal.fire({ icon: 'info', title: 'No hay participantes', text: 'Agrega participantes antes de exportar.' });
      return true;
    }
    return false;
  },

  /* ====================== SORTEO ====================== */

  bindRaffleView() {
    document.getElementById('btn-draw').addEventListener('click', () => this.runDraw());
  },

  resetRaffleStage() {
    if (this.state.isDrawing) return;
    document.getElementById('winner-card').classList.remove('show');
    document.getElementById('raffle-status').textContent =
      this.state.participants.length === 0
        ? 'Agrega participantes para habilitar el sorteo.'
        : `${this.state.participants.length} participante(s) · ${this.state.participants.reduce((s, p) => s + p.tickets, 0)} tickets en juego`;
    document.getElementById('btn-draw').disabled = this.state.participants.length === 0;
    document.getElementById('reel-track').innerHTML = '';
  },

  runDraw() {
    if (this.state.isDrawing) return;
    if (this.state.participants.length === 0) {
      Swal.fire({ icon: 'info', title: 'No hay participantes', text: 'Agrega al menos un participante con tickets para sortear.' });
      return;
    }

    // El ganador se determina ANTES de la animación: la animación solo lo representa.
    const winner = RaffleEngine.pickWeightedWinner(this.state.participants);
    if (!winner) {
      Swal.fire({ icon: 'warning', title: 'Sin tickets válidos', text: 'Ningún participante tiene tickets mayores a 0.' });
      return;
    }

    this.state.isDrawing = true;
    document.getElementById('btn-draw').disabled = true;
    document.getElementById('winner-card').classList.remove('show');
    document.getElementById('raffle-status').textContent = 'Girando el carrete de tickets...';

    const track = document.getElementById('reel-track');
    RaffleEngine.runReelAnimation(track, this.state.participants, winner, () => {
      this.announceWinner(winner);
    });
  },

  announceWinner(winner) {
    const now = new Date();
    Storage.addHistoryEntry({ nombre: winner.nombre, tickets: winner.tickets, codigo: winner.codigo });
    this.loadData();

    const card = document.getElementById('winner-card');
    card.querySelector('.w-name').textContent = winner.nombre;
    card.querySelector('.w-tickets').textContent = `${winner.codigo} · ${winner.tickets} ${winner.tickets === 1 ? 'ticket' : 'tickets'}`;
    card.querySelector('.w-time').textContent = formatDate(now.toISOString(), true);
    card.classList.add('show');

    document.getElementById('raffle-status').textContent = '¡Sorteo finalizado!';
    document.getElementById('btn-draw').disabled = false;
    this.state.isDrawing = false;

    RaffleEngine.fireConfetti();
    this.renderDashboard();
    this.renderHistory();
    this.renderStats();
  },

  /* ====================== HISTORIAL ====================== */

  bindHistoryView() {
    document.getElementById('history-search').addEventListener('input', debounce((e) => {
      this.renderHistory(e.target.value.trim().toLowerCase());
    }, 200));

    document.getElementById('btn-clear-history').addEventListener('click', () => {
      if (this.state.history.length === 0) return;
      Swal.fire({
        icon: 'warning',
        title: '¿Limpiar historial completo?',
        text: 'Se eliminarán todos los registros de sorteos anteriores.',
        showCancelButton: true,
        confirmButtonText: 'Sí, limpiar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#ff5d77',
      }).then((result) => {
        if (result.isConfirmed) {
          Storage.clearHistory();
          this.loadData();
          this.renderAll();
          Swal.fire({ icon: 'success', title: 'Historial limpiado', timer: 1300, showConfirmButton: false });
        }
      });
    });
  },

  renderHistory(filterTerm = '') {
    let list = this.state.history;
    if (filterTerm) list = list.filter((h) => h.nombre.toLowerCase().includes(filterTerm));

    const container = document.getElementById('history-list');
    document.getElementById('history-count').textContent = `${list.length} de ${this.state.history.length} sorteo(s)`;

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          ${ICONS.history}
          <h4>${this.state.history.length === 0 ? 'Aún no hay sorteos' : 'Sin resultados'}</h4>
          <p>${this.state.history.length === 0 ? 'Realiza tu primer sorteo desde la pestaña "Sorteo".' : 'Prueba con otro nombre.'}</p>
        </div>`;
      return;
    }

    container.innerHTML = list
      .map(
        (h, i) => `
        <div class="history-row">
          <div class="h-rank">#${list.length - i}</div>
          <div>
            <div class="h-name">${escapeHtml(h.nombre)}</div>
            <div class="h-date">${formatDate(h.fecha, true)}</div>
          </div>
          <div class="h-tickets">${h.tickets} tickets</div>
        </div>`
      )
      .join('');
  },

  /* ====================== ESTADÍSTICAS ====================== */

  renderStats() {
    const { participants, history } = this.state;
    const totalTickets = participants.reduce((s, p) => s + p.tickets, 0);
    const sorted = [...participants].sort((a, b) => b.tickets - a.tickets);

    document.getElementById('kpi-participants').textContent = participants.length;
    document.getElementById('kpi-tickets').textContent = totalTickets.toLocaleString('es-PE');
    document.getElementById('kpi-top').textContent = sorted[0] ? `${sorted[0].nombre} (${sorted[0].tickets})` : '—';
    document.getElementById('kpi-draws').textContent = history.length;

    if (participants.length === 0) {
      document.getElementById('stats-empty').style.display = 'block';
      document.getElementById('stats-charts').style.display = 'none';
      return;
    }
    document.getElementById('stats-empty').style.display = 'none';
    document.getElementById('stats-charts').style.display = 'grid';

    ChartsModule.renderTopParticipants('chart-top', participants);
    ChartsModule.renderProbabilityDonut('chart-donut', participants);
    ChartsModule.renderHistoryTimeline('chart-timeline', history);
  },
};

/* ====================== UTILIDADES ====================== */

function formatDate(isoString, withTime = false) {
  const d = new Date(isoString);
  const opts = withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' };
  return d.toLocaleDateString('es-PE', opts);
}

/** Debounce simple para inputs de búsqueda. */
function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/* Iconos SVG inline (sin dependencia externa de íconos) */
const ICONS = {
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4ZM7 5H4a3 3 0 0 0 3 3M17 5h3a3 3 0 0 1-3 3"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
  ticketEmpty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a1.5 1.5 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a1.5 1.5 0 0 0 0-4V9Z"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v5l3 3"/></svg>',
};
window.ICONS = ICONS;

/* ====================== ARRANQUE ====================== */
document.addEventListener('DOMContentLoaded', () => App.init());
