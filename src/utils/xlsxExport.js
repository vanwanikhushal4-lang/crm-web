import { strToU8, zipSync } from 'fflate';

function spreadsheetColumn(index) {
  let column = '';
  for (; index >= 0; index = Math.floor(index / 26) - 1) {
    column = String.fromCharCode(index % 26 + 65) + column;
  }
  return column;
}

function escapeXml(value) {
  return String(value).split('').filter(character => {
    const code = character.charCodeAt(0);
    return code === 0x09 || code === 0x0A || code === 0x0D || (code >= 0x20 && code !== 0xFFFE && code !== 0xFFFF);
  }).join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name) {
  return String(name || 'Report')
    .replace(/[\\/?*:[\]]/g, '')
    .replace(/^'+|'+$/g, '')
    .trim()
    .slice(0, 31) || 'Report';
}

export function downloadXlsx(filename, sheetName, rows) {
  return downloadWorkbookXlsx(filename, [{ name: sheetName, rows }]);
}

export function downloadWorkbookXlsx(filename, sheets) {
  if (!Array.isArray(sheets) || sheets.length === 0 ||
      sheets.some(sheet => !sheet || !Array.isArray(sheet.rows) || sheet.rows.length === 0)) {
    throw new Error('No data available to export');
  }

  const usedNames = new Set();
  const workbookSheets = sheets.map((sheet, index) => {
    const name = sanitizeSheetName(sheet.name);
    let uniqueName = name;
    let suffix = 2;
    while (usedNames.has(uniqueName.toLowerCase())) {
      const ending = ` ${suffix++}`;
      uniqueName = name.slice(0, 31 - ending.length) + ending;
    }
    usedNames.add(uniqueName.toLowerCase());
    const columnCount = sheet.rows.reduce((max, row) => Math.max(max, row.length), 0);
    const columns = Array.from({ length: columnCount }, (_, columnIndex) => {
      const width = Math.min(48, sheet.rows.reduce((max, row) =>
        Math.max(max, String(row[columnIndex] ?? '').length + 2), 10
      ));
      return `<col min="${columnIndex + 1}" max="${columnIndex + 1}" width="${width}" customWidth="1"/>`;
    }).join('');
    const worksheetRows = sheet.rows.map((row, rowIndex) => {
      const cells = row.map((value, columnIndex) => {
        const reference = `${spreadsheetColumn(columnIndex)}${rowIndex + 1}`;
        return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value ?? '')}</t></is></c>`;
      }).join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join('');
    return {
      name: uniqueName,
      sheetId: index + 1,
      worksheet: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<cols>${columns}</cols><sheetData>${worksheetRows}</sheetData></worksheet>`
    };
  });
  const sheetElements = workbookSheets.map(sheet =>
    `<sheet name="${escapeXml(sheet.name)}" sheetId="${sheet.sheetId}" r:id="rId${sheet.sheetId}"/>`
  ).join('');
  const relationships = workbookSheets.map(sheet =>
    `<Relationship Id="rId${sheet.sheetId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheet.sheetId}.xml"/>`
  ).join('');
  const contentTypes = workbookSheets.map(sheet =>
    `<Override PartName="/xl/worksheets/sheet${sheet.sheetId}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');
  const files = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      contentTypes +
      '</Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${sheetElements}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      relationships +
      '</Relationships>')
  };
  workbookSheets.forEach(sheet => {
    files[`xl/worksheets/sheet${sheet.sheetId}.xml`] = strToU8(sheet.worksheet);
  });
  const blob = new Blob([zipSync(files, { level: 6 })], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const safeFilename = String(filename || 'report')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\.xlsx$/i, '') || 'report';
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeFilename}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
