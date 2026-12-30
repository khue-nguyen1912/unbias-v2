const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const axios = require('axios');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const upload = multer({ storage: multer.memoryStorage() });

const connectDB = require('./database');
const User = require('./models/User');
const Analysis = require('./models/AnalysisModel');
const RewriteEvent = require('./models/RewriteEvent');
const { requireAuth } = require('./middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

// Connect to your MongoDB Atlas cluster
connectDB();

const isDbConnected = () => mongoose.connection.readyState === 1;
const ALLOW_MOCK = process.env.ALLOW_MOCK_AUTH === 'true';

function signToken(userId) {
  return jwt.sign({ userId: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

// 1. Health & Persistence Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    mongoConnected: isDbConnected(),
    dbName: mongoose.connection.name || null,
    mockAuthEnabled: ALLOW_MOCK,
  });
});

// 2. Signup (Persisted in MongoDB)
app.post('/api/auth/signup', async (req, res) => {
  try {
    if (!isDbConnected() && !ALLOW_MOCK) {
      return res.status(503).json({ error: 'Database unavailable. Check MONGODB_URI.' });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: 'JWT_SECRET is missing in backend/.env' });
    }

    const { email, password, name } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'name, email, and password are required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const user = await User.create({
      name,
      email,
      password,
    });

    const token = signToken(user._id);
    res.status(201).json({
      id: user._id,
      email: user.email,
      name: user.name,
      token,
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: err.message || 'Internal server error during signup' });
  }
});

// 3. Login (Verified against MongoDB)
app.post('/api/auth/login', async (req, res) => {
  try {
    if (!isDbConnected() && !ALLOW_MOCK) {
      return res.status(503).json({ error: 'Database unavailable. Check MONGODB_URI.' });
    }

    const { email, password } = req.body;
    const user = await User.findOne({ email: (email || '').toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await user.comparePassword(password || '');
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken(user._id);
    res.json({
      id: user._id,
      email: user.email,
      name: user.name,
      token,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: err.message || 'Internal server error during login' });
  }
});

// 4. Protected Current-User Check
app.get('/api/auth/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId).select('-password');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// 5. Log Rewrite Decision (Matches backend/models/RewriteEvent.js)
app.post('/api/rewrite-events', requireAuth, async (req, res) => {
  try {
    const { analysisId, term, biasCategory, severity, detectionSource, status, finalText } = req.body;
    if (!analysisId || !term || !status) {
      return res.status(400).json({ error: 'analysisId, term, and status are required' });
    }

    const event = await RewriteEvent.create({
      userId: req.userId,
      analysisId,
      term,
      biasCategory: biasCategory || 'implicit_bias',
      severity: severity || 5,
      detectionSource: detectionSource || 'gemini',
      status,
      finalText: finalText || '',
    });

    res.status(201).json(event);
  } catch (err) {
    console.error('RewriteEvent error:', err);
    res.status(500).json({ error: err.message || 'Failed to log rewrite event' });
  }
});

// 6. List User's Saved Analyses
app.get('/api/analyses', requireAuth, async (req, res) => {
  const analyses = await Analysis.find({ userId: req.userId }).sort({ createdAt: -1 });
  res.json({ analyses });
});

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

app.post('/api/analyze', requireAuth, upload.single('file'), async (req, res) => {
  try {
    let { text, roleBand, department, subjectGender } = req.body;

    if (req.file) {
      if (
        req.file.mimetype === 'application/pdf' ||
        req.file.originalname.toLowerCase().endsWith('.pdf')
      ) {
        const parsed = await pdfParse(req.file.buffer);
        text = parsed.text;
      } else {
        text = req.file.buffer.toString('utf-8');
      }
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'text or readable PDF file is required' });
    }

    const fastApiUrl = process.env.FASTAPI_URL || 'http://127.0.0.1:8000';
    const aiRes = await axios.post(`${fastApiUrl}/analyze`, {
      text,
      role_band: roleBand || 'mid',
    });

    const data = aiRes.data;

    const saved = await Analysis.create({
      userId: req.userId,
      originalText: text,
      flaggedTerms: data.flaggedTerms || [],
      biasCount: data.biasCount || 0,
      department: department || undefined,
      subjectGender: subjectGender || 'unknown',
      baseSalary: data.baseSalary,
      predictedPenaltyPercent: data.cappedPenaltyPct,
      annualWageGapAtRisk: data.annualWageGapAtRisk,
      predictedFutureValueLoss: data.tenYearCumulativeImpact,
      totalImpact: data.annualWageGapAtRisk,
    });

    res.status(201).json({
      analysisId: saved._id,
      originalText: text,
      ...data,
    });
  } catch (err) {
    console.error('Analyze error:', err.response?.data || err.message);
    res.status(500).json({ error: err.response?.data?.detail || err.message });
  }
});

function buildTwoLayerRisk(weightedSeverityScore, assumptions = {}) {
  const score = Math.max(0, Number(weightedSeverityScore) || 0);
  const baseSalary = Number(assumptions.baseSalary) || 120000;
  const horizonYears = Number(assumptions.horizonYears) || 7;
  const baselineGrowthRate = Number(assumptions.baselineGrowthRate) || 0.05;
  const discountRate = Number(assumptions.discountRate) || 0.07;
  const replacementMultiplier = Number(assumptions.replacementMultiplier) || 1.0;
  const cohortSize = Number(assumptions.cohortSize) || 25;
  const cohortPrevalenceRate = Number(assumptions.cohortPrevalenceRate) || 0.30;

  const penaltyRate = Math.min(0.06, score * 0.005);
  const lockedBiasPenaltyPct = Number((penaltyRate * 100).toFixed(1));
  const incrementalAttritionProb = Math.min(0.35, score * 0.025);
  const promotionDelayYears = Number((score * 0.12).toFixed(2));
  const riskTier =
    score === 0 ? 'Low' : score <= 4 ? 'Moderate' : score <= 8 ? 'High' : 'Critical';

  const biasedGrowthRate = Math.max(0, baselineGrowthRate - penaltyRate);
  const expectedTurnoverCostPerSeat = Math.round(
    baseSalary * replacementMultiplier * incrementalAttritionProb
  );
  const affectedSeats = cohortSize * cohortPrevalenceRate;

  const trajectory = [];
  let cumulativeGap = 0;
  let cumulativeNpvLoss = 0;

  for (let t = 0; t <= horizonYears; t++) {
    const baseline = Math.round(baseSalary * Math.pow(1 + baselineGrowthRate, t));
    const biasAdjusted = Math.round(baseSalary * Math.pow(1 + biasedGrowthRate, t));
    const annualGap = baseline - biasAdjusted;
    if (t > 0) {
      cumulativeGap += annualGap;
      cumulativeNpvLoss += annualGap / Math.pow(1 + discountRate, t);
    }
    trajectory.push({ year: t, baseline, biasAdjusted, annualGap, cumulativeGap });
  }

  const endPoint = trajectory[trajectory.length - 1];
  const annualWageGap = trajectory[1]?.annualGap ?? 0;
  const promotionDragCost = Math.round(baseSalary * 0.12 * promotionDelayYears);

  return {
    weightedSeverityScore: score,
    riskTier,
    lockedBiasPenaltyPct,
    individual: {
      annualWageGap,
      promotionDelayYears,
      promotionDragCost,
      cumulativeNpvLoss: Math.round(cumulativeNpvLoss),
      baselineEndSalary: endPoint.baseline,
      biasEndSalary: endPoint.biasAdjusted,
      endYearGap: endPoint.annualGap,
      trajectory,
    },
    company: {
      incrementalAttritionProb,
      expectedTurnoverCostPerSeat,
      cohortAnnualizedExposure: Math.round(
        affectedSeats * (annualWageGap + expectedTurnoverCostPerSeat)
      ),
      cohortHorizonExposure: Math.round(
        affectedSeats * (cumulativeNpvLoss + expectedTurnoverCostPerSeat)
      ),
    },
  };
}

app.post('/api/analyze', requireAuth, upload.single('file'), async (req, res) => {
  try {
    let { text, roleBand, department, subjectGender, baseSalary, horizonYears, cohortSize } = req.body;

    if (req.file) {
      if (
        req.file.mimetype === 'application/pdf' ||
        req.file.originalname.toLowerCase().endsWith('.pdf')
      ) {
        const parsed = await pdfParse(req.file.buffer);
        text = parsed.text;
      } else {
        text = req.file.buffer.toString('utf-8');
      }
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Text or readable PDF file is required' });
    }

    const fastApiUrl = (process.env.FASTAPI_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const aiRes = await axios.post(`${fastApiUrl}/analyze`, {
      text,
      role_band: roleBand || 'mid',
    });

    const data = aiRes.data;
    const weightedSeverityScore =
      data.weightedSeverityScore ??
      data.totalSeverity ??
      (Array.isArray(data.flaggedTerms)
        ? data.flaggedTerms.reduce((sum, item) => sum + (Number(item.severity) || 2), 0)
        : 0);

    const financialRisk = buildTwoLayerRisk(weightedSeverityScore, {
      baseSalary,
      horizonYears,
      cohortSize,
    });

    const saved = await Analysis.create({
      userId: req.userId,
      originalText: text,
      flaggedTerms: data.flaggedTerms || [],
      biasCount: data.biasCount || (data.flaggedTerms ? data.flaggedTerms.length : 0),
      department: department || undefined,
      subjectGender: subjectGender || 'unknown',
      baseSalary: Number(baseSalary) || 120000,
      predictedPenaltyPercent: financialRisk.lockedBiasPenaltyPct,
      annualWageGapAtRisk: financialRisk.individual.annualWageGap,
      predictedFutureValueLoss: financialRisk.individual.cumulativeNpvLoss,
      totalImpact: financialRisk.company.cohortAnnualizedExposure,
    });

    res.status(201).json({
      analysisId: saved._id,
      originalText: text,
      ...data,
      weightedSeverityScore,
      financialRisk,
    });
  } catch (err) {
    console.error('Analyze error:', err.response?.data || err.message);
    res.status(err.response?.status || 500).json({
      error: err.response?.data?.detail || err.message,
    });
  }
});

app.post('/api/predict-compensation', requireAuth, async (req, res) => {
  try {
    const {
      weightedSeverityScore = 0,
      baseSalary,
      horizonYears,
      baselineGrowthRate,
      discountRate,
      replacementMultiplier,
      cohortSize,
      cohortPrevalenceRate,
    } = req.body;

    const financialRisk = buildTwoLayerRisk(weightedSeverityScore, {
      baseSalary,
      horizonYears,
      baselineGrowthRate,
      discountRate,
      replacementMultiplier,
      cohortSize,
      cohortPrevalenceRate,
    });

    res.json(financialRisk);
  } catch (err) {
    console.error('Predict compensation error:', err.message);
    res.status(500).json({ error: err.message });
  }
});