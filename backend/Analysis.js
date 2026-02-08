const path = require('path');
const fs = require('fs');

// Load biased terms from JSON file (fallback to built-in list)
function loadBiasedTerms() {
	console.log('[unbias] loadBiasedTerms() called');
	console.log('[unbias] __dirname:', __dirname);
	try {
		console.log('[unbias] Step 1: Building file paths');
		const p = path.join(__dirname, 'biasedTerms.json');
		const pJson = p;
		const pArray = path.join(__dirname, 'biasedTerms_array.json');
		console.log('[unbias] pJson:', pJson);
		console.log('[unbias] pArray:', pArray);

		let chosenPath = null;
		console.log('[unbias] Step 2: Checking if files exist');
		if (fs.existsSync(pJson)) {
			console.log('[unbias] pJson exists!');
			chosenPath = pJson;
		} else if (fs.existsSync(pArray)) {
			console.log('[unbias] pArray exists!');
			chosenPath = pArray;
		}

		console.log('[unbias] chosenPath:', chosenPath);

		const pathToUse = chosenPath || p;
		if (fs.existsSync(pathToUse)) {
			console.log('[unbias] Step 3: Reading file...');
			const raw = fs.readFileSync(pathToUse, 'utf8');
			console.log('[unbias] Step 4: File read, length:', raw.length);
			console.log('[unbias] Step 5: Parsing JSON...');
			const parsed = JSON.parse(raw || '{}');
			console.log('[unbias] Step 6: JSON parsed, type:', typeof parsed, 'isArray:', Array.isArray(parsed));

			let arr = [];
			if (Array.isArray(parsed) && parsed.length > 0) {
				console.log('[unbias] Step 7a: Parsed is array');
				arr = parsed;
				console.log('[unbias] Loaded biased terms from', path.basename(chosenPath), '(array format):', arr.length, 'terms');
			} else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
				console.log('[unbias] Step 7b: Parsed is object');
				arr = Object.entries(parsed).map(([term, rest]) => ({ term, ...rest }));
				console.log('[unbias] Loaded biased terms from', path.basename(chosenPath), '(object format):', arr.length, 'terms');
			} else {
				console.log('[unbias] Step 7c: Parsed is neither valid array nor object');
				throw new Error(path.basename(chosenPath) + ' is not a valid array or object');
			}

			console.log('[unbias] Step 8: Normalizing terms...');
			arr = arr.map((t) => ({ ...t, term: (t.term || '').toString().trim() })).filter((t) => t.term && t.term.length);
			console.log('[unbias] Step 9: After normalization, arr.length:', arr.length);
			if (arr.length > 0) return arr;
		}
	} catch (err) {
		console.warn('[unbias] ERROR loading biased terms:', err && err.message);
		console.warn('[unbias] Error stack:', err && err.stack);
		console.log('[unbias] Using hardcoded biased terms list.');
	}

	return [
		{ term: 'aggressive', suggestion: 'assertive', baseSeverity: 7, impactPerOccurrence: 2500 },
		{ term: 'emotional', suggestion: 'expresses strong feelings', baseSeverity: 6, impactPerOccurrence: 2000 },
		{ term: 'difficult', suggestion: 'challenging', baseSeverity: 6, impactPerOccurrence: 1800 },
		{ term: 'stubborn', suggestion: 'resolute', baseSeverity: 5, impactPerOccurrence: 1500 },
		{ term: 'abrasive', suggestion: 'direct', baseSeverity: 7, impactPerOccurrence: 2200 },
	];
}

function escapeRegExp(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Analyze text for biased terms and return best-effort positional information.
// Accepts an optional second argument with OCR data (from tesseract.js) to map
// occurrences to OCR bounding boxes where available.
function analyzeTextForBias(text, options = {}) {
	console.log('[unbias] analyzeTextForBias called');
	const terms = loadBiasedTerms();
	console.log('[unbias] Terms loaded in analyzeTextForBias:', terms.length);
	const lower = (text || '').toLowerCase().replace(/\s+/g, ' ');
	console.log('[unbias] Normalized text (first 200 chars):', lower.slice(0, 200));
	console.log('[unbias] Does normalized text include "bossy"?', lower.includes('bossy'));
	console.log('[unbias] Does normalized text include "ambitious"?', lower.includes('ambitious'));
	const flagged = [];
	let totalImpact = 0;
	let biasCount = 0;

	// Normalize OCR words list if provided
	const ocrWords = (options.ocrData && Array.isArray(options.ocrData.words)) ? options.ocrData.words : null;

	// Helper to try map a character-range occurrence to an OCR bbox by matching words
	function findOcrBboxForOccurrence(termParts, ocrWords, charStart, charEnd) {
		if (!ocrWords || !ocrWords.length) return null;

		// Build simplified word texts for fuzzy matching
		const simplified = ocrWords.map((w) => ({
			text: (w.text || '').toString(),
			lower: ((w.text || '') + '').toLowerCase(),
			bbox: { x0: w.bbox ? w.bbox.x0 : w.bbox_x0 || w.x0 || 0, y0: w.bbox ? w.bbox.y0 : w.bbox_y0 || w.y0 || 0, x1: w.bbox ? w.bbox.x1 : w.bbox_x1 || w.x1 || 0, y1: w.bbox ? w.bbox.y1 : w.bbox_y1 || w.y1 || 0 },
			page: w.page || w.page_num || 0,
		}));

		// Attempt to find contiguous sequence of words that match termParts
		for (let i = 0; i < simplified.length; i++) {
			let matched = true;
			const boxes = [];
			for (let j = 0; j < termParts.length; j++) {
				const w = simplified[i + j];
				if (!w) { matched = false; break; }
				// Compare normalized forms; allow punctuation differences
				if (w.lower.replace(/[^a-z0-9]/g, '') !== termParts[j].replace(/[^a-z0-9]/g, '')) {
					matched = false;
					break;
				}
				boxes.push(w.bbox);
			}
			if (matched && boxes.length) {
				// merge boxes
				const merged = boxes.reduce((acc, b) => ({
					x0: Math.min(acc.x0, b.x0),
					y0: Math.min(acc.y0, b.y0),
					x1: Math.max(acc.x1, b.x1),
					y1: Math.max(acc.y1, b.y1),
				}), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
				return { bbox: merged, page: simplified[i].page };
			}
		}

		return null;
	}

		for (const t of terms) {
			const term = t.term || '';
			const termLower = term.toLowerCase();
			if (!termLower) continue;

			console.log(`[unbias] Testing term: "${termLower}"`);
			let regex;
			if (!term.includes(' ')) {
				regex = new RegExp(`\\b${escapeRegExp(termLower)}\\b`, 'gi');
			} else {
				regex = new RegExp(escapeRegExp(termLower), 'gi');
			}
			console.log(`[unbias] Regex for "${termLower}":`, regex);

			const occurrences = [];
			let match;
			while ((match = regex.exec(lower)) !== null) {
				const idx = match.index;
				const occ = { start: idx, end: idx + match[0].length };

				// Extract context (sentence containing the term)
				let context = '';
				if (idx !== -1) {
					const before = text.lastIndexOf('.', idx);
					const afterDot = text.indexOf('.', idx + 1);
					const afterQ = text.indexOf('?', idx + 1);
					const afterE = text.indexOf('!', idx + 1);
					let after = [afterDot, afterQ, afterE].filter(x => x !== -1);
					after = after.length ? Math.min(...after) : -1;
					context = text.substring(before + 1, after !== -1 ? after + 1 : undefined).trim();
				}
				occ.context = context;

				occ.suggestion = t.suggestion || `Describe specific behavior instead of calling them ${t.term}`;

				if (ocrWords) {
					const parts = termLower.split(/\s+/).filter(Boolean);
					const ocrMatch = findOcrBboxForOccurrence(parts, ocrWords, occ.start, occ.end);
					if (ocrMatch) {
						occ.ocr = true;
						occ.bbox = ocrMatch.bbox;
						occ.page = ocrMatch.page;
					} else {
						occ.ocr = false;
					}
				}

				occurrences.push(occ);
			}

			const count = occurrences.length;
			if (count > 0) {
				const impact = Math.round((t.impactPerOccurrence || 0) * count);
				occurrences.forEach(occ => {
					flagged.push({
						term: t.term,
						severity: t.baseSeverity || 5,
						suggestion: occ.suggestion,
						impact,
						context: occ.context,
						start: occ.start,
						end: occ.end,
						ocr: occ.ocr,
						bbox: occ.bbox,
						page: occ.page
					});
				});
				totalImpact += impact;
				biasCount += count;
			}
		}

		return { flaggedTerms: flagged, totalImpact, biasCount };
}
// Replace flagged biased terms in text with their suggested neutral wording
function neutralizeText(text) {
	const terms = loadBiasedTerms();
	let out = text || '';
	for (const t of terms) {
		const re = new RegExp(`\\b${escapeRegExp(t.term)}\\b`, 'gi');
		out = out.replace(re, (m) => {
			// preserve basic capitalization
			if (m[0] === m[0].toUpperCase()) {
				return (t.suggestion || '').replace(/^(.)/, (c) => c.toUpperCase());
			}
			return t.suggestion || '';
		});
	}
	return out;
}

// Given a salary and a set of flagged terms, estimate an expected raise penalty
// percent and the long-term compounding loss using FV = P * (1 + r)^n
function computeCompensationPrediction({ salary = 0, flaggedTerms = [], years = 10, marketReturn = 0.06 }) {
	// Estimate a raise-penalty percent per flagged term occurrence.
	// Heuristic: base 0.4% per occurrence scaled by severity/5.
	let penaltyPercent = 0;
	for (const t of flaggedTerms) {
		const severity = (t.severity || 5);
		const count = (t.count || 1);
		const perOcc = 0.004 * (severity / 5); // 0.4% * (severity/5)
		penaltyPercent += perOcc * count;
	}

	// Cap at a reasonable maximum (e.g., 15%) to avoid nonsense
	penaltyPercent = Math.min(penaltyPercent, 0.15);

	const annualSalaryDiff = salary * penaltyPercent; // immediate annual difference
	// Future value of that annual difference after n years at market return r
	const fv = annualSalaryDiff * Math.pow(1 + marketReturn, years);

	return {
		penaltyPercent, // e.g., 0.02 for 2%
		annualSalaryDiff,
		futureValueLoss: Math.round(fv),
		parameters: { salary, years, marketReturn },
	};
}

function getBiasedTerms() {
	return loadBiasedTerms();
}

module.exports = { analyzeTextForBias, neutralizeText, computeCompensationPrediction, getBiasedTerms };

