"""
Clean municipalities_merged.csv:
1. Remove SALGA-only rows that are duplicates of existing GovZA rows
   (old names, code-prefixed names, slash-separated names)
2. Fix Free State SALGA-only rows by matching them to existing GovZA rows
   and patching in the MM data
3. Remove remaining unfixable SALGA-only duplicates
"""

import csv
import re
from difflib import SequenceMatcher

INPUT_FILE  = 'municipalities_merged.csv'
OUTPUT_FILE = 'municipalities_clean.csv'


def normalise(name):
    name = name.lower()
    # Strip DC/FS/LIM codes like (DC16), (FS 172), (LIM345)
    name = re.sub(r'\([a-z]{1,4}\s*\d+\)', '', name)
    name = re.sub(r'[^\w\s]', '', name)
    # Remove common suffixes and filler
    name = re.sub(r'\b(municipality|metropolitan|district|local|the|and|city)\b', '', name)
    # Take first part if slash-separated (old/new name pairs)
    name = name.split('/')[0]
    name = re.sub(r'\s+', ' ', name).strip()
    return name


def similarity(a, b):
    return SequenceMatcher(None, normalise(a), normalise(b)).ratio()


def load_csv(filepath):
    with open(filepath, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def main():
    rows = load_csv(INPUT_FILE)
    
    govza_rows  = [r for r in rows if r.get('data_source') != 'SALGA only']
    salga_only  = [r for r in rows if r.get('data_source') == 'SALGA only']
    
    print(f"GovZA rows: {len(govza_rows)}")
    print(f"SALGA-only rows to process: {len(salga_only)}")
    
    patched  = 0
    discarded = 0
    kept_new  = 0
    
    for sal_row in salga_only:
        sal_name = sal_row['municipality_name']
        
        # Find best matching GovZA row
        best_score = 0
        best_match = None
        for gov_row in govza_rows:
            score = similarity(sal_name, gov_row['municipality_name'])
            if score > best_score:
                best_score = score
                best_match = gov_row
        
        if best_score >= 0.60 and best_match:
            # Patch MM data into the existing GovZA row if it's missing
            if not best_match.get('mm_email') and sal_row.get('mm_email'):
                best_match['mm_name']          = sal_row.get('mm_name', '')
                best_match['mm_email']         = sal_row.get('mm_email', '')
                best_match['org_email']        = sal_row.get('org_email', '')
                best_match['all_salga_emails'] = sal_row.get('all_salga_emails', '')
                patched += 1
                print(f"  PATCHED: {sal_name[:45]:<45} → {best_match['municipality_name'][:45]} ({best_score:.2f})")
            else:
                discarded += 1
                print(f"  DISCARD: {sal_name[:45]:<45} (already matched: {best_match['municipality_name'][:35]}, score {best_score:.2f})")
        else:
            # Genuinely new — keep it but clean the name
            clean_name = re.sub(r'^\([A-Za-z]{1,4}\s*\d+\)\s*', '', sal_name).strip()
            clean_name = clean_name.split('/')[0].strip()
            sal_row['municipality_name'] = clean_name
            govza_rows.append(sal_row)
            kept_new += 1
            print(f"  KEPT NEW: {clean_name[:45]:<45} (score {best_score:.2f})")
    
    # Sort by province then name
    govza_rows.sort(key=lambda r: (r.get('province', ''), r.get('municipality_name', '')))
    
    fieldnames = list(rows[0].keys())
    with open(OUTPUT_FILE, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(govza_rows)
    
    print(f"\n{'='*60}")
    print(f"Output: {len(govza_rows)} rows → {OUTPUT_FILE}")
    print(f"  Patched existing rows: {patched}")
    print(f"  Discarded duplicates:  {discarded}")
    print(f"  Kept as new:           {kept_new}")
    print(f"\nEmail coverage:")
    print(f"  mm_email:      {sum(1 for r in govza_rows if r.get('mm_email'))}/{len(govza_rows)}")
    print(f"  general_email: {sum(1 for r in govza_rows if r.get('general_email'))}/{len(govza_rows)}")
    print(f"  any email:     {sum(1 for r in govza_rows if r.get('mm_email') or r.get('general_email') or r.get('org_email'))}/{len(govza_rows)}")


if __name__ == '__main__':
    main()
