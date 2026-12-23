import { fireEvent, render, screen, within } from '@testing-library/react';
import Vlibrary from './Vlibrary';

beforeEach(() => {
  localStorage.clear();
});

test('shows only the video and exercise tabs and plays a selected video', () => {
  render(<Vlibrary />);

  expect(screen.getAllByRole('tab')).toHaveLength(3);
  expect(screen.getByRole('tab', { name: /all videos/i })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /^exercises/i })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /add exercise/i })).toBeInTheDocument();

  expect(screen.getByRole('button', { name: 'Playing' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTitle('Video player: Bulgarian split squats on the floor')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/vmpMvS6EOBw'
  );
});

test('shows and prevents a duplicate exercise name', () => {
  localStorage.setItem(
    'calisthenics-exercises',
    JSON.stringify([{ id: 'push-ups', name: 'Push-ups', videoId: '' }])
  );
  render(<Vlibrary />);

  fireEvent.click(screen.getByRole('tab', { name: /add exercise/i }));
  fireEvent.change(screen.getByLabelText('Exercise name'), {
    target: { value: '  push-ups  ' },
  });

  expect(screen.getByRole('status')).toHaveTextContent('already in the exercise library');
  fireEvent.click(screen.getByRole('button', { name: 'Save exercise' }));

  expect(JSON.parse(localStorage.getItem('calisthenics-exercises'))).toHaveLength(1);
  expect(screen.getByRole('alert')).toHaveTextContent('already in the exercise library');
});

test('adds an exercise and its video together to the exercise and video libraries', () => {
  render(<Vlibrary />);

  fireEvent.click(screen.getByRole('tab', { name: /add exercise/i }));
  fireEvent.change(screen.getByLabelText('Exercise name'), {
    target: { value: 'Push-ups' },
  });
  fireEvent.change(screen.getByLabelText(/Video title/), {
    target: { value: 'Push-up tutorial' },
  });
  fireEvent.change(screen.getByLabelText(/YouTube link/), {
    target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save exercise' }));

  fireEvent.click(screen.getByRole('tab', { name: /all videos/i }));
  expect(screen.getByTitle('Video player: Push-up tutorial')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
  );
  const [exercise] = JSON.parse(localStorage.getItem('calisthenics-exercises'));
  expect(exercise).toMatchObject({ name: 'Push-ups' });
  const savedVideos = JSON.parse(localStorage.getItem('calisthenics-video-library'));
  expect(savedVideos).toHaveLength(2);
  expect(savedVideos).toContainEqual({
    id: exercise.videoId,
    title: 'Push-up tutorial',
    url: 'https://youtu.be/dQw4w9WgXcQ',
    videoId: 'dQw4w9WgXcQ',
  });
});

test('shows invalid YouTube links and still allows exercises without a video', () => {
  render(<Vlibrary />);

  fireEvent.click(screen.getByRole('tab', { name: /add exercise/i }));
  fireEvent.change(screen.getByLabelText('Exercise name'), {
    target: { value: 'Push-ups' },
  });
  fireEvent.change(screen.getByLabelText(/Video title/), {
    target: { value: 'Invalid tutorial' },
  });
  fireEvent.change(screen.getByLabelText(/YouTube link/), {
    target: { value: 'https://example.com/not-a-video' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save exercise' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid YouTube link');

  fireEvent.change(screen.getByLabelText(/Video title/), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText(/YouTube link/), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save exercise' }));

  fireEvent.click(screen.getByRole('tab', { name: /^exercises/i }));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Push-ups')).toBeInTheDocument();
  expect(within(table).getByText('Video not linked')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('calisthenics-video-library'))).toHaveLength(1);
});

test('updates and deletes an exercise and its linked video appears in the video list', () => {
  localStorage.setItem(
    'calisthenics-exercises',
    JSON.stringify([{ id: 'push-ups', name: 'Push-ups', videoId: 'saved-video' }])
  );
  localStorage.setItem(
    'calisthenics-video-library',
    JSON.stringify([
      {
        id: 'saved-video',
        title: 'Push-up tutorial',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        videoId: 'dQw4w9WgXcQ',
      },
    ])
  );
  render(<Vlibrary />);

  fireEvent.click(screen.getByRole('tab', { name: /^exercises/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Exercise name'), {
    target: { value: 'Diamond push-ups' },
  });
  fireEvent.change(screen.getByLabelText(/Video title/), {
    target: { value: 'Diamond push-up tutorial' },
  });
  fireEvent.change(screen.getByLabelText(/YouTube link/), {
    target: { value: 'https://www.youtube.com/shorts/dQw4w9WgXcQ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Update exercise' }));

  const exerciseTable = screen.getByRole('table');
  expect(within(exerciseTable).getByText('Diamond push-ups')).toBeInTheDocument();
  const [updatedExercise] = JSON.parse(localStorage.getItem('calisthenics-exercises'));
  expect(updatedExercise.videoId).toBe('saved-video');
  expect(JSON.parse(localStorage.getItem('calisthenics-video-library'))[0]).toMatchObject({
    id: 'saved-video',
    title: 'Diamond push-up tutorial',
    videoId: 'dQw4w9WgXcQ',
  });

  fireEvent.click(screen.getByRole('tab', { name: /all videos/i }));
  const videoTable = screen.getByRole('table');
  expect(within(videoTable).getByText('Diamond push-up tutorial')).toBeInTheDocument();
  expect(screen.getByTitle('Video player: Diamond push-up tutorial')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: /^exercises/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(screen.getByText('No exercises added yet')).toBeInTheDocument();
});

test('deletes a video and removes its saved exercise and routine links', () => {
  localStorage.setItem(
    'calisthenics-exercises',
    JSON.stringify([{ id: 'push-ups', name: 'Push-ups', videoId: 'saved-video' }])
  );
  localStorage.setItem(
    'calisthenics-video-library',
    JSON.stringify([
      {
        id: 'saved-video',
        title: 'Push-up tutorial',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        videoId: 'dQw4w9WgXcQ',
      },
      {
        id: 'other-video',
        title: 'Other tutorial',
        url: 'https://youtu.be/9bZkp7q19f0',
        videoId: '9bZkp7q19f0',
      },
    ])
  );
  localStorage.setItem(
    'calisthenics-routines',
    JSON.stringify([{
      id: 'routine-1',
      title: 'Strength day',
      exercises: [
        { exerciseId: 'push-ups', name: 'Push-ups', videoId: 'dQw4w9WgXcQ', videoTitle: 'Push-up tutorial' },
      ],
    }])
  );
  render(<Vlibrary />);

  fireEvent.click(screen.getByRole('button', { name: 'Delete Push-up tutorial' }));

  const savedVideos = JSON.parse(localStorage.getItem('calisthenics-video-library'));
  expect(savedVideos).toHaveLength(1);
  expect(savedVideos[0].id).toBe('other-video');
  expect(JSON.parse(localStorage.getItem('calisthenics-exercises'))[0].videoId).toBe('');
  expect(JSON.parse(localStorage.getItem('calisthenics-routines'))[0].exercises[0]).toMatchObject({
    videoId: '',
    videoTitle: '',
  });
  expect(screen.getByTitle('Video player: Other tutorial')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/9bZkp7q19f0'
  );
  expect(screen.queryByRole('row', { name: /Push-up tutorial/ })).not.toBeInTheDocument();
});
