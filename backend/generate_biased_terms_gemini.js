// Script to generate an extensive biased terms JSON using Gemini API
// Requires GEMINI_API_KEY in your environment
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
// Use a generally available model; adjust via GEMINI_MODEL if your key allows.
// Based on your ListModels response, gemini-2.5-flash is available.
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
if (!GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY not set in environment.');
  process.exit(1);
}

const prompt = `Generate a JSON object of at least 200 biased terms commonly found in workplace or performance reviews. Ensure diversity by including at least 8–10 terms each for gender, race/ethnicity, age, ability/disability, and communication/style bias. For each term, provide:
- type (e.g., gender, race, age, ability, style, etc.)
- suggestion (neutral alternative)
- baseSeverity (1-10, integer)
- impactPerOccurrence (integer, e.g., 1000-5000)
Return only a valid JSON object, with the term as the key.`;

async function fetchGeminiTerms() {
  // Use v1 endpoint (more permissive for public models)
  const url = `https://generativelanguage.googleapis.com/v1/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const body = {
    contents: [{ parts: [{ text: prompt }] }]
  };
  try {
    const res = await axios.post(url, body, {
      headers: { 'Content-Type': 'application/json' }
    });
    const text = res.data.candidates[0].content.parts[0].text;
    // Try to parse JSON from Gemini's response
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd === -1) throw new Error('No JSON found in response');
    const jsonString = text.slice(jsonStart, jsonEnd + 1);
    const terms = JSON.parse(jsonString);
    return terms;
  } catch (err) {
    const detail = err.response ? (err.response.data || err.response.statusText) : err.message;
    console.error('Error fetching or parsing Gemini response:', detail);
    process.exit(1);
  }
}

(async () => {
  const terms = await fetchGeminiTerms();
  const outPath = path.join(__dirname, 'biasedTerms.json');
  fs.writeFileSync(outPath, JSON.stringify(terms, null, 2));
  console.log('Generated biasedTerms.json with', Object.keys(terms).length, 'terms.');
})();
