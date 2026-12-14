// Usage:
//   npm run seed        -> creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD
//   npm run seed:destinations -> also loads the starter destinations (safe in production)
//   npm run seed:demo   -> admin + destinations + demo guides + a demo tourist (never in production)
const { validateEnv } = require('../config/env');
validateEnv();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Destination = require('../models/Destination');
const destinations = require('../data/destinations');

const demo = process.argv.includes('--demo');
const withDestinations = demo || process.argv.includes('--destinations');

const demoGuides = [
  { name: 'Rohan Patil', email: 'rohan@demo.local', location: 'Pune', speciality: 'Forts & Maratha History', experience: 8, bio: 'Trek-and-history walks around Sinhagad, Rajgad and Shaniwar Wada.', languages: ['Marathi', 'Hindi', 'English'], pricePerDay: 2500 },
  { name: 'Sneha Kulkarni', email: 'sneha@demo.local', location: 'Aurangabad', speciality: 'Ajanta & Ellora Caves', experience: 12, bio: 'Licensed guide for the cave temples and Daulatabad Fort.', languages: ['Marathi', 'Hindi', 'English', 'German'], pricePerDay: 3500 },
  { name: 'Imran Shaikh', email: 'imran@demo.local', location: 'Mumbai', speciality: 'Heritage & Street Food', experience: 6, bio: 'Colaba to CST heritage walks, then the best vada pav in the city.', languages: ['Hindi', 'English', 'Urdu'], pricePerDay: 3000 },
  { name: 'Meera Joshi', email: 'meera@demo.local', location: 'Mahabaleshwar', speciality: 'Nature & Wildlife', experience: 5, bio: 'Sahyadri viewpoints, waterfalls and birdwatching trails.', languages: ['Marathi', 'English'], pricePerDay: 2000 },
];

async function run() {
  await connectDB();

  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env to create the admin account');
    process.exit(1);
  }
  const email = ADMIN_EMAIL.toLowerCase();
  if (await User.findOne({ email })) {
    console.log(`Admin already exists: ${email}`);
  } else {
    await User.create({ name: 'Administrator', email, password: ADMIN_PASSWORD, role: 'admin' });
    console.log(`Admin created: ${email}`);
  }

  if (withDestinations) {
    const admin = await User.findOne({ email });
    for (const d of destinations) {
      // Skip existing ones by name so re-running never overwrites an admin's edits
      if (await Destination.findOne({ name: d.name })) continue;
      await Destination.create({ ...d, createdBy: admin._id });
      console.log(`Created destination: ${d.name}`);
    }
  }

  if (demo) {
    if (process.env.NODE_ENV === 'production') {
      console.error('Refusing to seed demo data in production');
      process.exit(1);
    }
    const password = 'Demo@1234';
    const people = [
      ...demoGuides.map((g) => ({ ...g, role: 'guide', password })),
      { name: 'Demo Tourist', email: 'tourist@demo.local', role: 'tourist', password },
    ];
    for (const p of people) {
      if (await User.findOne({ email: p.email })) continue;
      await User.create(p);
      console.log(`Created ${p.role}: ${p.email}`);
    }
    console.log(`Demo accounts use password: ${password}`);
  }

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
