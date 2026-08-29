import os
import sys
import json
import time
import random
from datetime import datetime
import pandas as pd

from backend.config import INPUT_EXCEL_PATH, OUTPUT_JSON_PATH, OUTPUT_EXCEL_PATH, DELAY_BETWEEN_APPS_MIN, DELAY_BETWEEN_APPS_MAX
from backend.database import init_db, load_queue_dataframe, load_trademark_records, save_queue_dataframe, save_trademark_records
from backend.trademark_scraper import TrademarkScraper

init_db()


def load_input_dataframe() -> pd.DataFrame:
    """
    Loads input Excel file containing application numbers.
    Ensures 'status' column exists.
    """
    database_df = load_queue_dataframe()
    if not database_df.empty:
        return database_df

    if not os.path.exists(INPUT_EXCEL_PATH):
        print(f"[ERROR] Input excel file not found at: '{INPUT_EXCEL_PATH}'")
        sys.exit(1)

    try:
        df = pd.read_excel(INPUT_EXCEL_PATH)
        df.drop_duplicates(inplace=True)
        if "status" not in df.columns:
            df["status"] = "Pending"
        return df
    except Exception as e:
        print(f"[ERROR] Failed to read input excel file: {e}")
        sys.exit(1)


def load_saved_output() -> list:
    """
    Loads existing extracted records from output JSON file.
    """
    database_records = load_trademark_records()
    if database_records:
        return database_records

    if os.path.exists(OUTPUT_JSON_PATH) and os.path.getsize(OUTPUT_JSON_PATH) > 0:
        try:
            with open(OUTPUT_JSON_PATH, "r", encoding="utf-8") as fp:
                return json.load(fp)
        except Exception as e:
            print(f"[WARNING] Could not read existing JSON output: {e}")
    return []


def save_extracted_data(all_data: list, df: pd.DataFrame):
    """
    Saves extracted records to JSON and Excel files safely.
    """
    os.makedirs(os.path.dirname(OUTPUT_JSON_PATH), exist_ok=True)
    save_trademark_records(all_data)
    save_queue_dataframe(df)

    # Save JSON output
    with open(OUTPUT_JSON_PATH, "w", encoding="utf-8") as fp:
        json.dump(all_data, fp, ensure_ascii=False, indent=4)

    # Prepare cleaned records for Excel output
    excel_records = []
    for item in all_data:
        record = item.copy()
        if "Document Info" in record and isinstance(record["Document Info"], (dict, list)):
            record["Document Info"] = json.dumps(record["Document Info"], ensure_ascii=False)
        excel_records.append(record)

    dic_df = pd.DataFrame(excel_records)

    # Save Output Excel
    try:
        dic_df.to_excel(OUTPUT_EXCEL_PATH, index=False)
    except PermissionError:
        print(f"[WARNING] Permission denied saving '{OUTPUT_EXCEL_PATH}'. Please close Excel.")
    except Exception as e:
        print(f"[WARNING] Failed to save Excel file: {e}")

    # Update Input Excel status
    try:
        df.to_excel(INPUT_EXCEL_PATH, index=False, engine="openpyxl")
    except PermissionError:
        print(f"[WARNING] Permission denied saving '{INPUT_EXCEL_PATH}'. Please close Excel.")
    except Exception as e:
        print(f"[WARNING] Failed to save input Excel file: {e}")

    print(f"[INFO] Files saved successfully to '{OUTPUT_JSON_PATH}' & '{OUTPUT_EXCEL_PATH}'")


def main():
    print("==========================================================")
    print("   IP INDIA TRADEMARK DATA EXTRACTION ENGINE (v2.0)       ")
    print("==========================================================")

    df = load_input_dataframe()
    all_data = load_saved_output()

    saved_map = {str(item.get("Application Number")): item for item in all_data if isinstance(item, dict) and item.get("Application Number")}

    print(f"[INFO] Total Input Rows: {len(df)}")
    scraper = TrademarkScraper()

    for index, row in df.iterrows():
        app_no = str(row["trademark Numbers"]).strip()
        existing_record = saved_map.get(app_no)
        has_empty_data = not existing_record or not existing_record.get("Applicant Name")

        if row.get("status") != "Done" or has_empty_data:
            print(f"\n[Scraping {index + 1}/{len(df)}] Application Number: {app_no}...")
            result = scraper.scrape_trademark(app_no)

            df.loc[index, "status"] = "Done"
            all_data.append(result)
            saved_map[app_no] = result

            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            print(f"[{now_str}] Scraped Application: {app_no} | Applicant: '{result.get('Applicant Name')}' | Status: '{result.get('status')}'")

            save_extracted_data(all_data, df)

            # Anti-bot: random delay between applications
            delay = random.uniform(DELAY_BETWEEN_APPS_MIN, DELAY_BETWEEN_APPS_MAX)
            print(f"[INFO] \u23f3 Cooling down {delay:.1f}s before next application...")
            time.sleep(delay)

    print("\n==========================================================")
    print("[SUCCESS] All trademark applications processed successfully!")
    print("==========================================================")


if __name__ == "__main__":
    main()
