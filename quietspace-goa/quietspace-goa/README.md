# QuietSpace — BITS Goa

Static web app to find free classrooms for selected day + multiple hour slots.

**Current Status:** Updated with Semester 2 2025-26 timetable data (34 rooms, 606 class sessions across 11 hours).

## How it works (high level)

1. Parse the official timetable PDF and extract occupancy tuples: (room, day, hour).
2. Convert occupancy into a grid of FREE rooms for each (day, hour).
3. Ship the grid as a `const timetable = [...]` array in `timetable.js`.
4. The UI intersects free-room lists across all selected hours and shows rooms that stay free for the entire gap.

## Features

- **Dynamic UI:** Days and hours are built from the timetable data (no hardcoding)
- **Goa-specific room sorting:** LT* → DLT* → A* → B* → C* → CC* → D* → others
- **Multi-hour selection:** Find rooms free across multiple consecutive hours
- **Pure static:** No backend required; deploy to any static host (Vercel, Netlify, GitHub Pages)
- **Saturday support:** Automatically includes Saturday if present in timetable data

## Updating the data (when timetable changes)

Put the new PDF at `data/timetable.pdf` (or any path), then run:

```bash
# Optional: install pdfplumber (no other deps required)
pip install pdfplumber

# Generate timetable.js from the official timetable PDF
python scripts/build_timetable_from_pdf.py data/timetable.pdf timetable.js
```

Then deploy the static site (Vercel / GitHub Pages / Netlify).

## Notes

- Hour mapping: H=1 is 8:00–9:00, H=2 is 9:00–10:00, and so on.
- Sorting is Goa-specific priority: LT*, DLT*, A*, B*, C*, CC*, D*, then others.
- UI day header normalizes "TH" to "Th" for consistency.
- The site is 100% static; `index.html` includes `timetable.js` before `script.js`.
