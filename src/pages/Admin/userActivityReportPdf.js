import bizDriveLogo from '../../assets/BIZDRIVE-LOGO.png';
import { periodLabel, reportDateLabel } from './userActivityReport';

const PAGE_WIDTH = 210;
const LEFT = 12;
const WIDTH = 186;
const BOTTOM = 280;
const LINE = 4.1;
const INK = '#142338';
const MUTED = '#486079';
const NAVY = '#102845';
const ORANGE = '#da4017';
const PRODUCT_NAME = 'BizDrive CRM';

const join = (...parts) => parts.filter(part => part != null && String(part).trim()).join('\n');
const dated = (date, note) => join(reportDateLabel(date), note);
const field = (name, value) => value == null || String(value).trim() === '' ? '' : name + '  ' + value;
const clean = value => String(value ?? '').replace(/\r\n?/g, '\n').replace(/\p{Cc}/gu, char => char === '\n' || char === '\t' ? char : '');
const accountContact = ({ company, contact }) => join(company,
  clean(company).trim().toLowerCase() === clean(contact).trim().toLowerCase() ? '' : contact);
const count = value => value.toLocaleString('en-IN');

export async function downloadUserActivityPdf(report) {
  const [{ jsPDF }, logoResponse] = await Promise.all([import('jspdf'), fetch(bizDriveLogo)]);
  if (!logoResponse.ok) throw new Error('Could not load the BizDrive CRM logo');
  const logo = new Uint8Array(await logoResponse.arrayBuffer());
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  const { width: logoWidth, height: logoHeight } = pdf.getImageProperties(logo);
  const { user, period, generatedAt, leads, meetings, calls, advances, milestones } = report;
  const periodText = periodLabel(period);
  pdf.setProperties({ title: user.name + ' - Sales Activity Report', subject: periodText, author: PRODUCT_NAME });

  let y = 0;
  const textStyle = (size, color = INK, weight = 'normal') => {
    pdf.setFont('helvetica', weight).setFontSize(size).setTextColor(color);
  };
  const box = (x, top, width, height, color, radius = 0) => {
    pdf.setFillColor(color);
    if (radius) pdf.roundedRect(x, top, width, height, radius, radius, 'F');
    else pdf.rect(x, top, width, height, 'F');
  };
  const pageHeader = (first) => {
    const height = first ? 36 : 24;
    const panelWidth = first ? 55 : 38;
    const panelHeight = first ? 19 : 13;
    const panelX = LEFT + WIDTH - panelWidth;
    const panelY = (height - panelHeight) / 2;
    const imageWidth = panelWidth - 8;
    const imageHeight = imageWidth * logoHeight / logoWidth;

    box(0, 0, PAGE_WIDTH, height, NAVY);
    box(0, height - 1, PAGE_WIDTH, 1, ORANGE);
    box(panelX, panelY, panelWidth, panelHeight, '#ffffff', 2);
    pdf.addImage(logo, 'PNG', panelX + 4, panelY + (panelHeight - imageHeight) / 2, imageWidth, imageHeight, 'bizdrive-logo', 'FAST');
    textStyle(9, '#b8dcff', 'bold');
    pdf.text(PRODUCT_NAME, LEFT, 10);
    textStyle(first ? 23 : 11, '#ffffff', 'bold');
    pdf.text(first ? 'Sales Activity Report' : 'Sales Activity Report  |  ' + user.name, LEFT, first ? 25 : 17, {
      maxWidth: panelX - LEFT - 6,
    });
    if (!first) {
      textStyle(9, MUTED);
      pdf.text(periodText, LEFT, 31);
    }
    y = first ? 48 : 39;
  };
  const nextPage = () => {
    pdf.addPage();
    pageHeader(false);
  };
  const paragraph = (value, size = 9) => {
    textStyle(size, MUTED);
    const lines = pdf.splitTextToSize(clean(value), WIDTH);
    pdf.text(lines, LEFT, y, { lineHeightFactor: 1.3 });
    y += lines.length * (size * 25.4 / 72 * 1.3) + 3;
  };

  function table(title, description, columns, rows, empty) {
    const heading = (continued) => {
      textStyle(13, INK, 'bold');
      pdf.text(title + (continued ? ' (continued)' : ''), LEFT, y);
      y += 6;
      if (!continued && description) paragraph(description);
    };
    const columnsHeader = () => {
      box(LEFT, y, WIDTH, 8, '#e5eef7');
      textStyle(8.4, NAVY, 'bold');
      let x = LEFT;
      for (const [name, width] of columns) {
        pdf.text(name, x + 2.5, y + 5.1);
        x += width;
      }
      y += 8;
    };

    if (y > BOTTOM - 47) nextPage();
    heading(false);
    if (!rows.length) {
      paragraph(empty);
      y += 5;
      return;
    }
    columnsHeader();
    const newTablePage = () => {
      nextPage();
      heading(true);
      columnsHeader();
    };
    const fullPageLines = Math.floor((BOTTOM - 53 - 4) / LINE);
    rows.forEach((row, rowIndex) => {
      textStyle(8.5);
      const cells = row.map((value, index) => pdf.splitTextToSize(clean(value) || '-', columns[index][1] - 5));
      const maxLines = Math.max(...cells.map(lines => lines.length));
      let offset = 0;
      while (offset < maxLines) {
        let room = Math.floor((BOTTOM - y - 4) / LINE);
        if (room < 1 || (offset === 0 && room < maxLines && maxLines <= fullPageLines)) {
          newTablePage();
          room = Math.floor((BOTTOM - y - 4) / LINE);
        }
        const lineCount = Math.min(room, maxLines - offset);
        const height = lineCount * LINE + 4;
        if (rowIndex % 2 === 0) box(LEFT, y, WIDTH, height, '#f4f8fc');
        let x = LEFT;
        textStyle(8.5);
        cells.forEach((lines, index) => {
          const visible = lines.slice(offset, offset + lineCount);
          if (visible.length) pdf.text(visible, x + 2.5, y + 4.5, { lineHeightFactor: LINE / (8.5 * 25.4 / 72) });
          x += columns[index][1];
        });
        pdf.setDrawColor('#dbe5ef').setLineWidth(0.15).line(LEFT, y + height, LEFT + WIDTH, y + height);
        y += height;
        offset += lineCount;
      }
    });
    y += 10;
  }

  pageHeader(true);
  textStyle(16, INK, 'bold');
  const nameLines = pdf.splitTextToSize(clean(user.name), WIDTH);
  pdf.text(nameLines, LEFT, y);
  y += nameLines.length * 6 + 1;
  paragraph([user.role, user.email, 'User ID ' + user.id].filter(Boolean).join('  |  '));
  paragraph('Reporting period  ' + periodText + '  |  Generated ' + reportDateLabel(generatedAt) + '  |  Dates in IST');
  y += 3;

  const verified = meetings.filter(meeting => meeting.status !== 'Past log').length;
  const stats = [
    ['Leads', leads.length],
    ['Meetings', meetings.length],
    ['Calls logged', calls.length],
    ['MOM advances', advances.length],
  ];
  stats.forEach(([name, value], index) => {
    const x = LEFT + index * 47.5;
    box(x, y, 43.5, 22, '#eef5fc', 2);
    textStyle(8.4, MUTED, 'bold');
    pdf.text(name, x + 3, y + 6.6);
    textStyle(17, NAVY, 'bold');
    pdf.text(count(value), x + 3, y + 16);
  });
  y += 29;
  paragraph(count(verified) + ' meetings have saved minutes, a check-in, or a completed status. The remaining past logs are labeled in the meeting list.');

  table('Leads', 'Leads recorded in the reporting period. Stage and value reflect the latest saved record.',
    [['Created', 23], ['Account / contact', 45], ['Stage / value', 36], ['Opportunity details', 82]],
    leads.map(lead => [
      reportDateLabel(lead.date), accountContact(lead), join(lead.stage, field('Value', lead.value)),
      join(lead.product, lead.close && 'Expected close  ' + reportDateLabel(lead.close), lead.notes),
    ]), 'No leads in this period.');

  table('Meetings', 'Meeting logs, saved minutes, and check-ins for the reporting period.',
    [['Date / time', 28], ['Account / contact', 43], ['Evidence', 29], ['Meeting details', 86]],
    meetings.map(meeting => [
      dated(meeting.date, [meeting.time, meeting.endTime].filter(Boolean).join(' to ')),
      accountContact(meeting), meeting.status,
      join(meeting.location, ...meeting.minutes.map(mom => join(
        field('Products', mom.products), field('Budget', mom.budget), field('Next step', mom.nextStep),
        mom.followUp && field('Follow-up', String(mom.followUp).slice(0, 10)), mom.notes,
      ))),
    ]), 'No meetings in this period.');

  table('Calls', 'All call logs in the reporting period, including unsuccessful attempts.',
    [['Date / time', 28], ['Account / contact', 43], ['Type / outcome', 33], ['Call details', 82]],
    calls.map(call => [
      dated(call.date, call.time), accountContact(call),
      join(call.type, call.outcome, call.duration != null && call.duration !== '' ? call.duration + ' min' : ''),
      join(call.subject, call.details),
    ]), 'No calls in this period.');

  table('Recorded progression', 'Forward movements observed between dated meeting minutes for the same customer. The newer record is attributed to this user. CRM stage edit history is unavailable.',
    [['Recorded', 24], ['Account / contact', 52], ['Earlier next step', 55], ['Later next step', 55]],
    advances.map(advance => [
      reportDateLabel(advance.date), accountContact(advance),
      dated(advance.previous.date, advance.previous.stage.label), advance.stage.label,
    ]), 'No forward movements were observable from dated meeting minutes in this period.');

  table('Lead and customer milestones', 'Advanced stages on lead records and next steps saved in meeting minutes. The dates shown are record timestamps.',
    [['Record date', 25], ['Account / contact', 56], ['Stage / next step', 47], ['Record source', 58]],
    milestones.map(milestone => [
      reportDateLabel(milestone.date), accountContact(milestone), milestone.stage.label, milestone.source,
    ]), 'No advanced stage or next-step records in this period.');

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor('#dbe5ef').setLineWidth(0.25).line(LEFT, 285, LEFT + WIDTH, 285);
    textStyle(8, MUTED);
    pdf.text(PRODUCT_NAME + '  |  Sales Activity Report', LEFT, 290);
    pdf.text(page + ' / ' + pages, LEFT + WIDTH, 290, { align: 'right' });
  }

  const name = clean(user.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'user-' + user.id;
  const suffix = period.from ? period.from + '-to-' + period.to : 'all-time';
  pdf.save(name + '-activity-' + suffix + '.pdf');
}
