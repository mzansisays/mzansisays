"""
MzansiSays — gov.za Municipal Contact Scraper
Scrapes general contact details for all municipalities from gov.za
Outputs: govza_municipalities.csv

Usage:
    pip install requests beautifulsoup4
    python govza_scraper.py

Re-running after an interruption will skip already-scraped municipalities.
"""

import csv
import os
import time
import random
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.gov.za"
INDEX_URL = "/about-government/contact-directory/provincial-local-government"
OUTPUT_FILE = "govza_municipalities.csv"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-ZA,en;q=0.9",
}

PROVINCE_LABELS = [
    "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal",
    "Limpopo", "Mpumalanga", "Northern Cape", "North West", "Western Cape",
]

FIELDNAMES = [
    "province", "municipality_name", "general_email", "website",
    "phone", "fax", "postal_address", "street_address",
    "facebook", "twitter",
    "last_verified_date", "data_source", "source_url",
]


def get_soup(url, retries=4):
    full_url = BASE_URL + url if url.startswith("/") else url
    for attempt in range(retries):
        try:
            r = requests.get(full_url, headers=HEADERS, timeout=30)
            r.raise_for_status()
            return BeautifulSoup(r.text, "html.parser")
        except Exception as e:
            wait = (attempt + 1) * 5 + random.randint(1, 5)
            print(f"  Attempt {attempt+1} failed: {e}")
            if attempt < retries - 1:
                print(f"  Waiting {wait}s before retry...")
                time.sleep(wait)
    return None


def clean(text):
    if not text:
        return ""
    return " ".join(text.replace("\xa0", " ").split())


def get_field(soup, field_name):
    div = soup.find("div", class_=f"field--name-field-{field_name}")
    if not div:
        return []
    items = div.find_all("div", class_="field__item")
    return [clean(item.get_text()) for item in items if clean(item.get_text())]


def scrape_municipality(path):
    soup = get_soup(path)
    if not soup:
        return {}
    return {
        "website":        ", ".join(get_field(soup, "website")),
        "general_email":  ", ".join(get_field(soup, "email")),
        "facebook":       ", ".join(get_field(soup, "facebook")),
        "twitter":        ", ".join(get_field(soup, "twitter")),
        "postal_address": ", ".join(get_field(soup, "postal-address")),
        "street_address": ", ".join(get_field(soup, "street-address")),
        "phone":          " | ".join(get_field(soup, "phone")),
        "fax":            ", ".join(get_field(soup, "fax")),
    }


def get_all_municipality_links(soup):
    results = []
    current_province = None
    for tag in soup.find_all(["h2", "a"]):
        if tag.name == "h2":
            text = clean(tag.get_text())
            for prov in PROVINCE_LABELS:
                if prov in text:
                    current_province = prov
                    break
        elif tag.name == "a" and current_province:
            href = tag.get("href", "")
            if (
                "/contact-directory/" in href
                and "municipalities/" in href
                and "pdf" not in href.lower()
                and "export" not in href.lower()
            ):
                name = clean(tag.get_text())
                if name:
                    results.append({
                        "municipality_name": name,
                        "url": href,
                        "province": current_province,
                    })
    return results


def load_existing():
    """Load already-scraped municipality names so we can skip them on resume."""
    if not os.path.exists(OUTPUT_FILE):
        return set()
    with open(OUTPUT_FILE, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        return {row["municipality_name"] for row in reader}


def main():
    already_done = load_existing()
    if already_done:
        print(f"Resuming — {len(already_done)} municipalities already scraped, skipping them.\n")

    # Open file in append mode if resuming, write mode if fresh start
    file_mode = "a" if already_done else "w"
    out_file = open(OUTPUT_FILE, file_mode, newline="", encoding="utf-8")
    writer = csv.DictWriter(out_file, fieldnames=FIELDNAMES)
    if not already_done:
        writer.writeheader()

    print("Fetching municipality index...")
    index_soup = get_soup(INDEX_URL)
    if not index_soup:
        print("Failed to fetch index page. Exiting.")
        out_file.close()
        return

    municipalities = get_all_municipality_links(index_soup)
    to_scrape = [m for m in municipalities if m["municipality_name"] not in already_done]
    print(f"Found {len(municipalities)} total, {len(to_scrape)} remaining to scrape.\n")

    scraped = 0
    failed = 0

    for i, muni in enumerate(to_scrape):
        global_index = len(already_done) + i + 1
        print(f"[{global_index}/{len(municipalities)}] {muni['province']} — {muni['municipality_name']}")

        contact = scrape_municipality(muni["url"])

        if not contact:
            failed += 1

        record = {
            "province":           muni["province"],
            "municipality_name":  muni["municipality_name"],
            "general_email":      contact.get("general_email", ""),
            "website":            contact.get("website", ""),
            "phone":              contact.get("phone", ""),
            "fax":                contact.get("fax", ""),
            "postal_address":     contact.get("postal_address", ""),
            "street_address":     contact.get("street_address", ""),
            "facebook":           contact.get("facebook", ""),
            "twitter":            contact.get("twitter", ""),
            "last_verified_date": "2026-03",
            "data_source":        "gov.za",
            "source_url":         BASE_URL + muni["url"],
        }

        writer.writerow(record)
        out_file.flush()  # Write immediately so progress isn't lost if interrupted
        scraped += 1

        # Random delay between 2-5 seconds to avoid triggering rate limiting
        time.sleep(random.uniform(2, 5))

    out_file.close()

    total_done = len(already_done) + scraped
    print(f"\nDone. {total_done} municipalities scraped, {failed} failed (empty rows).")
    print(f"Output: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
