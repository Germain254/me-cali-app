# Calisthenics Coaching App

The app runs without a backend, database, or API. Trainer accounts, profile settings, and coaching records are stored in the browser on the current device. Client details remain trainer-managed records; there are no client sign-in accounts or client portal. Trainer passwords are stored as salted PBKDF2 hashes.

## Run locally

```bash
npm install
npm start
```

For a production build that can be used offline after its first load:

```bash
npm run build
python -m http.server 8000 --directory build
```

Open `http://localhost:8000` once to let the browser cache the app shell, then it can be reopened offline from the same browser. Service workers require `localhost` or HTTPS; opening `build/index.html` directly as a `file://` URL is not supported.

## Local data and offline limitations

- Accounts and app data do not sync between browsers or devices. Clearing this browser's site data permanently removes them.
- Use **User Settings → App data backup** to export or import a JSON backup. Imports merge records by ID: matching records are updated from the backup, while other existing records are kept. Account emails and passwords are not included.
- Local sign-in is for convenience on a trusted device, not server-grade access control. Anyone with access to the browser profile or developer tools can inspect or change local data.
- Embedded videos hosted by YouTube and live video calls require internet access; session scheduling, routines, attendance, and other locally stored app features do not.
- The `backend/` directory is no longer required to run the frontend.

## Validation

```bash
CI=true npm test -- --watchAll=false --runInBand
npm run build
```
# Calli-app
# Cali-app
