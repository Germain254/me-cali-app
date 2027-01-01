import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import ClientPdfDialog from '../Components/ClientPdfDialog';
import { saveAppData } from './localData';

const ROUTINE_STORAGE_KEY = 'calisthenics-routines';
const CLIENT_STORAGE_KEY = 'calisthenics-client-records';
const EXERCISE_STORAGE_KEY = 'calisthenics-exercises';
const VIDEO_STORAGE_KEY = 'calisthenics-video-library';
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const RESISTANCE_BAND_COLORS = ['Yellow', 'Red', 'Green', 'Blue', 'Black', 'Purple', 'Orange'];
const EXERCISE_SECTIONS = [
  { id: 'warmup', title: 'Warm-up' },
  { id: 'main', title: 'Main routine' },
  { id: 'stretches', title: 'Stretches' },
];

const getWeekMonday = (date = new Date()) => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const month = String(monday.getMonth() + 1).padStart(2, '0');
  const day = String(monday.getDate()).padStart(2, '0');
  return `${monday.getFullYear()}-${month}-${day}`;
};

const normalizeWeekMonday = (dateValue) => {
  if (!dateValue) return '';
  const [year, month, day] = dateValue.split('-').map(Number);
  return getWeekMonday(new Date(year, month - 1, day));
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
    console.error(`Unable to load ${label}.`, error);
    return { value: [], error: `Saved ${label} could not be loaded.` };
  }
};

const getInitialRoutines = () => {
  const routines = readStoredArray(
    ROUTINE_STORAGE_KEY,
    'routines',
    (routine) =>
      routine &&
      typeof routine.id === 'string' &&
      typeof routine.title === 'string' &&
      typeof routine.clientName === 'string' &&
      Array.isArray(routine.exercises)
  );
  const clients = readStoredArray(
    CLIENT_STORAGE_KEY,
    'clients',
    (client) => client && typeof client.id === 'string' && typeof client.name === 'string'
  );
  const exercises = readStoredArray(
    EXERCISE_STORAGE_KEY,
    'exercises',
    (exercise) =>
      exercise &&
      typeof exercise.id === 'string' &&
      typeof exercise.name === 'string' &&
      (typeof exercise.videoId === 'string' || exercise.videoId === '')
  );
  const videos = readStoredArray(
    VIDEO_STORAGE_KEY,
    'videos',
    (video) =>
      video &&
      typeof video.id === 'string' &&
      typeof video.title === 'string' &&
      typeof video.videoId === 'string'
  );

  return {
    routines: routines.value,
    clients: clients.value,
    exercises: exercises.value,
    videos: videos.value,
    errors: [routines.error, clients.error, exercises.error, videos.error].filter(Boolean),
  };
};

const Routines = () => {
  const [initialData] = useState(getInitialRoutines);
  const [routines, setRoutines] = useState(initialData.routines);
  const [storageError, setStorageError] = useState(
    initialData.errors.includes('Saved routines could not be loaded.')
      ? 'Saved routines could not be loaded. New routines will not overwrite them.'
      : ''
  );
  const [activeSection, setActiveSection] = useState('list');
  const [editingId, setEditingId] = useState(null);
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [weekStart, setWeekStart] = useState(getWeekMonday);
  const [daysOfWeek, setDaysOfWeek] = useState([]);
  const [exercises, setExercises] = useState(initialData.exercises);
  const [newExerciseNames, setNewExerciseNames] = useState({
    warmup: '',
    main: '',
    stretches: '',
  });
  const [exerciseFormErrors, setExerciseFormErrors] = useState({});
  const [exerciseStorageError, setExerciseStorageError] = useState('');
  const [selectedExercises, setSelectedExercises] = useState({
    warmup: [],
    main: [],
    stretches: [],
  });
  const [draggedExercise, setDraggedExercise] = useState(null);
  const [exerciseSearches, setExerciseSearches] = useState({
    warmup: '',
    main: '',
    stretches: '',
  });
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('client-asc');
  const [formError, setFormError] = useState('');
  const [pdfRequest, setPdfRequest] = useState(null);

  useEffect(() => {
    if (initialData.errors.includes('Saved routines could not be loaded.')) return;

    try {
      Promise.resolve(saveAppData(ROUTINE_STORAGE_KEY, routines)).catch((error) => {
        console.error('Unable to save routines to the database.', error);
        setStorageError('Routines could not be saved to the database. Please try again.');
      });
      setStorageError('');
    } catch (error) {
      console.error('Unable to save routines.', error);
      setStorageError('Routines could not be saved in this browser.');
    }
  }, [initialData.errors, routines]);

  useEffect(() => {
    if (initialData.errors.includes('Saved exercises could not be loaded.')) return;

    try {
      Promise.resolve(saveAppData(EXERCISE_STORAGE_KEY, exercises)).catch((error) => {
        console.error('Unable to save exercises from routines.', error);
        setExerciseStorageError('Exercises could not be saved to the database. Please try again.');
      });
      setExerciseStorageError('');
    } catch (error) {
      console.error('Unable to save exercises from routines.', error);
      setExerciseStorageError('Exercises could not be saved in this browser.');
    }
  }, [exercises, initialData.errors]);

  const activeClients = useMemo(
    () => initialData.clients.filter((client) => (client.status || 'Active') === 'Active')
      .sort((a, b) => a.name.localeCompare(b.name)),
    [initialData.clients]
  );

  const exerciseChoices = useMemo(
    () => exercises
      .map((exercise) => ({
        ...exercise,
        video: initialData.videos.find((video) => video.id === exercise.videoId) || null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [exercises, initialData.videos]
  );

  const selectedExerciseDetails = EXERCISE_SECTIONS.flatMap(({ id: section }) =>
    selectedExercises[section].map((selected) => {
      const exercise = exerciseChoices.find((item) => item.id === selected.exerciseId);
      return exercise ? { ...selected, ...exercise, section } : null;
    }).filter(Boolean)
  );
  const unlinkedExercises = selectedExerciseDetails.filter((exercise) => !exercise.video);
  const assignedWeekRoutines = routines.filter(
    (routine) =>
      routine.clientId === clientId &&
      routine.weekStart === weekStart &&
      routine.id !== editingId
  );
  const getRoutineDays = (routine) => routine.daysOfWeek || (routine.dayOfWeek ? [routine.dayOfWeek] : []);
  const occupiedDays = new Set(assignedWeekRoutines.flatMap(getRoutineDays));

  const filteredRoutines = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const filtered = routines.filter((routine) =>
      `${routine.title} ${routine.clientName}`.toLocaleLowerCase().includes(normalizedSearch)
    );

    return filtered.sort((a, b) => {
      if (sortOrder === 'client-desc') return b.clientName.localeCompare(a.clientName);
      if (sortOrder === 'title-asc') return a.title.localeCompare(b.title);
      if (sortOrder === 'title-desc') return b.title.localeCompare(a.title);
      return a.clientName.localeCompare(b.clientName) ||
        (a.weekStart || '').localeCompare(b.weekStart || '') ||
        WEEKDAYS.indexOf(getRoutineDays(a)[0]) - WEEKDAYS.indexOf(getRoutineDays(b)[0]);
    });
  }, [routines, search, sortOrder]);

  const resetForm = () => {
    setEditingId(null);
    setClientId('');
    setTitle('');
    setWeekStart(getWeekMonday());
    setDaysOfWeek([]);
    setNewExerciseNames({ warmup: '', main: '', stretches: '' });
    setExerciseFormErrors({});
    setSelectedExercises({ warmup: [], main: [], stretches: [] });
    setExerciseSearches({ warmup: '', main: '', stretches: '' });
    setFormError('');
  };

  const toggleExercise = (section, exercise) => {
    setSelectedExercises((current) => {
      const found = current[section].find((item) => item.exerciseId === exercise.id);
      return {
        ...current,
        [section]: found
          ? current[section].filter((item) => item.exerciseId !== exercise.id)
            : [...current[section], {
              exerciseId: exercise.id,
              sets: '3',
              reps: '10',
              weight: '',
              weightUnit: 'kg',
              usesResistanceBand: false,
              resistanceBandColor: '',
            }],
      };
    });
  };

  const updateExercisePlan = (section, exerciseId, field, value) => {
    setSelectedExercises((current) =>
      ({
        ...current,
        [section]: current[section].map((item) =>
          item.exerciseId === exerciseId ? { ...item, [field]: value } : item
        ),
      })
    );
  };

  const moveExercise = (section, exerciseId, offset) => {
    setSelectedExercises((current) => {
      const sectionExercises = current[section];
      const fromIndex = sectionExercises.findIndex((item) => item.exerciseId === exerciseId);
      const toIndex = fromIndex + offset;
      if (fromIndex < 0 || toIndex < 0 || toIndex >= sectionExercises.length) return current;
      const reordered = [...sectionExercises];
      [reordered[fromIndex], reordered[toIndex]] = [reordered[toIndex], reordered[fromIndex]];
      return { ...current, [section]: reordered };
    });
  };

  const handleExerciseDrop = (sectionId, targetExerciseId) => {
    if (!draggedExercise || draggedExercise.sectionId !== sectionId) return;
    setSelectedExercises((current) => {
      const sectionExercises = current[sectionId];
      const fromIndex = sectionExercises.findIndex(
        (item) => item.exerciseId === draggedExercise.exerciseId
      );
      const remaining = sectionExercises.filter(
        (item) => item.exerciseId !== draggedExercise.exerciseId
      );
      const targetIndex = remaining.findIndex((item) => item.exerciseId === targetExerciseId);
      if (fromIndex < 0 || targetIndex < 0) return current;
      remaining.splice(targetIndex, 0, sectionExercises[fromIndex]);
      return { ...current, [sectionId]: remaining };
    });
    setDraggedExercise(null);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const selectedClient = initialData.clients.find((client) => client.id === clientId);
    const trimmedTitle = title.trim();
    if (!selectedClient || !trimmedTitle || !weekStart || !daysOfWeek.length || daysOfWeek.length > 3 || !selectedExercises.main.length) {
      setFormError('Choose a client, week, and up to 3 training days; enter a routine name and select at least one main exercise.');
      return;
    }
    const conflictingDays = daysOfWeek.filter((day) => occupiedDays.has(day));
    if (conflictingDays.length) {
      setFormError(`${selectedClient.name} already has a routine assigned for ${conflictingDays.join(', ')} that week.`);
      return;
    }
    if (occupiedDays.size + daysOfWeek.length > WEEKDAYS.length) {
      setFormError(`${selectedClient.name} already has routines assigned for all available days that week.`);
      return;
    }

    const routine = {
      id: editingId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      clientId: selectedClient.id,
      clientName: selectedClient.name,
      title: trimmedTitle,
      weekStart,
      dayOfWeek: daysOfWeek[0],
      daysOfWeek,
      exercises: selectedExerciseDetails.map((exercise) => ({
        exerciseId: exercise.id,
        name: exercise.name,
        section: exercise.section,
        videoId: exercise.video?.videoId || '',
        videoTitle: exercise.video?.title || '',
        sets: exercise.sets,
        reps: exercise.reps,
        weight: exercise.weight,
        weightUnit: exercise.weightUnit || 'kg',
        usesResistanceBand: Boolean(exercise.usesResistanceBand),
        resistanceBandColor: exercise.usesResistanceBand
          ? exercise.resistanceBandColor || ''
          : '',
      })),
    };

    setRoutines((currentRoutines) =>
      editingId
        ? currentRoutines.map((item) => (item.id === editingId ? routine : item))
        : [...currentRoutines, routine]
    );
    resetForm();
    setActiveSection('list');
  };

  const handleEdit = (routine) => {
    const matchingClient = initialData.clients.find(
      (client) => client.id === routine.clientId
    );
    setEditingId(routine.id);
    setClientId(matchingClient?.id || '');
    setTitle(routine.title);
    setWeekStart(normalizeWeekMonday(routine.weekStart) || getWeekMonday());
    setDaysOfWeek(getRoutineDays(routine));
    setExerciseSearches({ warmup: '', main: '', stretches: '' });
    setSelectedExercises(
      routine.exercises.reduce((sections, exercise) => {
        const section = EXERCISE_SECTIONS.some((item) => item.id === exercise.section)
          ? exercise.section
          : 'main';
        sections[section].push({
          exerciseId: exercise.exerciseId,
          sets: exercise.sets || '3',
          reps: exercise.reps || '10',
          weight: exercise.weight || '',
          weightUnit: exercise.weightUnit || 'kg',
          usesResistanceBand: Boolean(exercise.usesResistanceBand),
          resistanceBandColor: exercise.resistanceBandColor || '',
        });
        return sections;
      }, { warmup: [], main: [], stretches: [] })
    );
    setFormError('');
    setActiveSection('add');
  };

  const handleDelete = (routineId) => {
    setRoutines((currentRoutines) => currentRoutines.filter((routine) => routine.id !== routineId));
    if (editingId === routineId) resetForm();
  };

  const handleWeeklyScheduleDownload = (routine) => {
    if (!routine.weekStart) {
      setFormError('Add a week start date before downloading this schedule.');
      return;
    }
    const weeklyRoutines = routines.filter(
      (item) => item.clientId === routine.clientId && item.weekStart === routine.weekStart
    );
    setPdfRequest({
      clientName: routine.clientName,
      weekStart: routine.weekStart,
      routines: weeklyRoutines,
    });
  };

  const handleAddExercise = (sectionId) => {
    const trimmedName = newExerciseNames[sectionId].trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      setExerciseFormErrors((current) => ({ ...current, [sectionId]: 'Enter an exercise name.' }));
      return;
    }
    if (initialData.errors.includes('Saved exercises could not be loaded.')) {
      setExerciseFormErrors((current) => ({
        ...current,
        [sectionId]: 'Saved exercises could not be loaded, so a new exercise cannot be added safely.',
      }));
      return;
    }
    if (exercises.some((exercise) =>
      exercise.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase() === trimmedName.toLocaleLowerCase()
    )) {
      setExerciseFormErrors((current) => ({
        ...current,
        [sectionId]: `"${trimmedName}" is already in the exercise library.`,
      }));
      return;
    }

    const exercise = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: trimmedName,
      videoId: '',
    };
    setExercises((current) => [...current, exercise]);
    toggleExercise(sectionId, exercise);
    setNewExerciseNames((current) => ({ ...current, [sectionId]: '' }));
    setExerciseFormErrors((current) => ({ ...current, [sectionId]: '' }));
  };

  const renderExerciseSection = (section) => {
    const selectedExercisesInSection = selectedExercises[section.id]
      .map((selected) => ({
        selected,
        exercise: exerciseChoices.find((item) => item.id === selected.exerciseId),
      }))
      .filter(({ exercise }) => exercise);
    const normalizedSearch = exerciseSearches[section.id].trim().toLocaleLowerCase();
    const matchingExercises = exerciseChoices.filter((exercise) =>
      !selectedExercises[section.id].some((selected) => selected.exerciseId === exercise.id) &&
      exercise.name.toLocaleLowerCase().includes(normalizedSearch)
    );

    return (
      <fieldset className="routine-exercise-fieldset" key={section.id}>
        <legend>{section.title}</legend>
        {exerciseChoices.length ? (
          <>
            <label className="routine-exercise-search">
              Search {section.title.toLocaleLowerCase()} exercises
              <input
                type="search"
                aria-label={`Search ${section.title} exercises`}
                value={exerciseSearches[section.id]}
                onChange={(event) => setExerciseSearches((current) => ({
                  ...current,
                  [section.id]: event.target.value,
                }))}
                placeholder="Type an exercise name"
              />
            </label>
            <div className="routine-exercise-list">
              {matchingExercises.map((exercise) => (
                <div className="routine-exercise-option routine-exercise-result" key={exercise.id}>
                  <span>
                    <strong>{exercise.name}</strong>
                    <small>{exercise.video ? `Video: ${exercise.video.title}` : 'No video linked'}</small>
                  </span>
                  <button
                    type="button"
                    className="attendance-secondary-button routine-exercise-add"
                    onClick={() => toggleExercise(section.id, exercise)}
                    aria-label={`Add ${exercise.name} to ${section.title}`}
                  >
                    Add
                  </button>
                </div>
              ))}
              {!matchingExercises.length && (
                <p className="routine-exercise-empty" role="status">
                  {normalizedSearch
                    ? 'No matching exercises found.'
                    : 'All exercises in the library have been added to this section.'}
                </p>
              )}
            </div>
            <div className="routine-selected-exercises">
              <h3>Selected exercises ({selectedExercisesInSection.length})</h3>
              {selectedExercisesInSection.length > 1 && (
                <p className="routine-reorder-hint">Drag exercises to reorder them, or use Move up and Move down.</p>
              )}
              {selectedExercisesInSection.length ? (
                <div className="routine-exercise-list">
                  {selectedExercisesInSection.map(({ selected, exercise }) => {
                    const labelSuffix = `${exercise.name} — ${section.title}`;

                    return (
                      <div
                        className={`routine-exercise-option routine-selected-exercise ${
                          draggedExercise?.exerciseId === exercise.id &&
                          draggedExercise.sectionId === section.id
                            ? 'routine-exercise-dragging'
                            : ''
                        }`}
                        key={exercise.id}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          handleExerciseDrop(section.id, exercise.id);
                        }}
                      >
                        <div className="routine-selected-exercise-heading">
                          <span>
                            <strong>{exercise.name}</strong>
                            <small>{exercise.video ? `Video: ${exercise.video.title}` : 'No video linked'}</small>
                          </span>
                          <div className="routine-selected-exercise-actions">
                            <button
                              type="button"
                              className="routine-reorder-button"
                              draggable
                              aria-label={`Move ${exercise.name} up or drag to reorder`}
                              title="Drag to reorder, or click to move up"
                              onClick={() => moveExercise(section.id, exercise.id, -1)}
                              onDragStart={(event) => {
                                event.dataTransfer?.setData('text/plain', exercise.id);
                                if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                                setDraggedExercise({
                                  sectionId: section.id,
                                  exerciseId: exercise.id,
                                });
                              }}
                              onDragEnd={() => setDraggedExercise(null)}
                            >
                              Move up
                            </button>
                            <button
                              type="button"
                              className="routine-reorder-button"
                              aria-label={`Move ${exercise.name} down`}
                              onClick={() => moveExercise(section.id, exercise.id, 1)}
                            >
                              Move down
                            </button>
                            <button
                              type="button"
                              className="attendance-actions-link"
                              onClick={() => toggleExercise(section.id, exercise)}
                              aria-label={`Remove ${exercise.name} from ${section.title}`}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        <div className="routine-exercise-plan">
                          <label>
                            Sets
                            <input
                              type="number"
                              min="1"
                              step="1"
                              aria-label={`Sets — ${labelSuffix}`}
                              value={selected.sets}
                              onChange={(event) =>
                                updateExercisePlan(section.id, exercise.id, 'sets', event.target.value)
                              }
                              required
                            />
                          </label>
                          <label>
                            Reps / duration
                            <input
                              type="text"
                              aria-label={`Reps / duration — ${labelSuffix}`}
                              value={selected.reps}
                              onChange={(event) =>
                                updateExercisePlan(section.id, exercise.id, 'reps', event.target.value)
                              }
                              placeholder="e.g. 10 or 30 sec"
                              required
                            />
                          </label>
                          <label>
                            Weight <span>(optional)</span>
                            <div className="routine-weight-input">
                              <input
                                type="number"
                                min="0"
                                step="0.1"
                                aria-label={`Weight — ${labelSuffix}`}
                                value={selected.weight}
                                onChange={(event) =>
                                  updateExercisePlan(section.id, exercise.id, 'weight', event.target.value)
                                }
                                placeholder="Bodyweight"
                              />
                              <select
                                aria-label={`Weight unit — ${labelSuffix}`}
                                value={selected.weightUnit}
                                onChange={(event) =>
                                  updateExercisePlan(section.id, exercise.id, 'weightUnit', event.target.value)
                                }
                              >
                                <option value="kg">kg</option>
                                <option value="lb">lb</option>
                              </select>
                            </div>
                          </label>
                          <div className="routine-band-plan">
                            <label className="routine-band-choice">
                              <input
                                type="checkbox"
                                aria-label={`Use resistance band — ${labelSuffix}`}
                                checked={Boolean(selected.usesResistanceBand)}
                                onChange={(event) => {
                                  const usesBand = event.target.checked;
                                  updateExercisePlan(section.id, exercise.id, 'usesResistanceBand', usesBand);
                                  if (!usesBand) {
                                    updateExercisePlan(section.id, exercise.id, 'resistanceBandColor', '');
                                  }
                                }}
                              />
                              Client will use a resistance band
                            </label>
                            {selected.usesResistanceBand && (
                              <label>
                                Resistance band color
                                <select
                                  aria-label={`Resistance band color — ${labelSuffix}`}
                                  value={selected.resistanceBandColor || ''}
                                  onChange={(event) => updateExercisePlan(
                                    section.id,
                                    exercise.id,
                                    'resistanceBandColor',
                                    event.target.value
                                  )}
                                  required
                                >
                                  <option value="" disabled>Select a color</option>
                                  {RESISTANCE_BAND_COLORS.map((color) => (
                                    <option key={color} value={color}>{color}</option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="routine-exercise-empty">Search above to add exercises to this section.</p>
              )}
            </div>
          </>
        ) : (
          <div className="routine-no-exercises">
            <p>No exercises are in the library yet. Add one below to continue.</p>
            <p>Exercises can be saved there before a video is available.</p>
          </div>
        )}
        <div className="routine-inline-exercise">
          <label>
            Add an exercise to the library
            <input
              type="text"
              aria-label={`New exercise name for ${section.title}`}
              value={newExerciseNames[section.id]}
              onChange={(event) => {
                setNewExerciseNames((current) => ({ ...current, [section.id]: event.target.value }));
                setExerciseFormErrors((current) => ({ ...current, [section.id]: '' }));
              }}
              placeholder="Exercise name"
            />
          </label>
          <button
            type="button"
            className="attendance-secondary-button"
            onClick={() => handleAddExercise(section.id)}
            aria-label={`Add exercise to ${section.title}`}
          >
            Add exercise
          </button>
          {exerciseFormErrors[section.id] && (
            <p className="attendance-alert" role="alert">{exerciseFormErrors[section.id]}</p>
          )}
        </div>
      </fieldset>
    );
  };

  return (
    <main className="attendance-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">CLIENT TRAINING</p>
          <h1>Routines</h1>
          <p>Create exercise plans for clients and link each movement to its tutorial.</p>
        </div>
        <div className="attendance-summary" aria-label="Routine summary">
          <div>
            <strong>{routines.length}</strong>
            <span>{routines.length === 1 ? 'Routine' : 'Routines'}</span>
          </div>
          <div>
            <strong>{activeClients.length}</strong>
            <span>Active clients</span>
          </div>
        </div>
      </header>

      {storageError && <p className="attendance-alert" role="alert">{storageError}</p>}
      {exerciseStorageError && <p className="attendance-alert" role="alert">{exerciseStorageError}</p>}
      {initialData.errors.filter((error) => error !== 'Saved routines could not be loaded.')
        .map((error) => <p key={error} className="attendance-alert" role="alert">{error}</p>)}

      <div className="attendance-tabs" role="tablist" aria-label="Routine sections">
        <button
          type="button"
          role="tab"
          id="add-routine"
          aria-controls="add-routine-panel"
          aria-selected={activeSection === 'add'}
          className={activeSection === 'add' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('add')}
        >
          {editingId ? 'Update routine' : 'Create routine'}
        </button>
        <button
          type="button"
          role="tab"
          id="all-routines"
          aria-controls="all-routines-panel"
          aria-selected={activeSection === 'list'}
          className={activeSection === 'list' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('list')}
        >
          All routines
          <span className="attendance-tab-count">{routines.length}</span>
        </button>
      </div>

      {activeSection === 'add' ? (
        <section
          id="add-routine-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="add-routine"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>{editingId ? 'Update routine' : 'Create a routine'}</h2>
              <p>Choose an active client and add exercises from your Video Library catalog.</p>
            </div>
            {editingId && (
              <button type="button" className="attendance-text-button" onClick={resetForm}>
                Cancel edit
              </button>
            )}
          </div>

          <form className="attendance-form" onSubmit={handleSubmit}>
            <label>
              Client
              <select
                value={clientId}
                onChange={(event) => {
                  setClientId(event.target.value);
                  setFormError('');
                }}
                required
              >
                <option value="" disabled>Select a client</option>
                {editingId && clientId && !activeClients.some((client) => client.id === clientId) && (
                  <option value={clientId}>
                    {initialData.clients.find((client) => client.id === clientId)?.name || 'Previously assigned client'}
                  </option>
                )}
                {activeClients.map((client) => (
                  <option key={client.id} value={client.id}>{client.name}</option>
                ))}
              </select>
            </label>
            <label>
              Week starting (Monday)
              <input
                type="date"
                value={weekStart}
                onChange={(event) => {
                  const normalizedWeek = normalizeWeekMonday(event.target.value);
                  if (normalizedWeek !== weekStart) setDaysOfWeek([]);
                  setWeekStart(normalizedWeek);
                  setFormError('');
                }}
                required
              />
            </label>
            <fieldset className="routine-days-fieldset">
              <legend>Training days (choose up to 3)</legend>
              <div className="routine-days-options">
                {WEEKDAYS.map((day) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={daysOfWeek.includes(day)}
                      disabled={!daysOfWeek.includes(day) && (occupiedDays.has(day) || daysOfWeek.length === 3)}
                      onChange={(event) => {
                        setDaysOfWeek((current) => event.target.checked
                          ? [...current, day]
                          : current.filter((item) => item !== day));
                        setFormError('');
                      }}
                    />
                    {day}{occupiedDays.has(day) && !daysOfWeek.includes(day) ? ' — already assigned' : ''}
                  </label>
                ))}
              </div>
              <span className="routine-week-capacity">{daysOfWeek.length} of 3 days selected.</span>
            </fieldset>
            <label>
              Routine name
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Full body strength"
                required
              />
            </label>

            <div className="routine-week-capacity">
              {occupiedDays.size} of 7 days already assigned for this client that week.
              {occupiedDays.size === 7 && ' All days are filled for this client.'}
            </div>

            {EXERCISE_SECTIONS.map(renderExerciseSection)}

            {unlinkedExercises.length > 0 && (
              <div className="routine-video-warning" role="status">
                <strong>Video not recorded or posted yet</strong>
                <p>
                  {unlinkedExercises.map((exercise) => exercise.name).join(', ')}{' '}
                  {unlinkedExercises.length === 1 ? 'does' : 'do'} not have a video linked.
                  You can save the routine now and add a video later in Video Library.
                </p>
              </div>
            )}
            {formError && <p className="attendance-alert routine-form-error" role="alert">{formError}</p>}

            <div className="attendance-form-actions">
              <button
                type="submit"
                className="attendance-primary-button"
                disabled={!activeClients.length || !exerciseChoices.length}
              >
                {editingId ? 'Update routine' : 'Save routine'}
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
          id="all-routines-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="all-routines"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>All routines</h2>
              <p>Review routines and the exercises assigned to each client.</p>
            </div>
            <button
              type="button"
              className="attendance-primary-button"
              onClick={() => {
                resetForm();
                setActiveSection('add');
              }}
            >
              + Create routine
            </button>
          </div>

          <div className="attendance-filters">
            <label>
              Search routines
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find by client or routine"
              />
            </label>
            <label>
              Sort by
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                <option value="client-asc">Client A–Z</option>
                <option value="client-desc">Client Z–A</option>
                <option value="title-asc">Routine A–Z</option>
                <option value="title-desc">Routine Z–A</option>
              </select>
            </label>
          </div>

          {filteredRoutines.length ? (
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Routine</th>
                    <th scope="col">Week / day</th>
                    <th scope="col">Exercises</th>
                    <th scope="col"><span className="attendance-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoutines.map((routine) => (
                    <tr key={routine.id}>
                      <td data-label="Client">{routine.clientName}</td>
                      <td data-label="Routine">
                        {routine.title}
                      </td>
                      <td data-label="Week / day">
                        {routine.weekStart
                          ? `${new Date(`${routine.weekStart}T00:00:00`).toLocaleDateString()} · ${getRoutineDays(routine).join(', ') || 'Day not set'}`
                          : 'Week not set'}
                      </td>
                      <td data-label="Exercises">
                        <ul className="routine-table-exercises">
                          {EXERCISE_SECTIONS.map((section) => {
                            const sectionExercises = routine.exercises.filter(
                              (exercise) => (exercise.section || 'main') === section.id
                            );
                            if (!sectionExercises.length) return null;

                            return (
                              <li key={section.id} className="routine-table-section">
                                <strong>{section.title}</strong>
                                <ul>
                                  {sectionExercises.map((exercise, index) => {
                                    const currentExercise = initialData.exercises.find(
                                      (item) => item.id === exercise.exerciseId
                                    );
                                    const video = initialData.videos.find(
                                      (item) => item.id === currentExercise?.videoId
                                    );
                                    const videoId = video?.videoId || exercise.videoId;
                                    const weight = exercise.weight
                                      ? `${exercise.weight} ${exercise.weightUnit || 'kg'}`
                                      : 'Bodyweight';
                                    const reps = exercise.reps || '10';
                                    const repsLabel = /^\d+(\.\d+)?$/.test(reps)
                                      ? `${reps} reps`
                                      : reps;

                                    return (
                                      <li key={`${exercise.exerciseId || exercise.name}-${index}`}>
                                        <span>
                                          {exercise.name} — {exercise.sets || '3'} sets ×{' '}
                                          {repsLabel} · {weight}
                                          {exercise.usesResistanceBand
                                            ? ` · ${exercise.resistanceBandColor || 'Color not specified'} resistance band`
                                            : ''}
                                        </span>
                                        {videoId ? (
                                          <a
                                            className="video-source-link"
                                            href={`https://www.youtube.com/watch?v=${videoId}`}
                                            target="_blank"
                                            rel="noreferrer"
                                          >
                                            Watch video
                                          </a>
                                        ) : (
                                          <span className="routine-no-video-label">Video not linked</span>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              </li>
                            );
                          })}
                        </ul>
                      </td>
                      <td className="attendance-actions" data-label="Actions">
                        <button
                          type="button"
                          onClick={() => handleWeeklyScheduleDownload(routine)}
                          disabled={!routine.weekStart}
                        >
                          Download weekly PDF
                        </button>
                        <button type="button" onClick={() => handleEdit(routine)}>Edit</button>
                        <button type="button" onClick={() => handleDelete(routine.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="attendance-empty-state">
              <span className="attendance-empty-icon"><Icon name="clipboard" size={30} /></span>
              <h3>{routines.length ? 'No matching routines' : 'No routines created yet'}</h3>
              <p>
                {routines.length
                  ? 'Try another search or clear the search field.'
                  : 'Add exercises in Video Library, then create a routine for an active client.'}
              </p>
              {routines.length === 0 && exerciseChoices.length > 0 && activeClients.length > 0 && (
                <button
                  type="button"
                  className="attendance-primary-button"
                  onClick={() => setActiveSection('add')}
                >
                  Create first routine
                </button>
              )}
            </div>
          )}
        </section>
      )}
      {pdfRequest && (
        <ClientPdfDialog
          clientName={pdfRequest.clientName}
          documentName="weekly workout schedule"
          initialComment="Follow the plan at your own pace, and reach out if you have any questions."
          onCancel={() => setPdfRequest(null)}
          onDownload={async (comment) => {
            const { downloadWeeklySchedulePdf } = await import('./pdfDocuments');
            return downloadWeeklySchedulePdf({ ...pdfRequest, comment });
          }}
        />
      )}
    </main>
  );
};

export default Routines;
