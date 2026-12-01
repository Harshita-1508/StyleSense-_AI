
const fs = require('fs');
const path = require('path');

const PROJECT_ROOT = path.join(__dirname, '..');
const DATASET_ROOT = path.join(PROJECT_ROOT, 'dataset');
const OUTPUT_FILE = path.join(DATASET_ROOT, 'catalog.json');

// CSV parser: handles commas and escaped quotes inside quoted fields.
function parseCSV(content) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const next = content[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(field);
      field = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') i++;

      row.push(field);
      if (row.some((value) => value.trim() !== '')) rows.push(row);

      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }

  if (!rows.length) return [];

  const headers = rows[0].map((header) => header.trim().replace(/^\uFEFF/, ''));

  return rows.slice(1).map((values) => {
    const item = {};
    headers.forEach((header, index) => {
      item[header] = (values[index] || '').trim();
    });
    return item;
  });
}

function findFiles(directory, targetNames, found = []) {
  if (!fs.existsSync(directory)) return found;

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;

    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      findFiles(fullPath, targetNames, found);
    } else if (targetNames.includes(entry.name.toLowerCase())) {
      found.push(fullPath);
    }
  }

  return found;
}

function findImageDirectory(stylesFile, imageIds) {
  const root = path.dirname(stylesFile);
  const possibleDirectories = findDirectories(root);

  return possibleDirectories.find((directory) => {
    const sampleId = imageIds.find(Boolean);
    return sampleId &&
      fs.existsSync(path.join(directory, `${sampleId}.jpg`));
  });
}

function findDirectories(directory, found = []) {
  if (!fs.existsSync(directory)) return found;
  found.push(directory);

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    findDirectories(path.join(directory, entry.name), found);
  }

  return found;
}

function normalize(value) {
  return String(value || '').trim();
}

function main() {
  console.log('Searching for Fashion Product Images dataset...');

  const styleFiles = findFiles(DATASET_ROOT, ['styles.csv']);
  const imageCsvFiles = findFiles(DATASET_ROOT, ['images.csv']);

  if (!styleFiles.length) {
    throw new Error('styles.csv was not found inside the dataset folder.');
  }

  let selected = null;

  for (const stylesFile of styleFiles) {
    const folder = path.dirname(stylesFile);
    const matchingImagesCsv = imageCsvFiles.find(
      (file) => path.dirname(file) === folder
    );

    if (matchingImagesCsv) {
      selected = { stylesFile, imagesFile: matchingImagesCsv };
      break;
    }
  }

  if (!selected) {
    throw new Error(
      'Could not find styles.csv and images.csv in the same folder.'
    );
  }

  console.log('Styles CSV:', selected.stylesFile);
  console.log('Images CSV:', selected.imagesFile);

  const styles = parseCSV(fs.readFileSync(selected.stylesFile, 'utf8'));
  const images = parseCSV(fs.readFileSync(selected.imagesFile, 'utf8'));

  const imageById = new Map();

  for (const image of images) {
    const filename = normalize(image.filename);
    const id = path.parse(filename).name;

    if (id) imageById.set(id, filename);
  }

  const imageDirectory = findImageDirectory(
    selected.stylesFile,
    styles.slice(0, 30).map((item) => normalize(item.id))
  );

  if (!imageDirectory) {
    throw new Error(
      'Could not locate the local images folder. Check that product JPG files exist.'
    );
  }

  console.log('Local image folder:', imageDirectory);

  const catalog = [];
  let missingImages = 0;

  for (const item of styles) {
    const id = normalize(item.id);
    if (!id) continue;

    const csvFilename = imageById.get(id) || `${id}.jpg`;
    const localFilename = `${id}.jpg`;
    const localImagePath = path.join(imageDirectory, localFilename);
    const imageExists = fs.existsSync(localImagePath);

    if (!imageExists) missingImages++;

    catalog.push({
      id,
      gender: normalize(item.gender),
      masterCategory: normalize(item.masterCategory),
      subCategory: normalize(item.subCategory),
      articleType: normalize(item.articleType),
      baseColour: normalize(item.baseColour),
      season: normalize(item.season),
      year: normalize(item.year),
      usage: normalize(item.usage),
      productDisplayName: normalize(item.productDisplayName),
      imageFilename: csvFilename,
      imageExists,
      imageUrl: imageExists
        ? `/catalog-images/${localFilename}`
        : null
    });
  }

  fs.mkdirSync(DATASET_ROOT, { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(catalog, null, 2), 'utf8');

  console.log('\nCatalog generated successfully!');
  console.log('Products:', catalog.length);
  console.log('Products with local images:', catalog.length - missingImages);
  console.log('Products missing local images:', missingImages);
  console.log('Output:', OUTPUT_FILE);
}

try {
  main();
} catch (error) {
  console.error('\nCatalog generation failed:', error.message);
  process.exitCode = 1;
}
