"""
SALGA Municipality Scraper - handles all province HTML variants
Extracts: municipality name, Municipal Manager name + email, general/org email
"""

import requests
from bs4 import BeautifulSoup
import csv
import re
import time
import random

PROVINCE_URLS = {
    "Eastern Cape":   "https://www.salga.org.za/Municipalities%20MCD%20Eastern%20Cape.html",
    "Free State":     "https://www.salga.org.za/Municipalities%20MCD%20Free%20State.html",
    "Gauteng":        "https://www.salga.org.za/Municipalities%20MCD%20Gauteng.html",
    "KwaZulu-Natal":  "https://www.salga.org.za/Municipalities%20MCD%20KwaZulu-Natal.html",
    "Limpopo":        "https://www.salga.org.za/Municipalities%20MCD%20Limpopo.html",
    "Mpumalanga":     "https://www.salga.org.za/Municipalities%20MCD%20Mpumalanga.html",
    "Northern Cape":  "https://www.salga.org.za/Municipalities%20MCD%20Northern%20Cape.html",
    "North West":     "https://www.salga.org.za/Municipalities%20MCD%20North%20West.html",
    "Western Cape":   "https://www.salga.org.za/Municipalities%20MCD%20North%20Western%20Cape.html",
}

# Only re-run the broken provinces — comment out if you want all 9
PROVINCES_TO_RUN = [
    "Free State",
    "Limpopo",
    "Mpumalanga",
    "Northern Cape",
    "Western Cape",
]

EMAIL_RE = re.compile(r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}')


def extract_emails(text):
    """Return all valid email addresses found in a string."""
    return EMAIL_RE.findall(text)


def clean_name(text):
    """Strip titles, roles, extra whitespace from a name string."""
    text = re.sub(r'\b(Mr|Mrs|Ms|Dr|Prof|Cllr|Adv|Advocate)\.?\s*', '', text, flags=re.IGNORECASE)
    text = re.sub(r'\s+', ' ', text)
    return text.strip()


def get_text(element):
    """Get all text from an element, collapsing whitespace."""
    return ' '.join(element.get_text(' ', strip=True).split())


def find_mm_paragraph(content_div):
    """
    Find the paragraph(s) containing the Municipal Manager entry.
    Returns the raw text of the MM block and any emails in it.
    
    Strategy: scan all paragraphs for one containing 'Municipal Manager'
    (case-insensitive), then grab emails from that paragraph and the next one
    (PA paragraph often holds the email in some formats).
    """
    paragraphs = content_div.find_all('p')
    
    for i, p in enumerate(paragraphs):
        text = get_text(p)
        if re.search(r'municipal\s+manager', text, re.IGNORECASE):
            # Collect text from this para and the next (PA may have extra email)
            combined = text
            if i + 1 < len(paragraphs):
                combined += ' ' + get_text(paragraphs[i + 1])
            
            emails = extract_emails(combined)
            
            # Try to extract MM name — appears after "Municipal Manager:" or similar
            name_match = re.search(
                r'municipal\s+manager[:\s]*(?:Mr|Mrs|Ms|Dr|Cllr|Adv)?\s*([A-Z][a-zA-Z\s\-\']+?)(?:\s{2,}|\bTel\b|\bFax\b|\bCell\b|\bEmail\b|\bE-mail\b|$)',
                combined,
                re.IGNORECASE
            )
            mm_name = clean_name(name_match.group(1)) if name_match else ''
            
            # Filter out PA emails where possible — take the first email that's
            # not obviously a PA/personal gmail if a gov email exists
            gov_emails = [e for e in emails if not re.search(r'gmail|yahoo|outlook|live\.co', e, re.IGNORECASE)]
            primary_email = gov_emails[0] if gov_emails else (emails[0] if emails else '')
            
            return mm_name, primary_email, emails
    
    return '', '', []


def get_org_email(content_div):
    """
    Get the general/organisational email for the municipality from the
    first paragraph (address block). Many municipalities list a general
    contact email there.
    """
    first_p = content_div.find('p')
    if not first_p:
        return ''
    text = get_text(first_p)
    emails = extract_emails(text)
    return emails[0] if emails else ''


def scrape_province(province, url):
    print(f"\n{'='*60}")
    print(f"Scraping: {province}")
    print(f"{'='*60}")
    
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
    
    try:
        resp = requests.get(url, headers=headers, timeout=30)
        resp.raise_for_status()
    except Exception as e:
        print(f"  ERROR fetching page: {e}")
        return []
    
    soup = BeautifulSoup(resp.text, 'html.parser')
    
    # Find all collapsible panels — handles both CollapsiblePanel and CollapsiblePanel1
    panels = soup.find_all('div', class_=re.compile(r'^CollapsiblePanel'))
    
    # Deduplicate: find only the outermost panel divs (tab + content pairs)
    # Each municipality has one outer div containing tab + content
    outer_panels = [p for p in panels if p.find('div', class_='CollapsiblePanelTab')]
    
    print(f"  Found {len(outer_panels)} municipality panels")
    
    results = []
    
    for panel in outer_panels:
        tab = panel.find('div', class_='CollapsiblePanelTab')
        content = panel.find('div', class_='CollapsiblePanelContent')
        
        if not tab or not content:
            continue
        
        # Municipality name — strip DC/FS codes like "(DC16)" or "(FS 172)"
        raw_name = get_text(tab)
        muni_name = re.sub(r'^\([A-Z]{1,3}\s*\d+\)\s*', '', raw_name).strip()
        
        if not muni_name:
            continue
        
        org_email = get_org_email(content)
        mm_name, mm_email, all_emails = find_mm_paragraph(content)
        
        record = {
            'province': province,
            'municipality_name': muni_name,
            'org_email': org_email,
            'mm_name': mm_name,
            'mm_email': mm_email,
            'all_emails_found': '; '.join(all_emails),
        }
        
        results.append(record)
        
        status = f"✓ MM email: {mm_email}" if mm_email else "⚠ No MM email"
        print(f"  {muni_name[:50]:<50} {status}")
        
        time.sleep(random.uniform(0.5, 1.5))
    
    return results


def main():
    all_results = []
    
    for province in PROVINCES_TO_RUN:
        if province not in PROVINCE_URLS:
            print(f"Unknown province: {province}")
            continue
        url = PROVINCE_URLS[province]
        results = scrape_province(province, url)
        all_results.extend(results)
        time.sleep(random.uniform(2, 4))
    
    if not all_results:
        print("\nNo results collected.")
        return
    
    output_file = 'salga_results_fixed.csv'
    fieldnames = ['province', 'municipality_name', 'org_email', 'mm_name', 'mm_email', 'all_emails_found']
    
    with open(output_file, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(all_results)
    
    print(f"\n{'='*60}")
    print(f"Done. {len(all_results)} municipalities written to {output_file}")
    
    # Summary
    with_mm_email = sum(1 for r in all_results if r['mm_email'])
    with_any_email = sum(1 for r in all_results if r['org_email'] or r['mm_email'])
    print(f"  With MM email:  {with_mm_email}/{len(all_results)}")
    print(f"  With any email: {with_any_email}/{len(all_results)}")
    print(f"{'='*60}")


if __name__ == '__main__':
    main()
