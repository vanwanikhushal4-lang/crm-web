const MARGIN = 12;
const LINE_HEIGHT = 4.5;

function clean(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').replace(/\p{Cc}/gu, character =>
    character === '\n' || character === '\t' ? character : ''
  );
}

export async function downloadReportPdf(filename, title, subtitle, sections) {
  if (!Array.isArray(sections) || !sections.length ||
      sections.some(section => !section || !Array.isArray(section.headers) || !section.headers.length || !Array.isArray(section.rows))) {
    throw new Error('No valid report sections available to export');
  }
  const columnCount = sections.reduce((max, section) => Math.max(max, section.headers.length), 0);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    unit: 'mm',
    format: 'a4',
    orientation: columnCount > 4 ? 'landscape' : 'portrait',
    compress: true,
    putOnlyUsedFonts: true
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const tableWidth = pageWidth - MARGIN * 2;
  const bottom = pageHeight - MARGIN;
  let y = MARGIN;

  const pageHeader = continued => {
    if (continued) pdf.addPage();
    y = MARGIN;
    pdf.setFont('helvetica', 'bold').setFontSize(15).setTextColor('#142338');
    pdf.text(title + (continued ? ' (continued)' : ''), MARGIN, y + 5);
    y += 9;
    pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor('#486079');
    const subtitleLines = pdf.splitTextToSize(clean(subtitle), tableWidth);
    pdf.text(subtitleLines, MARGIN, y + 3);
    y += subtitleLines.length * 4 + 5;
  };

  const sectionHeader = (sectionTitle, continued = false) => {
    if (!sectionTitle) return;
    if (y > bottom - 18) pageHeader(true);
    pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor('#142338');
    pdf.text(sectionTitle + (continued ? ' (continued)' : ''), MARGIN, y + 4);
    y += 7;
  };

  const tableHeader = headers => {
    const columnWidth = tableWidth / headers.length;
    const headerLines = headers.map(header => pdf.splitTextToSize(clean(header), columnWidth - 6));
    const rowHeight = Math.max(8, Math.max(...headerLines.map(lines => lines.length)) * LINE_HEIGHT + 3);
    pdf.setFillColor('#e5eef7').rect(MARGIN, y, tableWidth, rowHeight, 'F');
    pdf.setFont('helvetica', 'bold').setFontSize(8).setTextColor('#102845');
    headerLines.forEach((lines, index) => {
      pdf.text(lines, MARGIN + index * columnWidth + 3, y + 4.5, { lineHeightFactor: 1.2 });
    });
    y += rowHeight;
  };

  const startSectionPage = (sectionTitle, headers) => {
    pageHeader(true);
    if (sectionTitle) sectionHeader(sectionTitle, true);
    tableHeader(headers);
  };

  pageHeader(false);
  sections.forEach(section => {
    sectionHeader(section.title);
    const columnWidth = tableWidth / section.headers.length;
    tableHeader(section.headers);
    if (!section.rows.length) {
      pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor('#486079');
      pdf.text('No data for this section.', MARGIN + 3, y + 5);
      y += 11;
      return;
    }

    section.rows.forEach((row, rowIndex) => {
      const cells = section.headers.map((header, index) =>
        pdf.splitTextToSize(clean(row[index]) || '-', columnWidth - 6)
      );
      const maxLines = Math.max(...cells.map(lines => lines.length));
      let offset = 0;
      while (offset < maxLines) {
        const availableLines = Math.floor((bottom - y - 3) / LINE_HEIGHT);
        if (availableLines < 1) {
          startSectionPage(section.title, section.headers);
          continue;
        }
        const lineCount = Math.min(availableLines, maxLines - offset);
        const rowHeight = lineCount * LINE_HEIGHT + 3;
        if (rowIndex % 2 === 0) {
          pdf.setFillColor('#f4f8fc').rect(MARGIN, y, tableWidth, rowHeight, 'F');
        }
        pdf.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor('#142338');
        cells.forEach((lines, index) => {
          const visibleLines = lines.slice(offset, offset + lineCount);
          if (visibleLines.length) {
            pdf.text(visibleLines, MARGIN + index * columnWidth + 3, y + 3, { lineHeightFactor: 1.2 });
          }
        });
        pdf.setDrawColor('#dbe5ef').setLineWidth(0.15).line(MARGIN, y + rowHeight, MARGIN + tableWidth, y + rowHeight);
        y += rowHeight;
        offset += lineCount;
        if (offset < maxLines) startSectionPage(section.title, section.headers);
      }
    });
    y += 6;
  });

  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page).setFont('helvetica', 'normal').setFontSize(8).setTextColor('#64748b');
    pdf.text(`${page} / ${pageCount}`, pageWidth - MARGIN, pageHeight - 5, { align: 'right' });
  }

  const blob = pdf.output('blob');
  const safeFilename = String(filename || 'report').replace(/[<>:"/\\|?*]/g, '-').replace(/\.pdf$/i, '') || 'report';
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeFilename}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadTablePdf(filename, title, subtitle, headers, rows) {
  return downloadReportPdf(filename, title, subtitle, [{ title: '', headers, rows }]);
}
