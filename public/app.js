const state = {
  sites: [],
  employees: [],
  reports: [],
  selectedReportId: null,
  isEditingReport: false,
  draftReport: null,
  selectedDate: null, // newly added state for calendar selection
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(), // 0-11
  siteSort: { key: 'site_number', dir: 'asc' },
  empSort: { key: 'last_name', dir: 'asc' },
  speechLang: 'pl-PL',
};

const BUNDESLAENDER = [
  ['BW', 'Baden-Württemberg'],
  ['BY', 'Bayern'],
  ['BE', 'Berlin'],
  ['BB', 'Brandenburg'],
  ['HB', 'Bremen'],
  ['HH', 'Hamburg'],
  ['HE', 'Hessen'],
  ['MV', 'Mecklenburg-Vorpommern'],
  ['NI', 'Niedersachsen'],
  ['NW', 'Nordrhein-Westfalen'],
  ['RP', 'Rheinland-Pfalz'],
  ['SL', 'Saarland'],
  ['SN', 'Sachsen'],
  ['ST', 'Sachsen-Anhalt'],
  ['SH', 'Schleswig-Holstein'],
  ['TH', 'Thüringen'],
];

const GERMAN_DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const PL_MONTHS = [
  'Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec',
  'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];

// --- THEME & CLOCK ---
function initThemeAndClock() {
  const saved = localStorage.getItem('sn-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  const btn = document.getElementById('theme-toggle');
  btn.textContent = saved === 'dark' ? '☀️' : '🌙';
  btn.onclick = () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', cur);
    localStorage.setItem('sn-theme', cur);
    btn.textContent = cur === 'dark' ? '☀️' : '🌙';
  };

  const tick = () => {
    const now = new Date();
    document.getElementById('clock-time').textContent = now.toLocaleTimeString('pl-PL');
    document.getElementById('clock-date').textContent = now.toLocaleDateString('pl-PL', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };
  tick();
  setInterval(tick, 1000);
}

// --- GERMAN HOLIDAYS BY BUNDESLAND ---
function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addDaysIso(dateUtc, offset) {
  const d = new Date(dateUtc.getTime() + offset * 86400000);
  return d.toISOString().slice(0, 10);
}

function getGermanHolidays(year, bundesland = 'BY') {
  const easter = getEasterSunday(year);
  const holidays = new Set([
    `${year}-01-01`, // Neujahr
    addDaysIso(easter, -2), // Karfreitag
    addDaysIso(easter, 1), // Ostermontag
    `${year}-05-01`, // Tag der Arbeit
    addDaysIso(easter, 39), // Christi Himmelfahrt
    addDaysIso(easter, 50), // Pfingstmontag
    `${year}-10-03`, // Tag der Deutschen Einheit
    `${year}-12-25`, // 1. Weihnachtstag
    `${year}-12-26`, // 2. Weihnachtstag
  ]);

  if (['BW', 'BY', 'ST'].includes(bundesland)) holidays.add(`${year}-01-06`); // Heilige Drei Könige
  if (['BE', 'MV'].includes(bundesland)) holidays.add(`${year}-03-08`); // Frauentag
  if (['BW', 'BY', 'HE', 'NW', 'RP', 'SL'].includes(bundesland)) holidays.add(addDaysIso(easter, 60)); // Fronleichnam
  if (['BY', 'SL'].includes(bundesland)) holidays.add(`${year}-08-15`); // Mariä Himmelfahrt
  if (['TH'].includes(bundesland)) holidays.add(`${year}-09-20`); // Weltkindertag
  if (['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH'].includes(bundesland)) holidays.add(`${year}-10-31`); // Reformationstag
  if (['BW', 'BY', 'NW', 'RP', 'SL'].includes(bundesland)) holidays.add(`${year}-11-01`); // Allerheiligen

  return holidays;
}

function isNonWorkingDay(isoDate, bundesland = 'BY') {
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (d.getUTCDay() === 0) return true; // Niedziela
  const holidays = getGermanHolidays(d.getUTCFullYear(), bundesland);
  return holidays.has(isoDate);
}

// --- HELPERS ---
function formatDatePL(iso) {
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return String(iso).slice(0, 10);
}

function toIsoToday() {
  const n = new Date();
  const y = n.getFullYear();
  const m = String(n.getMonth() + 1).padStart(2, '0');
  const d = String(n.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toInputDate(iso) {
  if (!iso) return toIsoToday();
  return String(iso).slice(0, 10);
}

function getDayAndKw(isoDate) {
  const d = new Date(`${String(isoDate).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return { day: '-', kw: '-' };
  const day = GERMAN_DAYS[d.getUTCDay()];
  const temp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const kw = Math.ceil((((temp - yearStart) / 86400000) + 1) / 7);
  return { day, kw };
}

function calcWorkerHours(w) {
  if (!w.start_time || !w.end_time) return 0;
  const [sh, sm] = w.start_time.split(':').map(Number);
  const [eh, em] = w.end_time.split(':').map(Number);
  const mins = eh * 60 + em - (sh * 60 + sm) - (Number(w.break_minutes) || 0);
  return Math.max(0, mins / 60);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3200);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Błąd zapytania API');
  return data;
}

async function resizeImageToDataUrl(file, maxSize = 240) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function isReportComplete(r) {
  return (
    Array.isArray(r.workers) &&
    r.workers.length > 0 &&
    String(r.work_performed || '').trim().length > 0
  );
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

// --- DATA LOADING ---
async function loadAll() {
  const [sites, employees, reports] = await Promise.all([
    api('/api/sites'),
    api('/api/employees'),
    api('/api/reports'),
  ]);
  state.sites = sites;
  state.employees = employees;
  state.reports = reports;

  renderDashboard();
  renderSiteFilter();
  renderCalendar();
  renderReportsList();
  renderSitesTable();
  renderEmployeesTable();

  if (state.selectedReportId) {
    const found = state.reports.find((r) => r.id === state.selectedReportId);
    if (found) renderReportSheet();
    else {
      state.selectedReportId = null;
      renderReportSheet();
    }
  } else if (state.reports.length > 0) {
    state.selectedReportId = state.reports[0].id;
    const d = String(state.reports[0].report_date).slice(0, 10);
    state.calYear = Number(d.slice(0, 4));
    state.calMonth = Number(d.slice(5, 7)) - 1;
    renderCalendar();
    renderReportsList();
    renderReportSheet();
  }
}

// --- DASHBOARD ---
function calcSiteDelayDays(site) {
  const siteReports = state.reports.filter((r) => r.site_number === site.site_number);
  if (!siteReports.length) return { missingDays: 99, lastDate: null };
  const lastDate = siteReports.map((r) => String(r.report_date).slice(0, 10)).sort().pop();
  const today = toIsoToday();
  if (lastDate >= today) return { missingDays: 0, lastDate };

  let missing = 0;
  let cur = new Date(`${lastDate}T12:00:00Z`);
  const end = new Date(`${today}T12:00:00Z`);
  cur = new Date(cur.getTime() + 86400000);
  while (cur <= end) {
    const iso = cur.toISOString().slice(0, 10);
    if (!isNonWorkingDay(iso, site.bundesland || 'BY')) missing++;
    cur = new Date(cur.getTime() + 86400000);
  }
  return { missingDays: missing, lastDate };
}

function renderDashboard() {
  const incompleteCount = state.reports.filter((r) => !isReportComplete(r)).length;
  document.getElementById('kpi-grid').innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Budowy</div><div class="kpi-val">${state.sites.length}</div></div>
    <div class="kpi-card"><div class="kpi-label">Pracownicy</div><div class="kpi-val">${state.employees.length}</div></div>
    <div class="kpi-card"><div class="kpi-label">Raporty w bazie</div><div class="kpi-val">${state.reports.length}</div></div>
    <div class="kpi-card"><div class="kpi-label">Niekompletne raporty</div><div class="kpi-val">${incompleteCount}</div></div>
  `;

  const rows = state.sites
    .map((s) => ({ site: s, ...calcSiteDelayDays(s) }))
    .sort((a, b) => b.missingDays - a.missingDays);

  const maxDelay = Math.max(1, ...rows.map((r) => Math.min(r.missingDays, 30)));
  const chart = document.getElementById('delay-chart');
  chart.innerHTML = '';

  for (const row of rows) {
    const capped = Math.min(row.missingDays, 30);
    const pct = Math.max(4, Math.round((capped / maxDelay) * 100));
    const statusClass = row.missingDays <= 1 ? 'ok' : row.missingDays <= 4 ? 'warn' : 'bad';
    const barColor =
      statusClass === 'ok' ? '#16a34a' : statusClass === 'warn' ? '#d97706' : '#dc2626';

    const div = document.createElement('div');
    div.className = 'delay-row';
    div.innerHTML = `
      <div class="delay-site">
        ${escapeHtml(row.site.site_number)} (${escapeHtml(row.site.bundesland || 'BY')})
        <small>${escapeHtml(row.site.name || '')} • Ost.: ${row.lastDate ? formatDatePL(row.lastDate) : 'brak'}</small>
      </div>
      <div class="delay-bar-track">
        <div class="delay-bar-fill" style="width:${pct}%;background:${barColor};"></div>
      </div>
      <div class="delay-badge ${statusClass}">
        ${row.missingDays === 0 ? 'Na bieżąco' : `${row.missingDays} dni opóźn.`}
      </div>
    `;
    div.onclick = () => {
      document.getElementById('filter-site').value = row.site.site_number;
      const latest = state.reports.find((r) => r.site_number === row.site.site_number);
      if (latest) {
        state.selectedReportId = latest.id;
        const d = String(latest.report_date).slice(0, 10);
        state.calYear = Number(d.slice(0, 4));
        state.calMonth = Number(d.slice(5, 7)) - 1;
      }
      switchTab('reports');
      renderCalendar();
      renderReportsList();
      renderReportSheet();
    };
    chart.appendChild(div);
  }
}

// --- CALENDAR ---
function renderCalendar() {
  const widget = document.getElementById('calendar-widget');
  const filterSite = document.getElementById('filter-site').value;
  const activeSite = state.sites.find((s) => s.site_number === filterSite) || state.sites[0];
  const bundesland = activeSite?.bundesland || 'BY';

  const year = state.calYear;
  const month = state.calMonth;
  const firstDay = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const startDow = (firstDay.getUTCDay() + 6) % 7; // 0 = Poniedziałek
  const today = toIsoToday();

  const relevantReports = filterSite
    ? state.reports.filter((r) => r.site_number === filterSite)
    : state.reports;
  const byDate = new Map();
  for (const r of relevantReports) {
    const d = String(r.report_date).slice(0, 10);
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d).push(r);
  }

  // wybrany raport → podświetl odpowiedni dzień
  const selectedReport = state.reports.find((r) => r.id === state.selectedReportId);
  const selectedDate = selectedReport ? String(selectedReport.report_date).slice(0, 10) : null;

  // nagłówki dni tygodnia
  let cellsHtml = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd']
    .map((d) => `<div class="cal-dow">${d}</div>`)
    .join('');

  // puste pola przed pierwszym dniem miesiąca
  for (let i = 0; i < startDow; i++) {
    cellsHtml += '<div class="cal-day empty"></div>';
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayReports = byDate.get(iso) || [];
    const nonWork = isNonWorkingDay(iso, bundesland);

    let cls = 'status-future';
    if (dayReports.length > 0) {
      cls = dayReports.every(isReportComplete) ? 'status-ok' : 'status-warn';
    } else if (nonWork) {
      cls = 'status-off';
    } else if (iso <= today) {
      cls = 'status-bad';
    }

    const selCls = selectedDate === iso ? 'selected' : '';
    const pdfCls = dayReports.some(r => r.pdf_generated) ? 'has-pdf' : '';
    cellsHtml += `<button type="button" class="cal-day ${cls} ${selCls} ${pdfCls}" data-date="${iso}">${day}</button>`;
  }

  widget.innerHTML = `
    <div class="cal-head">
      <button type="button" class="btn btn-sm" id="cal-prev">&lt;</button>
      <span>${PL_MONTHS[month]} ${year} (${escapeHtml(bundesland)})</span>
      <button type="button" class="btn btn-sm" id="cal-next">&gt;</button>
    </div>
    <div class="cal-grid">${cellsHtml}</div>
    <div class="cal-legend">
      <span><i class="dot" style="background:#16a34a"></i>Gotowy</span>
      <span><i class="dot" style="background:#d97706"></i>Niepełny</span>
      <span><i class="dot" style="background:#dc2626"></i>Brak</span>
      <span><i class="dot" style="background:#94a3b8"></i>Niedz./Święto</span>
    </div>
  `;

  document.getElementById('cal-prev').onclick = () => {
    state.calMonth--;
    if (state.calMonth < 0) {
      state.calMonth = 11;
      state.calYear--;
    }
    renderCalendar();
  };
  document.getElementById('cal-next').onclick = () => {
    state.calMonth++;
    if (state.calMonth > 11) {
      state.calMonth = 0;
      state.calYear++;
    }
    renderCalendar();
  };

  widget.querySelectorAll('.cal-day[data-date]').forEach((btn) => {
    btn.onclick = () => {
      const iso = btn.dataset.date;
      const dayReports = byDate.get(iso) || [];
      if (dayReports.length > 0) {
        // wybieramy pierwszy raport (lub możesz pokazać listę)
        state.selectedReportId = dayReports[0].id;
        state.isEditingReport = false;
        state.draftReport = null;
        renderCalendar();
        renderReportsList();
        renderReportSheet();
      } else {
        startNewReport(filterSite || state.sites[0]?.site_number || '', iso);
      }
    };
  });
}


// --- REPORTS LIST & PDF VIEW ---
function renderSiteFilter() {
  const sel = document.getElementById('filter-site');
  const prev = sel.value;
  sel.innerHTML = '<option value="">Wszystkie budowy</option>';
  for (const s of state.sites) {
    const opt = document.createElement('option');
    opt.value = s.site_number;
    opt.textContent = `${s.site_number} — ${s.name || ''}`;
    sel.appendChild(opt);
  }
  sel.value = prev;
}

function renderReportsList() {
  const filterSite = document.getElementById('filter-site').value;
  const listEl = document.getElementById('reports-list');
  const filtered = filterSite
    ? state.reports.filter((r) => r.site_number === filterSite)
    : state.reports;

  listEl.innerHTML = '';
  for (const r of filtered) {
    const btn = document.createElement('button');
    btn.className = `report-item ${r.id === state.selectedReportId ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="report-item-top">
        <span>${escapeHtml(r.site_number)} • Nr ${escapeHtml(r.report_number)}</span>
        <span>${formatDatePL(r.report_date)}</span>
      </div>
      <div class="report-item-sub">${escapeHtml(r.site_name || '')} • Osób: ${r.workers_count}</div>
    `;
    btn.onclick = () => {
      state.selectedReportId = r.id;
      state.isEditingReport = false;
      state.draftReport = null;
      const d = String(r.report_date).slice(0, 10);
      state.calYear = Number(d.slice(0, 4));
      state.calMonth = Number(d.slice(5, 7)) - 1;
      renderCalendar();
      renderReportsList();
      renderReportSheet();
    };
    listEl.appendChild(btn);
  }
}

function getEmployeeById(id) {
  return state.employees.find((e) => e.id === id);
}

function getNextReportNumber(siteNumber) {
  const nums = state.reports
    .filter((r) => r.site_number === siteNumber)
    .map((r) => Number.parseInt(r.report_number, 10))
    .filter((n) => !Number.isNaN(n));
  return nums.length ? String(Math.max(...nums) + 1) : '1';
}

function startNewReport(siteNumber, isoDate) {
  state.isEditingReport = true;
  state.draftReport = {
    id: null,
    site_number: siteNumber,
    report_number: getNextReportNumber(siteNumber),
    report_date: isoDate || toIsoToday(),
    workers: [],
    work_performed: '',
    special_occurrences: 'Keine besonderen Vorkommnisse',
  };
  renderReportSheet();
}

function renderReportSheet() {
  const sheet = document.getElementById('report-sheet');
  const toolbar = document.getElementById('report-toolbar');
  const btnEdit = document.getElementById('btn-edit-report');
  const btnSave = document.getElementById('btn-save-report');
  const btnCancel = document.getElementById('btn-cancel-edit');
  const btnDelete = document.getElementById('btn-delete-report');

  const report = state.isEditingReport
    ? state.draftReport
    : state.reports.find((r) => r.id === state.selectedReportId);

  if (!report) {
    toolbar.classList.add('hidden');
    sheet.innerHTML =
      '<div class="empty-state">Wybierz raport z kalendarza lub listy po lewej, albo kliknij „+ Nowy raport”.</div>';
    return;
  }

  toolbar.classList.remove('hidden');
  btnEdit.classList.toggle('hidden', state.isEditingReport);
  btnSave.classList.toggle('hidden', !state.isEditingReport);
  btnCancel.classList.toggle('hidden', !state.isEditingReport);
  btnDelete.classList.toggle('hidden', !report.id);

  const site = state.sites.find((s) => s.site_number === report.site_number) || {};
  const { day, kw } = getDayAndKw(report.report_date);
  const workers = Array.isArray(report.workers) ? report.workers : [];
  const totalHours = workers.reduce((sum, w) => sum + calcWorkerHours(w), 0);

  if (!state.isEditingReport) {
    const workerRowsHtml = workers
      .map((w) => {
        const emp = getEmployeeById(w.employee_id);
        const hrs = calcWorkerHours(w).toFixed(2).replace('.', ',');
        const pauseMin = Number(w.break_minutes) || 0;
        return `
          <tr>
            <td><button type="button" class="code-pill" onclick="openEmployeeSummary('${escapeHtml(w.employee_id)}')">${escapeHtml(w.employee_id)}</button></td>
            <td>${escapeHtml(emp ? emp.full_name : 'Nieznany')}</td>
            <td>${escapeHtml(emp?.company || '')}</td>
            <td>${escapeHtml(w.start_time)}</td>
            <td>${pauseMin} min</td>
            <td>${escapeHtml(w.end_time)}</td>
            <td class="num">${hrs}</td>
          </tr>
        `;
      })
      .join('');

    sheet.innerHTML = `
      <div class="pdf-header">
        <div>
          <div class="pdf-company-line">Seufert-Niklaus GmbH • Lindenweg 2 • 97654 Bastheim • Deutschland</div>
          <h2>Bautagesbericht</h2>
        </div>
        <div class="pdf-logo-wrap">
          ${site.logo_data ? `<img class="site-thumb" src="${escapeHtml(site.logo_data)}" alt="Logo budowy" />` : ''}
          <div class="pdf-logo">SEUFERT NIKLAUS</div>
        </div>
      </div>

      <div class="pdf-green-bar">
        Projektbezeichnung: ${escapeHtml(site.name || report.site_name || '')}
      </div>

      <div class="pdf-meta-grid">
        <table class="pdf-meta-table">
          <tr><td class="label">Projekt-Nr.:</td><td>${escapeHtml(report.site_number)}</td></tr>
          <tr><td class="label">Bauherr:</td><td>${escapeHtml(site.client || '')}</td></tr>
          <tr><td class="label">Adresse:</td><td>${escapeHtml(site.address || '')}</td></tr>
        </table>
        <table class="pdf-meta-table">
          <tr><td class="label">Bericht-Nr.:</td><td>${escapeHtml(report.report_number)}</td></tr>
          <tr><td class="label">Datum:</td><td>${formatDatePL(report.report_date)}</td></tr>
          <tr><td class="label">Tag / KW:</td><td>${day} • KW: ${kw}</td></tr>
        </table>
      </div>

      <div class="pdf-amber-bar"><span>Personal</span></div>
      <table class="pdf-workers-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Firma</th>
            <th>Beginn</th>
            <th>Pause</th>
            <th>Ende</th>
            <th class="num">Stunden</th>
          </tr>
        </thead>
        <tbody>${workerRowsHtml}</tbody>
      </table>
      <div class="pdf-summary-row">
        <span>Gesamtpersonal: ${workers.length}</span>
        <span>Summe Stunden: ${totalHours.toFixed(2).replace('.', ',')}</span>
      </div>

      <div class="pdf-amber-bar"><span>Ausgeführte Arbeiten</span></div>
      <div class="pdf-box-text">${escapeHtml(report.work_performed || '—')}</div>

      <div class="pdf-amber-bar"><span>Besondere Vorkommnisse / Behinderungen (gemäß §4 Abs. 3 VOB/B)</span></div>
      <div class="pdf-box-text">${escapeHtml(report.special_occurrences || 'Keine besonderen Vorkommnisse')}</div>
    `;
    return;
  }

  // --- TRYB EDYCJI ---
  const siteOptions = state.sites
    .map(
      (s) =>
        `<option value="${escapeHtml(s.site_number)}" ${
          s.site_number === report.site_number ? 'selected' : ''
        }>${escapeHtml(s.site_number)} — ${escapeHtml(s.name || '')}</option>`
    )
    .join('');

  const editWorkerRows = workers
    .map((w, idx) => {
      const emp = getEmployeeById(w.employee_id);
      return `
        <tr class="drag-row" draggable="true" data-worker-idx="${idx}">
          <td>
            <span class="drag-handle" title="Przeciągnij kolejność">⋮⋮</span>
            <button type="button" class="btn btn-sm w-up" data-idx="${idx}" title="W górę">▲</button>
            <button type="button" class="btn btn-sm w-down" data-idx="${idx}" title="W dół">▼</button>
          </td>
          <td>
            <button type="button" class="code-pill" onclick="openEmployeeSummary('${escapeHtml(w.employee_id)}')">${escapeHtml(w.employee_id)}</button>
            <strong>${escapeHtml(emp ? emp.full_name : 'Nieznany')}</strong>
            <small style="color:#64748b;display:block;">${escapeHtml(emp?.company || '')}</small>
          </td>
          <td><input class="pdf-input w-start" type="time" value="${escapeHtml(w.start_time || '07:00')}" /></td>
          <td><input class="pdf-input w-pause" type="number" min="0" step="15" value="${Number(w.break_minutes) || 0}" /></td>
          <td><input class="pdf-input w-end" type="time" value="${escapeHtml(w.end_time || '18:00')}" /></td>
          <td class="num w-hours">${calcWorkerHours(w).toFixed(2)}</td>
          <td><button type="button" class="btn btn-sm btn-danger w-remove" data-idx="${idx}">Usuń</button></td>
        </tr>
      `;
    })
    .join('');

  sheet.innerHTML = `
    <div class="pdf-green-bar">Edycja raportu ${report.id ? `#${escapeHtml(report.report_number)}` : '(Nowy raport)'}</div>
    <div class="pdf-meta-grid">
      <div class="field">
        <label>Budowa (Projekt-Nr.)</label>
        <select id="edit-site-number" class="pdf-select">${siteOptions}</select>
      </div>
      <div class="field">
        <label>Numer raportu (Bericht-Nr.)</label>
        <input id="edit-report-number" class="pdf-input" value="${escapeHtml(report.report_number || '')}" />
      </div>
      <div class="field">
        <label>Data (Datum)</label>
        <input id="edit-report-date" class="pdf-input" type="date" value="${toInputDate(report.report_date)}" />
      </div>
    </div>

    <div class="pdf-amber-bar">
      <span>Personal (przeciągnij ⋮⋮ aby zmienić kolejność)</span>
      <button type="button" id="btn-fetch-workers" class="btn btn-sm">Pobierz pracowników</button>
    </div>

    <table class="pdf-workers-table">
      <thead>
        <tr>
          <th>Kolejność</th>
          <th>Pracownik</th>
          <th>Beginn</th>
          <th>Pause (min)</th>
          <th>Ende</th>
          <th class="num">Stunden</th>
          <th></th>
        </tr>
      </thead>
      <tbody id="edit-workers-tbody">${editWorkerRows}</tbody>
    </table>

    <div style="margin-top:8px;">
      <button type="button" id="btn-toggle-picker" class="btn btn-sm" title="Dodaj pracownika ręcznie">+</button>
    </div>

    <div id="worker-picker" class="worker-picker hidden">
      <input id="worker-picker-search" class="pdf-input" type="search" placeholder="Wpisz imię, nazwisko, ID lub firmę (np. Karol, technowa)..." />
      <div id="worker-picker-list" class="worker-picker-list"></div>
    </div>

    <div class="pdf-amber-bar">
      <span>Ausgeführte Arbeiten</span>
      <div class="dictate-controls">
        <select id="speech-lang" class="pdf-select" style="width:auto;">
          <option value="pl-PL" ${state.speechLang === 'pl-PL' ? 'selected' : ''}>PL</option>
          <option value="de-DE" ${state.speechLang === 'de-DE' ? 'selected' : ''}>DE</option>
        </select>
        <button type="button" class="btn btn-sm" id="btn-dictate-work">🎙️ Dyktuj</button>
      </div>
    </div>
    <textarea id="edit-work-performed" class="pdf-textarea">${escapeHtml(report.work_performed || '')}</textarea>

    <div class="pdf-amber-bar"><span>Besondere Vorkommnisse</span></div>
    <textarea id="edit-special-occ" class="pdf-textarea">${escapeHtml(report.special_occurrences || '')}</textarea>
  `;

  // Worker picker (jednokrotnego wyboru z wyszukiwarką + ostatni z tej budowy na górze)
  const picker = document.getElementById('worker-picker');
  const searchInput = document.getElementById('worker-picker-search');
  const renderPickerList = () => {
    const q = (searchInput.value || '').toLowerCase().trim();
    const currentSite = document.getElementById('edit-site-number').value;
    const alreadyIds = new Set((state.draftReport.workers || []).map((w) => w.employee_id));

    const sorted = [...state.employees]
      .filter((e) => !alreadyIds.has(e.id))
      .filter((e) => {
        if (!q) return true;
        const fwd = `${e.first_name} ${e.last_name}`.toLowerCase();
        const rev = `${e.last_name} ${e.first_name}`.toLowerCase();
        return (
          e.id.toLowerCase().includes(q) ||
          fwd.includes(q) ||
          rev.includes(q) ||
          (e.company || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aRecent = a.last_site_number === currentSite || (a.site_numbers || []).includes(currentSite) ? 0 : 1;
        const bRecent = b.last_site_number === currentSite || (b.site_numbers || []).includes(currentSite) ? 0 : 1;
        if (aRecent !== bRecent) return aRecent - bRecent;
        return a.full_name.localeCompare(b.full_name);
      });

    const listEl = document.getElementById('worker-picker-list');
    listEl.innerHTML = sorted.length
      ? ''
      : '<div style="padding:10px;color:#64748b;">Brak pasujących pracowników.</div>';

    for (const e of sorted) {
      const isRecent = e.last_site_number === currentSite || (e.site_numbers || []).includes(currentSite);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'worker-pick-item';
      item.innerHTML = `
        <span><span class="code-pill">${escapeHtml(e.id)}</span> <strong>${escapeHtml(e.full_name)}</strong> <small style="color:#64748b;">(${escapeHtml(e.company || 'brak firmy')})</small></span>
        ${isRecent ? '<span class="recent-tag">Ostatnio na tej budowie</span>' : ''}
      `;
      item.onclick = () => {
        syncDraftFromInputs();
        const existing = state.draftReport.workers;
        const lastW = existing[existing.length - 1];
        const isSat = new Date(`${state.draftReport.report_date}T12:00:00Z`).getUTCDay() === 6;

        existing.push({
          employee_id: e.id,
          start_time: lastW ? lastW.start_time : '07:00',
          end_time: lastW ? lastW.end_time : isSat ? '13:00' : '18:00',
          break_minutes: lastW ? lastW.break_minutes : isSat ? 0 : 60,
        });
        renderReportSheet();
      };
      listEl.appendChild(item);
    }
  };

  document.getElementById('edit-site-number').onchange = (e) => {
    if (!state.draftReport.id) {
      document.getElementById('edit-report-number').value = getNextReportNumber(e.target.value);
    }
  };

  document.getElementById('btn-fetch-workers').onclick = () => {
    syncDraftFromInputs();
    const currentSite = state.draftReport.site_number;
    const currentDate = state.draftReport.report_date || toIsoToday();

    const candidates = state.reports
      .filter((r) => r.site_number === currentSite)
      .filter((r) => r.id !== state.draftReport.id)
      .filter((r) => String(r.report_date).slice(0, 10) < currentDate)
      .filter((r) => Array.isArray(r.workers) && r.workers.length > 0)
      .sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)));

    // Pomijamy soboty (day === 6), chyba że budowa ma wyłącznie raporty sobotnie
    const nonSat = candidates.find(
      (r) => new Date(`${String(r.report_date).slice(0, 10)}T12:00:00Z`).getUTCDay() !== 6
    );
    const source = nonSat || candidates[0];

    if (!source) {
      return showToast('Brak wcześniejszych raportów z pracownikami dla tej budowy.');
    }

    const existingIds = new Set(state.draftReport.workers.map((w) => w.employee_id));
    let added = 0;
    for (const w of source.workers) {
      if (!existingIds.has(w.employee_id)) {
        state.draftReport.workers.push({
          employee_id: w.employee_id,
          start_time: w.start_time,
          end_time: w.end_time,
          break_minutes: Number(w.break_minutes) || 0,
        });
        existingIds.add(w.employee_id);
        added++;
      }
    }

    renderReportSheet();
    showToast(`Pobrano ${added} pracowników z dnia ${formatDatePL(source.report_date)}`);
  };

  document.getElementById('btn-toggle-picker').onclick = () => {
    picker.classList.toggle('hidden');
    if (!picker.classList.contains('hidden')) {
      renderPickerList();
      searchInput.focus();
    }
  };
  searchInput.oninput = renderPickerList;

  // Kolejność: przeciąganie myszą + przyciski góra/dół
  let dragSrcIdx = null;
  sheet.querySelectorAll('.drag-row').forEach((tr) => {
    tr.ondragstart = () => {
      dragSrcIdx = Number(tr.dataset.workerIdx);
      tr.classList.add('dragging');
    };
    tr.ondragend = () => tr.classList.remove('dragging');
    tr.ondragover = (e) => e.preventDefault();
    tr.ondrop = (e) => {
      e.preventDefault();
      const targetIdx = Number(tr.dataset.workerIdx);
      if (dragSrcIdx === null || dragSrcIdx === targetIdx) return;
      syncDraftFromInputs();
      const [moved] = state.draftReport.workers.splice(dragSrcIdx, 1);
      state.draftReport.workers.splice(targetIdx, 0, moved);
      renderReportSheet();
    };
  });

  sheet.querySelectorAll('.w-up').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.idx);
      if (idx <= 0) return;
      syncDraftFromInputs();
      [state.draftReport.workers[idx - 1], state.draftReport.workers[idx]] = [
        state.draftReport.workers[idx],
        state.draftReport.workers[idx - 1],
      ];
      renderReportSheet();
    };
  });

  sheet.querySelectorAll('.w-down').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.idx);
      if (idx >= state.draftReport.workers.length - 1) return;
      syncDraftFromInputs();
      [state.draftReport.workers[idx], state.draftReport.workers[idx + 1]] = [
        state.draftReport.workers[idx + 1],
        state.draftReport.workers[idx],
      ];
      renderReportSheet();
    };
  });

  sheet.querySelectorAll('.w-remove').forEach((btn) => {
    btn.onclick = () => {
      syncDraftFromInputs();
      state.draftReport.workers.splice(Number(btn.dataset.idx), 1);
      renderReportSheet();
    };
  });

  // Dyktowanie mowy (darmowe Web Speech API)
  document.getElementById('speech-lang').onchange = (e) => {
    state.speechLang = e.target.value;
  };
  document.getElementById('btn-dictate-work').onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      return showToast('Twoja przeglądarka nie obsługuje dyktowania (użyj Chrome/Edge).');
    }
    const rec = new SR();
    rec.lang = state.speechLang;
    rec.interimResults = false;
    rec.onstart = () => showToast(`Słucham (${state.speechLang})... mów teraz`);
    rec.onresult = (ev) => {
      const txt = ev.results[0][0].transcript;
      const ta = document.getElementById('edit-work-performed');
      ta.value = ta.value ? `${ta.value}\n- ${txt}` : `- ${txt}`;
    };
    rec.onerror = (ev) => showToast(`Błąd mikrofonu: ${ev.error}`);
    rec.start();
  };
}

function syncDraftFromInputs() {
  if (!state.draftReport) return;
  state.draftReport.site_number = document.getElementById('edit-site-number').value;
  state.draftReport.report_number = document.getElementById('edit-report-number').value.trim();
  state.draftReport.report_date = document.getElementById('edit-report-date').value;
  state.draftReport.work_performed = document.getElementById('edit-work-performed').value;
  state.draftReport.special_occurrences = document.getElementById('edit-special-occ').value;

  const rows = document.querySelectorAll('#edit-workers-tbody tr');
  state.draftReport.workers = Array.from(rows).map((tr, i) => ({
    employee_id: state.draftReport.workers[i].employee_id,
    start_time: tr.querySelector('.w-start').value,
    end_time: tr.querySelector('.w-end').value,
    break_minutes: Number(tr.querySelector('.w-pause').value) || 0,
  }));
}

// --- SORTABLE TABLES: SITES & EMPLOYEES ---
function sortArray(arr, { key, dir }) {
  return [...arr].sort((a, b) => {
    const va = String(a[key] ?? '').toLowerCase();
    const vb = String(b[key] ?? '').toLowerCase();
    return dir === 'asc' ? va.localeCompare(vb, 'pl') : vb.localeCompare(va, 'pl');
  });
}

function sortArrow(sortState, key) {
  if (sortState.key !== key) return '↕';
  return sortState.dir === 'asc' ? '▲' : '▼';
}

function renderSitesTable() {
  const wrap = document.getElementById('sites-table-wrap');
  const sorted = sortArray(state.sites, state.siteSort);
  const rows = sorted
    .map((s) => {
      const mgr = s.manager_employee_id ? getEmployeeById(s.manager_employee_id) : null;
      return `
        <tr>
          <td>${s.logo_data ? `<img class="avatar-sm" src="${escapeHtml(s.logo_data)}" />` : '—'}</td>
          <td><strong>${escapeHtml(s.site_number)}</strong></td>
          <td>${escapeHtml(s.name || '')}</td>
          <td><span class="code-pill">${escapeHtml(s.bundesland || 'BY')}</span></td>
          <td>${mgr ? `<button class="code-pill" onclick="openEmployeeSummary('${escapeHtml(mgr.id)}')">${escapeHtml(mgr.id)}</button> ${escapeHtml(mgr.full_name)}` : '—'}</td>
          <td>${escapeHtml(s.address || '')}</td>
          <td>${s.gps_pin_url ? `<a href="${escapeHtml(s.gps_pin_url)}" target="_blank">Mapa</a>` : '—'}</td>
          <td><button class="btn btn-sm" onclick="openSiteModal(${s.id})">Edytuj</button></td>
        </tr>
      `;
    })
    .join('');

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Logo</th>
          <th class="sortable" data-sort="site_number">Nr budowy ${sortArrow(state.siteSort, 'site_number')}</th>
          <th class="sortable" data-sort="name">Nazwa ${sortArrow(state.siteSort, 'name')}</th>
          <th class="sortable" data-sort="bundesland">Land ${sortArrow(state.siteSort, 'bundesland')}</th>
          <th>Kierownik / Kontakt</th>
          <th class="sortable" data-sort="address">Adres ${sortArrow(state.siteSort, 'address')}</th>
          <th>GPS</th>
          <th></th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  wrap.querySelectorAll('th.sortable').forEach((th) => {
    th.onclick = () => {
      const key = th.dataset.sort;
      state.siteSort = {
        key,
        dir: state.siteSort.key === key && state.siteSort.dir === 'asc' ? 'desc' : 'asc',
      };
      renderSitesTable();
    };
  });
}

function renderEmployeesTable() {
  const q = (document.getElementById('emp-search').value || '').toLowerCase();
  const filtered = state.employees.filter(
    (e) =>
      e.id.toLowerCase().includes(q) ||
      e.full_name.toLowerCase().includes(q) ||
      `${e.first_name} ${e.last_name}`.toLowerCase().includes(q) ||
      (e.company || '').toLowerCase().includes(q) ||
      (e.phone || '').toLowerCase().includes(q)
  );
  const sorted = sortArray(filtered, state.empSort);

  const wrap = document.getElementById('employees-table-wrap');
  const rows = sorted
    .map(
      (e) => `
      <tr>
        <td>${e.photo_data ? `<img class="avatar-sm" src="${escapeHtml(e.photo_data)}" />` : '—'}</td>
        <td><button class="code-pill" onclick="openEmployeeSummary('${escapeHtml(e.id)}')">${escapeHtml(e.id)}</button></td>
        <td>${escapeHtml(e.last_name)}</td>
        <td>${escapeHtml(e.first_name)}</td>
        <td>${escapeHtml(e.company || '')}</td>
        <td>${escapeHtml(e.phone || '—')}</td>
        <td>${(e.site_numbers || []).map((n) => `<span class="code-pill">${escapeHtml(n)}</span>`).join(' ')}</td>
        <td>${escapeHtml((e.permissions || []).join(', ') || '—')}</td>
        <td><button class="btn btn-sm" onclick="openEmployeeModal('${escapeHtml(e.id)}')">Edytuj</button></td>
      </tr>
    `
    )
    .join('');

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Foto</th>
          <th class="sortable" data-sort="id">ID ${sortArrow(state.empSort, 'id')}</th>
          <th class="sortable" data-sort="last_name">Nazwisko ${sortArrow(state.empSort, 'last_name')}</th>
          <th class="sortable" data-sort="first_name">Imię ${sortArrow(state.empSort, 'first_name')}</th>
          <th class="sortable" data-sort="company">Firma ${sortArrow(state.empSort, 'company')}</th>
          <th>Telefon</th>
          <th>Budowy</th>
          <th>Uprawnienia</th>
          <th></th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  wrap.querySelectorAll('th.sortable').forEach((th) => {
    th.onclick = () => {
      const key = th.dataset.sort;
      state.empSort = {
        key,
        dir: state.empSort.key === key && state.empSort.dir === 'asc' ? 'desc' : 'asc',
      };
      renderEmployeesTable();
    };
  });
}

// --- MODALS ---
function openModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

window.openEmployeeSummary = (empId) => {
  const e = getEmployeeById(empId);
  if (!e) return;
  let totalHours = 0;
  let reportCount = 0;
  for (const r of state.reports) {
    const hit = (r.workers || []).find((w) => w.employee_id === empId);
    if (hit) {
      reportCount++;
      totalHours += calcWorkerHours(hit);
    }
  }
  openModal(
    `Pracownik [${e.id}] — ${e.full_name}`,
    `
      <div class="emp-summary-head">
        ${e.photo_data ? `<img class="emp-avatar-lg" src="${escapeHtml(e.photo_data)}" />` : '<div class="emp-avatar-lg"></div>'}
        <div>
          <div style="font-size:17px;font-weight:700;">${escapeHtml(e.full_name)}</div>
          <div style="color:var(--muted);">${escapeHtml(e.company || 'Brak firmy')}</div>
          <div>Tel.: <strong>${escapeHtml(e.phone || '—')}</strong></div>
        </div>
      </div>
      <div><strong>Budowy:</strong> ${(e.site_numbers || []).join(', ') || '—'}</div>
      <div><strong>Uprawnienia:</strong> ${(e.permissions || []).join(', ') || '—'}</div>
      <div><strong>Dodał:</strong> ${escapeHtml(e.added_by || '—')}</div>
      <div><strong>Statystyki z bazy:</strong> ${reportCount} dni pracy • łącznie <strong>${totalHours.toFixed(2)} h</strong></div>
      <div class="modal-footer">
        <button type="button" class="btn" onclick="document.getElementById('modal-close').click()">Zamknij</button>
        <button type="button" class="btn btn-primary" onclick="openEmployeeModal('${escapeHtml(e.id)}')">Edytuj pracownika</button>
      </div>
    `
  );
};

window.openSiteModal = (id = null) => {
  const s = id ? state.sites.find((x) => x.id === id) : {};
  let logoData = s.logo_data || '';
  const landOpts = BUNDESLAENDER.map(
    ([code, name]) => `<option value="${code}" ${(s.bundesland || 'BY') === code ? 'selected' : ''}>${code} — ${name}</option>`
  ).join('');
  const mgrOpts =
    '<option value="">— brak —</option>' +
    state.employees
      .map(
        (e) =>
          `<option value="${escapeHtml(e.id)}" ${s.manager_employee_id === e.id ? 'selected' : ''}>[${escapeHtml(e.id)}] ${escapeHtml(e.full_name)}</option>`
      )
      .join('');

  openModal(
    id ? `Edytuj budowę ${s.site_number}` : 'Nowa budowa',
    `
      <form id="site-modal-form" style="display:flex;flex-direction:column;gap:10px;">
        <div class="field"><label>Numer budowy</label><input name="site_number" required value="${escapeHtml(s.site_number || '')}" /></div>
        <div class="field"><label>Nazwa projektu</label><input name="name" value="${escapeHtml(s.name || '')}" /></div>
        <div class="field"><label>Land (Bundesland — do świąt)</label><select name="bundesland">${landOpts}</select></div>
        <div class="field"><label>Osoba zarządzająca / kontaktowa</label><select name="manager_employee_id">${mgrOpts}</select></div>
        <div class="field"><label>Inwestor (Bauherr)</label><input name="client" value="${escapeHtml(s.client || '')}" /></div>
        <div class="field"><label>Adres</label><input name="address" value="${escapeHtml(s.address || '')}" /></div>
        <div class="field"><label>Link do pineski GPS</label><input name="gps_pin_url" value="${escapeHtml(s.gps_pin_url || '')}" /></div>
        <div class="field"><label>Miniaturka / Logo budowy</label><input id="site-logo-file" type="file" accept="image/*" /></div>
        <div class="field"><label>Uwagi</label><textarea name="notes">${escapeHtml(s.notes || '')}</textarea></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="m-cancel">Anuluj</button>
          <button type="submit" class="btn btn-primary">Zapisz</button>
        </div>
      </form>
    `
  );

  document.getElementById('m-cancel').onclick = closeModal;
  document.getElementById('site-logo-file').onchange = async (ev) => {
    if (ev.target.files[0]) logoData = await resizeImageToDataUrl(ev.target.files[0], 200);
  };
  document.getElementById('site-modal-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const payload = { ...Object.fromEntries(new FormData(ev.target).entries()), logo_data: logoData || null };
    if (id) await api(`/api/sites/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/sites', { method: 'POST', body: JSON.stringify(payload) });
    showToast('Zapisano budowę');
    closeModal();
    await loadAll();
  };
};

window.openEmployeeModal = (empId = null) => {
  const e = empId ? state.employees.find((x) => x.id === empId) : {};
  let photoData = e.photo_data || '';

  openModal(
    empId ? `Edytuj pracownika [${e.id}]` : 'Nowy pracownik (ID wygeneruje się automatycznie)',
    `
      <form id="emp-modal-form" style="display:flex;flex-direction:column;gap:10px;">
        <div class="field"><label>Nazwisko</label><input name="last_name" required value="${escapeHtml(e.last_name || '')}" /></div>
        <div class="field"><label>Imię</label><input name="first_name" required value="${escapeHtml(e.first_name || '')}" /></div>
        <div class="field"><label>Firma</label><input name="company" value="${escapeHtml(e.company || 'Seufert-Niklaus GmbH')}" /></div>
        <div class="field"><label>Telefon</label><input name="phone" value="${escapeHtml(e.phone || '')}" /></div>
        <div class="field"><label>Zdjęcie pracownika</label><input id="emp-photo-file" type="file" accept="image/*" /></div>
        <div class="field"><label>Budowy (oddzielone przecinkami)</label><input name="site_numbers" value="${escapeHtml((e.site_numbers || []).join(', '))}" /></div>
        <div class="field"><label>Uprawnienia (oddzielone przecinkami)</label><input name="permissions" value="${escapeHtml((e.permissions || []).join(', '))}" /></div>
        <div class="field"><label>Kto dodał (adnotacja)</label><input name="added_by" value="${escapeHtml(e.added_by || 'Karol')}" /></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="m-cancel">Anuluj</button>
          <button type="submit" class="btn btn-primary">Zapisz</button>
        </div>
      </form>
    `
  );

  document.getElementById('m-cancel').onclick = closeModal;
  document.getElementById('emp-photo-file').onchange = async (ev) => {
    if (ev.target.files[0]) photoData = await resizeImageToDataUrl(ev.target.files[0], 240);
  };
  document.getElementById('emp-modal-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const raw = Object.fromEntries(new FormData(ev.target).entries());
    const payload = {
      ...raw,
      photo_data: photoData || null,
      site_numbers: raw.site_numbers.split(',').map((x) => x.trim()).filter(Boolean),
      permissions: raw.permissions.split(',').map((x) => x.trim()).filter(Boolean),
    };
    if (empId) await api(`/api/employees/${empId}`, { method: 'PUT', body: JSON.stringify(payload) });
    else {
      const created = await api('/api/employees', { method: 'POST', body: JSON.stringify(payload) });
      showToast(`Dodano pracownika z ID: ${created.id}`);
    }
    closeModal();
    await loadAll();
  };
};

// --- EVENTS ---
document.querySelectorAll('.tab').forEach((btn) => {
  btn.onclick = () => switchTab(btn.dataset.tab);
});

document.getElementById('filter-site').onchange = () => {
  renderCalendar();
  renderReportsList();
};
document.getElementById('emp-search').oninput = renderEmployeesTable;
document.getElementById('modal-close').onclick = closeModal;
document.getElementById('btn-new-site').onclick = () => window.openSiteModal(null);
document.getElementById('btn-new-employee').onclick = () => window.openEmployeeModal(null);
const btnNewReport = document.getElementById('btn-new-report');
if (btnNewReport) {
  btnNewReport.onclick = () =>
    startNewReport(document.getElementById('filter-site').value || state.sites[0]?.site_number || '', toIsoToday());
}

document.getElementById('btn-edit-report').onclick = () => {
  const r = state.reports.find((x) => x.id === state.selectedReportId);
  if (!r) return;
  state.draftReport = JSON.parse(JSON.stringify(r));
  state.isEditingReport = true;
  renderReportSheet();
};

document.getElementById('btn-cancel-edit').onclick = () => {
  state.isEditingReport = false;
  state.draftReport = null;
  renderReportSheet();
};

document.getElementById('btn-save-report').onclick = async () => {
  try {
    syncDraftFromInputs();
    const d = state.draftReport;
    if (!d.site_number || !d.report_number || !d.report_date) {
      return showToast('Uzupełnij budowę, numer raportu i datę!');
    }
    if (d.id) {
      const updated = await api(`/api/reports/${d.id}`, { method: 'PUT', body: JSON.stringify(d) });
      state.selectedReportId = updated.id;
      showToast('Zapisano zmiany w raporcie');
    } else {
      const created = await api('/api/reports', { method: 'POST', body: JSON.stringify(d) });
      state.selectedReportId = created.id;
      showToast('Utworzono nowy raport');
    }
    state.isEditingReport = false;
    state.draftReport = null;
    await loadAll();
  } catch (err) {
    showToast(`Błąd: ${err.message}`);
  }
};

document.getElementById('btn-delete-report').onclick = async () => {
  if (!state.selectedReportId) return;
  if (!confirm('Na pewno usunąć ten raport z bazy danych?')) return;
  await api(`/api/reports/${state.selectedReportId}`, { method: 'DELETE' });
  state.selectedReportId = null;
  showToast('Usunięto raport');
  await loadAll();
};

document.getElementById('btn-print-report').onclick = () => window.print();

initThemeAndClock();
loadAll().catch((err) => showToast(`Błąd ładowania: ${err.message}`));
