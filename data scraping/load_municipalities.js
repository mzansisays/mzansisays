/**
 * Load municipalities_clean.csv into Supabase municipality_contacts table.
 *
 * Run from the data scraping folder:
 *   node load_municipalities.js
 *
 * Requires:
 *   npm install @supabase/supabase-js dotenv csv-parse
 *
 * .env file needs:
 *   SUPABASE_URL=https://your-project.supabase.co
 *   SUPABASE_SERVICE_KEY=your-service-role-key
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const CSV_FILE = path.join(__dirname, 'municipalities_clean.csv');
const BATCH_SIZE = 25;

// Map CSV columns to the municipality_contacts table columns.
// The CSV has a single general_email; we use it as the complaints fallback.
// Category-specific emails are not in the CSV so they default to null.
function mapRow(row) {
  return {
    municipality_name: row.municipality_name?.trim() || null,
    complaints_email:  row.general_email?.trim() || null,
    mm_email:          row.mm_email?.trim() || null,
    notes:             row.mm_name?.trim() || null,
  };
}

async function main() {
  // First: check what columns actually exist in your table
  const { data: existing, error: checkError } = await supabase
    .from('municipality_contacts')
    .select('*')
    .limit(1);

  if (checkError) {
    console.error('Cannot connect to municipality_contacts table:', checkError.message);
    console.error('Check your SUPABASE_URL and SUPABASE_SERVICE_KEY in .env');
    process.exit(1);
  }

  const tableColumns = existing.length > 0 ? Object.keys(existing[0]) : [];
  console.log('Table columns:', tableColumns.join(', '));

  const raw = fs.readFileSync(CSV_FILE, 'utf8');
  const records = parse(raw, { columns: true, skip_empty_lines: true, trim: true, relax_column_count: true });
  console.log(`\nLoaded ${records.length} rows from CSV`);

  // Filter mapped rows to only include keys that exist in the table
  const rows = records.map(r => {
    const mapped = mapRow(r);
    if (tableColumns.length > 0) {
      Object.keys(mapped).forEach(k => {
        if (!tableColumns.includes(k)) delete mapped[k];
      });
    }
    return mapped;
  });

  let inserted = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);

    const { error } = await supabase
      .from('municipality_contacts')
      .insert(batch);

    if (error) {
      console.error(`Batch ${i}–${i + BATCH_SIZE} failed:`, error.message);
      failed += batch.length;
    } else {
      inserted += batch.length;
      process.stdout.write(`\rInserted ${inserted}/${rows.length}...`);
    }
  }

  console.log(`\n\nDone.`);
  console.log(`  Inserted/updated: ${inserted}`);
  console.log(`  Failed:           ${failed}`);

  if (failed === 0) {
    // Quick verification
    const { count } = await supabase
      .from('municipality_contacts')
      .select('*', { count: 'exact', head: true });
    console.log(`  Total rows in table: ${count}`);
  }
}

main().catch(console.error);
