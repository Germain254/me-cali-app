jest.doMock('jspdf', () => ({ jsPDF: jest.fn() }));

const { jsPDF } = require('jspdf');
const {
  downloadPaymentReceiptPdf,
  downloadProgressReportPdf,
  downloadWeeklySchedulePdf,
} = require('./pdfDocuments');
const wrappedPdfContent = new Map();

beforeEach(() => {
  jsPDF.mockReset();
  wrappedPdfContent.clear();
  jsPDF.mockImplementation(function mockPdfDocument() {
    let pageCount = 1;
    Object.assign(this, {
      setProperties: jest.fn(),
      addImage: jest.fn(),
      addPage: jest.fn(() => {
        pageCount += 1;
      }),
      getNumberOfPages: jest.fn(() => pageCount),
      setPage: jest.fn(),
      setFont: jest.fn(),
      setFontSize: jest.fn(),
      setLineHeightFactor: jest.fn(),
      setTextColor: jest.fn(),
      setFillColor: jest.fn(),
      setDrawColor: jest.fn(),
      setLineWidth: jest.fn(),
      roundedRect: jest.fn(),
      line: jest.fn(),
      splitTextToSize: jest.fn((text) => wrappedPdfContent.get(String(text)) || [String(text)]),
      text: jest.fn(),
      save: jest.fn(),
    });
  });
  global.Image = class {
    set src(value) {
      this.source = value;
      this.onload();
    }
  };
});

test('builds a KES payment receipt with the provided client comment', async () => {
  await downloadPaymentReceiptPdf({
    payment: {
      id: 'payment-2026-10-20',
      amount: '10115',
      datePaid: '2026-10-20',
      paymentMethod: 'M-Pesa',
    },
    clientName: 'Jamie Park',
    remainingBalance: 0,
    comment: 'Thank you, Jamie.',
  });

  const doc = jsPDF.mock.instances[0];
  expect(doc.addImage).toHaveBeenCalledTimes(2);
  expect(doc.splitTextToSize.mock.calls.some(([text]) =>
    text === 'KENYAN SHILLINGS TEN THOUSAND ONE HUNDRED FIFTEEN ONLY'
  )).toBe(true);
  expect(doc.save).toHaveBeenCalledWith('payment-receipt-jamie-park-2026-10-20.pdf');
});

test('removes embedded line breaks from payment receipt text', async () => {
  await downloadPaymentReceiptPdf({
    payment: {
      id: 'payment-multiline',
      amount: '1000',
      datePaid: '2026-10-20',
      paymentMethod: 'M-Pesa',
    },
    clientName: 'Jamie\nPark',
    remainingBalance: 0,
    comment: 'Thank you,\r\nJamie.',
  });

  const doc = jsPDF.mock.instances[0];
  const renderedText = doc.splitTextToSize.mock.calls.map(([text]) => text);
  expect(renderedText).not.toContain('Jamie\nPark');
  expect(renderedText).not.toContain('Thank you,\r\nJamie.');
  expect(renderedText).toContain('Jamie Park');
  expect(renderedText).toContain('Thank you, Jamie.');
});

test('continues a payment receipt note onto additional branded pages', async () => {
  const comment = 'A long note that needs several printed pages.';
  wrappedPdfContent.set(
    comment,
    Array.from({ length: 120 }, (_, index) => `Note line ${index + 1}`)
  );
  await downloadPaymentReceiptPdf({
    payment: {
      id: 'payment-long-note',
      amount: '1000',
      datePaid: '2026-10-20',
      paymentMethod: 'M-Pesa',
    },
    clientName: 'Jamie Park',
    remainingBalance: 0,
    comment,
  });

  const doc = jsPDF.mock.instances[0];
  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  expect(doc.addImage.mock.calls.length).toBeGreaterThan(2);
  expect(doc.text.mock.calls.some(([text]) =>
    Array.isArray(text) && text.includes('Note line 120')
  )).toBe(true);
  expect(doc.text).toHaveBeenCalledWith(
    `Page 1 of ${doc.getNumberOfPages()}`,
    192,
    287,
    { align: 'right' }
  );
});

test('builds a client progress report PDF with its report period', async () => {
  await downloadProgressReportPdf({
    clientName: 'Jamie Park',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    trainingFocus: 'Core strength',
    sessionsCompleted: 3,
    areasOfGrowth: 'Endurance',
    skillsAndMovementQuality: 'Improved movement control.',
    recommendations: 'Progressively increase repetitions.',
    attendanceRate: 75,
    comment: 'Keep up the good work.',
  });

  const doc = jsPDF.mock.instances[0];
  const summarySplitIndex = doc.splitTextToSize.mock.calls.findIndex(([text]) =>
    String(text).startsWith('During this period')
  );
  const summarySplitOrder = doc.splitTextToSize.mock.invocationCallOrder[summarySplitIndex];
  const fontSizeCallsBeforeSummary = doc.setFontSize.mock.calls.filter((_, index) =>
    doc.setFontSize.mock.invocationCallOrder[index] < summarySplitOrder
  );

  expect(doc.addImage).toHaveBeenCalledTimes(2);
  expect(fontSizeCallsBeforeSummary[fontSizeCallsBeforeSummary.length - 1][0]).toBe(9.5);
  expect(doc.text).toHaveBeenCalledWith(
    'RECOMMENDATIONS FOR NEXT PHASE',
    18,
    expect.any(Number)
  );
  expect(doc.save).toHaveBeenCalledWith('progress-report-jamie-park-2026-10-01-to-2026-10-31.pdf');
});

test('continues progress report content onto additional pages', async () => {
  const skills = 'Long skills and movement quality section.';
  wrappedPdfContent.set(
    skills,
    Array.from({ length: 100 }, (_, index) => `Skill line ${index + 1}`)
  );
  await downloadProgressReportPdf({
    clientName: 'Jamie Park',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    trainingFocus: 'Core strength',
    sessionsCompleted: 3,
    areasOfGrowth: 'Endurance',
    skillsAndMovementQuality: skills,
    recommendations: 'Progressively increase repetitions.',
    attendanceRate: 75,
    comment: 'Keep up the good work.',
  });

  const doc = jsPDF.mock.instances[0];
  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  expect(doc.text.mock.calls.some(([text]) =>
    Array.isArray(text) && text.includes('Skill line 100')
  )).toBe(true);
  expect(doc.text).toHaveBeenCalledWith(
    `Page 1 of ${doc.getNumberOfPages()}`,
    192,
    287,
    { align: 'right' }
  );
});

test('builds a weekly schedule PDF from the selected client routines', async () => {
  const routines = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].map((dayOfWeek) => ({
    title: `${dayOfWeek} strength`,
    dayOfWeek,
    exercises: Array.from({ length: 6 }, (_, index) => ({
      name: index === 0 ? 'Push-ups' : `Exercise ${index + 1}`,
      sets: '3',
      reps: '10',
      section: 'main',
      usesResistanceBand: index === 0,
      resistanceBandColor: index === 0 ? 'Blue' : '',
    })),
  }));
  await downloadWeeklySchedulePdf({
    clientName: 'Jamie Park',
    weekStart: '2026-10-26',
    routines,
    comment: 'Rest well between sessions.',
  });

  const doc = jsPDF.mock.instances[0];
  expect(doc.getNumberOfPages()).toBe(2);
  expect(doc.addImage).toHaveBeenCalledTimes(2);
  expect(doc.addPage).toHaveBeenCalledTimes(1);
  expect(doc.setPage).toHaveBeenCalledTimes(2);
  expect(doc.text).toHaveBeenCalledWith('MONDAY', 22, expect.any(Number));
  expect(doc.text).toHaveBeenCalledWith('26 Oct', 188, expect.any(Number), { align: 'right' });
  expect(doc.text).toHaveBeenCalledWith('Main routine', 22, expect.any(Number));
  expect(doc.text.mock.calls.some(([text]) => String(text).includes('Blue resistance band')))
    .toBe(true);
  expect(doc.text.mock.calls.some(([text]) => String(text).includes('Rest and recovery')))
    .toBe(true);
  expect(doc.text.mock.calls.some(([text]) => String(text).includes('GERMAIN NGARE')))
    .toBe(false);
  expect(doc.text.mock.calls.some(([text]) => String(text).includes("COACH'S NOTE")))
    .toBe(true);
  expect(doc.text).toHaveBeenCalledWith('Page 1 of 2', 192, 287, { align: 'right' });
  expect(doc.text).toHaveBeenCalledWith('Page 2 of 2', 192, 287, { align: 'right' });
  expect(doc.save).toHaveBeenCalledWith('weekly-schedule-jamie-park-2026-10-26.pdf');
});

test('continues a long single-day routine onto additional pages', async () => {
  await downloadWeeklySchedulePdf({
    clientName: 'Jamie Park',
    weekStart: '2026-10-26',
    routines: [{
      title: 'Long strength session',
      dayOfWeek: 'Monday',
      exercises: Array.from({ length: 100 }, (_, index) => ({
        name: `Exercise ${index + 1}`,
        sets: '3',
        reps: '10',
        section: 'main',
      })),
    }],
    comment: 'Rest well between sessions.',
  });

  const doc = jsPDF.mock.instances[0];
  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  expect(doc.text.mock.calls.some(([text]) => String(text).includes('Exercise 100'))).toBe(true);
  expect(doc.text).toHaveBeenCalledWith(
    `Page 1 of ${doc.getNumberOfPages()}`,
    192,
    287,
    { align: 'right' }
  );
});
