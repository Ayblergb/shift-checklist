// Export Records: a PDF to read or print, or a spreadsheet (CSV), that opens without the app.
// Separate from the locked backup, which is only for bringing data back into the app.
import { S } from './db.js';
import { getClient, savedDays, groupTasks, entryMap, isComplete, noteForShift } from './model.js';
import { generateNote } from './notes.js';
import { toast, alertMsg, app } from './ui.js';
import { clientName, fmtDateLong, fmtTime, shiftRange, today } from './util.js';

const WHO = { independent: 'Independent', assisted: 'With partial assistance', worker: 'Done by the support worker' };

/** The case note as the worker left it: their edits if they changed it, otherwise written fresh. */
export function caseNoteText(shift) {
  const n = noteForShift(shift.id);
  if (n && n.draftEdited && n.draftText) return n.draftText;
  if (n && n.draftText == null && n.savedText) return n.savedText;
  return generateNote(shift);
}

/** One row per task for each saved day, oldest first, grouped by client. */
export function exportRows(clientId) {
  const days = savedDays(clientId).slice().sort((a, b) => {
    const ca = clientName(getClient(a.clientId)); const cb = clientName(getClient(b.clientId));
    return ca.localeCompare(cb) || a.date.localeCompare(b.date);
  });
  return days.map((shift) => {
    const m = entryMap(shift.id);
    const groups = groupTasks(shift.clientId, shift).map((g) => ({
      category: g.cat.name,
      tasks: g.tasks.map((t) => {
        const e = m[t.id];
        return {
          task: e ? e.taskName : t.name,
          outcome: !e ? 'Not recorded' : e.outcome === 'done' ? 'Done' : 'Not done',
          who: e && e.who ? WHO[e.who] : '',
          prompts: e && e.prompts != null ? String(e.prompts) : '',
          time: e && e.time ? fmtTime(e.time) : '',
          reason: e && e.reason ? e.reason : '',
          note: e && e.note ? e.note : '',
        };
      }),
    }));
    return { shift, client: getClient(shift.clientId), groups, caseNote: caseNoteText(shift) };
  });
}

const csvCell = (v) => {
  const s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function buildCsv(days) {
  const head = ['Client', 'Date', 'Shift start', 'Shift end', 'Complete', 'Category', 'Task', 'Outcome', 'Who did it', 'Prompts', 'Time', 'Reason', 'Note'];
  const lines = [head];
  days.forEach(({ shift, client, groups, caseNote }) => {
    const base = [clientName(client), shift.date, fmtTime(shift.start), fmtTime(shift.end), isComplete(shift) ? 'Yes' : 'No'];
    groups.forEach((g) => g.tasks.forEach((t) => lines.push([...base, g.category, t.task, t.outcome, t.who, t.prompts, t.time, t.reason, t.note])));
    lines.push([...base, 'Case note', '', '', '', '', '', '', caseNote]);
  });
  // The byte order mark makes Excel and Numbers read the text correctly.
  return '﻿' + lines.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function loadJsPdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/jspdf.umd.min.js';
    s.onload = () => resolve(window.jspdf.jsPDF);
    s.onerror = () => reject(new Error('The PDF maker didn\'t load.'));
    document.head.appendChild(s);
  });
}

export async function buildPdf(days, title) {
  const JsPDF = await loadJsPdf();
  const doc = new JsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  let y = M;
  const need = (h) => { if (y + h > H - M) { doc.addPage(); y = M; } };
  const text = (str, { size = 10.5, bold = false, color = [0, 0, 0], indent = 0, gap = 4 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(String(str), W - M * 2 - indent);
    const lh = size * 1.3;
    lines.forEach((ln) => { need(lh); doc.text(ln, M + indent, y + size); y += lh; });
    y += gap;
  };
  const grey = [110, 110, 115];

  text(title, { size: 18, bold: true, gap: 2 });
  text(`Exported ${fmtDateLong(today())}${S.settings.workerName ? ` by ${S.settings.workerName}` : ''}`, { size: 10, color: grey, gap: 14 });
  if (!days.length) text('No saved days yet.');

  days.forEach(({ shift, client, groups, caseNote }, i) => {
    if (i > 0) { need(60); doc.setDrawColor(210); doc.line(M, y, W - M, y); y += 14; }
    need(80);
    text(`${clientName(client)} · ${fmtDateLong(shift.date)}`, { size: 13, bold: true, gap: 1 });
    text([shiftRange(shift.start, shift.end), isComplete(shift) ? 'Complete' : 'Not marked complete'].filter(Boolean).join(' · '), { size: 10, color: grey, gap: 8 });
    groups.forEach((g) => {
      need(40);
      text(g.category, { size: 10.5, bold: true, gap: 2 });
      g.tasks.forEach((t) => {
        const extra = t.outcome === 'Done'
          ? [t.who, t.prompts && t.prompts !== '0' ? `${t.prompts} ${t.prompts === '1' ? 'prompt' : 'prompts'}` : '', t.time].filter(Boolean).join(', ')
          : t.reason ? `Reason: ${t.reason}` : '';
        text(`${t.task}: ${t.outcome}${extra ? ` (${extra})` : ''}${t.note ? `. ${t.note}` : ''}`, { indent: 10, gap: 1 });
      });
      y += 5;
    });
    need(40);
    text('Case note', { size: 10.5, bold: true, gap: 2 });
    caseNote.split('\n').forEach((ln) => { if (ln.trim()) text(ln, { indent: 10, gap: 3 }); });
    y += 6;
  });

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...grey);
    doc.text(`${title} · page ${p} of ${pages}`, W / 2, H - 24, { align: 'center' });
  }
  return doc.output('blob');
}

async function shareFile(blob, name, type) {
  const file = new File([blob], name, { type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }
    return true;
  } catch (e) {
    if (e && e.name === 'AbortError') return false;
    await alertMsg('Couldn\'t share the file', String(e && e.message || e));
    return false;
  }
}

function choose(label, buttons) {
  return new Promise((resolve) => {
    let picked = false;
    app().actions.create({
      convertToPopover: false,
      buttons: [
        [{ text: label, label: true }, ...buttons.map(([text, value]) => ({ text, onClick: () => { picked = true; resolve(value); } }))],
        [{ text: 'Cancel', bold: true }],
      ],
      on: { closed: (a) => { if (!picked) resolve(null); a.destroy(); } },
    }).open();
  });
}

/** Settings → Export Records: pick a client (or all), then PDF or spreadsheet. */
export async function exportRecordsFlow() {
  const clients = S.clients.filter((c) => savedDays(c.id).length).sort((a, b) => a.firstName.localeCompare(b.firstName));
  if (!clients.length) { toast('No saved days to export yet'); return; }
  let who = 'all';
  if (clients.length > 1) {
    who = await choose('Export records for', [['All Clients', 'all'], ...clients.map((c) => [clientName(c), c.id])]);
    if (!who) return;
  }
  const format = await choose('Export as', [['PDF', 'pdf'], ['Spreadsheet (CSV)', 'csv']]);
  if (!format) return;
  const one = who === 'all' ? null : getClient(who);
  const days = exportRows(one ? one.id : null);
  const label = one ? clientName(one).replace(/\.$/, '').replace(/\s+/g, '-') : 'all-clients';
  const name = `shift-checklist-${label}-${today()}`;
  if (format === 'csv') {
    await shareFile(new Blob([buildCsv(days)], { type: 'text/csv' }), `${name}.csv`, 'text/csv');
  } else {
    const blob = await buildPdf(days, one ? `${clientName(one)} · Shift records` : 'Shift records');
    await shareFile(blob, `${name}.pdf`, 'application/pdf');
  }
}
