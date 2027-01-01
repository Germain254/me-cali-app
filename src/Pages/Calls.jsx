import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import {
  CALL_BOOKINGS_STORAGE_KEY,
  isValidCallBooking,
} from './callBookingUtils';
import { saveAppData, saveAppDataBatch } from './localData';

const CLIENT_STORAGE_KEY = 'calisthenics-client-records';
const ROUTINE_STORAGE_KEY = 'calisthenics-routines';
const ATTENDANCE_STORAGE_KEY = 'calisthenics-attendance-records';
const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];
const RESISTANCE_BAND_COLORS = ['Yellow', 'Red', 'Green', 'Blue', 'Black', 'Purple', 'Orange'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ROUTINE_SECTIONS = [
  { id: 'warmup', title: 'Warm-up' },
  { id: 'main', title: 'Main routine' },
  { id: 'stretches', title: 'Stretches' },
];
const getRoutineDays = (routine) => routine.daysOfWeek || (routine.dayOfWeek ? [routine.dayOfWeek] : []);

const getTodayValues = () => {
  const date = new Date();
  const day = (date.getDay() + 6) % 7;
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - day);
  const dateMonth = String(date.getMonth() + 1).padStart(2, '0');
  const weekMonth = String(monday.getMonth() + 1).padStart(2, '0');
  const dateOfMonth = String(monday.getDate()).padStart(2, '0');
  return {
    dateValue: `${date.getFullYear()}-${dateMonth}-${String(date.getDate()).padStart(2, '0')}`,
    dayOfWeek: WEEKDAYS[day],
    weekStart: `${monday.getFullYear()}-${weekMonth}-${dateOfMonth}`,
    dateLabel: date.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
  };
};

const readStoredArray = (key, label, isValid) => {
  try {
    const stored = localStorage.getItem(key);
    const value = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(value) || !value.every(isValid)) {
      throw new Error(`Saved ${label} have an invalid format.`);
    }
    return { value, error: '' };
  } catch (error) {
    console.error(`Unable to load ${label} for calls.`, error);
    return { value: [], error: `Saved ${label} could not be loaded. Check the ${label} page first.` };
  }
};

const getCallData = () => {
  const clients = readStoredArray(
    CLIENT_STORAGE_KEY,
    'clients',
    (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
  );
  const routines = readStoredArray(
    ROUTINE_STORAGE_KEY,
    'routines',
    (item) =>
      item &&
      typeof item.id === 'string' &&
      typeof item.clientId === 'string' &&
      typeof item.title === 'string' &&
      Array.isArray(item.exercises)
  );
  const bookings = readStoredArray(
    CALL_BOOKINGS_STORAGE_KEY,
    'call bookings',
    isValidCallBooking
  );
  const attendance = readStoredArray(
    ATTENDANCE_STORAGE_KEY,
    'attendance records',
    (record) =>
      record &&
      typeof record.id === 'string' &&
      typeof record.clientName === 'string' &&
      typeof record.date === 'string' &&
      ATTENDANCE_STATUSES.includes(record.status) &&
      (typeof record.notes === 'string' || record.notes === undefined)
  );
  return {
    clients: clients.value,
    routines: routines.value,
    bookings: bookings.value,
    attendance: attendance.value,
    errors: [clients.error, routines.error, bookings.error, attendance.error].filter(Boolean),
    bookingsError: bookings.error,
    attendanceError: attendance.error,
  };
};

const getRepsLabel = (reps) => {
  const value = reps || '10';
  return /^\d+(\.\d+)?$/.test(value) ? `${value} reps` : value;
};

const Calls = () => {
  const [callData, setCallData] = useState(getCallData);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedRoutineId, setSelectedRoutineId] = useState('');
  const [callError, setCallError] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const [selectedCallId, setSelectedCallId] = useState('');
  const [attendanceBookingId, setAttendanceBookingId] = useState(
    () => callData.bookings.find((booking) => booking.status === 'awaiting-attendance')?.id || ''
  );
  const [attendanceStatus, setAttendanceStatus] = useState('Present');
  const [attendanceNotes, setAttendanceNotes] = useState('');
  const [attendanceError, setAttendanceError] = useState('');
  const [completedExercises, setCompletedExercises] = useState({});
  const [sessionExerciseValues, setSessionExerciseValues] = useState({});
  const today = useMemo(getTodayValues, []);

  const clients = useMemo(
    () => callData.clients
      .filter((client) => (client.status || 'Active') === 'Active')
      .sort((a, b) => a.name.localeCompare(b.name)),
    [callData.clients]
  );

  const clientRoutines = useMemo(
    () => callData.routines
      .filter((routine) => routine.clientId === selectedClientId)
      .sort((a, b) =>
        (a.weekStart || '').localeCompare(b.weekStart || '') ||
        WEEKDAYS.indexOf(getRoutineDays(a)[0]) - WEEKDAYS.indexOf(getRoutineDays(b)[0]) ||
        a.title.localeCompare(b.title)
      ),
    [callData.routines, selectedClientId]
  );
  const scheduledCalls = useMemo(
    () => callData.bookings
      .filter((booking) => booking.status === 'booked' && booking.date >= today.dateValue)
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
    [callData.bookings, today.dateValue]
  );
  const pendingAttendanceCalls = useMemo(
    () => callData.bookings
      .filter((booking) => booking.status === 'awaiting-attendance')
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
    [callData.bookings]
  );
  const selectedCall = scheduledCalls.find((booking) => booking.id === selectedCallId);
  const attendanceBooking = pendingAttendanceCalls.find((booking) => booking.id === attendanceBookingId);

  useEffect(() => {
    if (!clients.some((client) => client.id === selectedClientId)) {
      setSelectedClientId(clients[0]?.id || '');
    }
  }, [clients, selectedClientId]);

  useEffect(() => {
    const todayRoutine = clientRoutines.find(
      (routine) => routine.weekStart === today.weekStart && getRoutineDays(routine).includes(today.dayOfWeek)
    );
    if (clientRoutines.some((routine) => routine.id === selectedRoutineId)) return;
    setSelectedRoutineId(todayRoutine?.id || clientRoutines[0]?.id || '');
  }, [clientRoutines, selectedRoutineId, today.dayOfWeek, today.weekStart]);

  const selectedClient = clients.find((client) => client.id === selectedClientId);
  const selectedRoutine = clientRoutines.find((routine) => routine.id === selectedRoutineId);
  const routineExercises = selectedRoutine?.exercises || [];
  const getExerciseKey = (exercise, index) =>
    `${selectedRoutineId}-${exercise.exerciseId || index}`;
  const getSessionExerciseValues = (exercise, index) =>
    sessionExerciseValues[getExerciseKey(exercise, index)] || {
      sets: exercise.sets || '3',
      reps: exercise.reps || '10',
      weight: exercise.weight || '',
      weightUnit: exercise.weightUnit || 'kg',
      usesResistanceBand: Boolean(exercise.usesResistanceBand),
      resistanceBandColor: exercise.resistanceBandColor || '',
    };
  const updateSessionExercise = (exercise, index, updates) => {
    const key = getExerciseKey(exercise, index);
    setSessionExerciseValues((current) => ({
      ...current,
      [key]: {
        ...(current[key] || getSessionExerciseValues(exercise, index)),
        ...updates,
      },
    }));
  };
  const doneCount = routineExercises.filter(
    (exercise, index) => completedExercises[getExerciseKey(exercise, index)]
  ).length;

  const toggleExercise = (exercise, index) => {
    const key = getExerciseKey(exercise, index);
    setCompletedExercises((current) => ({ ...current, [key]: !current[key] }));
  };

  const handleEndCall = async (booking) => {
    if (callData.bookingsError) {
      setCallError('Saved call bookings could not be loaded, so this call cannot be marked as finished.');
      return;
    }

    const exercises = routineExercises.map((exercise, index) => ({
      exerciseId: exercise.exerciseId || '',
      name: exercise.name || 'Exercise',
      section: exercise.section || 'main',
      completed: Boolean(completedExercises[getExerciseKey(exercise, index)]),
      ...getSessionExerciseValues(exercise, index),
    }));
    const sessionProgress = selectedRoutine ? {
      routineId: selectedRoutine.id,
      routineTitle: selectedRoutine.title,
      exercises,
    } : null;
    const updatedBookings = callData.bookings.map((item) =>
      item.id === booking.id
        ? { ...item, status: 'awaiting-attendance', sessionProgress }
        : item
    );
    try {
      const pendingSave = saveAppData(CALL_BOOKINGS_STORAGE_KEY, updatedBookings);
      if (pendingSave) await pendingSave;
      setCallData((current) => ({ ...current, bookings: updatedBookings }));
      setSelectedCallId('');
      setAttendanceBookingId(booking.id);
      setAttendanceStatus('Present');
      setAttendanceNotes('');
      setAttendanceError('');
      setCallError('');
    } catch (error) {
      console.error('Unable to finish the call.', error);
      setCallError('The call could not be marked as finished. Please try again.');
    }
  };

  const handleAttendanceSubmit = async (event) => {
    event.preventDefault();
    if (!attendanceBooking || callData.attendanceError || callData.bookingsError) return;

    const existing = callData.attendance.find((record) =>
      record.date === attendanceBooking.date &&
      record.clientName.toLocaleLowerCase() === attendanceBooking.clientName.toLocaleLowerCase()
    );
    const attendanceRecord = {
      id: existing?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      clientName: attendanceBooking.clientName,
      date: attendanceBooking.date,
      status: attendanceStatus,
      notes: attendanceNotes.trim(),
      callBookingId: attendanceBooking.id,
      sessionProgress: attendanceBooking.sessionProgress || null,
    };
    const nextAttendance = existing
      ? callData.attendance.map((record) => (record.id === existing.id ? attendanceRecord : record))
      : [...callData.attendance, attendanceRecord];
    const nextBookings = callData.bookings.map((booking) =>
      booking.id === attendanceBooking.id ? { ...booking, status: 'completed' } : booking
    );

    try {
      const pendingSave = saveAppDataBatch({
        [ATTENDANCE_STORAGE_KEY]: nextAttendance,
        [CALL_BOOKINGS_STORAGE_KEY]: nextBookings,
      });
      if (pendingSave) await pendingSave;
      setCallData((current) => ({
        ...current,
        attendance: nextAttendance,
        bookings: nextBookings,
      }));
      setAttendanceBookingId('');
      setAttendanceError('');
    } catch (error) {
      console.error('Unable to save call attendance.', error);
      setAttendanceError('Attendance could not be saved. The call remains open until attendance is recorded.');
    }
  };

  const handleJoinCall = (booking) => {
    if (callData.bookingsError) {
      setCallError('Saved call bookings could not be loaded, so this session cannot be opened.');
      return;
    }

    setSelectedClientId(booking.clientId);
    setSelectedRoutineId('');
    setCompletedExercises({});
    setSessionExerciseValues({});
    setSelectedCallId(booking.id);
    setCallError('');
  };

  const handleCopyCallDetails = async (booking) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable in this browser.');
      }
      await navigator.clipboard.writeText(
        `${booking.clientName} coaching session · ${booking.date} at ${booking.time}${booking.notes ? ` · ${booking.notes}` : ''}`
      );
      setShareStatus(`Session details copied for ${booking.clientName}.`);
      setCallError('');
    } catch (error) {
      console.error('Unable to copy the coaching session details.', error);
      setShareStatus('');
      setCallError('Session details could not be copied. Check clipboard permissions and try again.');
    }
  };

  return (
    <main className="attendance-page calls-page">
      <header className="attendance-heading calls-heading">
        <div>
          <p className="attendance-eyebrow">COACHING SESSIONS</p>
          <h1>Client sessions</h1>
          <p>Review routines, schedule sessions, and track attendance offline.</p>
        </div>
        <span className="calls-preview-status">
          <i aria-hidden="true" />
          Offline sessions
        </span>
      </header>

      <div className="calls-connection-notice" role="note">
        <Icon name="info" size={18} />
        <p>
          Scheduling and session notes are saved on this device. Live video calling is not included in offline mode.
        </p>
      </div>

      {callData.errors.map((error) => (
        <p className="attendance-alert" role="alert" key={error}>{error}</p>
      ))}
      {callError && <p className="attendance-alert" role="alert">{callError}</p>}
      {shareStatus && <p className="calls-share-status" role="status">{shareStatus}</p>}

      {pendingAttendanceCalls.length > 0 && (
        <section className="attendance-card calls-attendance-card" aria-labelledby="calls-attendance-heading">
          <div className="attendance-section-heading">
            <div>
              <p className="attendance-eyebrow">CALL FOLLOW-UP</p>
              <h2 id="calls-attendance-heading">Attendance to log</h2>
              <p>Finish recording attendance for calls that have ended.</p>
            </div>
            <span className="attendance-tab-count">{pendingAttendanceCalls.length}</span>
          </div>
          {attendanceBooking && (
            <form className="attendance-form calls-attendance-form" onSubmit={handleAttendanceSubmit}>
              <p className="calls-attendance-client">
                <strong>{attendanceBooking.clientName}</strong>
                <span>{new Date(`${attendanceBooking.date}T00:00:00`).toLocaleDateString()} · {attendanceBooking.time}</span>
              </p>
              <label>
                Attendance
                <select value={attendanceStatus} onChange={(event) => setAttendanceStatus(event.target.value)}>
                  {ATTENDANCE_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label className="attendance-notes-field">
                Notes <span>(optional)</span>
                <textarea
                  value={attendanceNotes}
                  onChange={(event) => setAttendanceNotes(event.target.value)}
                  placeholder="Add a note about this call"
                  rows="3"
                />
              </label>
              {attendanceError && <p className="attendance-alert" role="alert">{attendanceError}</p>}
              <div className="attendance-form-actions">
                <button type="submit" className="attendance-primary-button" disabled={Boolean(callData.attendanceError || callData.bookingsError)}>
                  Save attendance &amp; finish call
                </button>
                {pendingAttendanceCalls.length > 1 && (
                  <label className="calls-pending-selector">
                    Another call
                    <select
                      value={attendanceBookingId}
                      onChange={(event) => {
                        setAttendanceBookingId(event.target.value);
                        setAttendanceStatus('Present');
                        setAttendanceNotes('');
                        setAttendanceError('');
                      }}
                    >
                      {pendingAttendanceCalls.map((booking) => (
                        <option key={booking.id} value={booking.id}>{booking.clientName} · {booking.date}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </form>
          )}
        </section>
      )}

      <section className="attendance-card calls-scheduled-card" aria-labelledby="scheduled-calls-heading">
        <div className="attendance-section-heading">
          <div>
            <p className="attendance-eyebrow">LIVE CALLS</p>
            <h2 id="scheduled-calls-heading">Connect with a client</h2>
            <p>Open a scheduled room here. End the call here too, then record attendance.</p>
          </div>
        </div>
        {scheduledCalls.length ? (
          <ul className="calls-scheduled-list">
            {scheduledCalls.map((booking) => (
              <li key={booking.id}>
                <div>
                  <strong>{booking.clientName}</strong>
                  <span>{new Date(`${booking.date}T00:00:00`).toLocaleDateString()} · {booking.time}</span>
                  {booking.notes && <small>{booking.notes}</small>}
                </div>
                <div className="calls-scheduled-actions">
                  <button type="button" className="attendance-primary-button" onClick={() => handleJoinCall(booking)}>
                    Open session
                  </button>
                  <button type="button" className="attendance-secondary-button" onClick={() => handleCopyCallDetails(booking)}>
                    Copy session details
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="calls-routine-empty">
            <Icon name="calendarCheck" size={25} />
            <strong>No upcoming calls</strong>
            <p>Book a session to keep its schedule, routine, and attendance together on this device.</p>
          </div>
        )}
      </section>

      {selectedCall && (
        <div className="calls-session-layout">
          <section className="attendance-card calls-live-room" aria-label={`Live session with ${selectedCall.clientName}`}>
            <div className="calls-live-room-heading">
              <div>
                <strong>Coaching session with {selectedCall.clientName}</strong>
                <span>Offline session workspace · {selectedCall.date} at {selectedCall.time}</span>
              </div>
              <button type="button" className="attendance-secondary-button" onClick={() => setSelectedCallId('')}>Leave call</button>
              <button type="button" className="attendance-primary-button" onClick={() => handleEndCall(selectedCall)}>
                End call &amp; log attendance
              </button>
            </div>
          </section>

        <aside className="attendance-card calls-routine-card" aria-labelledby="routine-panel-heading">
          <div className="calls-routine-header">
            <p className="attendance-eyebrow">SESSION PLAN</p>
            <h2 id="routine-panel-heading">Daily routine</h2>
            <p>{today.dateLabel}</p>
          </div>

          <div className="calls-selectors">
            <label>
              Client
              <select
                value={selectedClientId}
                disabled={Boolean(selectedCall)}
                onChange={(event) => {
                  setSelectedClientId(event.target.value);
                  setSelectedRoutineId('');
                  setCompletedExercises({});
                  setSessionExerciseValues({});
                }}
              >
                {clients.length ? (
                  clients.map((client) => (
                    <option value={client.id} key={client.id}>{client.name}</option>
                  ))
                ) : (
                  <option value="">No active clients</option>
                )}
              </select>
            </label>

            <label>
              Assigned routine
              <select
                value={selectedRoutineId}
                onChange={(event) => {
                  setSelectedRoutineId(event.target.value);
                  setCompletedExercises({});
                  setSessionExerciseValues({});
                }}
                disabled={!clientRoutines.length}
              >
                {clientRoutines.length ? (
                  clientRoutines.map((routine) => (
                    <option value={routine.id} key={routine.id}>
                      {routine.title} · {getRoutineDays(routine).join(', ') || 'Day not set'}
                    </option>
                  ))
                ) : (
                  <option value="">No routine assigned</option>
                )}
              </select>
            </label>
          </div>

          {selectedRoutine ? (
            <>
              <div className="calls-routine-summary">
                <div>
                  <strong>{selectedRoutine.title}</strong>
                  <span>{getRoutineDays(selectedRoutine).join(', ') || 'Day not set'}{selectedRoutine.weekStart ? ` · Week of ${selectedRoutine.weekStart}` : ''}</span>
                </div>
                <span className="calls-completion-count">
                  {doneCount}/{routineExercises.length}
                </span>
              </div>

              <div className="calls-exercise-sections">
                {ROUTINE_SECTIONS.map((section) => {
                  const exercises = routineExercises
                    .map((exercise, index) => ({ exercise, index }))
                    .filter(({ exercise }) => (exercise.section || 'main') === section.id);
                  if (!exercises.length) return null;

                  return (
                    <section className="calls-exercise-section" key={section.id}>
                      <h3>{section.title}</h3>
                      <ul>
                        {exercises.map(({ exercise, index }) => {
                          const key = getExerciseKey(exercise, index);
                          const isComplete = Boolean(completedExercises[key]);
                          const sessionValues = getSessionExerciseValues(exercise, index);
                          const weight = sessionValues.weight
                            ? `${sessionValues.weight} ${sessionValues.weightUnit}`
                            : 'Bodyweight';
                          const plannedWeight = exercise.weight
                            ? `${exercise.weight} ${exercise.weightUnit || 'kg'}`
                            : 'Bodyweight';
                          const plannedBand = exercise.usesResistanceBand
                            ? `${exercise.resistanceBandColor || 'Color not set'} resistance band`
                            : 'No resistance band';
                          return (
                            <li className={isComplete ? 'complete' : ''} key={key}>
                              <div className="calls-exercise-main">
                                <label className="calls-exercise-check">
                                  <input
                                    type="checkbox"
                                    checked={isComplete}
                                    onChange={() => toggleExercise(exercise, index)}
                                    aria-label={`Mark ${exercise.name} ${isComplete ? 'incomplete' : 'complete'}`}
                                  />
                                  <span className="calls-exercise-details">
                                    <strong>{exercise.name}</strong>
                                    <small>
                                      {sessionValues.sets} sets × {getRepsLabel(sessionValues.reps)} · {weight}
                                    </small>
                                    <small>
                                      Routine: {exercise.sets || '3'} sets × {getRepsLabel(exercise.reps)} · {plannedWeight} · {plannedBand}
                                    </small>
                                  </span>
                                </label>
                                {exercise.videoId ? (
                                  <a
                                    className="calls-exercise-video"
                                    href={`https://www.youtube.com/watch?v=${exercise.videoId}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={`Open ${exercise.name} demonstration video in a new tab`}
                                  >
                                    <Icon name="play" size={15} />
                                    Video
                                  </a>
                                ) : (
                                  <span className="calls-no-video">No video</span>
                                )}
                              </div>
                              <fieldset className="calls-exercise-log">
                                <legend>Session log</legend>
                                <div className="calls-exercise-log-fields">
                                  <label>
                                    Sets performed
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      aria-label={`Sets performed — ${exercise.name}`}
                                      value={sessionValues.sets}
                                      onChange={(event) =>
                                        updateSessionExercise(exercise, index, { sets: event.target.value })
                                      }
                                    />
                                  </label>
                                  <label>
                                    Reps / duration performed
                                    <input
                                      type="text"
                                      aria-label={`Reps performed — ${exercise.name}`}
                                      value={sessionValues.reps}
                                      onChange={(event) =>
                                        updateSessionExercise(exercise, index, { reps: event.target.value })
                                      }
                                    />
                                  </label>
                                  <label>
                                    Weight used
                                    <span className="calls-exercise-weight-input">
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.1"
                                        aria-label={`Weight used — ${exercise.name}`}
                                        value={sessionValues.weight}
                                        onChange={(event) =>
                                          updateSessionExercise(exercise, index, { weight: event.target.value })
                                        }
                                      />
                                      <select
                                        aria-label={`Weight unit used — ${exercise.name}`}
                                        value={sessionValues.weightUnit}
                                        onChange={(event) =>
                                          updateSessionExercise(exercise, index, { weightUnit: event.target.value })
                                        }
                                      >
                                        <option value="kg">kg</option>
                                        <option value="lb">lb</option>
                                      </select>
                                    </span>
                                  </label>
                                  <label className="calls-exercise-band-choice">
                                    <input
                                      type="checkbox"
                                      aria-label={`Used resistance band — ${exercise.name}`}
                                      checked={sessionValues.usesResistanceBand}
                                      onChange={(event) => updateSessionExercise(exercise, index, {
                                        usesResistanceBand: event.target.checked,
                                        resistanceBandColor: event.target.checked
                                          ? sessionValues.resistanceBandColor
                                          : '',
                                      })}
                                    />
                                    Used a resistance band
                                  </label>
                                  {sessionValues.usesResistanceBand && (
                                    <label>
                                      Resistance band used
                                      <select
                                        aria-label={`Resistance band used — ${exercise.name}`}
                                        value={sessionValues.resistanceBandColor}
                                        onChange={(event) => updateSessionExercise(
                                          exercise,
                                          index,
                                          { resistanceBandColor: event.target.value }
                                        )}
                                      >
                                        <option value="">Color not set</option>
                                        {RESISTANCE_BAND_COLORS.map((color) => (
                                          <option key={color} value={color}>{color}</option>
                                        ))}
                                      </select>
                                    </label>
                                  )}
                                </div>
                              </fieldset>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="calls-routine-empty" role="status">
              <Icon name="clipboard" size={26} />
              <strong>{selectedClient ? 'No routine assigned yet' : 'Add an active client to begin'}</strong>
              <p>
                {selectedClient
                  ? `There are no saved routines for ${selectedClient.name}. Assign one from the Routines page.`
                  : 'Add a client and assign a routine to view the session plan here.'}
              </p>
            </div>
          )}
        </aside>
        </div>
      )}
    </main>
  );
};

export default Calls;
