import { jsPDF } from 'jspdf';
import logoAsset from '../assets/aspect-logo.png';
import signatureAsset from '../assets/aspect-signature.png';

const PAGE_WIDTH = 210;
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

const createDocument = async (title, { includeSignature = true } = {}) => {
  const [logo, signature] = await Promise.all([
    loadImage(logoAsset),
    includeSignature ? loadImage(signatureAsset) : Promise.resolve(null),
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setProperties({ title, author: 'Aspect Calisthenics' });
  drawBrandHeader(doc, logo, title);
  return { doc, logo, signature, y: 48 };
};

const formatDate = (dateValue) => {
  if (!dateValue) return 'Not recorded';
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

const drawInfoCards = (doc, first, second, y, height = 22) => {
  const gap = 5;
  const width = (CONTENT_WIDTH - gap) / 2;
  [first, second].forEach((item, index) => {
    const x = MARGIN + index * (width + gap);
    doc.setFillColor(...COLORS.light);
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(x, y, width, height, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.grey);
    doc.text(item.label.toLocaleUpperCase(), x + 4, y + 6);
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.dark);
    const lines = doc.splitTextToSize(String(item.value || 'Not recorded'), width - 8);
    doc.text(lines.slice(0, 2), x + 4, y + 13);
  });
  return y + height + 9;
};

const drawSectionHeading = (doc, text, y) => {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.grey);
  doc.text(text.toLocaleUpperCase(), MARGIN, y);
  return y + 6;
};

const drawDetailRows = (doc, rows, y, { highlightLast = false } = {}) => {
  const labelWidth = 52;
  rows.forEach((row, index) => {
    const isLast = index === rows.length - 1 && highlightLast;
    if (isLast) {
      doc.setFillColor(...COLORS.light);
      doc.setDrawColor(...COLORS.border);
      doc.roundedRect(MARGIN, y - 5, CONTENT_WIDTH, 10, 1, 1, 'FD');
    } else {
      doc.setDrawColor(...COLORS.border);
      doc.line(MARGIN, y + 4, PAGE_WIDTH - MARGIN, y + 4);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isLast ? 10 : 9);
    doc.setTextColor(isLast ? COLORS.teal[0] : COLORS.dark[0],
      isLast ? COLORS.teal[1] : COLORS.dark[1],
      isLast ? COLORS.teal[2] : COLORS.dark[2]);
    doc.text(String(row.label), MARGIN + 2, y);
    doc.setFont('helvetica', isLast ? 'bold' : 'normal');
    doc.setFontSize(isLast ? 10 : 9.5);
    doc.setTextColor(...COLORS.dark);
    const valueLines = doc.splitTextToSize(String(row.value ?? 'Not recorded'), CONTENT_WIDTH - labelWidth - 4);
    doc.text(valueLines.slice(0, 2), MARGIN + labelWidth, y);
    y += isLast ? 12 : 9;
  });
  return y + 2;
};

const drawTextBox = (doc, title, content, y, { accent = false, maxY = 236 } = {}) => {
  y = drawSectionHeading(doc, title, y);
  doc.setFont('helvetica', accent ? 'bold' : 'normal');
  doc.setFontSize(accent ? 10.5 : 9.5);
  const lines = doc.splitTextToSize(String(content || 'Not provided'), CONTENT_WIDTH - 8);
  const lineHeight = 4.4;
  const height = Math.max(13, lines.length * lineHeight + 8);
  if (y + height > maxY) {
    throw new Error('This document is too long for the one-page template. Shorten the client notes and try again.');
  }
  doc.setFillColor(...COLORS.light);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, height, 1.5, 1.5, 'FD');
  doc.setTextColor(...(accent ? COLORS.teal : COLORS.dark));
  doc.text(lines, MARGIN + 4, y + 6);
  return y + height + 7;
};

const drawSignoff = (doc, signature, minY) => {
  if (minY > 256) {
    throw new Error('This document is too long for the one-page template. Shorten the client notes and try again.');
  }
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
  const { doc, signature, y: startY } = await createDocument('Payment Receipt');
  let y = drawInfoCards(doc,
    { label: 'Client name', value: clientName },
    { label: 'Date', value: formatDate(payment.datePaid) },
    startY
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
  ], drawSectionHeading(doc, 'Payment Information', y), { highlightLast: true });
  y = drawTextBox(doc, 'A Note for You', comment, y, { accent: true });
  drawSignoff(doc, signature, y);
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
  const { doc, signature, y: startY } = await createDocument('Progress Report');
  let y = drawInfoCards(doc,
    { label: 'Client name', value: clientName },
    { label: 'Report period', value: `${formatDate(startDate)} to ${formatDate(endDate)}` },
    startY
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
  y = drawDetailRows(doc, reportDetails, y);
  const summary = `During this period, you completed ${sessionsCompleted} training session${
    sessionsCompleted === 1 ? '' : 's'
  }. This report summarizes the attendance and training notes recorded by your coach.`;
  y = drawTextBox(doc, 'Training Summary', summary, y);
  y = drawTextBox(doc, 'Skills & Movement Quality', skillsAndMovementQuality, y);
  y = drawTextBox(doc, 'Recommendations for Next Phase', recommendations, y);
  y = drawTextBox(doc, 'A Note for You', comment, y, { accent: true });
  drawSignoff(doc, signature, y);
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
  const { doc, logo, y: startY } = await createDocument('Weekly Workout Schedule', {
    includeSignature: false,
  });
  const addSchedulePage = () => {
    doc.addPage();
    drawBrandHeader(doc, logo, 'Weekly Workout Schedule');
    return drawInfoCards(doc,
      { label: 'Client name', value: clientName },
      { label: 'Week starting', value: formatDate(weekStart) },
      48,
      20
    );
  };
  let y = drawInfoCards(doc,
    { label: 'Client name', value: clientName },
    { label: 'Week starting', value: formatDate(weekStart) },
    startY,
    20
  );
  const orderedRoutines = routines.slice().sort(
    (a, b) => {
      const aDays = a.daysOfWeek || (a.dayOfWeek ? [a.dayOfWeek] : []);
      const bDays = b.daysOfWeek || (b.dayOfWeek ? [b.dayOfWeek] : []);
      return WEEKDAYS.indexOf(aDays[0]) - WEEKDAYS.indexOf(bDays[0]);
    }
  );
  const maxScheduleY = 250;
  for (const [index, day] of WEEKDAYS.entries()) {
    const routine = orderedRoutines.find((item) =>
      (item.daysOfWeek || (item.dayOfWeek ? [item.dayOfWeek] : [])).includes(day)
    );
    let titleLines = [];
    const sectionLayouts = [];
    let contentHeight = 4;

    if (routine) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      titleLines = doc.splitTextToSize(routine.title, CONTENT_WIDTH - 8);
      contentHeight += titleLines.length * 3.6 + 1.2;

      for (const section of EXERCISE_SECTIONS) {
        const exercises = routine.exercises.filter((exercise) =>
          (exercise.section || 'main') === section.id
        );
        if (!exercises.length) continue;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const exerciseLines = exercises.map((exercise) =>
          doc.splitTextToSize(getExerciseLine(exercise), CONTENT_WIDTH - 14)
        );
        sectionLayouts.push({ section, exerciseLines });
        contentHeight += 3.2 + exerciseLines.reduce(
          (height, lines) => height + Math.max(3.5, lines.length * 3.5) + 0.4,
          0
        );
      }
    }

    const cardHeight = 8 + 3 + contentHeight + 2;
    if (y + cardHeight + 2 > maxScheduleY) {
      y = addSchedulePage();
    }
    if (y + cardHeight + 2 > maxScheduleY) {
      throw new Error("This day's routine is too long to fit on one page. Shorten it and try again.");
    }

    doc.setFillColor(...COLORS.light);
    doc.setDrawColor(...COLORS.border);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, cardHeight, 1.5, 1.5, 'FD');
    doc.setFillColor(...COLORS.teal);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 8, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(day.toLocaleUpperCase(), MARGIN + 4, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(getWeekDate(weekStart, index), PAGE_WIDTH - MARGIN - 4, y + 5.5, { align: 'right' });

    let contentY = y + 11;
    if (!routine) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(...COLORS.grey);
      doc.text('Rest and recovery', MARGIN + 4, contentY);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLORS.dark);
      doc.text(titleLines, MARGIN + 4, contentY);
      contentY += titleLines.length * 3.6 + 1.2;

      for (const { section, exerciseLines } of sectionLayouts) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...COLORS.teal);
        doc.text(section.title, MARGIN + 4, contentY);
        contentY += 3.2;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.dark);
        for (const lines of exerciseLines) {
          doc.text(lines, MARGIN + 8, contentY);
          contentY += Math.max(3.5, lines.length * 3.5) + 0.4;
        }
      }
    }
    y += cardHeight + 2;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const noteLines = doc.splitTextToSize(String(comment || 'Not provided'), CONTENT_WIDTH - 8);
  const noteHeight = 6 + Math.max(13, noteLines.length * 4.4 + 8);
  if (y + 1 + noteHeight > 282) {
    y = addSchedulePage();
  }
  drawTextBox(doc, "Coach's Note", comment, y + 1, {
    accent: true,
    maxY: 282,
  });

  const pageCount = doc.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    doc.setPage(pageNumber);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.grey);
    doc.text(`Page ${pageNumber} of ${pageCount}`, PAGE_WIDTH - MARGIN, 287, { align: 'right' });
  }
  doc.save(`weekly-schedule-${slugify(clientName)}-${weekStart}.pdf`);
};
