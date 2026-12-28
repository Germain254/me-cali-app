import React, { useEffect, useRef, useState } from 'react';

const UpdatePrompt = ({ enabled = true }) => {
  const [updateWorker, setUpdateWorker] = useState(null);
  const acceptedUpdate = useRef(false);

  useEffect(() => {
    if (!enabled || !('serviceWorker' in navigator)) return undefined;

    const serviceWorkerContainer = navigator.serviceWorker;
    let active = true;
    let registration;
    const refreshOnFocus = () => {
      if (navigator.onLine) registration?.update().catch((error) => {
        console.error('Unable to check for app updates.', error);
      });
    };
    const handleControllerChange = () => {
      if (acceptedUpdate.current) window.location.reload();
    };
    const handleUpdateFound = () => {
      const installing = registration?.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          active &&
          installing.state === 'installed' &&
          serviceWorkerContainer.controller &&
          (registration.waiting || installing)
        ) {
          setUpdateWorker(registration.waiting || installing);
        }
      });
    };

    serviceWorkerContainer.addEventListener('controllerchange', handleControllerChange);
    serviceWorkerContainer.register('/service-worker.js')
      .then((result) => {
        if (!active) return;
        registration = result;
        if (registration.waiting && navigator.serviceWorker.controller) {
          setUpdateWorker(registration.waiting);
        }
        registration.addEventListener('updatefound', handleUpdateFound);
        refreshOnFocus();
      })
      .catch((error) => {
        console.error('Unable to enable app updates and offline caching.', error);
      });
    window.addEventListener('focus', refreshOnFocus);
    window.addEventListener('online', refreshOnFocus);

    return () => {
      active = false;
      serviceWorkerContainer.removeEventListener('controllerchange', handleControllerChange);
      window.removeEventListener('focus', refreshOnFocus);
      window.removeEventListener('online', refreshOnFocus);
      registration?.removeEventListener('updatefound', handleUpdateFound);
    };
  }, [enabled]);

  if (!updateWorker) return null;

  return (
    <aside className="app-update-prompt" role="status">
      <span>A new app update is ready.</span>
      <button
        type="button"
        onClick={() => {
          acceptedUpdate.current = true;
          updateWorker.postMessage({ type: 'SKIP_WAITING' });
        }}
      >
        Update now
      </button>
    </aside>
  );
};

export default UpdatePrompt;
