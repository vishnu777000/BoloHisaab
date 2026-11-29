/**
 * BoloHisaab Backend Server Entry Point
 */
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('./config/config');
const { initializeDatabase } = require('./config/database');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

// Initialize database
initializeDatabase();

const app = express();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: [config.cors.origin, 'http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

// Body parsing
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'BoloHisaab API',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

// Mount routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/work-entries', require('./routes/workEntries'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/advances', require('./routes/advances'));
app.use('/api/employers', require('./routes/employers'));
app.use('/api/acknowledgements', require('./routes/acknowledgements'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/voice', require('./routes/voice'));
app.use('/api/demo', require('./routes/demo'));
app.use('/api/notifications', require('./routes/notifications'));

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = config.port;
app.listen(PORT, () => {
  console.log(`🚀 BoloHisaab server running on http://localhost:${PORT}`);
});

module.exports = app;
