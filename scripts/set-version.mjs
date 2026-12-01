// Writes one version into every place `check-versions.mjs` looks at.
//
//   node scripts/set-version.mjs 0.2.0
import { VERSION, places, readText, writeText } from './versions.mjs';

const version = process.argv[2]?.replace(/^v/, '');
if (version === undefined || !VERSION.test(version)) {
  console.error('Usage: node scripts/set-version.mjs <version>   (for example 0.2.0 or 0.2.0-rc.1)');
  process.exit(1);
}

for (const place of places) {
  const before = readText(place.file);
  const after = place.write(before, place.expected(version));
  if (place.read(after) !== place.expected(version)) {
    console.error(`${place.file}: could not find the version to change.`);
    process.exit(1);
  }
  if (after !== before) writeText(place.file, after);
  console.log(`${place.file}: ${place.expected(version)}`);
}
