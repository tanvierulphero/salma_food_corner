#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PrintFlow Desktop Print Agent for Windows/Linux Shop PC.
- Automatically detects all installed printers on this PC and syncs them to print.php.
- Respects Auto-Print ON/OFF and selected target printer from print.php.
- Downloads queued documents and sends them directly to the selected printer.
"""

import os
import sys
import time
import socket
import subprocess
import ctypes
import requests

# --- CONFIGURATION ---
SERVER_API_URL = "https://localmarket247.top/print/agent_api.php"
AGENT_TOKEN = "YOUR_SECRET_AGENT_TOKEN_HERE"  # print.php থেকে কপি করা এজেন্ট টোকেন বসান
POLL_INTERVAL_SECONDS = 10
PRINTER_REFRESH_EVERY_N_POLLS = 6  # প্রতি ~৬০ সেকেন্ডে পিসির প্রিন্টার তালিকা রিফ্রেশ


def log(msg):
    print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}", flush=True)


def get_headers():
    return {
        "Authorization": f"Bearer {AGENT_TOKEN}",
        "User-Agent": "PrintFlow-Desktop-Agent/2.0",
    }


def get_computer_name():
    try:
        return socket.gethostname() or "Shop-PC"
    except Exception:
        return "Shop-PC"


def _dedupe_printers(names):
    seen = set()
    result = []
    for raw in names:
        name = str(raw).strip()
        if not name or name.lower() == "name" or name in seen:
            continue
        seen.add(name)
        result.append(name)
    return result


def detect_installed_printers():
    """Returns a list of printer names currently installed on this computer."""
    printers = []
    if sys.platform == "win32":
        creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        # 1. Try pywin32 if available
        try:
            import win32print  # type: ignore

            flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
            for p in win32print.EnumPrinters(flags):
                if len(p) >= 3 and p[2]:
                    printers.append(str(p[2]))
        except Exception:
            pass

        # 2. Built-in Windows PowerShell Get-Printer (no extra package needed)
        if not printers:
            try:
                out = subprocess.check_output(
                    [
                        "powershell",
                        "-NoProfile",
                        "-Command",
                        "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Printer | Select-Object -ExpandProperty Name",
                    ],
                    stderr=subprocess.DEVNULL,
                    creationflags=creation_flags,
                    timeout=10,
                )
                printers.extend(out.decode("utf-8", errors="ignore").splitlines())
            except Exception:
                pass

        # 3. Legacy Windows fallback via wmic
        if not printers:
            try:
                out = subprocess.check_output(
                    ["wmic", "printer", "get", "name"],
                    stderr=subprocess.DEVNULL,
                    creationflags=creation_flags,
                    timeout=10,
                )
                printers.extend(out.decode("utf-8", errors="ignore").splitlines())
            except Exception:
                pass
    else:
        # Linux / macOS CUPS
        try:
            out = subprocess.check_output(["lpstat", "-a"], stderr=subprocess.DEVNULL, timeout=8)
            for line in out.decode("utf-8", errors="ignore").splitlines():
                parts = line.strip().split(" ")
                if parts and parts[0]:
                    printers.append(parts[0])
        except Exception:
            pass

    return _dedupe_printers(printers)


def poll_jobs(printers, computer_name):
    """Sends installed printers + computer name and fetches waiting print jobs."""
    try:
        res = requests.post(
            f"{SERVER_API_URL}?action=poll",
            headers=get_headers(),
            json={
                "computer_name": computer_name,
                "printers": printers,
            },
            timeout=15,
        )
        if res.status_code == 200:
            data = res.json()
            if data.get("ok"):
                return {
                    "enabled": bool(data.get("enabled", True)),
                    "printer_name": str(data.get("printer_name") or "Default"),
                    "jobs": data.get("jobs") if isinstance(data.get("jobs"), list) else [],
                }
        else:
            log(f"Poll failed with HTTP {res.status_code}: {res.text}")
    except Exception as e:
        log(f"Poll error: {e}")
    return {"enabled": True, "printer_name": "Default", "jobs": []}


def claim_job(queue_id):
    try:
        res = requests.post(
            f"{SERVER_API_URL}?action=claim",
            headers=get_headers(),
            data={"queue_id": queue_id},
            timeout=10,
        )
        return res.status_code == 200 and bool(res.json().get("ok"))
    except Exception as e:
        log(f"Claim error: {e}")
        return False


def complete_job(queue_id, status="completed"):
    try:
        res = requests.post(
            f"{SERVER_API_URL}?action=complete",
            headers=get_headers(),
            data={"queue_id": queue_id, "status": status},
            timeout=10,
        )
        return res.status_code == 200 and bool(res.json().get("ok"))
    except Exception as e:
        log(f"Complete error: {e}")
        return False


def download_file(doc_id, save_path):
    try:
        res = requests.get(
            f"{SERVER_API_URL}?action=download&doc_id={doc_id}",
            headers=get_headers(),
            stream=True,
            timeout=30,
        )
        if res.status_code == 200:
            with open(save_path, "wb") as f:
                for chunk in res.iter_content(chunk_size=8192):
                    if chunk:
                        f.write(chunk)
            return True
    except Exception as e:
        log(f"Download error: {e}")
    return False


def _win_get_default_printer():
    try:
        winspool = ctypes.WinDLL("winspool.drv")
        needed = ctypes.c_ulong(0)
        winspool.GetDefaultPrinterW(None, ctypes.byref(needed))
        if needed.value > 0:
            buf = ctypes.create_unicode_buffer(needed.value)
            if winspool.GetDefaultPrinterW(buf, ctypes.byref(needed)):
                return buf.value
    except Exception:
        pass
    return None


def _win_set_default_printer(printer_name):
    try:
        winspool = ctypes.WinDLL("winspool.drv")
        return bool(winspool.SetDefaultPrinterW(str(printer_name)))
    except Exception:
        return False


def _win_print_to_specific_printer(abs_path, printer_name):
    """Prints to a named Windows printer via printto verb, falling back to temporary default switch."""
    # 1. Try native Windows ShellExecuteW "printto" verb first
    try:
        rc = ctypes.windll.shell32.ShellExecuteW(
            None,
            "printto",
            abs_path,
            f'"{printer_name}"',
            None,
            0,
        )
        if int(rc) > 32:
            log(f"Sent directly via printto -> '{printer_name}'")
            return True
    except Exception:
        pass

    # 2. Fallback: temporarily switch Windows default printer, print, then restore
    prev_default = _win_get_default_printer()
    switched = False
    try:
        if _win_set_default_printer(printer_name):
            switched = True
            log(f"Temporarily switched default printer to '{printer_name}'")
        else:
            log(f"WARNING: Could not switch to printer '{printer_name}', using current default.")

        os.startfile(abs_path, "print")
        # Give associated viewer a moment to read the default printer before restoring
        time.sleep(5)
        return True
    finally:
        if switched and prev_default and prev_default != printer_name:
            _win_set_default_printer(prev_default)
            log(f"Restored Windows default printer -> '{prev_default}'")


def print_file(file_path, printer_name=None):
    """Sends file to the chosen printer (or OS default if Default)."""
    if not os.path.exists(file_path):
        log(f"File not found for printing: {file_path}")
        return False

    abs_path = os.path.abspath(file_path)
    pname = str(printer_name).strip() if printer_name else ""
    if pname.lower() == "default":
        pname = ""

    try:
        if sys.platform == "win32":
            if pname:
                log(f"Printing to selected printer '{pname}': {abs_path}")
                return _win_print_to_specific_printer(abs_path, pname)
            log(f"Printing to Windows default printer: {abs_path}")
            os.startfile(abs_path, "print")
            return True

        cmd = ["lp"]
        if pname:
            cmd.extend(["-d", pname])
        cmd.append(abs_path)
        proc = subprocess.run(cmd, check=False)
        return proc.returncode == 0
    except Exception as e:
        log(f"Print execution error: {e}")
        return False


def main():
    log("=== PrintFlow Desktop Print Agent Started ===")
    if AGENT_TOKEN == "YOUR_SECRET_AGENT_TOKEN_HERE":
        log("WARNING: Please update AGENT_TOKEN in print_agent.py with your token from print.php!")

    computer_name = get_computer_name()
    printers = detect_installed_printers()
    log(f"Computer: {computer_name}")
    if printers:
        log(f"Detected {len(printers)} installed printer(s): {', '.join(printers)}")
    else:
        log("No named printers detected automatically; Windows Default printer will be used.")

    temp_dir = os.path.join(os.getcwd(), "print_temp")
    os.makedirs(temp_dir, exist_ok=True)

    poll_count = 0
    last_enabled_state = None
    last_printer_choice = None

    while True:
        if poll_count > 0 and poll_count % PRINTER_REFRESH_EVERY_N_POLLS == 0:
            latest_printers = detect_installed_printers()
            if latest_printers != printers:
                printers = latest_printers
                log(f"Printer list updated ({len(printers)}): {', '.join(printers)}")
        poll_count += 1

        state = poll_jobs(printers, computer_name)
        enabled = state["enabled"]
        selected_printer = state["printer_name"]
        jobs = state["jobs"]

        if last_enabled_state is None or last_enabled_state != enabled or last_printer_choice != selected_printer:
            status_label = "ON" if enabled else "OFF (Paused)"
            log(f"Panel Settings -> Auto-Print: {status_label} | Target Printer: {selected_printer}")
            last_enabled_state = enabled
            last_printer_choice = selected_printer

        if enabled and jobs:
            log(f"Found {len(jobs)} waiting print job(s).")
            for job in jobs:
                queue_id = job["queue_id"]
                doc_id = job["doc_id"]
                orig_name = job["original_name"]
                job_printer = job.get("printer_name") or selected_printer or "Default"

                log(f"Processing Job #{queue_id}: {orig_name} (Copies: {job.get('copies', 1)}, Printer: {job_printer})")

                if not claim_job(queue_id):
                    log(f"Could not claim job #{queue_id}, skipping.")
                    continue

                local_file = os.path.join(temp_dir, f"job_{queue_id}_{orig_name}")
                if download_file(doc_id, local_file):
                    log(f"Downloaded file to {local_file}")
                    success = print_file(local_file, job_printer)

                    if success:
                        complete_job(queue_id, "completed")
                        log(f"Job #{queue_id} marked as completed.")
                    else:
                        complete_job(queue_id, "failed")
                        log(f"Job #{queue_id} failed during printing.")

                    try:
                        if os.path.exists(local_file):
                            os.remove(local_file)
                    except Exception:
                        pass
                else:
                    log(f"Failed to download document for job #{queue_id}")
                    complete_job(queue_id, "failed")

        time.sleep(POLL_INTERVAL_SECONDS)


if __name__ == "__main__":
    main()
