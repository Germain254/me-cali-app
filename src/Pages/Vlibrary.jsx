import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import { saveAppData, saveAppDataBatch } from './localData';

const STORAGE_KEY = 'calisthenics-video-library';
const EXERCISE_STORAGE_KEY = 'calisthenics-exercises';
const ROUTINE_STORAGE_KEY = 'calisthenics-routines';
const DEFAULT_VIDEOS = [
  {
    id: 'default-bulgarian-split-squats',
    title: 'Bulgarian split squats on the floor',
    url: 'https://www.youtube.com/watch?v=vmpMvS6EOBw',
    videoId: 'vmpMvS6EOBw',
  },
];

const getInitialExercises = () => {
  try {
    const savedExercises = localStorage.getItem(EXERCISE_STORAGE_KEY);
    const exercises = savedExercises ? JSON.parse(savedExercises) : [];
    const validExercises =
      Array.isArray(exercises) &&
      exercises.every(
        (exercise) =>
          exercise &&
          typeof exercise.id === 'string' &&
          typeof exercise.name === 'string' &&
          (typeof exercise.videoId === 'string' || exercise.videoId === undefined)
      );

    if (!validExercises) throw new Error('Stored exercises have an invalid format.');

    return { exercises, error: '' };
  } catch (error) {
    console.error('Unable to load saved exercises.', error);
    return {
      exercises: [],
      error: 'Saved exercises could not be loaded. New exercises will not overwrite them.',
    };
  }
};

const getInitialVideos = () => {
  try {
    const savedVideos = localStorage.getItem(STORAGE_KEY);
    const videos = savedVideos ? JSON.parse(savedVideos) : DEFAULT_VIDEOS;
    const validVideos =
      Array.isArray(videos) &&
      videos.every(
        (video) =>
          video &&
          typeof video.id === 'string' &&
          typeof video.title === 'string' &&
          typeof video.url === 'string' &&
          typeof video.videoId === 'string'
      );

    if (!validVideos) throw new Error('Stored videos have an invalid format.');

    return { videos, error: '' };
  } catch (error) {
    console.error('Unable to load saved videos.', error);
    return {
      videos: [],
      error: 'Saved videos could not be loaded. New videos will not overwrite them.',
    };
  }
};

const getYouTubeVideoId = (value) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return '';

    const hostname = url.hostname.toLowerCase();
    let videoId = '';
    if (hostname === 'youtu.be') {
      videoId = url.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(hostname)
    ) {
      if (url.pathname === '/watch') {
        videoId = url.searchParams.get('v') || '';
      } else {
        videoId = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] || '';
      }
    }

    return /^[\w-]{11}$/.test(videoId) ? videoId : '';
  } catch {
    return '';
  }
};

const Vlibrary = () => {
  const [initialVideos] = useState(getInitialVideos);
  const [initialExercises] = useState(getInitialExercises);
  const [videos, setVideos] = useState(initialVideos.videos);
  const [exercises, setExercises] = useState(initialExercises.exercises);
  const [storageError, setStorageError] = useState(initialVideos.error);
  const [exerciseStorageError, setExerciseStorageError] = useState(initialExercises.error);
  const [activeSection, setActiveSection] = useState('library');
  const [editingExerciseId, setEditingExerciseId] = useState(null);
  const [exerciseName, setExerciseName] = useState('');
  const [exerciseVideoTitle, setExerciseVideoTitle] = useState('');
  const [exerciseVideoUrl, setExerciseVideoUrl] = useState('');
  const [exerciseFormError, setExerciseFormError] = useState('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('title-asc');
  const [selectedVideoId, setSelectedVideoId] = useState(
    initialVideos.videos[0]?.videoId || ''
  );

  useEffect(() => {
    if (initialVideos.error) return;

    try {
      Promise.resolve(saveAppData(STORAGE_KEY, videos)).catch((error) => {
        console.error('Unable to save videos to the database.', error);
        setStorageError('Videos could not be saved to the database. Please try again.');
      });
      setStorageError('');
    } catch (error) {
      console.error('Unable to save videos.', error);
      setStorageError('Videos could not be saved in this browser.');
    }
  }, [initialVideos.error, videos]);

  useEffect(() => {
    if (initialExercises.error) return;

    try {
      Promise.resolve(saveAppData(EXERCISE_STORAGE_KEY, exercises)).catch((error) => {
        console.error('Unable to save exercises to the database.', error);
        setExerciseStorageError('Exercises could not be saved to the database. Please try again.');
      });
      setExerciseStorageError('');
    } catch (error) {
      console.error('Unable to save exercises.', error);
      setExerciseStorageError('Exercises could not be saved in this browser.');
    }
  }, [exercises, initialExercises.error]);

  const filteredVideos = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const filtered = videos.filter((video) =>
      video.title.toLocaleLowerCase().includes(normalizedSearch)
    );

    return filtered.sort((a, b) =>
      sortOrder === 'title-desc'
        ? b.title.localeCompare(a.title)
        : a.title.localeCompare(b.title)
    );
  }, [search, sortOrder, videos]);

  const resetExerciseForm = () => {
    setEditingExerciseId(null);
    setExerciseName('');
    setExerciseVideoTitle('');
    setExerciseVideoUrl('');
    setExerciseFormError('');
  };

  const normalizedExerciseName = exerciseName.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const duplicateExercise = exercises.find((exercise) =>
    exercise.id !== editingExerciseId &&
    exercise.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase() === normalizedExerciseName
  );

  const handleExerciseSubmit = (event) => {
    event.preventDefault();
    const trimmedName = exerciseName.trim();
    if (!trimmedName) {
      setExerciseFormError('Enter an exercise name.');
      return;
    }
    if (duplicateExercise) {
      setExerciseFormError(`"${duplicateExercise.name}" is already in the exercise library.`);
      return;
    }

    const trimmedVideoTitle = exerciseVideoTitle.trim();
    const trimmedVideoUrl = exerciseVideoUrl.trim();
    let linkedVideo = null;
    if (trimmedVideoTitle && !trimmedVideoUrl) {
      setExerciseFormError('Enter the YouTube link for this video, or clear the video title.');
      return;
    }
    if (trimmedVideoUrl) {
      const youtubeVideoId = getYouTubeVideoId(trimmedVideoUrl);
      if (!youtubeVideoId) {
        setExerciseFormError('Enter a valid YouTube link (watch, share, shorts, or embed URL).');
        return;
      }

      const currentExercise = exercises.find((item) => item.id === editingExerciseId);
      const currentVideo = videos.find((video) => video.id === currentExercise?.videoId);
      const matchingVideo = videos.find((video) => video.videoId === youtubeVideoId);
      linkedVideo = {
        id: currentVideo?.id || matchingVideo?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        title: trimmedVideoTitle || trimmedName,
        url: trimmedVideoUrl,
        videoId: youtubeVideoId,
      };
      setVideos((currentVideos) => {
        const existingIndex = currentVideos.findIndex((video) => video.id === linkedVideo.id);
        if (existingIndex < 0) return [...currentVideos, linkedVideo];
        return currentVideos.map((video) => (video.id === linkedVideo.id ? linkedVideo : video));
      });
      setSelectedVideoId(youtubeVideoId);
    }

    const exercise = {
      id: editingExerciseId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: trimmedName,
      videoId: linkedVideo?.id || '',
    };
    setExercises((currentExercises) =>
      editingExerciseId
        ? currentExercises.map((item) => (item.id === editingExerciseId ? exercise : item))
        : [...currentExercises, exercise]
    );
    resetExerciseForm();
    setActiveSection('exercises');
  };

  const handleExerciseEdit = (exercise) => {
    setEditingExerciseId(exercise.id);
    setExerciseName(exercise.name);
    const linkedVideo = videos.find((video) => video.id === exercise.videoId);
    setExerciseVideoTitle(linkedVideo?.title || '');
    setExerciseVideoUrl(linkedVideo?.url || '');
    setExerciseFormError('');
    setActiveSection('add-exercise');
  };

  const handleExerciseDelete = (exerciseId) => {
    setExercises((currentExercises) =>
      currentExercises.filter((exercise) => exercise.id !== exerciseId)
    );
    if (editingExerciseId === exerciseId) resetExerciseForm();
  };

  const handleVideoDelete = async (video) => {
    if (initialVideos.error || initialExercises.error) {
      setStorageError('Saved videos or exercises could not be loaded. Resolve the saved-data errors before deleting a video.');
      return;
    }

    let routines = [];
    let routinesNeedUpdate = false;
    try {
      const savedRoutines = localStorage.getItem(ROUTINE_STORAGE_KEY);
      routines = savedRoutines ? JSON.parse(savedRoutines) : [];
      if (!Array.isArray(routines) || !routines.every((routine) =>
        routine &&
        typeof routine.id === 'string' &&
        Array.isArray(routine.exercises) &&
        routine.exercises.every((exercise) => exercise && typeof exercise === 'object')
      )) {
        throw new Error('Saved routines have an invalid format.');
      }

      routines = routines.map((routine) => {
        let changed = false;
        const nextExercises = routine.exercises.map((exercise) => {
          if (exercise.videoId !== video.videoId) return exercise;
          changed = true;
          return { ...exercise, videoId: '', videoTitle: '' };
        });
        if (changed) routinesNeedUpdate = true;
        return changed ? { ...routine, exercises: nextExercises } : routine;
      });
    } catch (error) {
      console.error('Unable to prepare saved routines for video deletion.', error);
      setStorageError('This video could not be deleted because saved routines could not be safely updated.');
      return;
    }

    const nextVideos = videos.filter((item) => item.id !== video.id);
    const nextExercises = exercises.map((exercise) =>
      exercise.videoId === video.id ? { ...exercise, videoId: '' } : exercise
    );
    const previousValues = {
      videos: localStorage.getItem(STORAGE_KEY),
      exercises: localStorage.getItem(EXERCISE_STORAGE_KEY),
      routines: localStorage.getItem(ROUTINE_STORAGE_KEY),
    };

    try {
      const updates = {
        [STORAGE_KEY]: nextVideos,
        [EXERCISE_STORAGE_KEY]: nextExercises,
      };
      if (routinesNeedUpdate) updates[ROUTINE_STORAGE_KEY] = routines;
      const pendingSave = saveAppDataBatch(updates);
      if (pendingSave) await pendingSave;
      setVideos(nextVideos);
      setExercises(nextExercises);
      setSelectedVideoId((current) =>
        current === video.videoId ? nextVideos[0]?.videoId || '' : current
      );
      setStorageError('');
    } catch (error) {
      console.error('Unable to delete video.', error);
      try {
        if (previousValues.videos === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, previousValues.videos);
        if (previousValues.exercises === null) localStorage.removeItem(EXERCISE_STORAGE_KEY);
        else localStorage.setItem(EXERCISE_STORAGE_KEY, previousValues.exercises);
        if (routinesNeedUpdate) {
          if (previousValues.routines === null) localStorage.removeItem(ROUTINE_STORAGE_KEY);
          else localStorage.setItem(ROUTINE_STORAGE_KEY, previousValues.routines);
        }
      } catch (rollbackError) {
        console.error('Unable to restore saved data after video deletion failed.', rollbackError);
      }
      setStorageError('The video could not be deleted. Your saved library and linked records were left unchanged where possible.');
    }
  };

  return (
    <main className="attendance-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">TRAINING RESOURCES</p>
          <h1>Video Library</h1>
          <p>Manage exercise catalog entries and link their tutorials for client routines.</p>
        </div>
        <div className="attendance-summary" aria-label="Video summary">
          <div>
            <strong>{videos.length}</strong>
            <span>{videos.length === 1 ? 'Video' : 'Videos'}</span>
          </div>
          <div>
            <strong>{exercises.length}</strong>
            <span>{exercises.length === 1 ? 'Exercise' : 'Exercises'}</span>
          </div>
        </div>
      </header>

      {storageError && <p className="attendance-alert" role="alert">{storageError}</p>}
      {exerciseStorageError && (
        <p className="attendance-alert" role="alert">{exerciseStorageError}</p>
      )}

      <div className="attendance-tabs" role="tablist" aria-label="Video library sections">
        <button
          type="button"
          role="tab"
          id="video-library"
          aria-controls="video-library-panel"
          aria-selected={activeSection === 'library'}
          className={activeSection === 'library' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('library')}
        >
          All videos
          <span className="attendance-tab-count">{videos.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="exercise-library"
          aria-controls="exercise-library-panel"
          aria-selected={activeSection === 'exercises'}
          className={activeSection === 'exercises' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => setActiveSection('exercises')}
        >
          Exercises
          <span className="attendance-tab-count">{exercises.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="add-exercise"
          aria-controls="add-exercise-panel"
          aria-selected={activeSection === 'add-exercise'}
          className={activeSection === 'add-exercise' ? 'attendance-tab active' : 'attendance-tab'}
          onClick={() => {
            resetExerciseForm();
            setActiveSection('add-exercise');
          }}
        >
          {editingExerciseId ? 'Update exercise' : 'Add exercise'}
        </button>
      </div>

      {activeSection === 'add-exercise' ? (
        <section
          id="add-exercise-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="add-exercise"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>{editingExerciseId ? 'Update exercise' : 'Add an exercise'}</h2>
              <p>Add the exercise and its tutorial link together, or save the exercise and add a video later.</p>
            </div>
            {editingExerciseId && (
              <button type="button" className="attendance-text-button" onClick={resetExerciseForm}>
                Cancel edit
              </button>
            )}
          </div>

          <form className="attendance-form" onSubmit={handleExerciseSubmit}>
            <label>
              Exercise name
              <input
                type="text"
                value={exerciseName}
                onChange={(event) => {
                  setExerciseName(event.target.value);
                  setExerciseFormError('');
                }}
                placeholder="e.g. Push-ups"
                required
              />
            </label>
            {duplicateExercise && (
              <p className="attendance-alert video-form-error" role="status">
                {`"${duplicateExercise.name}" is already in the exercise library.`}
              </p>
            )}
            <label>
              Video title <span>(optional)</span>
              <input
                type="text"
                value={exerciseVideoTitle}
                onChange={(event) => {
                  setExerciseVideoTitle(event.target.value);
                  setExerciseFormError('');
                }}
                placeholder="Defaults to the exercise name"
              />
            </label>
            <label className="video-link-field">
              YouTube link <span>(optional)</span>
              <input
                type="url"
                value={exerciseVideoUrl}
                onChange={(event) => {
                  setExerciseVideoUrl(event.target.value);
                  setExerciseFormError('');
                }}
                placeholder="https://www.youtube.com/watch?v=..."
              />
            </label>
            {exerciseFormError && (
              <p className="attendance-alert video-form-error" role="alert">
                {exerciseFormError}
              </p>
            )}
            <div className="attendance-form-actions">
              <button type="submit" className="attendance-primary-button">
                {editingExerciseId ? 'Update exercise' : 'Save exercise'}
              </button>
              {editingExerciseId && (
                <button type="button" className="attendance-secondary-button" onClick={resetExerciseForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
      ) : activeSection === 'exercises' ? (
        <section
          id="exercise-library-panel"
          className="attendance-card"
          role="tabpanel"
          aria-labelledby="exercise-library"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>Exercise library</h2>
              <p>Exercises listed here can be selected when creating client routines.</p>
            </div>
            <button
              type="button"
              className="attendance-primary-button"
              onClick={() => {
                resetExerciseForm();
                setActiveSection('add-exercise');
              }}
            >
              + Add exercise
            </button>
          </div>

          {exercises.length ? (
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Exercise</th>
                    <th scope="col">Tutorial video</th>
                    <th scope="col"><span className="attendance-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {exercises
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((exercise) => {
                      const linkedVideo = videos.find((video) => video.id === exercise.videoId);

                      return (
                        <tr key={exercise.id}>
                          <td data-label="Exercise">{exercise.name}</td>
                          <td data-label="Tutorial video">
                            {linkedVideo ? (
                              <button
                                type="button"
                                className="attendance-actions-link"
                                onClick={() => {
                                  setSelectedVideoId(linkedVideo.videoId);
                                  setActiveSection('library');
                                }}
                              >
                                {linkedVideo.title}
                              </button>
                            ) : (
                              <span className="routine-no-video-label">Video not linked</span>
                            )}
                          </td>
                          <td className="attendance-actions" data-label="Actions">
                            <button type="button" onClick={() => handleExerciseEdit(exercise)}>Edit</button>
                            <button
                              type="button"
                              onClick={() => handleExerciseDelete(exercise.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="attendance-empty-state">
              <span className="attendance-empty-icon"><Icon name="weight" size={30} /></span>
              <h3>No exercises added yet</h3>
              <p>Add exercises here first, then select them when you create a routine.</p>
              <button
                type="button"
                className="attendance-primary-button"
                onClick={() => setActiveSection('add-exercise')}
              >
                Add first exercise
              </button>
            </div>
          )}
        </section>
      ) : (
        <section
          id="video-library-panel"
          className="attendance-card video-library-panel"
          role="tabpanel"
          aria-labelledby="video-library"
        >
          <div className="attendance-section-heading">
            <div>
              <h2>All videos</h2>
              <p>Choose Watch on any video to play it here.</p>
            </div>
          </div>

          {selectedVideoId && (
            <div className="video-player-wrap">
              <div className="video-player">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${selectedVideoId}`}
                  title={`Video player: ${videos.find((video) => video.videoId === selectedVideoId)?.title || 'selected video'}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            </div>
          )}

          <div className="attendance-filters">
            <label>
              Search videos
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a video by title"
              />
            </label>
            <label>
              Sort by title
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                <option value="title-asc">Title A–Z</option>
                <option value="title-desc">Title Z–A</option>
              </select>
            </label>
          </div>

          {filteredVideos.length ? (
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Video</th>
                    <th scope="col">YouTube link</th>
                    <th scope="col"><span className="attendance-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVideos.map((video) => (
                    <tr key={video.id}>
                      <td data-label="Video">{video.title}</td>
                      <td data-label="YouTube link">
                        <a
                          className="video-source-link"
                          href={video.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open on YouTube
                        </a>
                      </td>
                      <td className="attendance-actions" data-label="Actions">
                        <button
                          type="button"
                          aria-pressed={selectedVideoId === video.videoId}
                          onClick={() => setSelectedVideoId(video.videoId)}
                        >
                          {selectedVideoId === video.videoId ? 'Playing' : 'Watch'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${video.title}`}
                          onClick={() => handleVideoDelete(video)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="attendance-empty-state">
              <span className="attendance-empty-icon"><Icon name="play" size={30} /></span>
              <h3>{videos.length ? 'No matching videos' : 'No videos added yet'}</h3>
              <p>
                {videos.length
                  ? 'Try another search, or clear the search field.'
                  : 'Add an exercise with its YouTube link to start building your library.'}
              </p>
              {videos.length === 0 && (
                <button
                  type="button"
                  className="attendance-primary-button"
                  onClick={() => {
                    resetExerciseForm();
                    setActiveSection('add-exercise');
                  }}
                >
                  Add exercise and video
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
};

export default Vlibrary;
