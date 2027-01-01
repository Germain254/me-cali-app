import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Routines from './Routines';
import { downloadWeeklySchedulePdf } from './pdfDocuments';

jest.mock('./pdfDocuments', () => ({
  downloadWeeklySchedulePdf: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => {
  localStorage.clear();
  downloadWeeklySchedulePdf.mockClear();
  localStorage.setItem(
    'calisthenics-client-records',
    JSON.stringify([
      { id: 'client-active', name: 'Jordan Lee', status: 'Active' },
      { id: 'client-inactive', name: 'Morgan Reed', status: 'Inactive' },
    ])
  );
  localStorage.setItem(
    'calisthenics-exercises',
    JSON.stringify([
      { id: 'push-ups', name: 'Push-ups', videoId: 'video-pushups' },
      { id: 'squats', name: 'Squats', videoId: '' },
    ])
  );
  localStorage.setItem(
    'calisthenics-video-library',
    JSON.stringify([
      {
        id: 'video-pushups',
        title: 'Push-up tutorial',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        videoId: 'dQw4w9WgXcQ',
      },
    ])
  );
});

test('creates a client routine and warns when selected exercises have no video', () => {
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-active' } });
  fireEvent.change(screen.getByLabelText('Week starting (Monday)'), {
    target: { value: '2026-10-28' },
  });
  expect(screen.getByLabelText('Week starting (Monday)')).toHaveValue('2026-10-26');
  fireEvent.click(screen.getByLabelText('Tuesday'));
  fireEvent.change(screen.getByLabelText('Routine name'), {
    target: { value: 'Full body basics' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add Push-ups to Main routine' }));
  fireEvent.click(screen.getByLabelText('Use resistance band — Push-ups — Main routine'));
  fireEvent.change(screen.getByLabelText('Resistance band color — Push-ups — Main routine'), {
    target: { value: 'Blue' },
  });
  fireEvent.change(screen.getByLabelText('Weight — Push-ups — Main routine'), {
    target: { value: '20' },
  });
  fireEvent.change(screen.getByLabelText('Weight unit — Push-ups — Main routine'), {
    target: { value: 'lb' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add Squats to Warm-up' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add Push-ups to Stretches' }));

  expect(screen.getByRole('status')).toHaveTextContent('Video not recorded or posted yet');
  expect(screen.getByRole('status')).toHaveTextContent('Squats');
  expect(screen.queryByRole('option', { name: 'Morgan Reed' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Save routine' }));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Full body basics')).toBeInTheDocument();
  expect(within(table).getByText('Jordan Lee')).toBeInTheDocument();
  expect(within(table).getByText('Video not linked')).toBeInTheDocument();
  expect(within(table).getByText(/26\/10\/2026 · Tuesday/)).toBeInTheDocument();
  expect(within(table).getByText(/20 lb/)).toBeInTheDocument();
  expect(within(table).getByText(/Blue resistance band/)).toBeInTheDocument();
  expect(within(table).getAllByRole('link', { name: 'Watch video' })).toHaveLength(2);
  within(table).getAllByRole('link', { name: 'Watch video' }).forEach((link) => {
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  const [routine] = JSON.parse(localStorage.getItem('calisthenics-routines'));
  expect(routine.exercises).toHaveLength(3);
  expect(routine.exercises.find((exercise) => exercise.exerciseId === 'push-ups')).toMatchObject({
    name: 'Push-ups',
    videoId: 'dQw4w9WgXcQ',
    section: 'main',
    sets: '3',
    reps: '10',
    weight: '20',
    weightUnit: 'lb',
    usesResistanceBand: true,
    resistanceBandColor: 'Blue',
  });
  expect(routine.exercises.find((exercise) => exercise.section === 'stretches').section)
    .toBe('stretches');
  expect(routine.weekStart).toBe('2026-10-26');
  expect(routine.dayOfWeek).toBe('Tuesday');
  expect(routine.daysOfWeek).toEqual(['Tuesday']);
  fireEvent.click(within(table).getByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText('Use resistance band — Push-ups — Main routine')).toBeChecked();
  expect(screen.getByLabelText('Resistance band color — Push-ups — Main routine')).toHaveValue('Blue');
});

test('searches the exercise library and adds matching exercises to a routine section', () => {
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  const mainRoutineSection = screen.getByRole('group', { name: 'Main routine' });
  fireEvent.change(screen.getByLabelText('Search Main routine exercises'), {
    target: { value: 'squat' },
  });

  expect(screen.getByRole('button', { name: 'Add Squats to Main routine' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add Push-ups to Main routine' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Add Squats to Main routine' }));

  expect(within(mainRoutineSection).getByRole('heading', { name: 'Selected exercises (1)' }))
    .toBeInTheDocument();
  expect(screen.getByLabelText('Sets — Squats — Main routine')).toHaveValue(3);

  fireEvent.change(screen.getByLabelText('Search Main routine exercises'), {
    target: { value: 'no match' },
  });
  expect(within(mainRoutineSection).getByText('Squats')).toBeInTheDocument();
  expect(within(mainRoutineSection).getByText('No matching exercises found.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Squats from Main routine' }));
  expect(within(mainRoutineSection).getByRole('heading', { name: 'Selected exercises (0)' }))
    .toBeInTheDocument();
});

test('reorders selected exercises by dragging and saves their new order', () => {
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-active' } });
  fireEvent.change(screen.getByLabelText('Routine name'), { target: { value: 'Strength day' } });
  fireEvent.click(screen.getByLabelText('Monday'));
  fireEvent.click(screen.getByRole('button', { name: 'Add Push-ups to Main routine' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add Squats to Main routine' }));
  fireEvent.change(screen.getByLabelText('Sets — Squats — Main routine'), {
    target: { value: '5' },
  });

  const mainRoutine = screen.getByRole('group', { name: 'Main routine' });
  const dragHandle = within(mainRoutine).getByRole('button', {
    name: 'Move Squats up or drag to reorder',
  });
  const pushUpsCard = mainRoutine.querySelector('.routine-selected-exercise');
  fireEvent.dragStart(dragHandle);
  fireEvent.dragOver(pushUpsCard);
  fireEvent.drop(pushUpsCard);

  expect(
    [...mainRoutine.querySelectorAll('.routine-selected-exercise-heading strong')]
      .map((heading) => heading.textContent)
  ).toEqual(['Squats', 'Push-ups']);

  fireEvent.click(screen.getByRole('button', { name: 'Save routine' }));
  const [routine] = JSON.parse(localStorage.getItem('calisthenics-routines'));
  expect(routine.exercises.map((exercise) => exercise.name)).toEqual(['Squats', 'Push-ups']);
  expect(routine.exercises[0].sets).toBe('5');
});

test('searches, edits, and deletes routines', () => {
  localStorage.setItem(
    'calisthenics-routines',
    JSON.stringify([
      {
        id: 'routine-1',
        clientId: 'client-active',
        clientName: 'Jordan Lee',
        title: 'Upper body',
        exercises: [
          {
            exerciseId: 'push-ups',
            name: 'Push-ups',
            videoId: 'dQw4w9WgXcQ',
            sets: '3',
            reps: '10',
          },
        ],
      },
    ])
  );
  render(<Routines />);

  fireEvent.change(screen.getByLabelText('Search routines'), {
    target: { value: 'Jordan' },
  });
  expect(screen.getByRole('table')).toHaveTextContent('Upper body');

  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Routine name'), {
    target: { value: 'Strength plan' },
  });
  fireEvent.click(screen.getByLabelText('Monday'));
  fireEvent.click(screen.getByRole('button', { name: 'Update routine' }));
  expect(screen.getByRole('table')).toHaveTextContent('Strength plan');

  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(screen.getByText('No routines created yet')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('calisthenics-routines'))).toHaveLength(0);
});

test('prevents assigning a routine on a day already assigned to the client', () => {
  localStorage.setItem(
    'calisthenics-routines',
    JSON.stringify([
      {
        id: 'monday-routine',
        clientId: 'client-active',
        clientName: 'Jordan Lee',
        title: 'Monday plan',
        weekStart: '2026-10-26',
        dayOfWeek: 'Monday',
        exercises: [],
      },
    ])
  );
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-active' } });
  fireEvent.change(screen.getByLabelText('Week starting (Monday)'), {
    target: { value: '2026-10-26' },
  });

  expect(screen.getByLabelText('Monday — already assigned')).toBeDisabled();
  expect(screen.getByText('1 of 7 days already assigned for this client that week.'))
    .toBeInTheDocument();
});

test('limits each client to one routine per day and seven routines per week', () => {
  localStorage.setItem(
    'calisthenics-routines',
    JSON.stringify(
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
        .map((dayOfWeek, index) => ({
          id: `routine-${index}`,
          clientId: 'client-active',
          clientName: 'Jordan Lee',
          title: `${dayOfWeek} plan`,
          weekStart: '2026-10-26',
          dayOfWeek,
          exercises: [],
        }))
    )
  );
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-active' } });
  fireEvent.change(screen.getByLabelText('Week starting (Monday)'), {
    target: { value: '2026-10-26' },
  });

  expect(screen.getByText('7 of 7 days already assigned for this client that week. All days are filled for this client.'))
    .toBeInTheDocument();
  ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((day) => {
    expect(screen.getByLabelText(`${day} — already assigned`)).toBeDisabled();
  });
});

test('assigns one routine to up to three available days in the same week', () => {
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-active' } });
  fireEvent.change(screen.getByLabelText('Routine name'), { target: { value: 'Three-day strength' } });
  ['Monday', 'Wednesday', 'Friday'].forEach((day) => {
    fireEvent.click(screen.getByLabelText(day));
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add Push-ups to Main routine' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save routine' }));

  const [routine] = JSON.parse(localStorage.getItem('calisthenics-routines'));
  expect(routine.daysOfWeek).toEqual(['Monday', 'Wednesday', 'Friday']);
  expect(screen.getByRole('table')).toHaveTextContent(/Monday, Wednesday, Friday/);
});

test('adds a missing exercise to the library directly from routine creation', () => {
  localStorage.setItem('calisthenics-exercises', JSON.stringify([]));
  render(<Routines />);

  fireEvent.click(screen.getByRole('tab', { name: /create routine/i }));
  fireEvent.change(screen.getByLabelText('New exercise name for Main routine'), {
    target: { value: 'Ring rows' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add exercise to Main routine' }));
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-active' } });
  fireEvent.change(screen.getByLabelText('Routine name'), { target: { value: 'Pull day' } });
  fireEvent.click(screen.getByLabelText('Tuesday'));
  fireEvent.click(screen.getByRole('button', { name: 'Save routine' }));

  expect(JSON.parse(localStorage.getItem('calisthenics-exercises')))
    .toEqual([expect.objectContaining({ name: 'Ring rows', videoId: '' })]);
  expect(JSON.parse(localStorage.getItem('calisthenics-routines'))[0].exercises)
    .toEqual([expect.objectContaining({ name: 'Ring rows', section: 'main' })]);
});

test('lets the trainer edit a note before downloading a client weekly schedule PDF', async () => {
  const routine = {
    id: 'monday-routine',
    clientId: 'client-active',
    clientName: 'Jordan Lee',
    title: 'Monday strength',
    weekStart: '2026-10-26',
    dayOfWeek: 'Monday',
    exercises: [{ name: 'Push-ups', section: 'main', sets: '3', reps: '10' }],
  };
  localStorage.setItem('calisthenics-routines', JSON.stringify([routine]));
  render(<Routines />);

  fireEvent.click(screen.getByRole('button', { name: 'Download weekly PDF' }));
  fireEvent.change(screen.getByLabelText('Comment for client'), {
    target: { value: 'Rest well between sessions.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

  await waitFor(() => expect(downloadWeeklySchedulePdf).toHaveBeenCalledWith({
    clientName: 'Jordan Lee',
    weekStart: '2026-10-26',
    routines: [routine],
    comment: 'Rest well between sessions.',
  }));
});
