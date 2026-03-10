"""
Merge SALGA and GovZA municipality CSVs into a single dataset.

- GovZA is the base (255 municipalities, address/contact/social data)
- SALGA adds: org_email, mm_name, mm_email where matched
- Match on municipality_name (fuzzy, case-insensitive)
- Unmatched rows from either side are included with empty fields
"""

import csv
import re
from difflib import SequenceMatcher

GOVZA_FILE      = 'govza_municipalities.csv'
SALGA_FILES     = ['salga_municipal_managers.csv', 'salga_results_fixed.csv']
OUTPUT_FILE     = 'municipalities_merged.csv'
MATCH_THRESHOLD = 0.72

OUTPUT_FIELDS = [
    'province',
    'municipality_name',
    'general_email',
    'mm_name',
    'mm_email',
    'org_email',
    'all_salga_emails',
    'website',
    'phone',
    'fax',
    'postal_address',
    'street_address',
    'facebook',
    'twitter',
    'last_verified_date',
    'data_source',
    'source_url',
]


def normalise(name):
    """Lowercase, remove punctuation and common filler words for matching."""
    name = name.lower()
    name = re.sub(r'[^\w\s]', '', name)
    name = re.sub(r'\b(municipality|metropolitan|district|local|the|and)\b', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    return name


def best_match(name, candidates, threshold=0.82):
    """Return the best matching candidate name above threshold, or None."""
    norm = normalise(name)
    best_score = 0
    best_candidate = None
    for candidate in candidates:
        score = SequenceMatcher(None, norm, normalise(candidate)).ratio()
        if score > best_score:
            best_score = score
            best_candidate = candidate
    if best_score >= threshold:
        return best_candidate, best_score
    return None, best_score


def load_csv(filepath):
    with open(filepath, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def main():
    print("Loading files...")
    govza = load_csv(GOVZA_FILE)

    # Load and combine both SALGA files, fixed version wins on duplicates
    salga_combined = {}
    for filepath in SALGA_FILES:
        try:
            rows = load_csv(filepath)
            for row in rows:
                name = row['municipality_name']
                # Later file (salga_results_fixed) overwrites earlier on duplicate names
                salga_combined[name] = row
            print(f"  SALGA {filepath}: {len(rows)} rows")
        except FileNotFoundError:
            print(f"  WARNING: {filepath} not found, skipping")

    salga_lookup = salga_combined
    salga_names  = list(salga_lookup.keys())
    print(f"  GovZA: {len(govza)} rows")
    print(f"  SALGA combined: {len(salga_names)} unique municipalities")

    merged = []
    matched = 0
    unmatched = []

    for gov_row in govza:
        muni_name = gov_row['municipality_name']
        match_name, score = best_match(muni_name, salga_names, threshold=MATCH_THRESHOLD)

        out = {field: '' for field in OUTPUT_FIELDS}
        # Copy GovZA fields
        out.update({
            'province':          gov_row.get('province', ''),
            'municipality_name': muni_name,
            'general_email':     gov_row.get('general_email', ''),
            'website':           gov_row.get('website', ''),
            'phone':             gov_row.get('phone', ''),
            'fax':               gov_row.get('fax', ''),
            'postal_address':    gov_row.get('postal_address', ''),
            'street_address':    gov_row.get('street_address', ''),
            'facebook':          gov_row.get('facebook', ''),
            'twitter':           gov_row.get('twitter', ''),
            'last_verified_date':gov_row.get('last_verified_date', ''),
            'data_source':       gov_row.get('data_source', ''),
            'source_url':        gov_row.get('source_url', ''),
        })

        if match_name:
            sal = salga_lookup[match_name]
            out['mm_name']         = sal.get('mm_name', '')
            out['mm_email']        = sal.get('mm_email', '')
            out['org_email']       = sal.get('org_email', '')
            out['all_salga_emails']= sal.get('all_emails_found', '')
            matched += 1
        else:
            unmatched.append((muni_name, score))

        merged.append(out)

    # Add any SALGA rows that had no GovZA match (shouldn't be many)
    govza_names_norm = {normalise(r['municipality_name']) for r in govza}
    salga_only = 0
    for sal_row in salga_combined.values():
        if normalise(sal_row['municipality_name']) not in govza_names_norm:
            # Check if it fuzzy-matched anything
            _, score = best_match(sal_row['municipality_name'],
                                  [r['municipality_name'] for r in govza])
            if score < 0.82:
                out = {field: '' for field in OUTPUT_FIELDS}
                out.update({
                    'province':          sal_row.get('province', ''),
                    'municipality_name': sal_row.get('municipality_name', ''),
                    'org_email':         sal_row.get('org_email', ''),
                    'mm_name':           sal_row.get('mm_name', ''),
                    'mm_email':          sal_row.get('mm_email', ''),
                    'all_salga_emails':  sal_row.get('all_emails_found', ''),
                    'data_source':       'SALGA only',
                })
                merged.append(out)
                salga_only += 1

    # Write output
    with open(OUTPUT_FILE, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_FIELDS)
        writer.writeheader()
        writer.writerows(merged)

    print(f"\nDone. {len(merged)} rows written to {OUTPUT_FILE}")
    print(f"  Matched:      {matched}/{len(govza)}")
    print(f"  SALGA-only:   {salga_only}")
    print(f"  Unmatched:    {len(unmatched)}")

    if unmatched:
        print("\nUnmatched GovZA municipalities (no SALGA data):")
        for name, score in sorted(unmatched, key=lambda x: -x[1]):
            print(f"  {name:<50} best score: {score:.2f}")


if __name__ == '__main__':
    main()
