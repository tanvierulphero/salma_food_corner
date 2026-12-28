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
import json
import time
import shutil
import socket
import subprocess
import ctypes
import urllib.request
import urllib.parse
import urllib.error

# --- CONFIGURATION ---
SERVER_API_URL = "https://localmarket247.top/print/agent_api.php"
AGENT_TOKEN = "YOUR_SECRET_AGENT_TOKEN_HERE"  # print.php থেকে কপি করা এজেন্ট টোকেন বসান
POLL_INTERVAL_SECONDS = 5
PRINTER_REFRESH_EVERY_N_POLLS = 12  # প্রতি ~৬০ সেকেন্ডে পিসির প্রিন্টার তালিকা রিফ্রেশ


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
LOG_FILE = os.path.join(SCRIPT_DIR, "agent.log")
LOG_MAX_BYTES = 2 * 1024 * 1024
_SINGLE_INSTANCE_MUTEX = None


def _rotate_log_if_needed():
    try:
        if os.path.isfile(LOG_FILE) and os.path.getsize(LOG_FILE) > LOG_MAX_BYTES:
            old_log = LOG_FILE + ".old"
            if os.path.isfile(old_log):
                os.remove(old_log)
            os.replace(LOG_FILE, old_log)
    except Exception:
        pass


def log(msg):
    line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}"
    if sys.stdout is not None:
        try:
            print(line, flush=True)
        except Exception:
            pass
    try:
        _rotate_log_if_needed()
        with open(LOG_FILE, "a", encoding="utf-8", errors="replace") as lf:
            lf.write(line + "\n")
    except Exception:
        pass


def acquire_single_instance_lock():
    """Prevents multiple PrintFlow agent processes from running simultaneously on Windows."""
    global _SINGLE_INSTANCE_MUTEX
    if sys.platform != "win32":
        return True
    try:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.CreateMutexW(None, False, "Local\\PrintFlowAutoPrintAgent_V2")
        last_err = kernel32.GetLastError()
        _SINGLE_INSTANCE_MUTEX = handle
        if handle and last_err == 183:  # ERROR_ALREADY_EXISTS
            return False
    except Exception:
        pass
    return True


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


def _http_post_json(url, payload, timeout=15):
    body = json.dumps(payload).encode("utf-8")
    headers = get_headers()
    headers["Content-Type"] = "application/json; charset=utf-8"
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def _http_post_form(url, form_data, timeout=10):
    body = urllib.parse.urlencode(form_data).encode("utf-8")
    headers = get_headers()
    headers["Content-Type"] = "application/x-www-form-urlencoded; charset=utf-8"
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def poll_jobs(printers, computer_name):
    """Sends installed printers + computer name and fetches waiting print jobs."""
    try:
        status, data = _http_post_json(
            f"{SERVER_API_URL}?action=poll",
            {
                "computer_name": computer_name,
                "printers": printers,
            },
            timeout=15,
        )
        if status == 200 and data.get("ok"):
            return {
                "enabled": bool(data.get("enabled", True)),
                "printer_name": str(data.get("printer_name") or "Default"),
                "bw_printer_name": str(data.get("bw_printer_name") or data.get("printer_name") or "Canon iR2525"),
                "color_printer_name": str(data.get("color_printer_name") or "L130"),
                "jobs": data.get("jobs") if isinstance(data.get("jobs"), list) else [],
            }
    except urllib.error.HTTPError as he:
        err_text = ""
        try:
            err_text = he.read().decode("utf-8", errors="ignore")
        except Exception:
            pass
        log(f"Poll failed with HTTP {he.code}: {err_text}")
    except Exception as e:
        log(f"Poll error: {e}")
    return {
        "enabled": True,
        "printer_name": "Default",
        "bw_printer_name": "Canon iR2525",
        "color_printer_name": "L130",
        "jobs": [],
    }


def claim_job(queue_id):
    try:
        status, data = _http_post_form(
            f"{SERVER_API_URL}?action=claim",
            {"queue_id": queue_id},
            timeout=10,
        )
        return status == 200 and bool(data.get("ok"))
    except Exception as e:
        log(f"Claim error: {e}")
        return False


def complete_job(queue_id, status="completed"):
    try:
        http_status, data = _http_post_form(
            f"{SERVER_API_URL}?action=complete",
            {"queue_id": queue_id, "status": status},
            timeout=10,
        )
        return http_status == 200 and bool(data.get("ok"))
    except Exception as e:
        log(f"Complete error: {e}")
        return False


def download_file(doc_id, save_path):
    try:
        req = urllib.request.Request(
            f"{SERVER_API_URL}?action=download&doc_id={doc_id}",
            headers=get_headers(),
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            if resp.status == 200:
                with open(save_path, "wb") as f:
                    while True:
                        chunk = resp.read(8192)
                        if not chunk:
                            break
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


def _find_windows_tool(exe_names, extra_paths):
    for name in exe_names:
        found = shutil.which(name)
        if found and os.path.isfile(found):
            return found
    for path in extra_paths:
        if path and os.path.isfile(path):
            return path
    return None


def _win_find_pdf_tool():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    local_app = os.environ.get("LOCALAPPDATA", "")
    pf = os.environ.get("ProgramFiles", r"C:\Program Files")
    pf86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")

    sumatra = _find_windows_tool(
        ["SumatraPDF.exe"],
        [
            os.path.join(script_dir, "SumatraPDF.exe"),
            os.path.join(local_app, "SumatraPDF", "SumatraPDF.exe"),
            os.path.join(pf, "SumatraPDF", "SumatraPDF.exe"),
            os.path.join(pf86, "SumatraPDF", "SumatraPDF.exe"),
        ],
    )
    if sumatra:
        return ("sumatra", sumatra)

    pdf_to_printer = _find_windows_tool(
        ["PDFtoPrinter.exe"],
        [os.path.join(script_dir, "PDFtoPrinter.exe")],
    )
    if pdf_to_printer:
        return ("pdftoprinter", pdf_to_printer)

    acro = _find_windows_tool(
        ["AcroRd32.exe", "Acrobat.exe"],
        [
            os.path.join(pf86, "Adobe", "Acrobat Reader DC", "Reader", "AcroRd32.exe"),
            os.path.join(pf, "Adobe", "Acrobat DC", "Acrobat", "Acrobat.exe"),
            os.path.join(pf86, "Adobe", "Reader 11.0", "Reader", "AcroRd32.exe"),
        ],
    )
    if acro:
        return ("acrobat", acro)

    foxit = _find_windows_tool(
        ["FoxitPDFReader.exe", "Foxit Reader.exe"],
        [
            os.path.join(pf86, "Foxit Software", "Foxit PDF Reader", "FoxitPDFReader.exe"),
            os.path.join(pf, "Foxit Software", "Foxit PDF Reader", "FoxitPDFReader.exe"),
            os.path.join(pf86, "Foxit Software", "Foxit Reader", "Foxit Reader.exe"),
        ],
    )
    if foxit:
        return ("foxit", foxit)

    return (None, None)


def _win_shell_print(abs_path, printer_name="", copies=1, is_pdf=False):
    """Prints via ShellExecuteW 'printto' verb or temporary Windows default printer switch."""
    copies = max(1, int(copies or 1))
    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    used_shell = False

    if printer_name:
        try:
            all_ok = True
            for idx in range(copies):
                rc = ctypes.windll.shell32.ShellExecuteW(
                    None,
                    "printto",
                    abs_path,
                    f'"{printer_name}"',
                    None,
                    0,
                )
                if int(rc) <= 32:
                    all_ok = False
                    break
                if idx + 1 < copies:
                    time.sleep(1.5)
            if all_ok:
                log(f"Sent directly via printto -> '{printer_name}' ({copies}x)")
                time.sleep(8)
                return True
        except Exception:
            pass

    prev_default = _win_get_default_printer()
    switched = False
    try:
        if printer_name:
            if _win_set_default_printer(printer_name):
                switched = True
                log(f"Temporarily switched default printer to '{printer_name}'")
            else:
                log(f"WARNING: Could not switch to printer '{printer_name}', using current default.")

        for idx in range(copies):
            try:
                os.startfile(abs_path, "print")
                used_shell = True
            except OSError as oe:
                if is_pdf and getattr(oe, "winerror", None) == 1155:
                    log(
                        "ERROR: Windows could not auto-print PDF (Edge/Chrome has no silent 'print' handler). "
                        "Install SumatraPDF (recommended) or Adobe Acrobat Reader on this PC, or place SumatraPDF.exe next to print_agent.py."
                    )
                else:
                    log(f"Windows print error: {oe}")
                return False
            if idx + 1 < copies:
                time.sleep(2)

        time.sleep(8)
        return used_shell
    finally:
        if switched and prev_default and prev_default != printer_name:
            _win_set_default_printer(prev_default)
            log(f"Restored Windows default printer -> '{prev_default}'")


def _win_print_pdf(abs_path, printer_name="", copies=1):
    copies = max(1, int(copies or 1))
    tool_kind, tool_path = _win_find_pdf_tool()
    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    target_printer = printer_name or _win_get_default_printer() or ""

    if tool_kind == "sumatra":
        cmd = [tool_path]
        if target_printer:
            cmd.extend(["-print-to", target_printer])
        else:
            cmd.append("-print-to-default")
        if copies > 1:
            cmd.extend(["-print-settings", f"{copies}x"])
        cmd.extend(["-silent", "-exit-when-done", abs_path])
        proc = subprocess.run(cmd, creationflags=creation_flags, check=False, timeout=120)
        if proc.returncode == 0:
            log(f"Printed PDF via SumatraPDF -> '{target_printer or 'Default'}' ({copies}x)")
            return True
        log(f"SumatraPDF exited with code {proc.returncode}, trying fallback...")

    elif tool_kind == "pdftoprinter":
        all_ok = True
        for _ in range(copies):
            cmd = [tool_path, abs_path] + ([target_printer] if target_printer else [])
            proc = subprocess.run(cmd, creationflags=creation_flags, check=False, timeout=120)
            if proc.returncode != 0:
                all_ok = False
                break
        if all_ok:
            log(f"Printed PDF via PDFtoPrinter -> '{target_printer or 'Default'}' ({copies}x)")
            return True

    elif tool_kind in ("acrobat", "foxit"):
        for idx in range(copies):
            if target_printer:
                cmd = [tool_path, "/t", abs_path, target_printer]
            else:
                cmd = [tool_path, "/p", "/h", abs_path]
            subprocess.Popen(cmd, creationflags=creation_flags)
            if idx + 1 < copies:
                time.sleep(2)
        log(f"Sent PDF to {tool_kind} -> '{target_printer or 'Default'}' ({copies}x)")
        time.sleep(10)
        return True

    return _win_shell_print(abs_path, printer_name, copies=copies, is_pdf=True)


def _win_print_image(abs_path, printer_name="", copies=1):
    copies = max(1, int(copies or 1))
    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    mspaint = shutil.which("mspaint.exe") or os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "mspaint.exe")
    if mspaint and os.path.isfile(mspaint):
        try:
            all_ok = True
            for _ in range(copies):
                if printer_name:
                    cmd = [mspaint, "/pt", abs_path, printer_name]
                else:
                    cmd = [mspaint, "/p", abs_path]
                proc = subprocess.run(cmd, creationflags=creation_flags, check=False, timeout=60)
                if proc.returncode != 0:
                    all_ok = False
                    break
            if all_ok:
                log(f"Printed image via mspaint -> '{printer_name or 'Default'}' ({copies}x)")
                return True
        except Exception as e:
            log(f"mspaint print fallback error: {e}")

    return _win_shell_print(abs_path, printer_name, copies=copies, is_pdf=False)


def _norm_printer_token(name):
    return "".join(ch for ch in str(name).lower() if ch.isalnum())


def resolve_local_printer_name(requested_printer, installed_printers, color_mode="bw"):
    """Resolves server printer preference (B&W -> Canon iR2525, Color -> L130) to exact local printer name."""
    req = str(requested_printer or "").strip()
    if req.lower() == "default":
        return "Default"

    if req and req.lower() != "auto":
        for p in installed_printers:
            if p.lower() == req.lower():
                return p
        req_norm = _norm_printer_token(req)
        if req_norm:
            for p in installed_printers:
                p_norm = _norm_printer_token(p)
                if req_norm in p_norm or p_norm in req_norm:
                    return p
        return req

    is_color = str(color_mode or "bw").strip().lower() == "color"
    target_key = "l130" if is_color else "2525"
    for p in installed_printers:
        if target_key in _norm_printer_token(p):
            return p
    return "L130" if is_color else "Canon iR2525"


def print_file(file_path, printer_name=None, copies=1):
    """Sends file to the chosen printer (or OS default if Default)."""
    if not os.path.exists(file_path):
        log(f"File not found for printing: {file_path}")
        return False

    abs_path = os.path.abspath(file_path)
    ext = os.path.splitext(abs_path)[1].lower()
    copies = max(1, int(copies or 1))
    pname = str(printer_name).strip() if printer_name else ""
    if pname.lower() == "default":
        pname = ""

    try:
        if sys.platform == "win32":
            log(f"Printing '{os.path.basename(abs_path)}' -> '{pname or 'Windows Default'}' ({copies} copy/copies)")
            if ext == ".pdf":
                return _win_print_pdf(abs_path, pname, copies=copies)
            if ext in (".jpg", ".jpeg", ".png", ".bmp", ".gif", ".tif", ".tiff"):
                return _win_print_image(abs_path, pname, copies=copies)
            return _win_shell_print(abs_path, pname, copies=copies, is_pdf=False)

        cmd = ["lp", "-n", str(copies)]
        if pname:
            cmd.extend(["-d", pname])
        cmd.append(abs_path)
        proc = subprocess.run(cmd, check=False)
        return proc.returncode == 0
    except Exception as e:
        log(f"Print execution error: {e}")
        return False


def main():
    if not acquire_single_instance_lock():
        log("Another PrintFlow Auto-Print Agent instance is already running. Exiting duplicate instance.")
        sys.exit(42)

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

    if sys.platform == "win32":
        pdf_kind, pdf_path = _win_find_pdf_tool()
        if pdf_kind:
            log(f"Silent PDF engine ready: {pdf_kind} ({pdf_path})")
        else:
            log(
                "NOTE: SumatraPDF/Adobe Reader not detected. If Windows opens PDF in Edge/Chrome, "
                "install SumatraPDF (free) for 100% silent automatic PDF printing."
            )

    temp_dir = os.path.join(SCRIPT_DIR, "print_temp")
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
        bw_printer = resolve_local_printer_name(state["bw_printer_name"], printers, "bw")
        color_printer = resolve_local_printer_name(state["color_printer_name"], printers, "color")
        selected_summary = f"B&W={bw_printer} | Color={color_printer}"
        jobs = state["jobs"]

        if last_enabled_state is None or last_enabled_state != enabled or last_printer_choice != selected_summary:
            status_label = "ON" if enabled else "OFF (Paused)"
            log(f"Panel Settings -> Auto-Print: {status_label} | {selected_summary}")
            last_enabled_state = enabled
            last_printer_choice = selected_summary

        if enabled and jobs:
            log(f"Found {len(jobs)} waiting print job(s).")
            for job in jobs:
                queue_id = job["queue_id"]
                doc_id = job["doc_id"]
                orig_name = job["original_name"]
                color_mode = str(job.get("color_mode") or "bw").strip().lower()
                raw_job_printer = job.get("printer_name") or (color_printer if color_mode == "color" else bw_printer)
                job_printer = resolve_local_printer_name(raw_job_printer, printers, color_mode)

                mode_label = "Color" if color_mode == "color" else "B&W"
                log(f"Processing Job #{queue_id}: {orig_name} ({mode_label}, Copies: {job.get('copies', 1)}, Printer: {job_printer})")

                if not claim_job(queue_id):
                    log(f"Could not claim job #{queue_id}, skipping.")
                    continue

                local_file = os.path.join(temp_dir, f"job_{queue_id}_{orig_name}")
                if download_file(doc_id, local_file):
                    log(f"Downloaded file to {local_file}")
                    copies = max(1, int(job.get("copies") or 1))
                    success = print_file(local_file, job_printer, copies=copies)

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
