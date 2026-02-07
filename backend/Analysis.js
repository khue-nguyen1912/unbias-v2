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

