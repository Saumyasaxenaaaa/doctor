# Doctor Appointment Booking

Full-stack appointment booking application with JWT authentication, login/register, booking and cancellation workflows.

## Run locally

1. Install backend and frontend dependencies:
   - `npm install`
   - `cd frontend && npm install`
2. Start both servers:
   - `npm run dev`
3. Open `http://localhost:5173`

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/profile`
- `GET /api/appointments`
- `GET /api/doctors`
- `GET /api/doctors/:id/availability`
- `POST /api/appointments`
- `DELETE /api/appointments/:id`

## Environment

Copy `backend/.env.example` to `backend/.env` and set the following values:

- `MONGODB_URI` — your MongoDB Atlas connection string
- `JWT_SECRET` — JWT signing secret
- `DOCTOR_REGISTRATION_CODE` — code required for doctor registration
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` — optional email delivery
- `SMS_ENABLED`, `SMS_SENDER`, `SMS_API_KEY` — optional SMS notification

## Notes

- JWT token is stored in browser `localStorage`.
- Doctor search and availability checks are supported.
- Patient and doctor dashboards are separated by JWT role.
- Notifications will log to the backend console if email/SMS is not configured.
