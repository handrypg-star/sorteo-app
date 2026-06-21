/* ============================================================
   excel.js — Importación / Exportación
   Usa SheetJS (XLSX) para leer .xlsx/.xls/.csv y para exportar
   a Excel/CSV. Usa jsPDF + autotable para exportar a PDF.
   ============================================================ */

const ExcelModule = {
  /**
   * Lee un archivo (File) y devuelve una matriz de filas crudas
   * (array de arrays), usando la primera fila como cabecera.
   */
  parseFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[firstSheetName];
          // header:1 -> array de arrays, defval evita celdas undefined
          const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });
          resolve(rows);
        } catch (err) {
          reject(err);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  },

  /**
   * Valida y normaliza las filas crudas del archivo importado.
   * Formato esperado: Nombre, Tickets, [Observaciones]
   * Devuelve { validRows, errors, totalRows }
   */
  validateRows(rows) {
    if (!rows || rows.length === 0) {
      return { validRows: [], errors: ['El archivo está vacío.'], totalRows: 0 };
    }

    // Detectar si la primera fila es cabecera (contiene "nombre" o "tickets")
    const header = rows[0].map((c) => String(c).toLowerCase().trim());
    const hasHeader = header.some((c) => c.includes('nombre')) || header.some((c) => c.includes('ticket'));
    const dataRows = hasHeader ? rows.slice(1) : rows;

    const validRows = [];
    const errors = [];

    dataRows.forEach((row, i) => {
      const lineNumber = i + (hasHeader ? 2 : 1); // referencia humana de línea
      const nombre = String(row[0] ?? '').trim();
      const ticketsRaw = row[1];
      const observaciones = String(row[2] ?? '').trim();

      if (!nombre) {
        errors.push(`Línea ${lineNumber}: el nombre está vacío, se omitió.`);
        return;
      }

      const tickets = Number(ticketsRaw);
      if (ticketsRaw === '' || ticketsRaw === undefined || Number.isNaN(tickets)) {
        errors.push(`Línea ${lineNumber}: "${nombre}" tiene un valor de tickets inválido, se omitió.`);
        return;
      }
      if (tickets <= 0) {
        errors.push(`Línea ${lineNumber}: "${nombre}" tiene 0 o tickets negativos, se omitió.`);
        return;
      }
      if (!Number.isInteger(tickets)) {
        errors.push(`Línea ${lineNumber}: "${nombre}" tiene tickets no enteros, se redondeó.`);
      }

      validRows.push({
        nombre,
        tickets: Math.round(tickets),
        observaciones,
      });
    });

    // Detectar duplicados exactos por nombre (no bloquean, solo se reportan)
    const seen = new Map();
    validRows.forEach((r) => {
      const key = r.nombre.toLowerCase();
      seen.set(key, (seen.get(key) || 0) + 1);
    });
    seen.forEach((count, name) => {
      if (count > 1) errors.push(`"${name}" aparece ${count} veces en el archivo (se importarán todos).`);
    });

    return { validRows, errors, totalRows: dataRows.length };
  },

  /* ---------------- Exportación ---------------- */

  exportToExcel(participants, filename = 'participantes_sorteo.xlsx') {
    const rows = participants.map((p) => ({
      Codigo: p.codigo,
      Nombre: p.nombre,
      Tickets: p.tickets,
      Observaciones: p.observaciones,
      'Fecha de registro': new Date(p.fechaRegistro).toLocaleString('es-PE'),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 10 }, { wch: 30 }, { wch: 20 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Participantes');
    XLSX.writeFile(wb, filename);
  },

  exportToCSV(participants, filename = 'participantes_sorteo.csv') {
    const rows = participants.map((p) => ({
      Codigo: p.codigo,
      Nombre: p.nombre,
      Tickets: p.tickets,
      Observaciones: p.observaciones,
      'Fecha de registro': new Date(p.fechaRegistro).toLocaleString('es-PE'),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    this._downloadBlob(blob, filename);
  },

  exportToPDF(participants, filename = 'participantes_sorteo.pdf') {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape' });

    doc.setFontSize(16);
    doc.text('Sorteo Pro — Listado de Participantes', 14, 16);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(`Generado: ${new Date().toLocaleString('es-PE')}  ·  Total: ${participants.length}`, 14, 22);

    const body = participants.map((p) => [
      p.codigo,
      p.nombre,
      String(p.tickets),
      p.observaciones || '—',
      new Date(p.fechaRegistro).toLocaleDateString('es-PE'),
    ]);

    doc.autoTable({
      startY: 28,
      head: [['Código', 'Nombre', 'Tickets', 'Observaciones', 'Registro']],
      body,
      theme: 'striped',
      headStyles: { fillColor: [76, 125, 255] },
      styles: { fontSize: 9 },
    });

    doc.save(filename);
  },

  exportHistoryToPDF(history, filename = 'historial_sorteos.pdf') {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Sorteo Pro — Historial de Sorteos', 14, 16);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(`Generado: ${new Date().toLocaleString('es-PE')}  ·  Total: ${history.length}`, 14, 22);

    const body = history.map((h) => [
      h.codigo || '—',
      h.nombre,
      String(h.tickets),
      new Date(h.fecha).toLocaleString('es-PE'),
    ]);

    doc.autoTable({
      startY: 28,
      head: [['Código', 'Ganador', 'Tickets', 'Fecha y hora']],
      body,
      theme: 'striped',
      headStyles: { fillColor: [155, 93, 229] },
      styles: { fontSize: 9 },
    });

    doc.save(filename);
  },

  /** Genera y descarga la plantilla de ejemplo para importación. */
  downloadTemplate() {
    const sample = [
      { Nombre: 'Juan Perez', Tickets: 5 },
      { Nombre: 'Maria Lopez', Tickets: 2 },
      { Nombre: 'Carlos Diaz', Tickets: 10 },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Plantilla');
    XLSX.writeFile(wb, 'plantilla_participantes.xlsx');
  },

  _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};

window.ExcelModule = ExcelModule;
