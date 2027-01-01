import { jsPDF } from 'jspdf';
import logoAsset from '../assets/aspect-logo.png';
import signatureAsset from '../assets/aspect-signature.png';

const PAGE_WIDTH = 210;
const CONTENT_BOTTOM = 274;
const LINE_HEIGHT_FACTOR = 1.25;
const MARGIN = 18;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const COLORS = {
  teal: [15, 118, 110],
  dark: [17, 24, 39],
  grey: [107, 114, 128],
  light: [243, 244, 246],
  border: [209, 213, 219],
};
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EXERCISE_SECTIONS = [
  { id: 'warmup', title: 'Warm-up' },
  { id: 'main', title: 'Main routine' },
  { id: 'stretches', title: 'Stretches' },
];

const normalizePdfText = (value) =>
  String(value ?? '').replace(/\r\n?|\n/g, ' ').replace(/[ \t]+/g, ' ').trim();

const getLineHeight = (fontSize) => (fontSize * 25.4 * LINE_HEIGHT_FACTOR) / 72 + 0.35;

const loadImage = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('A supplied brand image could not be loaded.'));
  image.src = src;
});

const drawBrandHeader = (doc, logo, title) => {
  doc.addImage(logo, 'PNG', MARGIN, 11, 70, 23.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...COLORS.teal);
  doc.text(title.toLocaleUpperCase(), PAGE_WIDTH - MARGIN, 24, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.grey);
  doc.text('Phone: +254759501434   |   Email: aspectcalisthenics@gmail.com', MARGIN, 40);
};

const addBrandedPage = (doc, logo, title) => {
  doc.addPage();
  drawBrandHeader(doc, logo, title);
  return 52;
};

const addPageNumbers = (doc) => {
  const pageCount = doc.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    doc.setPage(pageNumber);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.grey);
    doc.text(`Page ${pageNumber} of ${pageCount}`, PAGE_WIDTH - MARGIN, 287, { align: 'right' });
  }
};

const createDocument = async (title, { includeSignature = true } = {}) => {
  const [logo, signature] = await Promise.all([
    loadImage(logoAsset),
    includeSignature ? loadImage(signatureAsset) : Promise.resolve(null),
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setLineHeightFactor(LINE_HEIGHT_FACTOR);
  doc.setProperties({ title, author: 'Aspect Calisthenics' });
  drawBrandHeader(doc, logo, title);
  return { doc, logo, signature, y: 52 };
};

const formatDate = (dateValue) => {
  if (!dateValue) return 'Not recorded';
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

const drawInfoCards = (doc, first, second, y, height = 22, { logo, documentTitle } = {}) => {
  const gap = 5;
  const width = (CONTENT_WIDTH - gap) / 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const cards = [first, second].map((item) => ({
    item,
    lines: doc.splitTextToSize(normalizePdfText(item.value || 'Not recorded'), width - 8),
  }));
  const cardHeight = Math.max(
    height,
    ...cards.map(({ lines }) => lines.length * getLineHeight(11) + 17)
  );
  if (y + cardHeight + 9 > CONTENT_BOTTOM) {
    y = addBrandedPage(doc, logo, documentTitle);
  }
  cards.forEach(({ item, lines }, index) => {
    const x = MARGIN + index * (width + gap);
    doc.setFillColor(...COLORS.light);
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(x, y, width, cardHeight, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.grey);
    doc.text(item.label.toLocaleUpperCase(), x + 4, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.dark);
    doc.text(lines, x + 4, y + 14);
  });
  return y + cardHeight + 9;
};

const drawSectionHeading = (doc, text, y) => {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.grey);
  doc.text(text.toLocaleUpperCase(), MARGIN, y);
  return y + 7;
};

const drawDetailRows = (
  doc,
  rows,
  y,
  { highlightLast = false, logo, documentTitle } = {}
) => {
  const labelWidth = 52;
  rows.forEach((row, index) => {
    const isLast = index === rows.length - 1 && highlightLast;
    const fontSize = isLast ? 10 : 9.5;
    doc.setFont('helvetica', isLast ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    const valueLines = doc.splitTextToSize(
      normalizePdfText(row.value ?? 'Not recorded'),
      CONTENT_WIDTH - labelWidth - 4
    );
    const lineHeight = getLineHeight(fontSize);
    let lineIndex = 0;
    while (lineIndex < valueLines.length) {
      if (y + 12 > CONTENT_BOTTOM) y = addBrandedPage(doc, logo, documentTitle);
      const linesPerPage = Math.floor((CONTENT_BOTTOM - y - 7) / lineHeight);
      if (linesPerPage < 1) {
        y = addBrandedPage(doc, logo, documentTitle);
        continue;
      }
      const pageLines = valueLines.slice(lineIndex, lineIndex + linesPerPage);
      const rowHeight = Math.max(isLast ? 13 : 11, pageLines.length * lineHeight + 7);
      if (isLast) {
        doc.setFillColor(...COLORS.light);
        doc.setDrawColor(...COLORS.border);
        doc.roundedRect(MARGIN, y - 5, CONTENT_WIDTH, rowHeight, 1, 1, 'FD');
      } else {
        doc.setDrawColor(...COLORS.border);
        doc.line(MARGIN, y + rowHeight - 1, PAGE_WIDTH - MARGIN, y + rowHeight - 1);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isLast ? 10 : 9);
      doc.setTextColor(isLast ? COLORS.teal[0] : COLORS.dark[0],
        isLast ? COLORS.teal[1] : COLORS.dark[1],
        isLast ? COLORS.teal[2] : COLORS.dark[2]);
      doc.text(lineIndex ? `${row.label} (continued)` : String(row.label), MARGIN + 2, y);
      doc.setFont('helvetica', isLast ? 'bold' : 'normal');
      doc.setFontSize(isLast ? 10 : 9.5);
      doc.setTextColor(...COLORS.dark);
      doc.text(pageLines, MARGIN + labelWidth, y);
      y += rowHeight;
      lineIndex += pageLines.length;
      if (lineIndex < valueLines.length) y = addBrandedPage(doc, logo, documentTitle);
    }
  });
  return y + 2;
};

const drawTextBox = (doc, title, content, y, { accent = false, logo, documentTitle } = {}) => {
  doc.setFont('helvetica', accent ? 'bold' : 'normal');
  doc.setFontSize(accent ? 10.5 : 9.5);
  const lines = doc.splitTextToSize(
    normalizePdfText(content || 'Not provided'),
    CONTENT_WIDTH - 8
  );
  const lineHeight = getLineHeight(accent ? 10.5 : 9.5);
  let start = 0;
  let continued = false;

  while (start < lines.length) {
    if (y + 26 > CONTENT_BOTTOM) y = addBrandedPage(doc, logo, documentTitle);
    y = drawSectionHeading(doc, continued ? `${title} (continued)` : title, y);
    const linesPerPage = Math.floor((CONTENT_BOTTOM - y - 8) / lineHeight);
    if (linesPerPage < 1) {
      y = addBrandedPage(doc, logo, documentTitle);
      continued = true;
      continue;
    }
    const pageLines = lines.slice(start, start + linesPerPage);
    const height = Math.max(14, pageLines.length * lineHeight + 8);
    doc.setFillColor(...COLORS.light);
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, height, 1.5, 1.5, 'FD');
    doc.setTextColor(...(accent ? COLORS.teal : COLORS.dark));
    doc.setFont('helvetica', accent ? 'bold' : 'normal');
    doc.setFontSize(accent ? 10.5 : 9.5);
    doc.text(pageLines, MARGIN + 5, y + 6);
    y += height + 5;
    start += pageLines.length;
    if (start < lines.length) {
      y = addBrandedPage(doc, logo, documentTitle);
      continued = true;
    }
  }
  return y;
};

const drawSignoff = (doc, signature, minY, { logo, documentTitle }) => {
  if (minY > 243) minY = addBrandedPage(doc, logo, documentTitle);
  const y = Math.max(minY, 250);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.dark);
  doc.text('GERMAIN NGARE', MARGIN, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.grey);
  doc.text('Prepared By', MARGIN, y + 5);
  doc.addImage(signature, 'PNG', PAGE_WIDTH - MARGIN - 46, y - 10, 42, 10.25);
  doc.text('Authorized Signature', PAGE_WIDTH - MARGIN - 46, y + 5);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10.5);
  doc.text('Thank you for choosing Aspect Calisthenics.', PAGE_WIDTH / 2, 282, { align: 'center' });
};

const slugify = (value) => String(value || 'client')
  .toLocaleLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '') || 'client';

const numberToWords = (value) => {
  const small = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
    'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const underThousand = (number) => {
    if (number < 20) return small[number];
    if (number < 100) return `${tens[Math.floor(number / 10)]}${number % 10 ? `-${small[number % 10]}` : ''}`;
    return `${small[Math.floor(number / 100)]} hundred${number % 100 ? ` ${underThousand(number % 100)}` : ''}`;
  };
  const chunked = (number) => {
    if (number < 1000) return underThousand(number);
    const units = ['thousand', 'million', 'billion'];
    const chunks = [];
    let remaining = number;
    let unitIndex = -1;
    while (remaining > 0) {
      const chunk = remaining % 1000;
      if (chunk) {
        const unit = unitIndex >= 0 ? ` ${units[unitIndex]}` : '';
        chunks.unshift(`${underThousand(chunk)}${unit}`);
      }
      remaining = Math.floor(remaining / 1000);
      unitIndex += 1;
      if (unitIndex >= units.length && remaining > 0) return number.toLocaleString('en-GB');
    }
    return chunks.join(' ');
  };
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return 'Amount not recorded';
  const whole = Math.floor(amount);
  const cents = Math.round((amount - whole) * 100);
  return `KENYAN SHILLINGS ${chunked(whole).toLocaleUpperCase()}${
    cents ? ` AND ${underThousand(cents).toLocaleUpperCase()} CENTS` : ''
  } ONLY`;
};

const receiptNumber = (id) => `AC-${String(id).replace(/[^a-z0-9]/gi, '').slice(-8).toLocaleUpperCase()}`;

export const downloadPaymentReceiptPdf = async ({
  payment,
  clientName,
  remainingBalance,
  comment,
}) => {
  const documentTitle = 'Payment Receipt';
  const { doc, logo, signature, y: startY } = await createDocument(documentTitle);
  let y = drawInfoCards(doc,
    { label: 'Client name', value: clientName },
    { label: 'Date', value: formatDate(payment.datePaid) },
    startY,
    22,
    { logo, documentTitle }
  );
  y = drawDetailRows(doc, [
    { label: 'Receipt No.', value: receiptNumber(payment.id) },
    { label: 'Received From', value: clientName },
    { label: 'Payment For', value: 'Calisthenics training services' },
    { label: 'Payment Method', value: payment.paymentMethod || 'Not recorded' },
    { label: 'Amount in Words', value: numberToWords(payment.amount) },
    { label: 'Amount Paid', value: `KES ${Number(payment.amount).toLocaleString('en-KE', { maximumFractionDigits: 2 })}` },
    { label: 'Remaining Balance', value: remainingBalance === null
      ? 'Not recorded'
      : `KES ${Number(remainingBalance).toLocaleString('en-KE', { maximumFractionDigits: 2 })}` },
    { label: 'TOTAL RECEIVED', value: `KES ${Number(payment.amount).toLocaleString('en-KE', { maximumFractionDigits: 2 })}` },
  ], drawSectionHeading(doc, 'Payment Information', y), {
    highlightLast: true,
    logo,
    documentTitle,
  });
  y = drawTextBox(doc, 'A Note for You', comment, y, { accent: true, logo, documentTitle });
  drawSignoff(doc, signature, y, { logo, documentTitle });
  addPageNumbers(doc);
  doc.save(`payment-receipt-${slugify(clientName)}-${payment.datePaid}.pdf`);
};

export const downloadProgressReportPdf = async ({
  clientName,
  startDate,
  endDate,
  trainingFocus,
  sessionsCompleted,
  areasOfGrowth,
  skillsAndMovementQuality,
  recommendations,
  attendanceRate,
  exerciseCompletionRate,
  exerciseCompletionCount,
  exerciseCount,
  comment,
}) => {
  const documentTitle = 'Progress Report';
  const { doc, logo, signature, y: startY } = await createDocument(documentTitle);
  let y = drawInfoCards(doc,
    { label: 'Client name', value: clientName },
    { label: 'Report period', value: `${formatDate(startDate)} to ${formatDate(endDate)}` },
    startY,
    22,
    { logo, documentTitle }
  );
  y = drawSectionHeading(doc, 'Report Details', y);
  const reportDetails = [
    { label: 'Training Focus', value: trainingFocus || 'Not provided' },
    { label: 'Sessions Completed', value: String(sessionsCompleted) },
    { label: 'Areas of Growth', value: areasOfGrowth || 'Not provided' },
    { label: 'Attendance Rate', value: attendanceRate === null ? 'Not available' : `${attendanceRate}%` },
  ];
  if (exerciseCompletionRate !== undefined && exerciseCompletionRate !== null) {
    reportDetails.push({
      label: 'Exercise Completion',
      value: `${exerciseCompletionRate}% (${exerciseCompletionCount}/${exerciseCount})`,
    });
  }
  y = drawDetailRows(doc, reportDetails, y, { logo, documentTitle });
  const summary = `During this period, you completed ${sessionsCompleted} training session${
    sessionsCompleted === 1 ? '' : 's'
  }. This report summarizes the attendance and training notes recorded by your coach.`;
  y = drawTextBox(doc, 'Training Summary', summary, y, { logo, documentTitle });
  y = drawTextBox(doc, 'Skills & Movement Quality', skillsAndMovementQuality, y, { logo, documentTitle });
  y = drawTextBox(doc, 'Recommendations for Next Phase', recommendations, y, { logo, documentTitle });
  y = drawTextBox(doc, 'A Note for You', comment, y, { accent: true, logo, documentTitle });
  drawSignoff(doc, signature, y, { logo, documentTitle });
  addPageNumbers(doc);
  doc.save(`progress-report-${slugify(clientName)}-${startDate}-to-${endDate}.pdf`);
};

const getWeekDate = (weekStart, offset) => {
  const date = new Date(`${weekStart}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

const getExerciseLine = (exercise) => {
  const sets = exercise.sets || '3';
  const reps = exercise.reps || '10';
  const weight = exercise.weight
    ? `${exercise.weight} ${exercise.weightUnit || 'kg'}`
    : 'Bodyweight';
  const band = exercise.usesResistanceBand
    ? ` - ${exercise.resistanceBandColor || 'Color not specified'} resistance band`
    : '';
  return `${exercise.name || 'Exercise'} - ${sets} sets x ${reps} - ${weight}${band}`;
};

export const downloadWeeklySchedulePdf = async ({
  clientName,
  weekStart,
  routines,
  comment,
}) => {
  const documentTitle = 'Weekly Workout Schedule';
  const { doc, logo, y: startY } = await createDocument(documentTitle, {
    includeSignature: false,
  });
  const addSchedulePage = () => {
    const pageStartY = addBrandedPage(doc, logo, documentTitle);
    return drawInfoCards(doc,
      { label: 'Client name', value: clientName },
      { label: 'Week starting', value: formatDate(weekStart) },
      pageStartY,
      20,
      { logo, documentTitle }
    );
  };
  let y = drawInfoCards(doc,
    { label: 'Client name', value: clientName },
    { label: 'Week starting', value: formatDate(weekStart) },
    startY,
    20,
    { logo, documentTitle }
  );
  const orderedRoutines = routines.slice().sort(
    (a, b) => {
      const aDays = a.daysOfWeek || (a.dayOfWeek ? [a.dayOfWeek] : []);
      const bDays = b.daysOfWeek || (b.dayOfWeek ? [b.dayOfWeek] : []);
      return WEEKDAYS.indexOf(aDays[0]) - WEEKDAYS.indexOf(bDays[0]);
    }
  );
  for (const [index, day] of WEEKDAYS.entries()) {
    const routine = orderedRoutines.find((item) =>
      (item.daysOfWeek || (item.dayOfWeek ? [item.dayOfWeek] : [])).includes(day)
    );
    const blocks = [];
    if (routine) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      blocks.push({
        lines: doc.splitTextToSize(normalizePdfText(routine.title), CONTENT_WIDTH - 8),
        x: MARGIN + 4,
        font: 'bold',
        fontSize: 8.5,
        color: COLORS.dark,
        lineHeight: getLineHeight(8.5),
        spacing: 2,
      });

      for (const section of EXERCISE_SECTIONS) {
        const exercises = routine.exercises.filter((exercise) =>
          (exercise.section || 'main') === section.id
        );
        if (!exercises.length) continue;

        blocks.push({
          lines: [section.title],
          x: MARGIN + 4,
          font: 'bold',
          fontSize: 7.5,
          color: COLORS.teal,
          lineHeight: getLineHeight(7.5),
          spacing: 1.4,
        });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        exercises.forEach((exercise) => {
          blocks.push({
            lines: doc.splitTextToSize(
              normalizePdfText(getExerciseLine(exercise)),
              CONTENT_WIDTH - 14
            ),
            x: MARGIN + 8,
            font: 'normal',
            fontSize: 8,
            color: COLORS.dark,
            lineHeight: getLineHeight(8),
            spacing: 0.8,
          });
        });
      }
    } else {
      blocks.push({
        lines: ['Rest and recovery'],
        x: MARGIN + 4,
        font: 'italic',
        fontSize: 8,
        color: COLORS.grey,
        lineHeight: getLineHeight(8),
        spacing: 0,
      });
    }

    let blockIndex = 0;
    let lineIndex = 0;
    let continued = false;
    while (blockIndex < blocks.length) {
      if (y + 12 > CONTENT_BOTTOM) y = addSchedulePage();
      doc.setFillColor(...COLORS.teal);
      doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 8, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(255, 255, 255);
      doc.text(`${day.toLocaleUpperCase()}${continued ? ' (CONTINUED)' : ''}`, MARGIN + 4, y + 5.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(getWeekDate(weekStart, index), PAGE_WIDTH - MARGIN - 4, y + 5.5, { align: 'right' });
      y += 11;

      while (blockIndex < blocks.length) {
        const block = blocks[blockIndex];
        const lineCount = Math.floor((CONTENT_BOTTOM - y) / block.lineHeight);
        if (lineCount < 1) break;

        const pageLines = block.lines.slice(lineIndex, lineIndex + lineCount);
        doc.setFont('helvetica', block.font);
        doc.setFontSize(block.fontSize);
        doc.setTextColor(...block.color);
        doc.text(pageLines.length === 1 ? pageLines[0] : pageLines, block.x, y);
        y += pageLines.length * block.lineHeight;
        lineIndex += pageLines.length;
        if (lineIndex < block.lines.length) break;
        blockIndex += 1;
        lineIndex = 0;
        y += block.spacing;
      }

      if (blockIndex < blocks.length) {
        y = addSchedulePage();
        continued = true;
      } else {
        y += 6;
      }
    }
  }

  drawTextBox(doc, "Coach's Note", comment, y, {
    accent: true,
    logo,
    documentTitle,
  });
  addPageNumbers(doc);
  doc.save(`weekly-schedule-${slugify(clientName)}-${weekStart}.pdf`);
};
