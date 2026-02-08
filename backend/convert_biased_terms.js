// Run this script with: node convert_biased_terms.js
// It will read biasedTerms.json in the same directory and output a new file: biasedTerms_array.json

const fs = require('fs');
const path = require('path');

const inputPath = path.join(__dirname, 'biasedTerms.json');
const outputPath = path.join(__dirname, 'biasedTerms_array.json');

const raw = fs.readFileSync(inputPath, 'utf8');
const parsed = JSON.parse(raw);

if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
  // Preferred object format: convert to array of objects with 'term' property
  const arr = Object.entries(parsed).map(([term, rest]) => ({ term, ...rest }));
  fs.writeFileSync(outputPath, JSON.stringify(arr, null, 2), 'utf8');
  console.log(`Converted object format to array format. Output written to ${outputPath}`);
} else {
  console.log('Input is not in the preferred object format. No conversion performed.');
}
