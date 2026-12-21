import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import { saveAppData } from './localData';

const STORAGE_KEY = 'calisthenics-attendance-records';
const CLIENT_STORAGE_KEY = 'calisthenics-client-records';

const getToday = () => {
  const today = new Date();
  const localOffset = today.getTimezoneOffset() * 60_000;
  return new Date(today.getTime() - localOffset).toISOString().slice(0, 10);
};

const getInitialAttendance = () => {
  try {
    const savedRecords = localStorage.getItem(STORAGE_KEY);
    const records = savedRecords ? JSON.parse(savedRecords) : [];
    const validStatuses = ['Present', 'Absent', 'Late', 'Excused'];
    const validRecords =
      Array.isArray(records) &&
      records.every(
        (record) =>
          record &&
          typeof record.id === 'string' &&
          typeof record.clientName === 'string' &&
          typeof record.date === 'string' &&
          validStatuses.includes(record.status) &&
          (typeof record.notes === 'string' || record.notes === undefined)
      );

    if (!validRecords) throw new Error('Stored attendance has an invalid format.');

    return {
      records,
      error: '',
    };
  } catch (error) {
    console.error('Unable to load saved attendance records.', error);
    return {
      records: [],
      error: 'Saved attendance could not be loaded. New records will not overwrite it.',
    };
  }
};

const getInitialClientNames = () => {
  try {
    const savedClients = localStorage.getItem(CLIENT_STORAGE_KEY);
    const clients = savedClients ? JSON.parse(savedClients) : [];
    const validClients =
      Array.isArray(clients) &&
      clients.every(
        (client) =>
          client &&
          typeof client.id === 'string' &&
          typeof client.name === 'string'
      );

    if (!validClients) throw new Error('Stored clients have an invalid format.');

    return {
      names: [...new Set(clients.map((client) => client.name))].sort((a, b) => a.localeCompare(b)),
      error: '',
    };
  } catch (error) {
    console.error('Unable to load saved clients for attendance.', error);
    return {
      names: [],
      error: 'Saved client names could not be loaded. Check the Clients page before logging attendance.',
    };
  }
};

const Attendance = () => {
  const [initialAttendance] = useState(getInitialAttendance);
  const [initialClientNames] = useState(getInitialClientNames);
  const [records, setRecords] = useState(initialAttendance.records);
  const [storageError, setStorageError] = useState(initialAttendance.error);
  const [activeSection, setActiveSection] = useState('log');
  const [editingId, setEditingId] = useState(null);
  const [clientName, setClientName] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(getToday);
  const [status, setStatus] = useState('Present');
  const [notes, setNotes] = useState('');
  const [searchName, setSearchName] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('date-desc');

  // Attendance records and client records use separate browser storage entries.
  useEffect(() => {
    if (initialAttendance.error) return;

    try {
      Promise.resolve(saveAppData(STORAGE_KEY, records)).catch((error) => {
        console.error('Unable to save attendance to the database.', error);
        setStorageError('Attendance could not be saved to the database. Please try again.');
      });
      setStorageError('');
    } catch (error) {
      console.error('Unable to save attendance records.', error);
      setStorageError('Attendance could not be saved in this browser.');
    }
  }, [initialAttendance.error, records]);

  const clientNames = initialClientNames.names;

  const filteredRecords = useMemo(() => {
    const normalizedSearch = searchName.trim().toLocaleLowerCase();
    const filtered = records.filter((record) => {
      const matchesName = record.clientName.toLocaleLowerCase().includes(normalizedSearch);
      const matchesMonth = !monthFilter || record.date.slice(0, 7) === monthFilter;
      return matchesName && matchesMonth;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === 'name-asc') return a.clientName.localeCompare(b.clientName);
      if (sortOrder === 'name-desc') return b.clientName.localeCompare(a.clientName);
      if (sortOrder === 'month-asc') {
        return a.date.slice(0, 7).localeCompare(b.date.slice(0, 7)) || a.date.localeCompare(b.date);
      }
      if (sortOrder === 'month-desc') {
        return b.date.slice(0, 7).localeCompare(a.date.slice(0, 7)) || b.date.localeCompare(a.date);
      }
      if (sortOrder === 'date-asc') return a.date.localeCompare(b.date);
      return b.date.localeCompare(a.date);
    });
  }, [monthFilter, records, searchName, sortOrder]);

  const resetForm = () => {
    setEditingId(null);
    setClientName('');
    setAttendanceDate(getToday());
    setStatus('Present');
    setNotes('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmedName = clientName.trim();
    if (!trimmedName || !attendanceDate) return;

    setRecords((currentRecords) => {
      const remainingRecords = currentRecords.filter((record) => record.id !== editingId);
      // A client has one attendance entry per day; saving the same name/date updates that entry.
      const matchingRecord = remainingRecords.find(
        (record) =>
          record.clientName.toLocaleLowerCase() === trimmedName.toLocaleLowerCase() &&
          record.date === attendanceDate
      );
      const record = {
        id: matchingRecord?.id || editingId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        clientName: trimmedName,
        date: attendanceDate,
        status,
        notes: notes.trim(),
      };

      if (matchingRecord) {
        return remainingRecords.map((item) => (item.id === matchingRecord.id ? record : item));
      }
      return [...remainingRecords, record];
    });
    resetForm();
    setActiveSection('records');
  };

  const handleEdit = (record) => {
    setEditingId(record.id);
    setClientName(record.clientName);
    setAttendanceDate(record.date);
    setStatus(record.status);
    setNotes(record.notes || '');
    setActiveSection('log');
  };

  const handleDelete = (recordId) => {
    setRecords((currentRecords) => currentRecords.filter((record) => record.id !== recordId));
    if (editingId === recordId) resetForm();
  };

  const presentCount = records.filter((record) => record.status === 'Present').length;
  const absentCount = records.filter((record) => record.status === 'Absent').length;

  return (
    <main className="attendance-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">CLIENT MANAGEMENT</p>
          <h1>Attendance</h1>
          <p>Log each session and keep your clients’ attendance organized.</p>
        </div>
        <div className="attendance-summary" aria-label="Attendance summary">
          <div>
            <strong>{records.length}</strong>
            <span>Records</span>
          </div>
          <div>
            <strong>{presentCount}</strong>
            <span>Present</span>
          </div>
          <div>
            <strong>{absentCount}</strong>
            <span>Absent</span>
          </div>
        </div>
      </header>

      {storageError && <p className="attendance-alert" role="alert">{storageError}</p>}
      {initialClientNames.error && (
        <p className="attendance-alert" role="alert">{initialClientNames.error}</p>
      )}

      <div className="attendance-tabs" role="tablist" aria-label="Attendance sections">
        <button
          type="button"
          role="tab"
          id="log-attendance"
          aria-controls="log-attendance-panel"
          aria-selected={activeSection === 'log'}
          className={activeSection === 'log' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('log')}
        >
          Log attendance
        </button>
        <button
          type="button"
          role="tab"
          id="everyone-attendance"
          aria-controls="everyone-attendance-panel"
          aria-selected={activeSection === 'records'}
          className={activeSection === 'records' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('records')}
        >
          Everyone’s attendance
          <span className="attendance-tab-count">{records.length}</span>
        </button>
      </div>

      {activeSection === 'log' ? (
        <section
          id="log-attendance-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="log-attendance"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>{editingId ? 'Update attendance' : 'Log a client'}</h2>
              <p>Select a saved client and record their attendance for a specific date.</p>
            </div>
            {editingId && (
              <button type="button" className="attendance-text-button" onClick={resetForm}>
                Cancel edit
              </button>
            )}
          </div>

          <form className="attendance-form" onSubmit={handleSubmit}>
            <label>
              Client name
              <select
                value={clientName}
                onChange={(event) => setClientName(event.target.value)}
                disabled={!clientNames.length}
                required
              >
                <option value="" disabled>
                  {clientNames.length ? 'Select a client' : 'Add a client first'}
                </option>
                {editingId && clientName && !clientNames.includes(clientName) && (
                  <option value={clientName}>{clientName} (not in client list)</option>
                )}
                {clientNames.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                value={attendanceDate}
                onChange={(event) => setAttendanceDate(event.target.value)}
                required
              />
            </label>
            <label>
              Attendance
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option>Present</option>
                <option>Absent</option>
                <option>Late</option>
                <option>Excused</option>
              </select>
            </label>
            <label className="attendance-notes-field">
              Notes <span>(optional)</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Add a note about this session"
                rows="3"
              />
            </label>
            <div className="attendance-form-actions">
              <button
                type="submit"
                className="attendance-primary-button"
                disabled={!clientNames.length}
              >
                {editingId
                  ? 'Update attendance'
                  : ['Present', 'Late'].includes(status)
                    ? 'Confirm check-in'
                    : 'Save attendance'}
              </button>
              {editingId && (
                <button type="button" className="attendance-secondary-button" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
      ) : (
        <section
          id="everyone-attendance-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="everyone-attendance"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>Everyone’s attendance</h2>
              <p>Search by client, filter by month, or sort the records.</p>
            </div>
            <button type="button" className="attendance-primary-button" onClick={() => setActiveSection('log')}>
              + Log attendance
            </button>
          </div>

          <div className="attendance-filters">
            <label>
              Search name
              <input
                type="search"
                value={searchName}
                onChange={(event) => setSearchName(event.target.value)}
                placeholder="Find a client"
              />
            </label>
            <label>
              Month
              <input
                type="month"
                value={monthFilter}
                onChange={(event) => setMonthFilter(event.target.value)}
              />
            </label>
            <label>
              Sort by
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                <option value="date-desc">Newest date</option>
                <option value="date-asc">Oldest date</option>
                <option value="month-desc">Month (newest first)</option>
                <option value="month-asc">Month (oldest first)</option>
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
              </select>
            </label>
          </div>

          {filteredRecords.length ? (
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                    <th scope="col">Notes</th>
                    <th scope="col"><span className="attendance-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((record) => (
                    <tr key={record.id}>
                      <td data-label="Client">{record.clientName}</td>
                      <td data-label="Date">{new Date(`${record.date}T00:00:00`).toLocaleDateString()}</td>
                      <td data-label="Status">
                        <span className={`attendance-status status-${record.status.toLowerCase()}`}>
                          {record.status}
                        </span>
                      </td>
                      <td data-label="Notes">{record.notes || '—'}</td>
                      <td className="attendance-actions">
                        <button type="button" onClick={() => handleEdit(record)}>Edit</button>
                        <button type="button" onClick={() => handleDelete(record.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="attendance-empty-state">
              <span className="attendance-empty-icon"><Icon name="calendarCheck" size={30} /></span>
              <h3>{records.length ? 'No matching attendance' : 'No attendance recorded yet'}</h3>
              <p>
                {records.length
                  ? 'Try another name or month, or clear your filters.'
                  : 'Log a client’s attendance to see their records here.'}
              </p>
              {records.length === 0 && (
                <button type="button" className="attendance-primary-button" onClick={() => setActiveSection('log')}>
                  Log first attendance
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
};

export default Attendance;
