const fs = require('fs');
const path = require('path');

// Load biased terms from JSON file (fallback to built-in list)
function loadBiasedTerms() {
	try {
		const p = path.join(__dirname, 'biasedTerms.json');
		if (fs.existsSync(p)) {
			const raw = fs.readFileSync(p, 'utf8');
			const parsed = JSON.parse(raw || '[]');
			if (Array.isArray(parsed) && parsed.length > 0) return parsed;
		}
	} catch (err) {
		console.warn('Could not load biasedTerms.json', err && err.message);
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

function analyzeTextForBias(text) {
	const terms = loadBiasedTerms();
	const lower = (text || '').toLowerCase();
	const flagged = [];
	let totalImpact = 0;
	let biasCount = 0;

	for (const t of terms) {
		const re = new RegExp(`\\b${escapeRegExp(t.term)}\\b`, 'gi');
		const matches = lower.match(re) || [];
		const count = matches.length;
		if (count > 0) {
			const impact = Math.round((t.impactPerOccurrence || 0) * count);
			flagged.push({ term: t.term, severity: t.baseSeverity || 5, suggestion: t.suggestion, impact, count });
			totalImpact += impact;
			biasCount += count;
		}
	}

	return { flaggedTerms: flagged, totalImpact, biasCount };
}

module.exports = { analyzeTextForBias };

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

module.exports = { analyzeTextForBias, neutralizeText, computeCompensationPrediction };

