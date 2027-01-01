import React, { useMemo, useState } from 'react';
import Icon from '../Components/Icon';

const CLIENT_STORAGE_KEY = 'calisthenics-client-records';
const ATTENDANCE_STORAGE_KEY = 'calisthenics-attendance-records';
const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];
const RECENT_RECORD_LIMIT = 4;
const MOTIVATION_THRESHOLD = 75;

const readStoredData = (key, label, isValid) => {
  try {
    const storedValue = localStorage.getItem(key);
    const value = storedValue ? JSON.parse(storedValue) : [];
    if (!Array.isArray(value) || !value.every(isValid)) {
      throw new Error(`Stored ${label} have an invalid format.`);
    }
    return { value, error: '' };
  } catch (error) {
    console.error(`Unable to load ${label}.`, error);
    return { value: [], error: `Saved ${label} could not be loaded.` };
  }
};

const getInitialProgressData = () => {
  const clients = readStoredData(
    CLIENT_STORAGE_KEY,
    'clients',
    (client) => client && typeof client.id === 'string' && typeof client.name === 'string'
  );
  const attendance = readStoredData(
    ATTENDANCE_STORAGE_KEY,
    'attendance records',
    (record) =>
      record &&
      typeof record.id === 'string' &&
      typeof record.clientName === 'string' &&
      typeof record.date === 'string' &&
      ATTENDANCE_STATUSES.includes(record.status)
  );

  return {
    clients: clients.value,
    attendance: attendance.value,
    errors: [clients.error, attendance.error].filter(Boolean),
  };
};

const getClientProgress = (client, attendanceByClient) => {
  const recentRecords = (attendanceByClient.get(client.name.toLocaleLowerCase()) || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, RECENT_RECORD_LIMIT);
  const trackableRecords = recentRecords.filter((record) => record.status !== 'Excused');
  const attendedCount = trackableRecords.filter(
    (record) => record.status === 'Present' || record.status === 'Late'
  ).length;
  const attendanceRate = trackableRecords.length
    ? Math.round((attendedCount / trackableRecords.length) * 100)
    : null;
  const completedExercises = recentRecords.flatMap((record) =>
    record.sessionProgress?.exercises || []
  );
  const completedExerciseCount = completedExercises.filter((exercise) => exercise.completed).length;
  const exerciseCompletionRate = completedExercises.length
    ? Math.round((completedExerciseCount / completedExercises.length) * 100)
    : null;
  const latestWorkout = recentRecords.find(
    (record) => record.sessionProgress?.exercises?.length
  );

  return {
    ...client,
    recentRecords,
    latestWorkout,
    trackedSessions: trackableRecords.length,
    attendedCount,
    attendanceRate,
    completedExerciseCount,
    trackedExerciseCount: completedExercises.length,
    exerciseCompletionRate,
    needsMotivation:
      (attendanceRate !== null && attendanceRate < MOTIVATION_THRESHOLD) ||
      (exerciseCompletionRate !== null && exerciseCompletionRate < MOTIVATION_THRESHOLD),
  };
};

const Progress = () => {
  const [initialData] = useState(getInitialProgressData);
  const [searchName, setSearchName] = useState('');
  const [sortOrder, setSortOrder] = useState('name-asc');
  const [statusFilter, setStatusFilter] = useState('all');

  const allClientProgress = useMemo(
    () => {
      const attendanceByClient = new Map();
      initialData.attendance.forEach((record) => {
        const key = record.clientName.toLocaleLowerCase();
        const records = attendanceByClient.get(key) || [];
        records.push(record);
        attendanceByClient.set(key, records);
      });
      return initialData.clients.map((client) =>
        getClientProgress(client, attendanceByClient)
      );
    },
    [initialData]
  );
  const clientProgress = useMemo(() => {
    const normalizedSearch = searchName.trim().toLocaleLowerCase();
    const filtered = allClientProgress.filter((client) => {
      const matchesName = client.name.toLocaleLowerCase().includes(normalizedSearch);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'motivation' && client.needsMotivation) ||
        (statusFilter === 'on-track' &&
          (client.attendanceRate !== null || client.exerciseCompletionRate !== null) &&
          !client.needsMotivation) ||
        (statusFilter === 'no-records' &&
          client.attendanceRate === null &&
          client.exerciseCompletionRate === null);
      return matchesName && matchesStatus;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === 'name-desc') return b.name.localeCompare(a.name);
      if (sortOrder === 'rate-desc') return (b.attendanceRate ?? -1) - (a.attendanceRate ?? -1);
      if (sortOrder === 'rate-asc') return (a.attendanceRate ?? 101) - (b.attendanceRate ?? 101);
      return a.name.localeCompare(b.name);
    });
  }, [allClientProgress, searchName, sortOrder, statusFilter]);

  const motivationClients = useMemo(
    () => allClientProgress.filter((client) => client.needsMotivation)
      .sort((a, b) =>
        Math.min(a.attendanceRate ?? 101, a.exerciseCompletionRate ?? 101) -
        Math.min(b.attendanceRate ?? 101, b.exerciseCompletionRate ?? 101)
      ),
    [allClientProgress]
  );
  const onTrackCount = allClientProgress.filter(
    (client) =>
      (client.attendanceRate !== null || client.exerciseCompletionRate !== null) &&
      !client.needsMotivation
  ).length;

  return (
    <main className="attendance-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">CLIENT MANAGEMENT</p>
          <h1>Client Progress</h1>
          <p>See who is on track and who could use a little encouragement.</p>
        </div>
        <div className="attendance-summary" aria-label="Progress summary">
          <div>
            <strong>{initialData.clients.length}</strong>
            <span>{initialData.clients.length === 1 ? 'Client' : 'Clients'}</span>
          </div>
          <div>
            <strong>{onTrackCount}</strong>
            <span>On track</span>
          </div>
          <div>
            <strong>{motivationClients.length}</strong>
            <span>Need motivation</span>
          </div>
        </div>
      </header>

      {initialData.errors.map((error) => (
        <p key={error} className="attendance-alert" role="alert">{error}</p>
      ))}

      <section className="attendance-card progress-notifications" aria-labelledby="progress-alerts-heading">
        <div className="attendance-section-heading">
          <div>
            <h2 id="progress-alerts-heading">Motivation notifications</h2>
            <p>
              Clients below {MOTIVATION_THRESHOLD}% for attendance or logged exercise completion
              across their last up to {RECENT_RECORD_LIMIT} records; Excused sessions are excluded.
            </p>
          </div>
          <span className="attendance-tab-count">{motivationClients.length}</span>
        </div>

        {motivationClients.length ? (
          <ul className="progress-notification-list">
            {motivationClients.map((client) => (
              <li key={client.id}>
                <span className="progress-notification-icon" aria-hidden="true">!</span>
                <div>
                  <strong>{client.name}</strong>
                  <p>
                    {client.attendanceRate !== null && client.attendanceRate < MOTIVATION_THRESHOLD
                      ? `${client.attendanceRate}% attendance (${client.attendedCount} of ${client.trackedSessions} sessions counted)`
                      : `${client.exerciseCompletionRate}% exercise completion`}
                    {client.exerciseCompletionRate !== null &&
                      ` · ${client.completedExerciseCount} of ${client.trackedExerciseCount} exercises completed`}
                    . Consider checking in to help them stay on track.
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="progress-all-on-track" role="status">
            {initialData.clients.length
              ? 'No motivation alerts right now. Your clients with attendance records are on track.'
              : 'Add clients and log attendance to see progress notifications here.'}
          </div>
        )}
      </section>

      <section className="attendance-card progress-clients-card" aria-labelledby="progress-clients-heading">
        <div className="attendance-section-heading">
          <div>
            <h2 id="progress-clients-heading">Client progress</h2>
            <p>Attendance and exercise completion use each client’s four most recent records; Excused sessions are neutral.</p>
          </div>
        </div>

        <div className="attendance-filters">
          <label>
            Search clients
            <input
              type="search"
              value={searchName}
              onChange={(event) => setSearchName(event.target.value)}
              placeholder="Find a client"
            />
          </label>
          <label>
            Filter by progress
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">All clients</option>
              <option value="motivation">Needs motivation</option>
              <option value="on-track">On track</option>
              <option value="no-records">No attendance yet</option>
            </select>
          </label>
          <label>
            Sort by
            <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
              <option value="rate-desc">Attendance (highest first)</option>
              <option value="rate-asc">Attendance (lowest first)</option>
            </select>
          </label>
        </div>

        {clientProgress.length > 0 && (
          <figure
            className="progress-chart"
            role="region"
            aria-label="Client attendance chart"
            aria-describedby="progress-chart-description"
          >
            <figcaption className="progress-chart-heading">
              <h3>Attendance rate by client</h3>
              <p id="progress-chart-description">
                Based on each client’s last up to {RECENT_RECORD_LIMIT} trackable sessions.
                The marker shows the {MOTIVATION_THRESHOLD}% target.
              </p>
            </figcaption>
            <div className="progress-chart-rows">
              {clientProgress.map((client) => (
                <div className="progress-chart-row" key={client.id}>
                  <span className="progress-chart-name">{client.name}</span>
                  <div className="progress-chart-track-wrap">
                    <div
                      className="progress-chart-track"
                      role="progressbar"
                      aria-label={`${client.name} attendance rate`}
                      aria-valuemin="0"
                      aria-valuemax="100"
                      aria-valuenow={client.attendanceRate ?? 0}
                      aria-valuetext={
                        client.attendanceRate === null
                          ? 'No attendance data'
                          : `${client.attendanceRate}%`
                      }
                    >
                      <span
                        className={`progress-chart-fill ${
                          client.attendanceRate !== null &&
                          client.attendanceRate < MOTIVATION_THRESHOLD
                            ? 'progress-chart-fill-low'
                            : 'progress-chart-fill-good'
                        }`}
                        style={{ width: `${client.attendanceRate ?? 0}%` }}
                      />
                      <span className="progress-chart-target" aria-hidden="true" />
                    </div>
                  </div>
                  <span className="progress-chart-value">
                    {client.attendanceRate === null ? 'No data' : `${client.attendanceRate}%`}
                  </span>
                </div>
              ))}
            </div>
            <div className="progress-chart-legend">
              <span><i className="progress-chart-legend-good" /> On track</span>
              <span><i className="progress-chart-legend-low" /> Needs motivation</span>
              <span><i className="progress-chart-legend-target" /> 75% target</span>
            </div>
          </figure>
        )}

        {clientProgress.length ? (
          <div className="attendance-table-wrap">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th scope="col">Client</th>
                  <th scope="col">Attendance rate</th>
                  <th scope="col">Exercise completion</th>
                  <th scope="col">Sessions attended</th>
                  <th scope="col">Recent sessions</th>
                  <th scope="col">Latest workout</th>
                  <th scope="col">Progress</th>
                </tr>
              </thead>
              <tbody>
                {clientProgress.map((client) => (
                  <tr key={client.id}>
                    <td data-label="Client">{client.name}</td>
                    <td data-label="Attendance rate">
                      {client.attendanceRate === null ? '—' : `${client.attendanceRate}%`}
                    </td>
                    <td data-label="Exercise completion">
                      {client.exerciseCompletionRate === null
                        ? '—'
                        : `${client.exerciseCompletionRate}% (${client.completedExerciseCount}/${client.trackedExerciseCount})`}
                    </td>
                    <td data-label="Sessions attended">
                      {client.trackedSessions
                        ? `${client.attendedCount} / ${client.trackedSessions}`
                        : 'No sessions'}
                    </td>
                    <td data-label="Recent sessions">
                      {client.recentRecords.length
                        ? client.recentRecords.map((record) => record.status).join(', ')
                        : 'No records'}
                    </td>
                    <td data-label="Latest workout">
                      {client.latestWorkout ? (
                        <div className="progress-workout">
                          <strong>
                            {client.latestWorkout.sessionProgress.routineTitle || 'Workout'} · {client.latestWorkout.date}
                          </strong>
                          <ul>
                            {client.latestWorkout.sessionProgress.exercises.map((exercise, index) => {
                              const reps = exercise.reps || '';
                              const repsLabel = /^\d+(\.\d+)?$/.test(reps) ? `${reps} reps` : reps;
                              return (
                                <li key={`${exercise.exerciseId || exercise.name}-${index}`}>
                                  {exercise.name}
                                  {exercise.sets && ` · ${exercise.sets} sets`}
                                  {repsLabel && ` × ${repsLabel}`}
                                  {exercise.weight && ` · ${exercise.weight} ${exercise.weightUnit || 'kg'}`}
                                  {exercise.usesResistanceBand &&
                                    ` · ${exercise.resistanceBandColor || 'Color not set'} resistance band`}
                                  {` · ${exercise.completed ? 'Completed' : 'Not completed'}`}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : 'No workout logged'}
                    </td>
                    <td data-label="Progress">
                      <span className={`progress-badge ${
                        client.needsMotivation
                          ? 'progress-needs-motivation'
                          : client.attendanceRate === null && client.exerciseCompletionRate === null
                            ? 'progress-no-data'
                            : 'progress-on-track'
                      }`}>
                        {client.needsMotivation
                          ? 'Needs motivation'
                          : client.attendanceRate === null && client.exerciseCompletionRate === null
                            ? 'No data'
                            : 'On track'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="attendance-empty-state">
            <span className="attendance-empty-icon"><Icon name="activity" size={30} /></span>
            <h3>{initialData.clients.length ? 'No matching clients' : 'No clients to show yet'}</h3>
            <p>
              {initialData.clients.length
                ? 'Try another search or progress filter.'
                : 'Add clients and record their attendance to see how they are doing.'}
            </p>
          </div>
        )}
      </section>
    </main>
  );
};

export default Progress;
