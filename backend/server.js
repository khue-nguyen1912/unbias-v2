require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./database');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { createWorker } = require('tesseract.js');
const mongoose = require('mongoose');

const { analyzeTextForBias, neutralizeText, computeCompensationPrediction, getBiasedTerms } = require('./Analysis');

const app = express();

app.use(cors());
app.use(express.json());

// Multer memory storage to accept PDF uploads in-memory
const upload = multer({ storage: multer.memoryStorage() });

// Parse uploaded PDF and return extracted text
app.post('/api/parse-pdf', upload.single('file'), async (req, res) => {
	try {
		console.log('/api/parse-pdf called');
		if (!req.file) {
			console.warn('No file uploaded');
			return res.status(400).json({ error: 'No file uploaded' });
		}
		console.log('Uploaded file:', { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size });
		const data = await pdfParse(req.file.buffer);
		let extracted = (data && data.text) ? data.text : '';

				// If no selectable text was found, fall back to OCR using tesseract.js
				let ocrResultSummary = null;
				if (!extracted || !extracted.trim()) {
			console.log('No selectable text found — falling back to OCR');
			// write buffer to a temp PDF file
			const tmpPath = path.join(os.tmpdir(), `upload-${Date.now()}.pdf`);
			await fs.promises.writeFile(tmpPath, req.file.buffer);

			const worker = createWorker();
			try {
				await worker.load();
				await worker.loadLanguage('eng');
				await worker.initialize('eng');
								const { data: ocrResult } = await worker.recognize(tmpPath);
								extracted = (ocrResult && ocrResult.text) ? ocrResult.text : '';
								// lightweight OCR summary: word count and whether words array exists
								if (ocrResult) {
									ocrResultSummary = { hasWords: Array.isArray(ocrResult.words), wordCount: (ocrResult.words && ocrResult.words.length) || 0 };
								}
			} catch (ocrErr) {
				console.error('OCR error (non-fatal):', ocrErr && (ocrErr.stack || ocrErr.message || ocrErr));
				// Do not throw here — return whatever text we were able to extract (may be empty).
				// Include a diagnostic field in the response so frontend can surface it if needed.
				// extracted remains whatever was parsed earlier (likely empty string)
			} finally {
				await worker.terminate().catch((e) => console.warn('Worker terminate error', e));
				// remove temp file
				await fs.promises.unlink(tmpPath).catch((e) => console.warn('Temp file unlink error', e));
			}
		}

	return res.json({ text: extracted, ocrAttempted: true, ocrSummary: ocrResultSummary });
	} catch (err) {
		console.error('PDF parse error', err && (err.stack || err.message || err));
		const msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
		return res.status(500).json({ error: msg });
	}
});

// Debug endpoint: returns detailed parse information + inline bias analysis for troubleshooting
app.post('/api/parse-pdf-debug', upload.single('file'), async (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
		const info = { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size };
		let parseResult = null;
		try {
			parseResult = await pdfParse(req.file.buffer);
		} catch (ppErr) {
			info.pdfParseError = ppErr && (ppErr.stack || ppErr.message || String(ppErr));
		}

		const text = (parseResult && parseResult.text) ? parseResult.text : '';
		const textPreview = text ? text.slice(0, 1000) : '';
		const textLength = text ? text.length : 0;

		// Run bias analysis inline for debugging visibility
		const analysis = analyzeTextForBias(text || '');

		return res.json({
			info,
			textLength,
			textPreview,
			pdfParseMeta: parseResult ? { nPages: parseResult.numpages, info: parseResult.info } : null,
			analysis,
		});
	} catch (err) {
		console.error('/api/parse-pdf-debug error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: err && (err.stack || err.message) ? (err.stack || err.message) : String(err) });
	}
});

app.get('/', (req, res) => {
	res.json({ status: 'ok', message: 'Backend running' });
});

// Biased terms catalog for frontend consumption
app.get('/api/biased-terms', (req, res) => {
	try {
		const terms = getBiasedTerms();
		res.json(terms);
	} catch (err) {
		console.error('/api/biased-terms error', err && (err.stack || err.message || err));
		res.status(500).json({ error: 'Failed to load biased terms' });
	}
});

// --- Auth endpoints ---
const User = require('./models/User');
const Folder = require('./models/Folder');
const jwt = require('jsonwebtoken');

// Optional dev fallback for auth when MongoDB is unavailable
// Default to allowing mock auth locally unless explicitly disabled by
// setting ALLOW_MOCK_AUTH to the string 'false'.
const ALLOW_MOCK_AUTH = process.env.ALLOW_MOCK_AUTH !== 'false';
const MOCK_USERS = {
	'ani@example.com': { id: '0', name: 'Ani', password: 'password123' },
	'annie@example.com': { id: '1', name: 'Annie', password: 'password123' },
	'alice@example.com': { id: '2', name: 'Alice', password: 'password123' },
	'bob@example.com': { id: '3', name: 'Bob', password: 'password123' },
	'carol@example.com': { id: '4', name: 'Carol', password: 'password123' },
};

const isMongoDConnected = () => mongoose.connection.readyState === 1;

const requireAuth = (req, res, next) => {
	const header = req.headers.authorization || '';
	const token = header.startsWith('Bearer ') ? header.slice(7) : null;
	if (!token) return res.status(401).json({ error: 'Missing auth token' });
	try {
		const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
		req.userId = decoded.userId;
		next();
	} catch (err) {
		return res.status(401).json({ error: 'Invalid auth token' });
	}
};

// Signup endpoint
app.post('/api/auth/signup', async (req, res) => {
	try {
		const { email, password, name } = req.body;
		if (!email || !password || !name) {
			return res.status(400).json({ error: 'Email, password, and name are required' });
		}

		const emailLower = email.toLowerCase();

		if (!isMongoDConnected()) {
			if (!ALLOW_MOCK_AUTH) {
				return res.status(503).json({ error: 'Database unavailable. Please try again shortly.' });
			}
			console.log('MongoDB not connected, using mock signup');
		} else {
			console.log('Using MongoDB for signup');
		}

		// Try MongoDB first if connected
		if (isMongoDConnected()) {
			console.log('Using MongoDB for signup');
			try {
				const existingUser = await User.findOne({ email: emailLower });
				if (existingUser) {
					return res.status(409).json({ error: 'User already exists' });
				}

				const user = new User({ email: emailLower, password, name });
				await user.save();

				const token = jwt.sign(
					{ userId: user._id, email: user.email },
					process.env.JWT_SECRET || 'secret',
					{ expiresIn: '7d' }
				);

				return res.status(201).json({
					id: user._id.toString(),
					email: user.email,
					name: user.name,
					token,
				});
			} catch (dbErr) {
				console.warn('MongoDB operation failed, trying mock signup:', dbErr && dbErr.message);
				// Fall through to mock mode
			}
		}

		if (ALLOW_MOCK_AUTH) {
			if (MOCK_USERS[emailLower]) {
				return res.status(409).json({ error: 'User already exists' });
			}

			const newMockUserId = String(Object.keys(MOCK_USERS).length + 1);
			MOCK_USERS[emailLower] = { id: newMockUserId, name, password };

			const token = jwt.sign(
				{ userId: newMockUserId, email: emailLower },
				process.env.JWT_SECRET || 'secret',
				{ expiresIn: '7d' }
			);

			return res.status(201).json({
				id: newMockUserId,
				email: emailLower,
				name,
				token,
			});
		}

		return res.status(503).json({ error: 'Database unavailable. Please try again shortly.' });
	} catch (err) {
		console.error('/api/auth/signup error', err && (err.stack || err.message || err));
		res.status(500).json({ error: err && err.message ? err.message : 'Signup failed' });
	}
});

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
	try {
		const { email, password } = req.body;
		if (!email || !password) {
			return res.status(400).json({ error: 'Email and password are required' });
		}

		const emailLower = email.toLowerCase();

		if (!isMongoDConnected()) {
			if (!ALLOW_MOCK_AUTH) {
				return res.status(503).json({ error: 'Database unavailable. Please try again shortly.' });
			}
			console.log('MongoDB not connected, using mock authentication');
		} else {
			console.log('Using MongoDB for login');
		}

		// Try MongoDB first if connected
		if (isMongoDConnected()) {
			console.log('Using MongoDB for login');
			try {
				const user = await Promise.race([
					User.findOne({ email: emailLower }),
					new Promise((_, reject) => 
						setTimeout(() => reject(new Error('Database query timeout')), 10000)
					)
				]);

				if (!user) {
					return res.status(401).json({ error: 'Invalid email or password' });
				}

				const isPasswordValid = await user.comparePassword(password);
				if (!isPasswordValid) {
					return res.status(401).json({ error: 'Invalid email or password' });
				}

				const token = jwt.sign(
					{ userId: user._id, email: user.email },
					process.env.JWT_SECRET || 'secret',
					{ expiresIn: '7d' }
				);

				return res.json({
					id: user._id.toString(),
					email: user.email,
					name: user.name,
					token,
				});
			} catch (dbErr) {
				console.warn('MongoDB query failed, trying mock auth:', dbErr && dbErr.message);
				// Fall through to mock auth below
			}
		}

		if (ALLOW_MOCK_AUTH) {
			const mockUser = MOCK_USERS[emailLower];
			if (mockUser && mockUser.password === password) {
				const token = jwt.sign(
					{ userId: mockUser.id, email: emailLower },
					process.env.JWT_SECRET || 'secret',
					{ expiresIn: '7d' }
				);

				return res.json({
					id: mockUser.id,
					email: emailLower,
					name: mockUser.name,
					token,
				});
			}
		}

		return res.status(401).json({ error: 'Invalid email or password' });
	} catch (err) {
		console.error('/api/auth/login error', err && (err.stack || err.message || err));
		res.status(500).json({ error: err && err.message ? err.message : 'Login failed' });
	}
});

// Logout endpoint (client can just discard token, but keeping for completeness)
app.post('/api/auth/logout', (req, res) => {
	res.json({ message: 'Logged out' });
});

// --- Folder & Document endpoints ---
app.get('/api/folders', requireAuth, async (req, res) => {
	try {
		if (!isMongoDConnected()) {
			return res.status(503).json({ error: 'Database unavailable' });
		}
		const folders = await Folder.find({ userId: String(req.userId) }).sort({ updatedAt: -1 }).lean();
		return res.json({ folders });
	} catch (err) {
		console.error('List folders error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: 'Failed to fetch folders' });
	}
});

app.post('/api/folders', requireAuth, async (req, res) => {
	try {
		if (!isMongoDConnected()) {
			return res.status(503).json({ error: 'Database unavailable' });
		}
		const name = String(req.body?.name || '').trim();
		if (!name) return res.status(400).json({ error: 'Folder name is required' });

		const userId = String(req.userId);
		const existing = await Folder.findOne({ userId, name });
		if (existing) return res.json({ folder: existing });

		const folder = await Folder.create({ userId, name, documents: [] });
		return res.status(201).json({ folder });
	} catch (err) {
		console.error('Create folder error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: 'Failed to create folder' });
	}
});

app.post('/api/folders/:folderId/documents', requireAuth, async (req, res) => {
	try {
		if (!isMongoDConnected()) {
			return res.status(503).json({ error: 'Database unavailable' });
		}
		const { folderId } = req.params;
		const { name, size, updatedAt, extractedText, analysis } = req.body || {};
		if (!name || !size || !updatedAt) {
			return res.status(400).json({ error: 'Missing document fields' });
		}

		const folder = await Folder.findOne({ _id: folderId, userId: String(req.userId) });
		if (!folder) return res.status(404).json({ error: 'Folder not found' });

		folder.documents.unshift({
			name: String(name),
			size: String(size),
			updatedAt: String(updatedAt),
			extractedText: extractedText ? String(extractedText) : undefined,
			analysis: analysis || undefined,
		});

		await folder.save();
		const saved = folder.documents[0];
		return res.status(201).json({ document: saved });
	} catch (err) {
		console.error('Save document error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: 'Failed to save document' });
	}
});

const start = async () => {
	await connectDB();
	const basePort = parseInt(process.env.PORT || '5000', 10);

	// Try a sequence of ports in case the default is already in use.
	for (let i = 0; i < 10; i++) {
		const tryPort = basePort + i;
    
    const serverStarted = await new Promise((resolve, reject) => {
      const server = app.listen(tryPort, () => {
        console.log(`🚀 Server listening on port ${tryPort}`);
        resolve(true);
      });

      server.on('error', (err) => {
        if (err && err.code === 'EADDRINUSE') {
          console.warn(`Port ${tryPort} in use, trying next port...`);
          reject(new Error('EADDRINUSE'));
        } else {
          console.error('Server error', err && (err.stack || err.message || err));
          reject(err);
        }
      });
    }).catch((err) => {
      if (err.message === 'EADDRINUSE') return false;
      throw err;
    });

    if (serverStarted) return; // Server started successfully
  }

  console.error('Could not find an available port in range. Please free a port or set PORT to a different value.');
  process.exit(1);
};

start().catch((err) => {
  console.error('Failed to start server', err && (err.stack || err.message || err));
  process.exit(1);
});

// --- Analysis endpoints (save, list, stats) ---
const AnalysisModel = require('./models/AnalysisModel');

// Analyze + save
app.post('/api/analyze', upload.single('file'), async (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

		// parse PDF (reuse logic similar to /api/parse-pdf)
		let extracted = '';
		try {
			const data = await pdfParse(req.file.buffer);
			extracted = (data && data.text) ? data.text : '';
		} catch (e) {
			extracted = '';
		}

				let ocrResultForAnalysis = null;
				if (!extracted || !extracted.trim()) {
			// fallback OCR
			const tmpPath = path.join(os.tmpdir(), `upload-${Date.now()}.pdf`);
			await fs.promises.writeFile(tmpPath, req.file.buffer);
			const worker = createWorker();
			try {
				await worker.load();
				await worker.loadLanguage('eng');
				await worker.initialize('eng');
						const { data: ocrResult } = await worker.recognize(tmpPath);
						extracted = (ocrResult && ocrResult.text) ? ocrResult.text : '';
						// keep the OCR result object for analysis mapping (words + boxes)
						ocrResultForAnalysis = ocrResult;
			} catch (ocrErr) {
				console.warn('OCR failed during analyze', ocrErr && ocrErr.message);
			} finally {
				await worker.terminate().catch(() => {});
				await fs.promises.unlink(tmpPath).catch(() => {});
			}
		}

				// Pass OCR word-level data to the analyzer when available so it can attempt
				// to map found terms to OCR bounding boxes (best-effort).
				const analysisResult = analyzeTextForBias(extracted || '', { ocrData: ocrResultForAnalysis });

		const userId = req.headers['x-user-id'] || null;

		// Build neutralized text for suggestions
		const neutralized = neutralizeText(extracted || '');

		// If caller supplied salary info in the request body, compute compensation prediction
		const suppliedSalary = req.body && req.body.salary ? Number(req.body.salary) : null;
		const years = req.body && req.body.years ? Number(req.body.years) : 10;
		const marketReturn = req.body && req.body.marketReturn ? Number(req.body.marketReturn) : 0.06;

		let compensationPrediction = null;
		if (suppliedSalary && suppliedSalary > 0) {
			compensationPrediction = computeCompensationPrediction({ salary: suppliedSalary, flaggedTerms: analysisResult.flaggedTerms, years, marketReturn });
		}

		const doc = new AnalysisModel({
			userId,
			originalText: extracted || '',
			flaggedTerms: analysisResult.flaggedTerms,
			totalImpact: analysisResult.totalImpact,
			biasCount: analysisResult.biasCount,
			neutralizedText: neutralized,
			predictedPenaltyPercent: compensationPrediction ? compensationPrediction.penaltyPercent : undefined,
			predictedFutureValueLoss: compensationPrediction ? compensationPrediction.futureValueLoss : undefined,
			suggestedSalaryBand: compensationPrediction ? { currentSalary: suppliedSalary, estimatedAnnualLoss: compensationPrediction.annualSalaryDiff } : undefined,
			department: req.body && req.body.department ? req.body.department : undefined,
			managerId: req.body && req.body.managerId ? req.body.managerId : undefined,
			subjectGender: req.body && req.body.subjectGender ? req.body.subjectGender : undefined,
		});

		await doc.save({ maxTimeMS: 30000 }).catch(err => {
			console.warn('Analysis save timed out or failed:', err && err.message);
		});

		return res.json({ analysisId: doc._id, originalText: doc.originalText, flaggedTerms: doc.flaggedTerms, totalImpact: doc.totalImpact, biasCount: doc.biasCount, neutralizedText: doc.neutralizedText, predictedPenaltyPercent: doc.predictedPenaltyPercent, predictedFutureValueLoss: doc.predictedFutureValueLoss });
	} catch (err) {
		console.error('/api/analyze error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: err && err.message ? err.message : 'Analyze failed' });
	}
});

// Get analyses (optionally filtered by userId)
app.get('/api/analyses', async (req, res) => {
	try {
		const userId = req.query.userId || req.headers['x-user-id'] || null;
		const filter = {};
		if (userId) filter.userId = String(userId);
		const analyses = await AnalysisModel.find(filter).sort({ createdAt: -1 }).limit(200).lean();
		res.json({ analyses });
	} catch (err) {
		console.error('/api/analyses error', err && (err.stack || err.message || err));
		res.status(500).json({ error: 'Failed to fetch analyses' });
	}
});

// Stats
app.get('/api/stats', async (req, res) => {
	try {
		const totalAnalyses = await AnalysisModel.countDocuments();
		const agg = await AnalysisModel.aggregate([
			{ $group: { _id: null, totalImpact: { $sum: '$totalImpact' }, totalBiasedTerms: { $sum: '$biasCount' } } }
		]);
		const totals = agg[0] || { totalImpact: 0, totalBiasedTerms: 0 };
		res.json({ totalAnalyses, totalImpact: totals.totalImpact, totalBiasedTerms: totals.totalBiasedTerms, averageImpactPerReview: totalAnalyses ? Math.round(totals.totalImpact / totalAnalyses) : 0 });
	} catch (err) {
		console.error('/api/stats error', err && (err.stack || err.message || err));
		res.status(500).json({ error: 'Failed to compute stats' });
	}
});

// Predict compensation loss from a given text + salary
app.post('/api/predict-compensation', express.json(), async (req, res) => {
	try {
		const { text, salary = 0, years = 10, marketReturn = 0.06 } = req.body || {};
		if (!text) return res.status(400).json({ error: 'text is required' });
		const analysis = analyzeTextForBias(text || '');
		const prediction = computeCompensationPrediction({ salary: Number(salary) || 0, flaggedTerms: analysis.flaggedTerms, years: Number(years) || 10, marketReturn: Number(marketReturn) || 0.06 });
		return res.json({ analysis, prediction });
	} catch (err) {
		console.error('/api/predict-compensation error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: 'Failed to predict compensation' });
	}
});

// Simple raise simulator endpoint: given current salary and predicted penalty percent, estimate salary bands
app.post('/api/raise-simulate', express.json(), async (req, res) => {
	try {
		const { currentSalary = 0, penaltyPercent = 0 } = req.body || {};
		const cs = Number(currentSalary) || 0;
		const p = Number(penaltyPercent) || 0;
		const neutralizedSalary = Math.round(cs * (1 + p));
		const low = Math.round(neutralizedSalary * 0.95);
		const high = Math.round(neutralizedSalary * 1.05);
		return res.json({ currentSalary: cs, penaltyPercent: p, neutralizedSalary, suggestedBand: { low, mid: neutralizedSalary, high } });
	} catch (err) {
		console.error('/api/raise-simulate error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: 'Raise simulation failed' });
	}
});

// Department audit: aggregate analyses by manager and optionally by subjectGender
app.get('/api/department/audit', async (req, res) => {
	try {
		const department = req.query.department;
		if (!department) return res.status(400).json({ error: 'department query param required' });

		const match = { department: String(department) };
		const agg = await AnalysisModel.aggregate([
			{ $match: match },
			{ $unwind: { path: '$flaggedTerms', preserveNullAndEmptyArrays: true } },
			{ $group: { _id: { managerId: '$managerId', subjectGender: '$subjectGender' }, avgBiasCount: { $avg: '$biasCount' }, totalAnalyses: { $sum: 1 }, totalFlagged: { $sum: { $ifNull: ['$flaggedTerms.count', 0] } } } },
			{ $group: { _id: '$_id.managerId', genders: { $push: { gender: '$_id.subjectGender', avgBiasCount: '$avgBiasCount', totalAnalyses: '$totalAnalyses', totalFlagged: '$totalFlagged' } }, managerId: { $first: '$_id.managerId' } } },
		]).exec();

		return res.json({ department, managers: agg });
	} catch (err) {
		console.error('/api/department/audit error', err && (err.stack || err.message || err));
		return res.status(500).json({ error: 'Department audit failed' });
	}
});
