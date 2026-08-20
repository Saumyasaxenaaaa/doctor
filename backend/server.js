const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const dotenv = require('dotenv');
const nodemailer = require('nodemailer');
const { User, Appointment } = require('./models');

dotenv.config({ path: path.resolve(__dirname, '.env') });
const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'doctor-secret-token';
const MONGODB_URI = process.env.MONGODB_URI;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
const DOCTOR_REGISTRATION_CODE = process.env.DOCTOR_REGISTRATION_CODE || 'doctor-registration-code';
const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = process.env.SMTP_PORT;
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const SMS_ENABLED = process.env.SMS_ENABLED === 'true';
const SMS_SENDER = process.env.SMS_SENDER;
const SMS_API_KEY = process.env.SMS_API_KEY;
const availableSlots = ['08:00', '09:30', '11:00', '13:30', '15:00', '16:30'];

if (!MONGODB_URI) {
  console.error('Missing MONGODB_URI in environment');
  process.exit(1);
}

app.use(express.json());
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));

mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(async () => {
  console.log('Connected to MongoDB Atlas');
  await seedDoctors();
}).catch((err) => {
  console.error('MongoDB connection error:', err.message);
  process.exit(1);
});

async function seedDoctors() {
  const existingDoctors = await User.countDocuments({ role: 'doctor' });
  if (existingDoctors > 0) return;
  const doctors = [
    { name: 'Dr. Maya Patel', email: 'maya.patel@example.com', passwordHash: await bcrypt.hash('doctor123', 10), role: 'doctor', specialization: 'Dermatology', phone: '+15550001111' },
    { name: 'Dr. Amir Shah', email: 'amir.shah@example.com', passwordHash: await bcrypt.hash('doctor123', 10), role: 'doctor', specialization: 'Cardiology', phone: '+15550002222' },
    { name: 'Dr. Nia Green', email: 'nia.green@example.com', passwordHash: await bcrypt.hash('doctor123', 10), role: 'doctor', specialization: 'General practice', phone: '+15550003333' }
  ];

  await User.insertMany(doctors);
  console.log('Seeded sample doctor accounts');
}

function createToken(user) {
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      specialization: user.specialization || null,
      phone: user.phone || null
    },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
}

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Missing authorization token' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

function requireDoctor(req, res, next) {
  if (req.user?.role !== 'doctor') {
    return res.status(403).json({ message: 'Doctor access required' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}

function createTransporter() {
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });
}

async function sendEmail(to, subject, text, html) {
  const transporter = createTransporter();
  if (!transporter) {
    console.log(`Email not configured. Would send to ${to}: ${subject}`);
    console.log(text);
    return false;
  }

  try {
    await transporter.sendMail({
      from: SMTP_USER,
      to,
      subject,
      text,
      html,
    });
    return true;
  } catch (err) {
    console.error('Failed to send email:', err.message);
    return false;
  }
}

async function sendSms(to, message) {
  if (!SMS_ENABLED || !SMS_SENDER || !SMS_API_KEY) {
    console.log(`SMS not configured. Would send to ${to}: ${message}`);
    return false;
  }

  console.log(`Sending SMS to ${to}: ${message}`);
  return true;
}

async function sendAppointmentNotifications(appointment, patient, doctor) {
  const subject = `Appointment confirmed with ${doctor.name}`;
  const text = `Hello ${patient.name},\n\nYour appointment with ${doctor.name} (${doctor.specialization}) is confirmed for ${appointment.date} at ${appointment.time}.\n\nThanks,\nDocBook Team`;
  const html = `<p>Hello ${patient.name},</p><p>Your appointment with <strong>${doctor.name}</strong> (${doctor.specialization}) is confirmed for <strong>${appointment.date}</strong> at <strong>${appointment.time}</strong>.</p><p>Notes: ${appointment.notes || 'None'}</p><p>Thank you,<br />DocBook Team</p>`;

  const emailSent = await sendEmail(patient.email, subject, text, html);
  const smsSent = await sendSms(patient.phone || doctor.phone || 'unknown', `Appointment confirmed with ${doctor.name} on ${appointment.date} at ${appointment.time}`);
  return { emailSent, smsSent };
}

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role, specialization, phone, roleCode } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required' });
  }

  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long' });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return res.status(409).json({ message: 'Email already registered' });
  }

  const userRole = role === 'doctor' ? 'doctor' : 'user';
  if (userRole === 'doctor' && roleCode !== DOCTOR_REGISTRATION_CODE) {
    return res.status(403).json({ message: 'A valid doctor registration code is required' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    role: userRole,
    specialization: specialization || (userRole === 'doctor' ? 'General practice' : undefined),
    phone: phone?.trim() || undefined,
  });


  const token = createToken(user);
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role, specialization: user.specialization, phone: user.phone } });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long' });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const token = createToken(user);
  res.json({
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      specialization: user.specialization,
      phone: user.phone,
    }
  });
});

app.get('/api/profile', authenticate, async (req, res) => {
  res.json({ id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role });
});

app.get('/api/appointments', authenticate, async (req, res) => {
  if (req.user.role === 'doctor') {
    const appointments = await Appointment.find({ doctorId: req.user.id, status: 'Booked' })
      .populate('patientId', 'name email phone')
      .sort({ date: 1, time: 1 });
    return res.json(appointments);
  }

  // Return both booked and recently cancelled appointments to patients
  const appointments = await Appointment.find({ patientId: req.user.id, status: { $in: ['Booked', 'Canceled'] } })
    .populate('doctorId', 'name specialization email phone')
    .sort({ date: 1, time: 1 });
  res.json(appointments);
});

app.post('/api/appointments', authenticate, async (req, res) => {
  const { date, time, service, notes, doctorId } = req.body;
  if (!date || !time || !service || !doctorId) {
    return res.status(400).json({ message: 'Doctor, date, time, and service are required' });
  }

  // Prevent booking for past dates
  // (date-in-past check moved below to reuse a single `today` declaration)

  const doctor = await User.findOne({ _id: doctorId, role: 'doctor' });
  if (!doctor) {
    return res.status(404).json({ message: 'Selected doctor not found' });
  }

  const booked = await Appointment.findOne({ doctorId, date, time, status: 'Booked' });
  if (booked) {
    return res.status(409).json({ message: 'This slot is already booked' });
  }

  // prevent booking slots that are in the past or too soon for today
  const today = new Date().toISOString().split('T')[0];
  if (date < today) {
    return res.status(400).json({ message: 'Cannot book appointments in the past' });
  }

  if (date === today) {
    const now = new Date();
    const threshold = new Date(now.getTime() + 60 * 60 * 1000); // one hour from now
    const slotDate = new Date(`${date}T${time}:00`);
    if (slotDate < threshold) {
      return res.status(400).json({ message: 'Selected slot is too soon. Please choose a later time.' });
    }
  }

  const appointment = await Appointment.create({
    patientId: req.user.id,
    doctorId,
    service,
    date,
    time,
    notes: notes || '',
    status: 'Booked'
  });

  const patient = await User.findById(req.user.id);
  const notificationResult = await sendAppointmentNotifications(appointment, patient, doctor);
  appointment.confirmationSent = notificationResult.emailSent;
  appointment.smsSent = notificationResult.smsSent;
  await appointment.save();

  const appointmentWithDoctor = await Appointment.findById(appointment._id)
    .populate('doctorId', 'name specialization email phone');

  res.status(201).json(appointmentWithDoctor);
});

app.delete('/api/appointments/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const query = { _id: id };
  if (req.user.role === 'doctor') {
    query.doctorId = req.user.id;
  } else {
    query.patientId = req.user.id;
  }

  const appointment = await Appointment.findOne(query);
  if (!appointment) {
    return res.status(404).json({ message: 'Appointment not found' });
  }

  appointment.status = 'Canceled';
  await appointment.save();
  res.json({ message: 'Appointment canceled' });
});

app.get('/api/doctors', async (req, res) => {
  const { q, specialization } = req.query;
  const filter = { role: 'doctor' };
  if (q) {
    filter.$or = [
      { name: new RegExp(q, 'i') },
      { specialization: new RegExp(q, 'i') },
      { email: new RegExp(q, 'i') }
    ];
  }
  if (specialization) {
    filter.specialization = new RegExp(specialization, 'i');
  }

  const doctors = await User.find(filter).select('name specialization phone email').sort({ name: 1 });
  res.json(doctors.map((d) => ({ id: d._id, name: d.name, specialization: d.specialization, phone: d.phone, email: d.email })));
});

app.get('/api/doctors/:id/availability', async (req, res) => {
  const { id } = req.params;
  const { date } = req.query;
  if (!date) {
    return res.status(400).json({ message: 'Date is required' });
  }

  const doctor = await User.findOne({ _id: id, role: 'doctor' });
  if (!doctor) {
    return res.status(404).json({ message: 'Doctor not found' });
  }

  const bookings = await Appointment.find({ doctorId: id, date, status: 'Booked' }).select('time');
  const bookedTimes = bookings.map((item) => item.time);

  // Build availability and exclude already booked times
  let available = availableSlots.map((slot) => ({ time: slot, available: !bookedTimes.includes(slot) }));

  // If requested date is today, filter out slots that are too soon.
  const today = new Date().toISOString().split('T')[0];
  if (date === today) {
    const now = new Date();
    const threshold = new Date(now.getTime() + 60 * 60 * 1000); // one hour from now
    available = available.filter((s) => {
      const slotDate = new Date(`${date}T${s.time}:00`);
      return slotDate >= threshold && s.available;
    });
  }

  res.json({ doctor: { id: doctor._id, name: doctor.name, specialization: doctor.specialization }, date, availableSlots: available });
});

app.get('/api/doctor/appointments', authenticate, requireDoctor, async (req, res) => {
  const appointments = await Appointment.find({ doctorId: req.user.id, status: 'Booked' })
    .populate('patientId', 'name email phone')
    .sort({ date: 1, time: 1 });
  res.json(appointments);
});

app.get('/api/admin/appointments', authenticate, requireAdmin, async (req, res) => {
  const appointments = await Appointment.find().populate('patientId doctorId', 'name email specialization').sort({ createdAt: -1 });
  res.json(appointments);
});

app.use((req, res) => {
  res.status(404).json({ message: 'Endpoint not found' });
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
