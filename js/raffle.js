/* ============================================================
   raffle.js — Motor de sorteo
   Contiene:
   1) El algoritmo de probabilidad ponderada (eficiente, O(log n)
      por sorteo gracias a suma acumulada + búsqueda binaria).
   2) El control de la animación del "carrete de tickets".
   3) Un generador de confeti ligero en <canvas>, sin dependencias.
   ============================================================ */

const RaffleEngine = {
  /**
   * Construye un índice acumulado de tickets para sorteos eficientes
   * incluso con miles de participantes.
   * cumulative[i] = suma de tickets desde el participante 0 hasta i.
   */
  buildCumulativeIndex(participants) {
    const cumulative = new Array(participants.length);
    let acc = 0;
    for (let i = 0; i < participants.length; i++) {
      acc += participants[i].tickets;
      cumulative[i] = acc;
    }
    return { cumulative, total: acc };
  },

  /**
   * Búsqueda binaria sobre el arreglo acumulado: encuentra el primer
   * índice cuyo valor acumulado es >= al objetivo aleatorio.
   * Esto es lo que garantiza que un participante con 10 tickets tenga
   * exactamente 10 veces más probabilidad que uno con 1 ticket: su
   * "rango" dentro de la recta numérica acumulada es 10 veces más ancho.
   */
  binarySearchIndex(cumulative, target) {
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cumulative[mid] < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  },

  /**
   * Selecciona un ganador ponderado por cantidad de tickets.
   * Complejidad: O(n) para construir el índice + O(log n) por elección,
   * apto para listas de miles de participantes.
   */
  pickWeightedWinner(participants) {
    const eligible = participants.filter((p) => p.tickets > 0);
    if (eligible.length === 0) return null;

    const { cumulative, total } = this.buildCumulativeIndex(eligible);
    const target = Math.random() * total;
    const idx = this.binarySearchIndex(cumulative, target);
    return eligible[idx];
  },

  /** Calcula el porcentaje de probabilidad de cada participante (para mostrar en UI). */
  computeProbabilities(participants) {
    const total = participants.reduce((sum, p) => sum + p.tickets, 0);
    if (total === 0) return participants.map((p) => ({ ...p, probability: 0 }));
    return participants.map((p) => ({ ...p, probability: (p.tickets / total) * 100 }));
  },

  /* ---------------- Animación del carrete ---------------- */

  /**
   * Anima el "carrete de tickets" haciendo scroll vertical de una pista
   * de tickets aleatorios, desacelerando hasta detenerse exactamente en
   * el ganador previamente calculado (el resultado NUNCA depende de la
   * animación, solo la representa visualmente).
   *
   * @param {HTMLElement} track - contenedor .reel-track
   * @param {Array} participants - lista completa de participantes
   * @param {Object} winner - participante ganador ya determinado
   * @param {Function} onDone - callback al finalizar
   */
  runReelAnimation(track, participants, winner, onDone) {
    const TICKET_H = 72; // alto + márgenes de .reel-ticket
    const SLOTS = 38; // cuántos tickets se generan en la tira
    const pool = participants.length ? participants : [winner];

    // Construir tira de tickets aleatorios y forzar que el penúltimo sea el ganador
    const strip = [];
    for (let i = 0; i < SLOTS; i++) {
      strip.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    const winnerSlot = SLOTS - 6; // posición donde "caerá" el ganador
    strip[winnerSlot] = winner;

    track.innerHTML = strip
      .map(
        (p) => `<div class="reel-ticket"><span>${escapeHtml(p.nombre)}</span><span class="rt-tag">${p.codigo || ''}</span></div>`
      )
      .join('');

    const windowHeight = track.parentElement.clientHeight;
    const finalOffset = winnerSlot * TICKET_H - windowHeight / 2 + TICKET_H / 2;

    track.style.transition = 'none';
    track.style.transform = 'translateY(0px)';
    // Forzar reflow antes de animar
    // eslint-disable-next-line no-unused-expressions
    track.offsetHeight;

    requestAnimationFrame(() => {
      track.style.transition = 'transform 4.2s cubic-bezier(.12,.78,.18,1)';
      track.style.transform = `translateY(-${finalOffset}px)`;
    });

    const handleEnd = () => {
      track.removeEventListener('transitionend', handleEnd);
      onDone();
    };
    track.addEventListener('transitionend', handleEnd);
  },

  /* ---------------- Confeti (canvas, sin dependencias) ---------------- */

  fireConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#4c7dff', '#9b5de5', '#ffc857', '#36d39a', '#ff5d77'];
    const pieces = Array.from({ length: 140 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.5,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 10,
      color: colors[Math.floor(Math.random() * colors.length)],
      speedY: 2.5 + Math.random() * 3.5,
      speedX: -1.5 + Math.random() * 3,
      rotation: Math.random() * 360,
      rotationSpeed: -8 + Math.random() * 16,
    }));

    let frame = 0;
    const maxFrames = 220;

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.speedX;
        p.y += p.speedY;
        p.rotation += p.rotationSpeed;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      frame += 1;
      if (frame < maxFrames) {
        requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    draw();
  },
};

/** Escapa HTML para evitar inyección al insertar nombres en el DOM. */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

window.RaffleEngine = RaffleEngine;
window.escapeHtml = escapeHtml;
