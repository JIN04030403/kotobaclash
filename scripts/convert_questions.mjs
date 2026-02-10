import { parse } from 'csv-parse/sync';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

// Required columns
const REQUIRED_COLUMNS = [
  'id', 'level', 'type', 'sentence_jp', 'target_text', 'target_occurrence',
  'choice1', 'choice2', 'choice3', 'choice4', 'correct_index',
  'meaning_en', 'meaning_fr', 'takeaway_en', 'takeaway_fr',
  'example_jp', 'example_en', 'example_fr',
  'more_en_1', 'more_fr_1', 'more_en_2', 'more_fr_2', 'tags'
];

// Valid levels
const VALID_LEVELS = ['N6', 'N5', 'N4', 'N3', 'N2', 'N1'];

// Valid types
const VALID_TYPES = ['reading', 'meaning', 'paraphrase', 'fill_word', 'fill_particle', 'kanji'];

// Output directory
const OUTPUT_DIR = join(projectRoot, 'public', 'data');

// Ensure output directory exists
mkdirSync(OUTPUT_DIR, { recursive: true });

// Read CSV file
const csvPath = join(projectRoot, 'data', 'questions.csv');
console.log(`Reading CSV from: ${csvPath}`);

let csvContent;
try {
  csvContent = readFileSync(csvPath, 'utf-8');
} catch (error) {
  console.error(`ERROR: Failed to read CSV file: ${error.message}`);
  process.exit(1);
}

// Parse CSV
let records;
try {
  records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true
  });
} catch (error) {
  console.error(`ERROR: Failed to parse CSV: ${error.message}`);
  process.exit(1);
}

if (records.length === 0) {
  console.error('ERROR: CSV file is empty or has no data rows');
  process.exit(1);
}

// Validate columns
const firstRecord = records[0];
const csvColumns = Object.keys(firstRecord);
const missingColumns = REQUIRED_COLUMNS.filter(col => !csvColumns.includes(col));

if (missingColumns.length > 0) {
  console.error(`ERROR: Missing required columns: ${missingColumns.join(', ')}`);
  console.error(`Found columns: ${csvColumns.join(', ')}`);
  process.exit(1);
}

console.log(`✓ Found ${records.length} records`);
console.log(`✓ All required columns present`);

// Process records
const levelGroups = {
  N6: [],
  N5: [],
  N4: [],
  N3: [],
  N2: [],
  N1: []
};

let convertedCorrectIndexCount = 0;
let invalidRecords = [];

records.forEach((record, index) => {
  const rowNum = index + 2; // +2 because index is 0-based and we skip header
  
  // Validate level
  const level = record.level?.trim();
  if (!VALID_LEVELS.includes(level)) {
    invalidRecords.push(`Row ${rowNum}: Invalid level "${level}". Must be one of: ${VALID_LEVELS.join(', ')}`);
    return;
  }
  
  // Validate type
  const type = record.type?.trim();
  if (!VALID_TYPES.includes(type)) {
    invalidRecords.push(`Row ${rowNum}: Invalid type "${type}". Must be one of: ${VALID_TYPES.join(', ')}`);
    return;
  }
  
  // Validate and convert correct_index
  let correctIndex = record.correct_index?.trim();
  if (correctIndex === '' || correctIndex === undefined || correctIndex === null) {
    invalidRecords.push(`Row ${rowNum}: Missing correct_index`);
    return;
  }
  
  const correctIndexNum = parseInt(correctIndex, 10);
  if (isNaN(correctIndexNum)) {
    invalidRecords.push(`Row ${rowNum}: Invalid correct_index "${correctIndex}". Must be a number`);
    return;
  }
  
  // Convert 1-4 to 0-3 if needed
  if (correctIndexNum >= 1 && correctIndexNum <= 4) {
    record.correct_index = String(correctIndexNum - 1);
    convertedCorrectIndexCount++;
  } else if (correctIndexNum < 0 || correctIndexNum > 3) {
    invalidRecords.push(`Row ${rowNum}: Invalid correct_index "${correctIndex}". Must be 0-3 or 1-4`);
    return;
  } else {
    // Already 0-3, keep as is
    record.correct_index = String(correctIndexNum);
  }
  
  // Add to appropriate level group
  levelGroups[level].push(record);
});

// Report invalid records
if (invalidRecords.length > 0) {
  console.error(`\nERROR: Found ${invalidRecords.length} invalid record(s):`);
  invalidRecords.forEach(msg => console.error(`  ${msg}`));
  process.exit(1);
}

// Generate dataset version (YYYYMMDD)
const now = new Date();
const datasetVersion = now.getFullYear().toString() +
  String(now.getMonth() + 1).padStart(2, '0') +
  String(now.getDate()).padStart(2, '0');

// Output files
const outputFiles = {
  N6: 'n6.json',
  N5: 'n5.json',
  N4: 'n4.json',
  N3: 'n3.json',
  N2: 'n2.json',
  N1: 'n1_oni.json'
};

// Write level files
const levelStats = {};
for (const [level, file] of Object.entries(outputFiles)) {
  const questions = levelGroups[level];
  const outputPath = join(OUTPUT_DIR, file);
  
  writeFileSync(outputPath, JSON.stringify(questions, null, 2), 'utf-8');
  levelStats[level] = {
    file: file,
    count: questions.length
  };
  
  console.log(`✓ Generated ${file} with ${questions.length} questions`);
}

// Create manifest
const manifest = {
  dataset_version: datasetVersion,
  total: records.length,
  converted_correct_index_1to4_count: convertedCorrectIndexCount,
  levels: levelStats
};

const manifestPath = join(OUTPUT_DIR, 'manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
console.log(`✓ Generated manifest.json`);

console.log(`\n✓ Conversion complete!`);
console.log(`  Total questions: ${records.length}`);
console.log(`  Correct index conversions (1-4 → 0-3): ${convertedCorrectIndexCount}`);
console.log(`  Dataset version: ${datasetVersion}`);
