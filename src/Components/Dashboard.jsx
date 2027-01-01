import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Icon from './Icon';
import {
  clearLocalDataSession,
  isLocalDataSession,
  saveAppData,
} from '../Pages/localData';
import {
  changeLocalPassword,
  logoutLocalAccount,
  resetCurrentLocalPassword,
  updateLocalProfile,
} from '../Pages/localAuth';
import {
  CALL_BOOKINGS_STORAGE_KEY,
  getCallReminders,
  isValidCallBooking,
} from '../Pages/callBookingUtils';

const Clients = lazy(() => import('../Pages/Clients'));
const Payments = lazy(() => import('../Pages/Payments'));
const Vlibrary = lazy(() => import('../Pages/Vlibrary'));
const Attendance = lazy(() => import('../Pages/Attendance'));
const Progress = lazy(() => import('../Pages/Progress'));
const Routines = lazy(() => import('../Pages/Routines'));
const Reports = lazy(() => import('../Pages/Reports'));
const Settings = lazy(() => import('../Pages/Settings'));
const Calls = lazy(() => import('../Pages/Calls'));
const CallBookings = lazy(() => import('../Pages/CallBookings'));

const STORAGE_KEYS = {
  clients: 'calisthenics-client-records',
  attendance: 'calisthenics-attendance-records',
  payments: 'calisthenics-payment-records',
  routines: 'calisthenics-routines',
  exercises: 'calisthenics-exercises',
  videos: 'calisthenics-video-library',
  callBookings: CALL_BOOKINGS_STORAGE_KEY,
};
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ATTENDED_STATUSES = ['Present', 'Late'];
const MOTIVATION_THRESHOLD = 75;
const RECENT_RECORD_LIMIT = 4;
const THEME_STORAGE_KEY = 'calisthenics-app-theme';

const getSavedTheme = () => {
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return savedTheme === 'light' ? 'light' : 'dark';
  } catch (error) {
    console.error('Unable to load saved theme preference.', error);
    return 'dark';
  }
};

const formatDateValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseDateValue = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
};

const formatDate = (value, options = { month: 'short', day: 'numeric', year: 'numeric' }) => {
  const date = parseDateValue(value);
  return date ? new Intl.DateTimeFormat(undefined, options).format(date) : value;
};

const getWeekMonday = (date) => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return formatDateValue(monday);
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
    console.error(`Unable to load ${label} for the dashboard.`, error);
    return { value: [], error: `Saved ${label} could not be loaded.` };
  }
};

const getDashboardData = () => {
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
      typeof item.datePaid === 'string'
  );
  const routines = readStoredArray(
    STORAGE_KEYS.routines,
    'routines',
    (item) =>
      item &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      typeof item.clientName === 'string' &&
      Array.isArray(item.exercises)
  );
  const exercises = readStoredArray(
    STORAGE_KEYS.exercises,
    'exercises',
    (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
  );
  const videos = readStoredArray(
    STORAGE_KEYS.videos,
    'videos',
    (item) => item && typeof item.id === 'string' && typeof item.videoId === 'string'
  );
  const callBookings = readStoredArray(
    STORAGE_KEYS.callBookings,
    'call bookings',
    isValidCallBooking
  );

  return {
    clients: clients.value,
    attendance: attendance.value,
    payments: payments.value,
    routines: routines.value,
    exercises: exercises.value,
    videos: videos.value,
    callBookings: callBookings.value,
    errors: [
      clients.error,
      attendance.error,
      payments.error,
      routines.error,
      exercises.error,
      videos.error,
      callBookings.error,
    ].filter(Boolean),
  };
};

const getRoutineDates = (routine) => {
  const monday = parseDateValue(routine.weekStart);
  if (!monday) return [];
  const days = routine.daysOfWeek || (routine.dayOfWeek ? [routine.dayOfWeek] : []);
  return days.flatMap((day) => {
    const weekdayIndex = WEEKDAYS.indexOf(day);
    if (weekdayIndex < 0) return [];
    const date = new Date(monday);
    date.setDate(date.getDate() + weekdayIndex);
    return [formatDateValue(date)];
  });
};

const getDashboardOverview = (data, today) => {
  const currentMonth = today.slice(0, 7);
  const activeClients = data.clients.filter((client) => (client.status || 'Active') === 'Active');
  const paymentsByClient = new Map();
  data.payments.forEach((payment) => {
    if (payment.datePaid?.slice(0, 7) !== currentMonth) return;
    const key = payment.clientId
      ? `id:${payment.clientId}`
      : `name:${payment.clientName?.toLocaleLowerCase()}`;
    paymentsByClient.set(key, (paymentsByClient.get(key) || 0) + (Number(payment.amount) || 0));
  });
  const paymentBalances = activeClients
    .map((client) => {
      const monthlyFee = Number(client.monthlyFee) || 0;
      if (monthlyFee <= 0) return null;
      const paid = paymentsByClient.get(`id:${client.id}`)
        ?? paymentsByClient.get(`name:${client.name.toLocaleLowerCase()}`)
        ?? 0;
      return { client, balance: Math.max(monthlyFee - paid, 0), paid, monthlyFee };
    })
    .filter(Boolean);

  const attendanceByClient = new Map();
  data.attendance.forEach((record) => {
    const key = record.clientName.toLocaleLowerCase();
    const records = attendanceByClient.get(key) || [];
    records.push(record);
    attendanceByClient.set(key, records);
  });
  const motivationClients = activeClients
    .map((client) => {
      const recentRecords = (attendanceByClient.get(client.name.toLocaleLowerCase()) || [])
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, RECENT_RECORD_LIMIT)
        .filter((record) => record.status !== 'Excused');
      if (!recentRecords.length) return null;
      const attended = recentRecords.filter((record) => ATTENDED_STATUSES.includes(record.status)).length;
      const rate = Math.round((attended / recentRecords.length) * 100);
      return rate < MOTIVATION_THRESHOLD ? { client, rate, attended, count: recentRecords.length } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.rate - b.rate);

  const exercisesById = new Map(data.exercises.map((exercise) => [exercise.id, exercise]));
  const videoIds = new Set(
    data.videos.filter((video) => video.videoId).map((video) => video.id)
  );
  const missingVideoRoutines = data.routines.filter((routine) =>
    routine.exercises.some((routineExercise) => {
      const exercise = exercisesById.get(routineExercise.exerciseId);
      if (!exercise) return !routineExercise.videoId;
      if (!exercise.videoId) return true;
      return !videoIds.has(exercise.videoId);
    })
  );

  const sessionsThisWeek = data.routines
    .filter((routine) => routine.weekStart === getWeekMonday(parseDateValue(today)))
    .reduce((count, routine) => count + getRoutineDates(routine).length, 0);

  return {
    activeClients,
    paymentBalances,
    motivationClients,
    missingVideoRoutines,
    sessionsThisWeek,
  };
};

const getCalendarDates = (month) => {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(firstDay);
  start.setDate(1 - ((firstDay.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [name, setName] = useState('User');
  const [email, setEmail] = useState('');
  const [activeLink, setActiveLink] = useState('dashboard');
  const [theme, setTheme] = useState(getSavedTheme);
  const [dashboardData, setDashboardData] = useState(getDashboardData);
  const [today] = useState(() => formatDateValue(new Date()));
  const [month, setMonth] = useState(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => formatDateValue(new Date()));
  const overview = useMemo(
    () => getDashboardOverview(dashboardData, today),
    [dashboardData, today]
  );

  useEffect(() => {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    if (!isLoggedIn) {
      navigate('/');
      return;
    }

    setName(localStorage.getItem('Name') || 'User');
    setEmail(localStorage.getItem('Email') || '');
  }, [navigate]);

  const handleLogout = async () => {
    logoutLocalAccount();
    clearLocalDataSession();
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('Name');
    localStorage.removeItem('Email');
    navigate('/');
  };

  const handleSaveProfile = ({ name: nextName, email: nextEmail }) => {
    const account = updateLocalProfile({ name: nextName, email: nextEmail });
    localStorage.setItem('Name', account.name);
    localStorage.setItem('Email', account.email);
    setName(account.name);
    setEmail(account.email);
  };

  const handleImportProfile = (nextName) => {
    const account = updateLocalProfile({ name: nextName });
    localStorage.setItem('Name', account.name);
    setName(account.name);
  };

  const handleChangeTheme = (nextTheme) => {
    if (!['dark', 'light'].includes(nextTheme)) {
      throw new Error('Unsupported theme selected.');
    }
    const pendingSave = saveAppData(THEME_STORAGE_KEY, nextTheme);
    setTheme(nextTheme);
    return pendingSave;
  };

  const handleChangePassword = (passwords) => {
    if (!isLocalDataSession()) {
      throw new Error('Sign in before changing your password.');
    }
    return changeLocalPassword(passwords);
  };

  const handleResetLocalPassword = ({ newPassword }) => resetCurrentLocalPassword(newPassword);

  const sidebarLinks = [
    { id: 'Home', label: 'Home', icon: 'chart' },
    { id: 'Calls', label: 'Calls', icon: 'phone' },
    { id: 'CallBookings', label: 'Book calls', icon: 'calendarCheck' },
    { id: 'Client', label: 'Clients', icon: 'users' },
    { id: 'Routines', label: 'Routines', icon: 'clipboard' },
    { id: 'Progress', label: 'Progress', icon: 'activity' },
    { id: 'Videos', label: 'Video Library', icon: 'play' },
    { id: 'Payments', label: 'Payments', icon: 'creditCard' },
    { id: 'Attendance', label: 'Attendance', icon: 'calendar' },
    { id: 'Reports', label: 'Reports', icon: 'barChart' },
    { id: 'Settings', label: 'User Settings', icon: 'settings' },
  ];

  const calendarEvents = useMemo(() => {
    const events = new Map();
    const addEvent = (date, event) => {
      if (!date) return;
      events.set(date, [...(events.get(date) || []), event]);
    };

    dashboardData.routines.forEach((routine) => {
      getRoutineDates(routine).forEach((date) => {
        addEvent(date, {
          id: `routine-${routine.id}-${date}`,
          type: 'routine',
          title: routine.title,
          detail: routine.clientName,
        });
      });
    });
    dashboardData.attendance.forEach((record) => {
      addEvent(record.date, {
        id: `attendance-${record.id}`,
        type: 'attendance',
        title: `${record.status} · ${record.clientName}`,
        detail: record.notes || 'Attendance logged',
      });
    });
    dashboardData.callBookings
      .filter((booking) => booking.status !== 'cancelled')
      .forEach((booking) => {
        addEvent(booking.date, {
          id: `call-${booking.id}`,
          type: 'call',
          title: `Client call · ${booking.clientName}`,
          detail: `${booking.time} · ${
            booking.status === 'completed'
              ? 'Completed'
              : booking.status === 'awaiting-attendance'
                ? 'Attendance needed'
                : 'Booked'
          }`,
        });
      });
    return events;
  }, [dashboardData]);

  const selectedEvents = calendarEvents.get(selectedDate) || [];
  const calendarDates = getCalendarDates(month);
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month);
  const notifications = [
    ...getCallReminders(dashboardData.callBookings, today),
    ...dashboardData.callBookings
      .filter((booking) => booking.status === 'awaiting-attendance')
      .map((booking) => ({
        id: `call-attendance-${booking.id}`,
        kind: 'warning',
        title: `Log call attendance · ${booking.clientName}`,
        message: 'This call has ended and still needs an attendance record.',
        action: 'Log attendance',
        destination: 'Calls',
      })),
    ...overview.paymentBalances
      .filter((item) => item.balance > 0)
      .map((item) => ({
        id: `payment-${item.client.id}`,
        kind: 'warning',
        title: item.paid ? `Part payment · ${item.client.name}` : `Payment due · ${item.client.name}`,
        message: `Balance ${item.balance.toLocaleString()} of ${item.monthlyFee.toLocaleString()} for this month.`,
        action: 'Review payments',
        destination: 'Payments',
      })),
    ...overview.motivationClients.map((item) => ({
      id: `motivation-${item.client.id}`,
      kind: 'motivation',
      title: `${item.client.name} may need a check-in`,
      message: `${item.rate}% attendance across their last ${item.count} recorded sessions.`,
      action: 'View progress',
      destination: 'Progress',
    })),
    ...(overview.missingVideoRoutines.length
      ? [{
        id: 'missing-videos',
        kind: 'info',
        title: 'Some routine exercises need videos',
        message: `${overview.missingVideoRoutines.length} routine${overview.missingVideoRoutines.length === 1 ? '' : 's'} include exercises without a linked video.`,
        action: 'Open video library',
        destination: 'Videos',
      }]
      : []),
  ];

  const openSection = (section) => {
    if (section === 'dashboard' || section === 'Home') {
      setDashboardData(getDashboardData());
      setActiveLink('dashboard');
      return;
    }
    setActiveLink(section);
  };
  const showPreviousMonth = () => {
    const previous = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    setMonth(previous);
    setSelectedDate(formatDateValue(previous));
  };
  const showNextMonth = () => {
    const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    setMonth(next);
    setSelectedDate(formatDateValue(next));
  };
  const showToday = () => {
    const currentDate = parseDateValue(today);
    setMonth(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
    setSelectedDate(today);
  };

  const renderDashboard = () => (
    <main className="attendance-page dashboard-home">
      <header className="attendance-heading dashboard-page-heading">
        <div>
          <p className="attendance-eyebrow">TRAINING STUDIO · OVERVIEW</p>
          <h1>Welcome back, {name}</h1>
          <p>{formatDate(today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · Here’s what’s happening with your clients.</p>
        </div>
        <button
          type="button"
          className="attendance-primary-button"
          onClick={() => openSection('Attendance')}
        >
          + Log attendance
        </button>
      </header>

      {dashboardData.errors.map((error) => (
        <p key={error} className="attendance-alert" role="alert">{error}</p>
      ))}

      <section className="dashboard-stat-grid" aria-label="Studio overview">
        <button type="button" className="dashboard-stat-card" onClick={() => openSection('Client')}>
          <span className="dashboard-stat-icon"><Icon name="users" /></span>
          <span className="dashboard-stat-label">Active clients</span>
          <strong>{overview.activeClients.length}</strong>
          <span className="dashboard-stat-caption">Manage your roster <Icon name="externalLink" size={13} /></span>
        </button>
        <button type="button" className="dashboard-stat-card" onClick={() => openSection('Routines')}>
          <span className="dashboard-stat-icon"><Icon name="calendar" /></span>
          <span className="dashboard-stat-label">Sessions this week</span>
          <strong>{overview.sessionsThisWeek}</strong>
          <span className="dashboard-stat-caption">View assigned routines <Icon name="externalLink" size={13} /></span>
        </button>
        <button type="button" className="dashboard-stat-card" onClick={() => openSection('Payments')}>
          <span className="dashboard-stat-icon"><Icon name="creditCard" /></span>
          <span className="dashboard-stat-label">Payment reminders</span>
          <strong>{overview.paymentBalances.filter((item) => item.balance > 0).length}</strong>
          <span className="dashboard-stat-caption">This month’s outstanding balances</span>
        </button>
        <button type="button" className="dashboard-stat-card" onClick={() => openSection('Progress')}>
          <span className="dashboard-stat-icon"><Icon name="heart" /></span>
          <span className="dashboard-stat-label">Need motivation</span>
          <strong>{overview.motivationClients.length}</strong>
          <span className="dashboard-stat-caption">Based on recent attendance</span>
        </button>
      </section>

      <div className="dashboard-main-grid">
        <section className="attendance-card dashboard-calendar-card" aria-labelledby="dashboard-calendar-heading">
          <div className="attendance-section-heading dashboard-calendar-heading">
            <div>
              <p className="attendance-eyebrow">YOUR SCHEDULE</p>
              <h2 id="dashboard-calendar-heading">Calendar</h2>
              <p>Routines, calls, and attendance at a glance.</p>
            </div>
            <div className="dashboard-calendar-controls">
              <button type="button" onClick={showToday}>Today</button>
              <button type="button" aria-label="Previous month" onClick={showPreviousMonth}>‹</button>
              <strong aria-live="polite">{monthLabel}</strong>
              <button type="button" aria-label="Next month" onClick={showNextMonth}>›</button>
            </div>
          </div>

          <div className="dashboard-calendar" aria-label={`${monthLabel} calendar`}>
            {WEEKDAYS.map((day) => (
              <div className="dashboard-calendar-weekday" key={day}>
                {day.slice(0, 3)}
              </div>
            ))}
            {calendarDates.map((date) => {
              const dateValue = formatDateValue(date);
              const events = calendarEvents.get(dateValue) || [];
              const isCurrentMonth = date.getMonth() === month.getMonth();
              const isSelected = selectedDate === dateValue;
              const isToday = today === dateValue;
              return (
                <button
                  type="button"
                  key={dateValue}
                  className={[
                    'dashboard-calendar-day',
                    !isCurrentMonth && 'outside-month',
                    isSelected && 'selected',
                    isToday && 'today',
                  ].filter(Boolean).join(' ')}
                  aria-label={`${formatDate(dateValue, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${events.length ? `, ${events.length} scheduled item${events.length === 1 ? '' : 's'}` : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDate(dateValue)}
                >
                  <span>{date.getDate()}</span>
                  {events.length > 0 && (
                    <span className="dashboard-calendar-dots" aria-hidden="true">
                      {events.slice(0, 3).map((event) => (
                        <i key={event.id} className={`event-${event.type}`} />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="dashboard-calendar-legend" aria-label="Calendar legend">
            <span><i className="event-routine" /> Training routine</span>
            <span><i className="event-attendance" /> Attendance logged</span>
            <span><i className="event-call" /> Client call</span>
          </div>

          <div className="dashboard-selected-day">
            <div className="dashboard-selected-day-heading">
              <h3>{selectedDate === today ? 'Today' : formatDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
              <span>{selectedEvents.length} {selectedEvents.length === 1 ? 'item' : 'items'}</span>
            </div>
            {selectedEvents.length ? (
              <ul>
                {selectedEvents.map((event) => (
                  <li key={event.id}>
                    <span className={`dashboard-event-marker event-${event.type}`} />
                    <div>
                      <strong>{event.title}</strong>
                      <small>{event.detail}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dashboard-empty-day">Nothing scheduled for this day. Enjoy the breathing room.</p>
            )}
          </div>
        </section>

        <section className="attendance-card dashboard-notifications-card" aria-labelledby="dashboard-notifications-heading">
          <div className="attendance-section-heading dashboard-notifications-heading">
            <div>
              <p className="attendance-eyebrow">STAY ON TOP OF THINGS</p>
              <h2 id="dashboard-notifications-heading">Notifications</h2>
              <p>Items that may need your attention.</p>
            </div>
            <span className={`dashboard-notification-count${notifications.length ? ' has-alerts' : ''}`}>
              {notifications.length}
            </span>
          </div>
          {notifications.length ? (
            <ul className="dashboard-notification-list">
              {notifications.map((notification) => (
                <li className={`dashboard-notification ${notification.kind}`} key={notification.id}>
                  <span className="dashboard-notification-indicator" aria-hidden="true" />
                  <div className="dashboard-notification-copy">
                    <strong>{notification.title}</strong>
                    <p>{notification.message}</p>
                    <button type="button" onClick={() => openSection(notification.destination)}>
                      {notification.action} <Icon name="arrowRight" size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="dashboard-all-clear" role="status">
              <span><Icon name="check" size={22} /></span>
              <strong>You’re all caught up</strong>
              <p>No call, payment, or attendance alerts need your attention right now.</p>
            </div>
          )}
        </section>
      </div>

      <section className="dashboard-quick-access" aria-label="Quick access">
        <div>
          <p className="attendance-eyebrow">QUICK ACCESS</p>
          <h2>Pick up where you left off</h2>
        </div>
        <div className="dashboard-shortcuts">
          {sidebarLinks.filter((link) => link.id !== 'Home').map((link) => (
            <button
              type="button"
              className="dashboard-shortcut"
              key={link.id}
              onClick={() => openSection(link.id)}
            >
              <span><Icon name={link.icon} size={19} /></span>
              {link.label}
              <span className="dashboard-shortcut-arrow"><Icon name="externalLink" size={14} /></span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );

  const renderContent = () => {
    switch (activeLink) {
      case 'dashboard':
      case 'Home':
        return renderDashboard();
      case 'Client':
        return <Clients />;
      case 'Calls':
        return <Calls />;
      case 'CallBookings':
        return <CallBookings />;
      case 'Routines':
        return <Routines />;
      case 'Progress':
        return <Progress />;
      case 'Videos':
        return <Vlibrary />;
      case 'Payments':
        return <Payments />;
      case 'Attendance':
        return <Attendance />;
      case 'Reports':
        return <Reports />;
      case 'Settings':
        return (
          <Settings
            name={name}
            email={email}
            theme={theme}
            onSaveProfile={handleSaveProfile}
            onChangeTheme={handleChangeTheme}
            onChangePassword={handleChangePassword}
            onResetPassword={handleResetLocalPassword}
            onImportProfile={handleImportProfile}
          />
        );
      default:
        return null;
    }
  };

  return (
    
    <div id="dashboard" className={`theme-${theme}`}>
      <aside className="dashboard-sidebar">
        <div className="dashboard-brand">
          <span className="dashboard-brand-mark" aria-hidden="true">C</span>
          <div>
            <strong>Aspect Calisthenics</strong>
            <span>Training studio</span>
          </div>
        </div>

        <nav className="dashboard-navigation" aria-label="Main navigation">
          <p className="dashboard-nav-label">WORKSPACE</p>
          {sidebarLinks.map((link) => {
            const isActive = activeLink === link.id || (link.id === 'Home' && activeLink === 'dashboard');
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => openSection(link.id)}
                className={`dashboard-nav-link${isActive ? ' active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <span><Icon name={link.icon} size={19} /></span>
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="dashboard-sidebar-footer">
          <div className="dashboard-user">
            <span className="dashboard-user-avatar" aria-hidden="true">
              {(name.trim()[0] || 'U').toLocaleUpperCase()}
            </span>
            <span className="dashboard-user-details">
              <strong>{name}</strong>
              <small>{email || 'Trainer account'}</small>
            </span>
          </div>
          <button type="button" className="dashboard-logout-button" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <div id="Info-block">
        <Suspense
          fallback={(
            <p className="attendance-alert" role="status" aria-live="polite">
              Loading section…
            </p>
          )}
        >
          {renderContent()}
        </Suspense>
      </div>
    </div>
  );
};

export default Dashboard;
