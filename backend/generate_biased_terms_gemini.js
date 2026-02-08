// Script to generate an extensive biased terms JSON using Gemini API
// Requires GEMINI_API_KEY in your environment
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY not set in environment.');
  process.exit(1);
}

const prompt = `Generate a JSON object of at least 50 biased terms commonly found in workplace or performance reviews. Ensure diversity by including at least 8–10 terms each for gender, race/ethnicity, age, ability/disability, and communication/style bias. For each term, provide:
- type (e.g., gender, race, age, ability, style, etc.)
- suggestion (neutral alternative)
- baseSeverity (1-10, integer)
- impactPerOccurrence (integer, e.g., 1000-5000)
Return only a valid JSON object, with the term as the key.`;

async function fetchGeminiTerms() {
  const url = 'https://generativelanguage.googleapis.com/v1/models/gemini-2.5-pro:generateContent?key=AIzaSyAmxg59QLJvHFNlTh2lLjaoNQ4jYz8NEBU';
  const body = {
    contents: [{ parts: [{ text: prompt }] }]
  };
  try {
    const res = await axios.post(url, body);
    const text = res.data.candidates[0].content.parts[0].text;
    // Try to parse JSON from Gemini's response
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd === -1) throw new Error('No JSON found in response');
    const jsonString = text.slice(jsonStart, jsonEnd + 1);
    const terms = JSON.parse(jsonString);
    return terms;
  } catch (err) {
    console.error('Error fetching or parsing Gemini response:', err.message);
    process.exit(1);
  }
}

(async () => {
  const terms = await fetchGeminiTerms();
  const outPath = path.join(__dirname, 'biasedTerms.json');
  fs.writeFileSync(outPath, JSON.stringify(terms, null, 2));
  console.log('Generated biasedTerms.json with', Object.keys(terms).length, 'terms.');
})();
