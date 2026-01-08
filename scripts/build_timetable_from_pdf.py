#!/usr/bin/env python3
"""build_timetable_from_pdf.py

Generates `timetable.js` for QuietSpace (BITS Goa) from the official timetable PDF.

Usage:
  python scripts/build_timetable_from_pdf.py <input.pdf> [output_js]

Example:
  python scripts/build_timetable_from_pdf.py data/timetable.pdf timetable.js

What it extracts:
  (room, day, hour) tuples from the PDF's DAYS/H and ROOM columns.

Output format (JS):
  const timetable = [
    ['', 'M', 'T', 'W', 'Th', 'F'],
    ['1', 'ROOM\nROOM\n...', ...],
    ...
  ];
"""

from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

# Prefer stdlib; if PDF parsing is needed, allow optional pdfplumber.
try:
    import pdfplumber  # Optional dependency
except Exception:
    pdfplumber = None


DAY_TOKENS = {"M", "T", "W", "TH", "F", "S"}

# DAYS in the website are: M, T, W, Th, F, (optional) S
DAY_CANON = {"M": "M", "T": "T", "W": "W", "TH": "Th", "F": "F", "S": "S"}

# Recognize BITS Goa room codes that appear in the timetable legend:
# - Lecture theatres: LT1..LT4
# - D-wing lecture theatres: DLT5..DLT8
# - Wings: A, B, C, CC, D with 3 digits (e.g., C404, D101, A501, etc.)
ROOM_RE = re.compile(r"^(?:LT\d+|DLT\d+|CC\d{2,3}|[ABCD]\d{3})$", re.IGNORECASE)

# Pattern to match days + hour + room
# Will find patterns like "M W 2 LT4" or "F 10 C301" anywhere in a line
DAYS_HOUR_ROOM_PATTERN = re.compile(
    r"\b(?P<days>(?:M|T|W|TH|F|S)(?:\s+(?:M|T|W|TH|F|S))*)\s+"
    r"(?P<hour>\d{1,2})\s+"
    r"(?P<room>LT\d+|DLT\d+|CC\d{2,3}|[ABCD]\d{3})\b",
    re.IGNORECASE
)


def room_sort_key(room: str):
    r = room.strip().upper()
    if r.startswith("LT"):
        return (0, int(re.sub(r"\D", "", r) or 9999), r)
    if r.startswith("DLT"):
        return (1, int(re.sub(r"\D", "", r) or 9999), r)
    if r.startswith("CC"):
        return (5, int(re.sub(r"\D", "", r) or 9999), r)
    wing = r[0]
    wing_order = {"A": 2, "B": 3, "C": 4, "D": 6}.get(wing, 9)
    num = int(re.sub(r"\D", "", r) or 9999)
    return (wing_order, num, r)


def normalize_room(line: str) -> str | None:
    cand = line.strip().replace(" ", "").upper()
    if not cand or cand in {"TBA", "-", "NA"}:
        return None
    if ROOM_RE.match(cand):
        return cand
    return None


def parse_pdf(pdf_path: Path) -> set[tuple[str, str, int]]:
    """Return a set of (room, day, hour) records.

    Uses pdfplumber if available; otherwise prints a helpful error and exits.
    Parses embedded patterns like: "... M W 2 LT4 ..." finding all matches.
    """
    if pdfplumber is None:
        raise SystemExit(
            "ERROR: pdfplumber not installed. Install with:\n"
            "  pip install pdfplumber\n"
            "(If you're using a venv: python -m pip install pdfplumber)\n"
            "Alternatively, generate timetable.js manually or install a PDF parser."
        )

    records: set[tuple[str, str, int]] = set()

    with pdfplumber.open(str(pdf_path)) as pdf:
        for page in pdf.pages:
            txt = page.extract_text() or ""
            
            # Find all matches of the pattern in each line
            for line in txt.splitlines():
                # Look for all patterns: days + hour + room
                # Each match is independent (handles multi-slot courses)
                for match in DAYS_HOUR_ROOM_PATTERN.finditer(line):
                    days_str = match.group("days").upper()
                    hour_str = match.group("hour")
                    room_str = match.group("room").upper()
                    
                    room = normalize_room(room_str)
                    if not room:
                        continue
                    
                    hour = int(hour_str)
                    if hour < 1 or hour > 20:
                        continue
                    
                    days = days_str.split()
                    
                    # Add records for each day at this hour in this room
                    for d in days:
                        if d in DAY_TOKENS and d in DAY_CANON:
                            records.add((room, DAY_CANON[d], hour))

    return records


def build_timetable(records: set[tuple[str, str, int]]):
    rooms = sorted({r for (r, _, _) in records}, key=room_sort_key)
    days = ["M", "T", "W", "Th", "F", "S"]
    # Only keep days that actually appear in records (but preserve order)
    present_days = sorted({d for (_, d, _) in records}, key=lambda x: days.index(x) if x in days else 999)
    if not present_days:
        present_days = ["M", "T", "W", "Th", "F"]

    max_hour = max((h for (_, _, h) in records), default=14)

    occupancy: dict[str, dict[str, set[int]]] = defaultdict(lambda: defaultdict(set))
    for room, day, hour in records:
        occupancy[room][day].add(hour)

    grid: list[list[str]] = []
    grid.append([""] + present_days)

    for hour in range(1, max_hour + 1):
        row = [str(hour)]
        for day in present_days:
            free = [room for room in rooms if hour not in occupancy[room].get(day, set())]
            row.append("\n".join(free) if free else "No rooms available")
        grid.append(row)

    return grid, present_days, max_hour, rooms


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2

    pdf_path = Path(sys.argv[1]).expanduser().resolve()
    out_path = Path(sys.argv[2]).expanduser().resolve() if len(sys.argv) >= 3 else Path("timetable.js").resolve()

    if not pdf_path.exists():
        print(f"ERROR: PDF not found: {pdf_path}")
        return 2

    records = parse_pdf(pdf_path)
    if not records:
        print("ERROR: No (room, day, hour) records extracted. The PDF format may have changed.")
        return 1

    grid, present_days, max_hour, rooms = build_timetable(records)

    out_js = "// AUTO-GENERATED — do not edit manually\n" \
             + f"// Days: {present_days} | Hours: 1..{max_hour} | Rooms: {len(rooms)}\n" \
             + "const timetable = " + json.dumps(grid, ensure_ascii=False) + ";\n"

    out_path.write_text(out_js, encoding="utf-8")
    print(f"OK - Wrote {out_path}")
    print(f"   Days: {present_days}")
    print(f"   Hours: 1..{max_hour}")
    print(f"   Rooms: {len(rooms)}")
    print(f"   Records: {len(records)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
