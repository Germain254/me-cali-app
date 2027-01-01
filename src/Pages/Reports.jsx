import React, { useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import ClientPdfDialog from '../Components/ClientPdfDialog';

const STORAGE_KEYS = {
  clients: 'calisthenics-client-records',
  attendance: 'calisthenics-attendance-records',
  payments: 'calisthenics-payment-records',
};

const REPORT_TYPES = [
  { id: 'payments', label: 'Payments report' },
  { id: 'progress', label: 'Client progress report' },
  { id: 'attendance', label: 'Attendance report' },
  { id: 'clients', label: 'Client list' },
];

const getToday = () => {
  const today = new Date();
  const offset = today.getTimezoneOffset() * 60_000;
  return new Date(today.getTime() - offset).toISOString().slice(0, 10);
};

const readStoredArray = (key, label, isValid) => {
  try {
    const storedValue = localStorage.getItem(key);
    const value = storedValue ? JSON.parse(storedValue) : [];
    if (!Array.isArray(value) || !value.every(isValid)) {
      throw new Error(`Stored ${label} have an invalid format.`);
    }
    return { value, error: '' };
  } catch (error) {
    console.error(`Unable to load ${label} for reports.`, error);
    return { value: [], error: `Saved ${label} could not be loaded. Check that page before generating a report.` };
  }
};

const getReportData = () => {
  const clients = readStoredArray(
    STORAGE_KEYS.clients,
    'clients',
    (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
  );
  const attendance = readStoredArray(
    STORAGE_KEYS.attendance,
    'attendance records',
    (item) =>
      item &&
      typeof item.id === 'string' &&
      typeof item.clientName === 'string' &&
      typeof item.date === 'string' &&
      ['Present', 'Absent', 'Late', 'Excused'].includes(item.status)
  );
  const payments = readStoredArray(
    STORAGE_KEYS.payments,
    'payment records',
    (item) =>
      item &&
      typeof item.id === 'string' &&
      typeof item.clientName === 'string' &&
      typeof item.amount === 'string' &&
      Number.isFinite(Number(item.amount)) &&
      typeof item.datePaid === 'string' &&
      (typeof item.clientId === 'string' || item.clientId === undefined)
  );

  return {
    clients: clients.value,
    attendance: attendance.value,
    payments: payments.value,
    errors: [clients.error, attendance.error, payments.error].filter(Boolean),
  };
};

const formatDate = (value) => {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
};

const formatAmount = (value) =>
  Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const getClientName = (payment, clients) =>
  clients.find((client) => client.id === payment.clientId)?.name || payment.clientName;

const getMonthlyPaymentStatus = (client, paymentsByClient) => {
  const fee = Number(client.monthlyFee) || 0;
  const paid = (paymentsByClient.get(`id:${client.id}`) || 0) +
    (paymentsByClient.get(`name:${client.name.toLocaleLowerCase()}`) || 0);
  const balance = Math.max(fee - paid, 0);
  const status = fee <= 0
    ? 'No monthly fee'
    : paid === 0
      ? 'Pending'
      : paid >= fee
        ? 'Cleared'
        : 'Part-paid';
  return { fee, paid, balance, status };
};

const isInPeriod = (value, startDate, endDate) =>
  Boolean(value && value >= startDate && value <= endDate);

const generateReport = ({
  type,
  month,
  startDate,
  endDate,
  clientId,
  trainingFocus,
  areasOfGrowth,
  skillsAndMovementQuality,
  recommendations,
}, data) => {
  const reportClients = data.clients.filter((client) => (client.status || 'Active') === 'Active');
  const clientFilter = clientId === 'all'
    ? () => true
    : (client) => client.id === clientId;
  const clients = reportClients.filter(clientFilter).sort((a, b) => a.name.localeCompare(b.name));
  const selectedClient = clientId === 'all'
    ? 'All active clients'
    : clients[0]?.name || 'Selected client';
  const generatedOn = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const lines = [
    'ASPECT CALISTHENICS TRAINING STUDIO',
    REPORT_TYPES.find((report) => report.id === type)?.label.toLocaleUpperCase() || 'REPORT',
    `Prepared: ${generatedOn}`,
    `Client: ${selectedClient}`,
    '',
  ];

  if (type === 'payments') {
    const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
    });
    const clientIds = new Set(clients.map((client) => client.id));
    const clientNames = new Set(clients.map((client) => client.name.toLocaleLowerCase()));
    const monthPayments = data.payments
      .filter((payment) => {
        const matchesClient = payment.clientId
          ? clientIds.has(payment.clientId)
          : clientNames.has(payment.clientName.toLocaleLowerCase());
        return payment.datePaid.slice(0, 7) === month && matchesClient;
      })
      .sort((a, b) => a.datePaid.localeCompare(b.datePaid));
    const activeClients = clients.filter((client) => (client.status || 'Active') === 'Active');
    const paymentsByClient = new Map();
    data.payments.forEach((payment) => {
      if (payment.datePaid.slice(0, 7) !== month) return;
      const key = payment.clientId
        ? `id:${payment.clientId}`
        : `name:${payment.clientName.toLocaleLowerCase()}`;
      paymentsByClient.set(key, (paymentsByClient.get(key) || 0) + Number(payment.amount));
    });
    const billing = activeClients.map((client) => ({
      client,
      ...getMonthlyPaymentStatus(client, paymentsByClient),
    }));
    const billable = billing.filter((item) => item.fee > 0);
    const expected = billable.reduce((total, item) => total + item.fee, 0);
    const received = billable.reduce((total, item) => total + item.paid, 0);
    const outstanding = billable.reduce((total, item) => total + item.balance, 0);
    const transactionTotal = monthPayments.reduce((total, payment) => total + Number(payment.amount), 0);

    lines.push(
      `Period: ${monthLabel}`,
      '',
      'MONTHLY SUMMARY',
      `Expected from active clients: ${formatAmount(expected)}`,
      `Received against monthly fees: ${formatAmount(received)}`,
      `Outstanding balance: ${formatAmount(outstanding)}`,
      `Recorded transactions: ${monthPayments.length}`,
      `Total transactions: ${formatAmount(transactionTotal)}`,
      '',
      'CLIENT PAYMENT STATUS'
    );
    if (billing.length) {
      billing.forEach(({ client, fee, paid, balance, status }) => {
        lines.push(
          `${client.name} | ${status} | Fee: ${formatAmount(fee)} | Paid: ${formatAmount(paid)} | Balance: ${formatAmount(balance)}`
        );
      });
    } else {
      lines.push('No clients found for this report.');
    }
    lines.push('', 'PAYMENT TRANSACTIONS');
    if (monthPayments.length) {
      monthPayments.forEach((payment) => {
        lines.push(
          `${formatDate(payment.datePaid)} | ${getClientName(payment, data.clients)} | ${formatAmount(payment.amount)}`
        );
      });
    } else {
      lines.push('No payment transactions recorded for this period.');
    }
  } else if (type === 'progress') {
    const clientNames = new Set(clients.map((client) => client.name.toLocaleLowerCase()));
    const periodAttendance = data.attendance.filter(
      (record) => isInPeriod(record.date, startDate, endDate) &&
        clientNames.has(record.clientName.toLocaleLowerCase())
    );
    const attendanceByClient = new Map();
    periodAttendance.forEach((record) => {
      const key = record.clientName.toLocaleLowerCase();
      const records = attendanceByClient.get(key) || [];
      records.push(record);
      attendanceByClient.set(key, records);
    });
    const progressRows = clients.map((client) => {
      const records = attendanceByClient.get(client.name.toLocaleLowerCase()) || [];
      const trackable = records.filter((record) => record.status !== 'Excused');
      const attended = trackable.filter((record) => ['Present', 'Late'].includes(record.status)).length;
      const rate = trackable.length ? Math.round((attended / trackable.length) * 100) : null;
      const exercises = records.flatMap((record) => record.sessionProgress?.exercises || []);
      const exercisesCompleted = exercises.filter((exercise) => exercise.completed).length;
      const exerciseCompletionRate = exercises.length
        ? Math.round((exercisesCompleted / exercises.length) * 100)
        : null;
      return {
        client,
        records,
        attended,
        trackable,
        rate,
        exercises,
        exercisesCompleted,
        exerciseCompletionRate,
      };
    });
    const onTrack = progressRows.filter((item) =>
      (item.rate !== null || item.exerciseCompletionRate !== null) &&
      (item.rate === null || item.rate >= 75) &&
      (item.exerciseCompletionRate === null || item.exerciseCompletionRate >= 75)
    ).length;
    const needsMotivation = progressRows.filter((item) =>
      (item.rate !== null && item.rate < 75) ||
      (item.exerciseCompletionRate !== null && item.exerciseCompletionRate < 75)
    ).length;
    const sessionsCompleted = periodAttendance.filter((record) =>
      ['Present', 'Late'].includes(record.status)
    ).length;
    lines.push(
      `Period: ${formatDate(startDate)} – ${formatDate(endDate)}`,
      `Training focus: ${trainingFocus || 'Not provided'}`,
      `Sessions completed: ${sessionsCompleted}`,
      `Areas of growth: ${areasOfGrowth || 'Not provided'}`,
      '',
      'PROGRESS SUMMARY',
      `Clients included: ${progressRows.length}`,
      `On track (75% or higher): ${onTrack}`,
      `May need motivation (below 75%): ${needsMotivation}`,
      '',
      'CLIENT ATTENDANCE'
    );
    if (progressRows.length) {
      progressRows.forEach(({
        client,
        records,
        attended,
        trackable,
        rate,
        exercises,
        exercisesCompleted,
        exerciseCompletionRate,
      }) => {
        lines.push(
          `${client.name} | ${rate === null ? 'No trackable sessions' : `${rate}% attendance`} | ${attended} of ${trackable.length} sessions attended | ${records.length} records${exercises.length ? ` | ${exerciseCompletionRate}% exercise completion (${exercisesCompleted}/${exercises.length})` : ''}`
        );
      });
    } else {
      lines.push('No clients found for this report.');
    }
    lines.push('', 'SESSION EXERCISE COMPLETION');
    const sessionsWithExercises = periodAttendance.filter(
      (record) => record.sessionProgress?.exercises?.length
    );
    if (sessionsWithExercises.length) {
      sessionsWithExercises
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date) || a.clientName.localeCompare(b.clientName))
        .forEach((record) => {
          const exercises = record.sessionProgress.exercises;
          const completedCount = exercises.filter((exercise) => exercise.completed).length;
          const incompleteNames = exercises
            .filter((exercise) => !exercise.completed)
            .map((exercise) => exercise.name);
          lines.push(
            `${formatDate(record.date)} | ${record.clientName} | ${record.sessionProgress.routineTitle || 'Routine'} | ${completedCount}/${exercises.length} exercises completed${incompleteNames.length ? ` | Not completed: ${incompleteNames.join(', ')}` : ''}`
          );
        });
    } else {
      lines.push('No exercise completion was recorded for this period.');
    }
    lines.push('', 'SESSION DETAIL');
    const detail = periodAttendance
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.clientName.localeCompare(b.clientName));
    if (detail.length) {
      detail.forEach((record) => {
        lines.push(`${formatDate(record.date)} | ${record.clientName} | ${record.status}${record.notes ? ` | ${record.notes}` : ''}`);
      });
    } else {
      lines.push('No attendance records found for this period.');
    }
    lines.push(
      '',
      'SKILLS & MOVEMENT QUALITY',
      skillsAndMovementQuality || 'Not provided',
      '',
      'RECOMMENDATIONS FOR NEXT PHASE',
      recommendations || 'Not provided'
    );
  } else if (type === 'attendance') {
    const records = data.attendance
      .filter((record) =>
        isInPeriod(record.date, startDate, endDate) &&
        clients.some((client) =>
          client.name.toLocaleLowerCase() === record.clientName.toLocaleLowerCase()
        )
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.clientName.localeCompare(b.clientName));
    const attendanceCounts = new Map(
      ['Present', 'Late', 'Absent', 'Excused'].map((status) => [status, 0])
    );
    records.forEach((record) => {
      if (attendanceCounts.has(record.status)) {
        attendanceCounts.set(record.status, attendanceCounts.get(record.status) + 1);
      }
    });
    const counts = [...attendanceCounts].map(([status, count]) => ({ status, count }));
    lines.push(
      `Period: ${formatDate(startDate)} – ${formatDate(endDate)}`,
      '',
      'ATTENDANCE SUMMARY',
      `Total records: ${records.length}`,
      ...counts.map(({ status, count }) => `${status}: ${count}`),
      '',
      'ATTENDANCE DETAIL'
    );
    if (records.length) {
      records.forEach((record) => {
        lines.push(`${formatDate(record.date)} | ${record.clientName} | ${record.status}${record.notes ? ` | ${record.notes}` : ''}`);
      });
    } else {
      lines.push('No attendance records found for this period.');
    }
  } else {
    lines.push(
      `Active clients: ${clients.length}`,
      '',
      'CLIENT DETAILS'
    );
    if (clients.length) {
      clients.forEach((client) => {
        lines.push(
          `${client.name} | ${client.status || 'Active'} | Age: ${client.age || 'Not provided'} | Gender: ${client.gender || 'Not provided'} | Phone: ${client.phone || 'Not provided'} | Joined: ${formatDate(client.dateJoined || '')} | Monthly fee: ${client.monthlyFee ? formatAmount(client.monthlyFee) : 'Not set'} | Medical conditions: ${client.medicalConditions || 'Not provided'}`
        );
      });
    } else {
      lines.push('No clients found for this report.');
    }
  }

  lines.push('', '— End of report —');
  return lines.join('\n');
};

const Reports = () => {
  const [reportData, setReportData] = useState(getReportData);
  const today = getToday();
  const firstDayOfMonth = `${today.slice(0, 7)}-01`;
  const [reportType, setReportType] = useState('payments');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [clientId, setClientId] = useState('all');
  const [draft, setDraft] = useState('');
  const [formError, setFormError] = useState('');
  const [trainingFocus, setTrainingFocus] = useState('');
  const [areasOfGrowth, setAreasOfGrowth] = useState('');
  const [skillsAndMovementQuality, setSkillsAndMovementQuality] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [pdfRequest, setPdfRequest] = useState(null);

  const sortedClients = useMemo(
    () => reportData.clients
      .filter((client) => (client.status || 'Active') === 'Active')
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name)),
    [reportData.clients]
  );
  const needsDateRange = reportType === 'progress' || reportType === 'attendance';
  const requiredDataErrors = reportData.errors.filter((error) => {
    if (reportType === 'payments') return error.includes('clients') || error.includes('payment');
    if (reportType === 'clients') return error.includes('clients');
    return error.includes('clients') || error.includes('attendance');
  });

  const handleGenerate = (event) => {
    event.preventDefault();
    if (needsDateRange && (!startDate || !endDate || startDate > endDate)) {
      setFormError('Choose a valid date range. The start date must be on or before the end date.');
      return;
    }
    if (reportType === 'payments' && !month) {
      setFormError('Choose a billing month to generate the payments report.');
      return;
    }
    if (requiredDataErrors.length) {
      setFormError('Resolve the saved-data errors above before generating this report.');
      return;
    }

    setFormError('');
    setDraft(generateReport({
      type: reportType,
      month,
      startDate,
      endDate,
      clientId,
      trainingFocus,
      areasOfGrowth,
      skillsAndMovementQuality,
      recommendations,
    }, reportData));
  };

  const handleProgressPdf = () => {
    const client = reportData.clients.find((item) =>
      item.id === clientId && (item.status || 'Active') === 'Active'
    );
    if (!client) {
      setFormError('Choose one client before downloading a client progress PDF.');
      return;
    }
    const records = reportData.attendance.filter((record) =>
      record.clientName.toLocaleLowerCase() === client.name.toLocaleLowerCase() &&
      isInPeriod(record.date, startDate, endDate)
    );
    const trackableRecords = records.filter((record) => record.status !== 'Excused');
    const sessionsCompleted = trackableRecords.filter((record) =>
      ['Present', 'Late'].includes(record.status)
    ).length;
    const attendanceRate = trackableRecords.length
      ? Math.round((sessionsCompleted / trackableRecords.length) * 100)
      : null;
    const exercises = records.flatMap((record) => record.sessionProgress?.exercises || []);
    const exerciseCompletionCount = exercises.filter((exercise) => exercise.completed).length;
    const exerciseCompletionRate = exercises.length
      ? Math.round((exerciseCompletionCount / exercises.length) * 100)
      : null;
    setPdfRequest({
      clientName: client.name,
      startDate,
      endDate,
      trainingFocus,
      sessionsCompleted,
      areasOfGrowth,
      skillsAndMovementQuality,
      recommendations,
      attendanceRate,
      ...(exerciseCompletionRate !== null
        ? { exerciseCompletionRate, exerciseCompletionCount, exerciseCount: exercises.length }
        : {}),
    });
  };

  const handleRefresh = () => {
    setReportData(getReportData());
    setDraft('');
    setFormError('');
    setPdfRequest(null);
  };

  return (
    <main className="attendance-page reports-page">
      <header className="attendance-heading reports-heading">
        <div>
          <p className="attendance-eyebrow">STUDIO TOOLS</p>
          <h1>Reports</h1>
          <p>Prepare, personalize, and print clear records for your training studio.</p>
        </div>
        <button type="button" className="attendance-secondary-button reports-refresh-button" onClick={handleRefresh}>
          Refresh saved data
        </button>
      </header>

      {reportData.errors.map((error) => (
        <p key={error} className="attendance-alert" role="alert">{error}</p>
      ))}

      <section className="attendance-card reports-builder" aria-labelledby="report-builder-heading">
        <div className="attendance-section-heading">
          <div>
            <h2 id="report-builder-heading">Build a report</h2>
            <p>Choose the data and period you want to include.</p>
          </div>
        </div>

        <form className="reports-controls" onSubmit={handleGenerate}>
          <label>
            Report type
            <select value={reportType} onChange={(event) => setReportType(event.target.value)}>
              {REPORT_TYPES.map((type) => (
                <option key={type.id} value={type.id}>{type.label}</option>
              ))}
            </select>
          </label>

          <label>
            Client
            <select value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="all">All clients</option>
              {sortedClients.map((client) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
          </label>

          {reportType === 'payments' ? (
            <label>
              Billing month
              <input
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                required
              />
            </label>
          ) : null}

          {needsDateRange && (
            <>
              <label>
                Start date
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  required
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  required
                />
              </label>
            </>
          )}

          {reportType === 'progress' && (
            <div className="reports-client-notes">
              <p>
                Add coach notes for the branded client PDF. Sessions, attendance, and recorded
                exercise completion are calculated from the selected client’s records.
              </p>
              <label>
                Training focus
                <input
                  type="text"
                  maxLength="160"
                  value={trainingFocus}
                  onChange={(event) => setTrainingFocus(event.target.value)}
                  placeholder="e.g. Core strength and mobility"
                />
              </label>
              <label>
                Areas of growth
                <input
                  type="text"
                  maxLength="160"
                  value={areasOfGrowth}
                  onChange={(event) => setAreasOfGrowth(event.target.value)}
                  placeholder="e.g. Muscular endurance"
                />
              </label>
              <label>
                Skills &amp; movement quality
                <textarea
                  rows="3"
                  maxLength="400"
                  value={skillsAndMovementQuality}
                  onChange={(event) => setSkillsAndMovementQuality(event.target.value)}
                />
              </label>
              <label>
                Recommendations for next phase
                <textarea
                  rows="3"
                  maxLength="400"
                  value={recommendations}
                  onChange={(event) => setRecommendations(event.target.value)}
                />
              </label>
            </div>
          )}

          {formError && <p className="attendance-alert reports-form-error" role="alert">{formError}</p>}

          <div className="reports-actions">
            <button type="submit" className="attendance-primary-button" disabled={requiredDataErrors.length > 0}>
              Generate report
            </button>
            {draft && (
              <button type="button" className="attendance-secondary-button" onClick={() => window.print()}>
                Print report
              </button>
            )}
            {draft && reportType === 'progress' && (
              <button
                type="button"
                className="attendance-secondary-button"
                onClick={handleProgressPdf}
                disabled={clientId === 'all'}
              >
                Download branded client PDF
              </button>
            )}
          </div>
          {draft && reportType === 'progress' && clientId === 'all' && (
            <p className="reports-client-pdf-note">
              Select one client to download an individual progress report PDF.
            </p>
          )}
        </form>
      </section>

      <section className="attendance-card reports-editor-card" aria-labelledby="report-editor-heading">
        <div className="attendance-section-heading reports-editor-heading">
          <div>
            <h2 id="report-editor-heading">Report preview &amp; editor</h2>
            <p>Generate a report, then edit its text below before printing.</p>
          </div>
          {draft && (
            <span className="reports-editable-badge">
              <Icon name="clipboard" size={15} /> Editable draft
            </span>
          )}
        </div>
        {draft ? (
          <div className="reports-draft">
            <label className="attendance-visually-hidden" htmlFor="report-draft">
              Editable report content
            </label>
            <textarea
              id="report-draft"
              className="reports-draft-editor"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              spellCheck="true"
            />
            <pre className="reports-print-content">{draft}</pre>
          </div>
        ) : (
          <div className="reports-empty-state" role="status">
            <Icon name="clipboard" size={28} />
            <strong>Your report will appear here</strong>
            <p>Choose a report type and select Generate report to create an editable draft.</p>
          </div>
        )}
      </section>
      {pdfRequest && (
        <ClientPdfDialog
          clientName={pdfRequest.clientName}
          documentName="progress report"
          initialComment="Thank you for your continued commitment to your training."
          onCancel={() => setPdfRequest(null)}
          onDownload={async (comment) => {
            const { downloadProgressReportPdf } = await import('./pdfDocuments');
            return downloadProgressReportPdf({ ...pdfRequest, comment });
          }}
        />
      )}
    </main>
  );
};

export default Reports;
