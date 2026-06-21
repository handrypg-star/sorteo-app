/* ============================================================
   charts.js — Estadísticas visuales con Chart.js
   Mantiene referencias a las instancias para poder destruirlas
   y re-renderizarlas cada vez que cambian los datos (evita fugas
   de memoria y gráficos duplicados).
   ============================================================ */

const ChartsModule = {
  _instances: {},

  _palette: ['#4c7dff', '#9b5de5', '#ffc857', '#36d39a', '#ff5d77', '#5ad1e6', '#f48fb1', '#b39ddb'],

  _destroy(key) {
    if (this._instances[key]) {
      this._instances[key].destroy();
      delete this._instances[key];
    }
  },

  _textColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--c-text-dim').trim() || '#8c96ad';
  },

  _gridColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--c-border').trim() || '#263150';
  },

  /** Gráfico de barras: top participantes por cantidad de tickets. */
  renderTopParticipants(canvasId, participants) {
    this._destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const sorted = [...participants].sort((a, b) => b.tickets - a.tickets).slice(0, 8);

    this._instances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: sorted.map((p) => p.nombre),
        datasets: [
          {
            label: 'Tickets',
            data: sorted.map((p) => p.tickets),
            backgroundColor: this._palette[0],
            borderRadius: 6,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: this._textColor(), font: { size: 11 } }, grid: { display: false } },
          y: { ticks: { color: this._textColor() }, grid: { color: this._gridColor() }, beginAtZero: true },
        },
      },
    });
  },

  /** Gráfico de dona: distribución de probabilidades (top 6 + "otros"). */
  renderProbabilityDonut(canvasId, participants) {
    this._destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const sorted = [...participants].sort((a, b) => b.tickets - a.tickets);
    const top = sorted.slice(0, 6);
    const restTotal = sorted.slice(6).reduce((s, p) => s + p.tickets, 0);
    const labels = top.map((p) => p.nombre);
    const data = top.map((p) => p.tickets);
    if (restTotal > 0) {
      labels.push('Otros');
      data.push(restTotal);
    }

    this._instances[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data, backgroundColor: this._palette, borderWidth: 0 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { color: this._textColor(), boxWidth: 11, font: { size: 11 }, padding: 12 } },
        },
      },
    });
  },

  /** Línea temporal: sorteos realizados por fecha. */
  renderHistoryTimeline(canvasId, history) {
    this._destroy(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const grouped = {};
    history.forEach((h) => {
      const day = new Date(h.fecha).toLocaleDateString('es-PE');
      grouped[day] = (grouped[day] || 0) + 1;
    });
    const labels = Object.keys(grouped).reverse();
    const data = labels.map((l) => grouped[l]);

    this._instances[canvasId] = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Sorteos',
            data,
            borderColor: '#9b5de5',
            backgroundColor: 'rgba(155,93,229,.15)',
            tension: 0.35,
            fill: true,
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: this._textColor(), font: { size: 10 } }, grid: { display: false } },
          y: { ticks: { color: this._textColor(), precision: 0 }, grid: { color: this._gridColor() }, beginAtZero: true },
        },
      },
    });
  },

  /** Re-renderiza todos los gráficos activos (usado al cambiar de tema). */
  refreshTheme(participants, history) {
    if (document.getElementById('chart-top')) this.renderTopParticipants('chart-top', participants);
    if (document.getElementById('chart-donut')) this.renderProbabilityDonut('chart-donut', participants);
    if (document.getElementById('chart-timeline')) this.renderHistoryTimeline('chart-timeline', history);
  },
};

window.ChartsModule = ChartsModule;
