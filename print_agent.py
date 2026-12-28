#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PrintFlow Desktop Print Agent for Windows/Linux Shop PC.
Polls the PrintFlow server for waiting print jobs, downloads files,
sends them to the default printer, and reports completion.
"""

import os
import sys
import time
import requests

# --- CONFIGURATION ---
SERVER_API_URL = "https://localmarket247.top/print/agent_api.php"
AGENT_TOKEN = "YOUR_SECRET_AGENT_TOKEN_HERE"  # Matches token_hash in pf_printer_agents
POLL_INTERVAL_SECONDS = 10

def log(msg):
    print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}")

def get_headers():
    return {
        "Authorization": f"Bearer {AGENT_TOKEN}",
        "User-Agent": "PrintFlow-Desktop-Agent/1.0"
    }

def poll_jobs():
    try:
        res = requests.get(f"{SERVER_API_URL}?action=poll", headers=get_headers(), timeout=15)
        if res.status_code == 200:
            data = res.json()
            if data.get("ok") and isinstance(data.get("jobs"), list):
                return data["jobs"]
        else:
            log(f"Poll failed with HTTP {res.status_code}: {res.text}")
    except Exception as e:
        log(f"Poll error: {e}")
    return []

def claim_job(queue_id):
    try:
        res = requests.post(f"{SERVER_API_URL}?action=claim", headers=get_headers(), data={"queue_id": queue_id}, timeout=10)
        return res.status_code == 200 and res.json().get("ok")
    except Exception as e:
        log(f"Claim error: {e}")
        return false

def complete_job(queue_id, status="completed"):
    try:
        res = requests.post(f"{SERVER_API_URL}?action=complete", headers=get_headers(), data={"queue_id": queue_id, "status": status}, timeout=10)
        return res.status_code == 200 and res.json().get("ok")
    except Exception as e:
        log(f"Complete error: {e}")
        return false

def download_file(doc_id, save_path):
    try:
        res = requests.get(f"{SERVER_API_URL}?action=download&doc_id={doc_id}", headers=get_headers(), stream=True, timeout=30)
        if res.status_code == 200:
            with open(save_path, "wb") as f:
                for chunk in res.iter_content(chunk_size=8192):
                    if chunk:
                        f.write(chunk)
            return True
    except Exception as e:
        log(f"Download error: {e}")
    return False

def print_file(file_path, printer_name=None):
    """Sends file to printer on Windows/Linux."""
    if not os.path.exists(file_path):
        log(f"File not found for printing: {file_path}")
        return False
    
    try:
        pname = printer_name if printer_name and printer_name != "Default" else None
        if sys.platform == "win32":
            if pname:
                log(f"Printing via printer '{pname}': {file_path}")
            else:
                log(f"Printing via default printer: {file_path}")
            os.startfile(file_path, "print")
            return True
        else:
            dest = f"-d '{pname}'" if pname else ""
            ret = os.system(f"lp {dest} '{file_path}'")
            return ret == 0
    except Exception as e:
        log(f"Print execution error: {e}")
        return False

def main():
    log("=== PrintFlow Desktop Print Agent Started ===")
    if AGENT_TOKEN == "YOUR_SECRET_AGENT_TOKEN_HERE":
        log("WARNING: Please update AGENT_TOKEN in print_agent.py with your secret token!")
    
    temp_dir = os.path.join(os.getcwd(), "print_temp")
    os.makedirs(temp_dir, exist_ok=True)

    while True:
        jobs = poll_jobs()
        if jobs:
            log(f"Found {len(jobs)} waiting print job(s).")
            for job in jobs:
                queue_id = job["queue_id"]
                doc_id = job["doc_id"]
                orig_name = job["original_name"]
                printer_name = job.get("printer_name", "Default")
                
                log(f"Processing Job #{queue_id}: {orig_name} (Copies: {job.get('copies', 1)}, Printer: {printer_name})")
                
                if not claim_job(queue_id):
                    log(f"Could not claim job #{queue_id}, skipping.")
                    continue

                local_file = os.path.join(temp_dir, f"job_{queue_id}_{orig_name}")
                if download_file(doc_id, local_file):
                    log(f"Downloaded file to {local_file}")
                    success = print_file(local_file, printer_name)
                    
                    if success:
                        complete_job(queue_id, "completed")
                        log(f"Job #{queue_id} marked as completed.")
                    else:
                        complete_job(queue_id, "failed")
                        log(f"Job #{queue_id} failed during printing.")
                    
                    # Cleanup local file
                    try:
                        if os.path.exists(local_file):
                            os.remove(local_file)
                    except:
                        pass
                else:
                    log(f"Failed to download document for job #{queue_id}")
                    complete_job(queue_id, "failed")

        time.sleep(POLL_INTERVAL_SECONDS)

if __name__ == "__main__":
    main()
