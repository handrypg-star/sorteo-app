/* ============================================================
   storage.js — Capa de persistencia (LocalStorage)
   Centraliza TODO el acceso a localStorage para que el resto
   de módulos nunca toquen la API del navegador directamente.
   ============================================================ */

const STORAGE_KEYS = {
  PARTICIPANTS: 'sorteo_pro_participants_v1',
  HISTORY: 'sorteo_pro_history_v1',
  SETTINGS: 'sorteo_pro_settings_v1',
};

/**
 * Lee y parsea de forma segura una clave de localStorage.
 * Si el dato está corrupto o no existe, devuelve el valor por defecto.
 */
function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (err) {
    console.error(`[storage] Error leyendo "${key}":`, err);
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`[storage] Error escribiendo "${key}":`, err);
    return false;
  }
}

/** Genera un identificador corto único basado en tiempo + azar. */
function generateId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Genera un código de ticket tipo "ticket stub" legible, ej. #000482 */
function generateTicketCode(sequence) {
  return `#${String(sequence).padStart(6, '0')}`;
}

const Storage = {
  /* ---------------- Participantes ---------------- */
  getParticipants() {
    return safeRead(STORAGE_KEYS.PARTICIPANTS, []);
  },

  saveParticipants(list) {
    return safeWrite(STORAGE_KEYS.PARTICIPANTS, list);
  },

  addParticipant({ nombre, tickets, observaciones }) {
    const list = this.getParticipants();
    const nuevo = {
      id: generateId(),
      codigo: generateTicketCode(list.length + 1),
      nombre: nombre.trim(),
      tickets: Number(tickets),
      observaciones: (observaciones || '').trim(),
      fechaRegistro: new Date().toISOString(),
    };
    list.push(nuevo);
    this.saveParticipants(list);
    return nuevo;
  },

  updateParticipant(id, updates) {
    const list = this.getParticipants();
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...updates };
    this.saveParticipants(list);
    return list[idx];
  },

  deleteParticipant(id) {
    const list = this.getParticipants().filter((p) => p.id !== id);
    this.saveParticipants(list);
    return list;
  },

  /** Importa en bloque (usado por excel.js); devuelve los registros añadidos. */
  bulkAddParticipants(rows) {
    const list = this.getParticipants();
    let seq = list.length;
    const added = rows.map((row) => {
      seq += 1;
      return {
        id: generateId(),
        codigo: generateTicketCode(seq),
        nombre: row.nombre.trim(),
        tickets: Number(row.tickets),
        observaciones: (row.observaciones || '').trim(),
        fechaRegistro: new Date().toISOString(),
      };
    });
    const merged = list.concat(added);
    this.saveParticipants(merged);
    return added;
  },

  clearParticipants() {
    this.saveParticipants([]);
  },

  /* ---------------- Historial de sorteos ---------------- */
  getHistory() {
    return safeRead(STORAGE_KEYS.HISTORY, []);
  },

  addHistoryEntry({ nombre, tickets, codigo }) {
    const history = this.getHistory();
    const now = new Date();
    const entry = {
      id: generateId(),
      nombre,
      tickets,
      codigo,
      fecha: now.toISOString(),
    };
    history.unshift(entry); // más reciente primero
    safeWrite(STORAGE_KEYS.HISTORY, history);
    return entry;
  },

  clearHistory() {
    safeWrite(STORAGE_KEYS.HISTORY, []);
  },

  /* ---------------- Configuración (tema, etc.) ---------------- */
  getSettings() {
    return safeRead(STORAGE_KEYS.SETTINGS, { theme: 'dark' });
  },

  saveSettings(settings) {
    const current = this.getSettings();
    safeWrite(STORAGE_KEYS.SETTINGS, { ...current, ...settings });
  },
};

// Exponer en window para uso desde otros módulos (arquitectura sin bundler)
window.Storage = Storage;
window.generateId = generateId;
