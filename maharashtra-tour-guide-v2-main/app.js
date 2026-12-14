const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { allowedOrigins, trustProxyHops } = require('./config/env');
const { generalLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', trustProxyHops());

app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins(),
    credentials: true,
    exposedHeaders: ['X-Total-Count'],
  })
);
app.use(express.json({ limit: '1mb' }));

app.use(generalLimiter);

app.get('/', (req, res) => {
  res.json({ message: 'Maharashtra Tour Guide API Running' });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/guides', require('./routes/guides'));
app.use('/api/destinations', require('./routes/destinations'));
app.use('/api/favorites', require('./routes/favorites'));
app.use('/api/itineraries', require('./routes/itineraries'));
app.use('/api/uploads', require('./routes/uploads'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/admin', require('./routes/adminModeration'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api', require('./routes/reviews'));
app.use('/api/bookings', require('./routes/bookings'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
