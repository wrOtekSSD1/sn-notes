import fs from 'node:fs/promises';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const PDF_DIR = path.resolve('pdf');
const OUTPUT_DIR = path.resolve('output');

/**
 * Grupuje elementy tekstowe ze strony PDF w wiersze na podstawie współrzędnej Y.
 */
function groupItemsIntoRows(items, yTolerance = 2.5) {
  const rows = [];

  for (const item of items) {
    const text = item.str.replace(/\u00a0/g, ' ').trim();
    if (!text) continue;

    const x = item.transform[4];
    const y = item.transform[5];

    let row = rows.find((r) => Math.abs(r.y - y) <= yTolerance);
    if (!row) {
      row = { y, cells: [] };
      rows.push(row);
    }
    row.cells.push({ x, y, text, width: item.width });
  }

  // Sortowanie od góry do dołu (malejące Y w PDF) i od lewej do prawej (rosnące X)
  rows.sort((a, b) => b.y - a.y);
  for (const row of rows) {
    row.cells.sort((a, b) => a.x - b.x);
    row.text = row.cells.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
  }

  return rows;
}

/**
 * Zamienia liczbę w formacie niemieckim ("1,00", "30,00") na float.
 */
function parseGermanNumber(str) {
  if (!str) return null;
  const match = str.match(/-?\d+(?:[.,]\d+)?/);
  if (!match) return null;
  return Number.parseFloat(match[0].replace(',', '.'));
}

/**
 * Zamienia datę DD.MM.YYYY na YYYY-MM-DD.
 */
function toIsoDate(ddmmyyyy) {
  const match = ddmmyyyy?.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Zamienia czas HH:MM na minuty od północy.
 */
function timeToMinutes(hhmm) {
  const match = hhmm?.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

/**
 * Parsuje jedną stronę raportu Bautagesbericht.
 */
function parseReportPage(rows, sourceFile, pageNumber) {
  const fullText = rows.map((r) => r.text).join('\n');

  const projectNameMatch = fullText.match(/Projektbezeichnung:\s*(.+)/);
  const projectNrMatch = fullText.match(/Projekt-Nr\.:\s*(\S+)/);
  const bauherrRow = rows.find((r) => r.text.startsWith('Bauherr:'));
  const client = bauherrRow
    ? bauherrRow.cells
        .filter((c) => c.x < 320)
        .map((c) => c.text)
        .join(' ')
        .replace(/^Bauherr:\s*/, '')
        .trim()
    : null;
  const reportNrMatch = fullText.match(/Bericht-Nr\.:\s*(\S+)/);
  const pageMatch = fullText.match(/Seite:\s*(\S+)/);
  const dateMatch = fullText.match(/Datum:\s*(\d{2}\.\d{2}\.\d{4})/);
  const tagMatch = fullText.match(/Tag:\s*(\S+)/);
  const kwMatch = fullText.match(/KW:\s*(\d+)/);

  // Adres: między "Adresse:" a "Bericht-Nr.:"
  const adresseIdx = rows.findIndex((r) => r.text.startsWith('Adresse:'));
  const berichtIdx = rows.findIndex((r) => r.text.startsWith('Bericht-Nr.:'));
  let address = null;
  if (adresseIdx !== -1 && berichtIdx > adresseIdx) {
    address = rows
      .slice(adresseIdx, berichtIdx)
      .map((r) => {
        // Bierzemy tylko lewą kolumnę (przed sekcją Wetter po prawej stronie, x < 320)
        const leftCells = r.cells.filter((c) => c.x < 320);
        return leftCells
          .map((c) => c.text)
          .join(' ')
          .replace(/^Adresse:\s*/, '')
          .trim();
      })
      .filter(Boolean)
      .join(', ');
  }

  // Sekcja Personal
  const personalHeaderIdx = rows.findIndex(
    (r) =>
      r.text.includes('Name') &&
      r.text.includes('Firma') &&
      r.text.includes('Beginn') &&
      r.text.includes('Pause') &&
      r.text.includes('Ende') &&
      r.text.includes('Stunden')
  );

  const gesamtIdx = rows.findIndex((r) => r.text.includes('Gesamtpersonal:'));

  const workers = [];
  if (personalHeaderIdx !== -1 && gesamtIdx > personalHeaderIdx) {
    const headerRow = rows[personalHeaderIdx];
    const colX = {
      firma: headerRow.cells.find((c) => c.text.includes('Firma'))?.x ?? 180,
      beginn: headerRow.cells.find((c) => c.text.includes('Beginn'))?.x ?? 350,
      pause: headerRow.cells.find((c) => c.text.includes('Pause'))?.x ?? 400,
      ende: headerRow.cells.find((c) => c.text.includes('Ende'))?.x ?? 460,
      stunden: headerRow.cells.find((c) => c.text.includes('Stunden'))?.x ?? 510,
    };

    for (let i = personalHeaderIdx + 1; i < gesamtIdx; i++) {
      const row = rows[i];
      if (!row.cells.length) continue;

      const nameParts = [];
      const firmaParts = [];
      const beginnParts = [];
      const pauseParts = [];
      const endeParts = [];
      const stundenParts = [];

      for (const cell of row.cells) {
        if (cell.x < colX.firma - 10) {
          nameParts.push(cell.text);
        } else if (cell.x < colX.beginn - 15) {
          firmaParts.push(cell.text);
        } else if (cell.x < colX.pause - 15) {
          beginnParts.push(cell.text);
        } else if (cell.x < colX.ende - 15) {
          pauseParts.push(cell.text);
        } else if (cell.x < colX.stunden - 20) {
          endeParts.push(cell.text);
        } else {
          stundenParts.push(cell.text);
        }
      }

      const name = nameParts.join(' ').trim();
      const company = firmaParts.join(' ').trim();
      const startTime = beginnParts.join(' ').trim();
      const pauseRaw = pauseParts.join(' ').trim();
      const endTime = endeParts.join(' ').trim();
      const hoursRaw = stundenParts.join(' ').trim();

      if (!name && !startTime) continue;

      const breakHours = parseGermanNumber(pauseRaw) ?? 0;
      const hours = parseGermanNumber(hoursRaw);

      workers.push({
        name,
        company,
        startTime,
        endTime,
        breakHours,
        breakMinutes: Math.round(breakHours * 60),
        hours,
      });
    }
  }

  let expectedPersonalCount = null;
  let expectedTotalHours = null;
  if (gesamtIdx !== -1) {
    const gesamtText = rows[gesamtIdx].text;
    const gpMatch = gesamtText.match(/Gesamtpersonal:\s*(\d+)/);
    const shMatch = gesamtText.match(/Summe Stunden:\s*([\d.,]+)/);
    expectedPersonalCount = gpMatch ? Number.parseInt(gpMatch[1], 10) : null;
    expectedTotalHours = shMatch ? parseGermanNumber(shMatch[1]) : null;
  }

  // Sekcja Ausgeführte Arbeiten (może nie występować!)
  const workIdx = rows.findIndex((r) => r.text === 'Ausgeführte Arbeiten');
  const occIdx = rows.findIndex((r) =>
    r.text.startsWith('Besondere Vorkommnisse')
  );
  const sigIdx = rows.findIndex((r) =>
    r.text.startsWith('Unterschriften / Bestätigung')
  );

  const workPerformed = [];
  if (workIdx !== -1) {
    const endWorkIdx = occIdx !== -1 ? occIdx : sigIdx;
    if (endWorkIdx > workIdx) {
      for (let i = workIdx + 1; i < endWorkIdx; i++) {
        workPerformed.push(rows[i].text);
      }
    }
  }

  let specialOccurrences = '';
  if (occIdx !== -1 && sigIdx > occIdx) {
    specialOccurrences = rows
      .slice(occIdx + 1, sigIdx)
      .map((r) => r.text)
      .join('\n');
  }

  const dateStr = dateMatch?.[1] ?? null;

  const report = {
    sourceFile,
    pageNumber,
    projectName: projectNameMatch?.[1]?.trim() ?? null,
    projectNumber: projectNrMatch?.[1]?.trim() ?? null,
    client,
    address,
    reportNumber: reportNrMatch?.[1]?.trim() ?? null,
    reportPage: pageMatch?.[1]?.trim() ?? null,
    date: toIsoDate(dateStr),
    dateRaw: dateStr,
    dayOfWeek: tagMatch?.[1]?.trim() ?? null,
    calendarWeek: kwMatch ? Number.parseInt(kwMatch[1], 10) : null,
    workers,
    expectedPersonalCount,
    expectedTotalHours,
    workPerformed,
    specialOccurrences,
  };

  // Walidacja 100% dokładności
  const errors = [];
  if (!report.projectNumber) errors.push('Brak Projekt-Nr.');
  if (!report.reportNumber) errors.push('Brak Bericht-Nr.');
  if (!report.date) errors.push('Brak lub błędna data');

  if (
    expectedPersonalCount !== null &&
    workers.length !== expectedPersonalCount
  ) {
    errors.push(
      `Niezgodna liczba pracowników: sparsowano ${workers.length}, w PDF jest ${expectedPersonalCount}`
    );
  }

  const summedHours = workers.reduce((acc, w) => acc + (w.hours ?? 0), 0);
  if (
    expectedTotalHours !== null &&
    Math.abs(summedHours - expectedTotalHours) > 0.01
  ) {
    errors.push(
      `Niezgodna suma godzin: obliczona ${summedHours.toFixed(2)}, w PDF jest ${expectedTotalHours.toFixed(2)}`
    );
  }

  for (const w of workers) {
    const startMin = timeToMinutes(w.startTime);
    const endMin = timeToMinutes(w.endTime);
    if (startMin === null || endMin === null) {
      errors.push(`Niepoprawne godziny dla pracownika ${w.name}`);
      continue;
    }
    const calcHours = (endMin - startMin - w.breakMinutes) / 60;
    if (w.hours !== null && Math.abs(calcHours - w.hours) > 0.01) {
      errors.push(
        `Niezgodność godzin dla ${w.name}: (${w.endTime} - ${w.startTime} - ${w.breakHours}h) = ${calcHours.toFixed(2)}, w PDF = ${w.hours}`
      );
    }
  }

  report.validation = {
    valid: errors.length === 0,
    errors,
  };

  return report;
}

async function parsePdfFile(filePath) {
  const data = new Uint8Array(await fs.readFile(filePath));
  const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const fileName = path.basename(filePath);
  const reports = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rows = groupItemsIntoRows(textContent.items);
    const report = parseReportPage(rows, fileName, pageNum);
    reports.push(report);
  }

  return reports;
}

async function main() {
  const entries = await fs.readdir(PDF_DIR);
  const pdfFiles = entries
    .filter((f) => f.toLowerCase().endsWith('.pdf'))
    .sort()
    .map((f) => path.join(PDF_DIR, f));

  if (pdfFiles.length === 0) {
    console.log('Brak plików PDF w folderze pdf/');
    return;
  }

  const allReports = [];
  for (const file of pdfFiles) {
    const reports = await parsePdfFile(file);
    allReports.push(...reports);
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const outPath = path.join(OUTPUT_DIR, 'parsed-reports.json');
  await fs.writeFile(outPath, JSON.stringify(allReports, null, 2), 'utf8');

  let invalidCount = 0;
  for (const r of allReports) {
    const status = r.validation.valid ? 'OK' : 'BŁĄD';
    if (!r.validation.valid) invalidCount++;
    console.log(
      `[${status}] ${r.sourceFile} (str. ${r.pageNumber}) | Budowa: ${r.projectNumber} | Raport: ${r.reportNumber} | Data: ${r.date} | Pracowników: ${r.workers.length}/${r.expectedPersonalCount} | Suma h: ${r.expectedTotalHours}`
    );
    if (!r.validation.valid) {
      for (const err of r.validation.errors) {
        console.log(`   -> ${err}`);
      }
    }
  }

  console.log(
    `\nPodsumowanie: sparsowano ${allReports.length} stron z ${pdfFiles.length} plików. Błędów walidacji: ${invalidCount}.`
  );
  console.log(`Zapisano wynik do: ${outPath}`);
}

main().catch((err) => {
  console.error('Błąd krytyczny:', err);
  process.exit(1);
});
