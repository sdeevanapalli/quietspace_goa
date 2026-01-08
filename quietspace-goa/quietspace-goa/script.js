/**
 * QuietSpace – BITS Goa
 * Free Classroom Finder
 *
 * Data comes from timetable.js:
 *   const timetable = [
 *     ['', 'M', 'T', 'W', 'Th', 'F', 'S'],
 *     ['1', 'LT1\nA505\n...', ...],
 *     ...
 *   ];
 *
 * Each cell contains newline-separated list of FREE rooms for that (day, hour).
 * The app finds rooms that are FREE across ALL selected hours.
 */

// Extract days from timetable header
const DAYS = timetable[0].slice(1);
const MAX_HOUR = timetable.length - 1;

/**
 * Convert hour number to ordinal suffix (1st, 2nd, 3rd, etc)
 */
function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

/**
 * Generate hour label with time range
 * Hour 1 = 8:00-9:00 AM, Hour 2 = 9:00-10:00 AM, etc.
 */
function hourLabel(h) {
  const start = 7 + h;  // 1 -> 8 AM
  const end = 8 + h;    // 1 -> 9 AM

  const fmt = (hr24) => {
    const hour12 = ((hr24 + 11) % 12) + 1;
    const ampm = hr24 < 12 ? 'AM' : 'PM';
    return `${hour12}:00 ${ampm}`;
  };

  return `${h}${ordinal(h)} Hour (${fmt(start)} - ${fmt(end)})`;
}

/**
 * Generate sort key for room codes
 * Priority: LT* → DLT* → A* → B* → C* → CC* → D* → others
 * Within each: numeric suffix ascending (LT1 < LT2, A501 < A502)
 */
function roomSortKey(room) {
  const r = (room || '').trim().toUpperCase();

  if (r.startsWith('LT')) {
    const n = parseInt(r.slice(2), 10);
    return [0, Number.isFinite(n) ? n : 9999];
  }
  if (r.startsWith('DLT')) {
    const n = parseInt(r.slice(3), 10);
    return [1, Number.isFinite(n) ? n : 9999];
  }
  if (r.startsWith('CC')) {
    const n = parseInt(r.slice(2), 10);
    return [5, Number.isFinite(n) ? n : 9999];
  }

  const wing = r[0];
  const wingOrder = { A: 2, B: 3, C: 4, D: 6 }[wing];
  if (wingOrder !== undefined) {
    const n = parseInt(r.slice(1), 10);
    return [wingOrder, Number.isFinite(n) ? n : 9999];
  }

  return [9, r];
}

/**
 * Compare two rooms for sorting
 */
function compareRooms(a, b) {
  const ka = roomSortKey(a);
  const kb = roomSortKey(b);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  return String(a).localeCompare(String(b));
}

/**
 * Build day dropdown from timetable data
 */
function buildDaySelect() {
  const sel = document.getElementById('daySelect');
  sel.innerHTML = '';
  const labels = {
    M: 'Monday',
    T: 'Tuesday',
    W: 'Wednesday',
    Th: 'Thursday',
    F: 'Friday',
    S: 'Saturday'
  };

  DAYS.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d;
    opt.textContent = labels[d] || d;
    sel.appendChild(opt);
  });
}

/**
 * Build hour buttons from timetable data
 */
function buildHourButtons() {
  const container = document.getElementById('hourButtons');
  container.innerHTML = '';
  for (let h = 1; h <= MAX_HOUR; h++) {
    const btn = document.createElement('button');
    btn.className = 'hour-btn';
    btn.dataset.hour = String(h);
    btn.textContent = hourLabel(h);
    btn.addEventListener('click', () => btn.classList.toggle('selected'));
    container.appendChild(btn);
  }
}

/**
 * Get currently selected hours from buttons
 */
function getSelectedHours() {
  return Array.from(document.querySelectorAll('.hour-btn.selected'))
    .map((b) => parseInt(b.dataset.hour, 10))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

/**
 * Parse room list from cell (split by newline)
 */
function splitRoomsCell(cell) {
  const s = (cell || '').trim();
  if (!s || s === 'No rooms available') return [];
  return s.split('\n').map((r) => r.trim()).filter(Boolean);
}

/**
 * Find and display available rooms
 * Shows rooms that are FREE across ALL selected hours
 */
function checkAvailability() {
  const day = document.getElementById('daySelect').value;
  const selectedHours = getSelectedHours();

  // Validate selection
  if (selectedHours.length === 0) {
    showResult('error', 'Please select at least one hour.');
    return;
  }

  const dayIndex = DAYS.indexOf(day) + 1;  // +1 for header column
  if (dayIndex < 1) {
    showResult('error', 'Please select a day.');
    return;
  }

  let availableRooms = null;

  // Intersection: rooms that are free in ALL selected hours
  selectedHours.forEach((hour) => {
    const hourIndex = hour;  // Row index equals hour number

    // Get room list for this (day, hour) cell
    const cell = timetable[hourIndex] && timetable[hourIndex][dayIndex]
      ? timetable[hourIndex][dayIndex]
      : '';

    const rooms = splitRoomsCell(cell);

    if (availableRooms === null) {
      // First hour: initialize with all available rooms
      availableRooms = new Set(rooms);
    } else {
      // Subsequent hours: keep only common rooms
      availableRooms = new Set(rooms.filter((r) => availableRooms.has(r)));
    }
  });

  // Display results
  displayResults(day, selectedHours, availableRooms);
}

/**
 * Display results with better formatting
 */
function displayResults(day, hours, availableRooms) {
  const dayLabels = { M: 'Monday', T: 'Tuesday', W: 'Wednesday', Th: 'Thursday', F: 'Friday', S: 'Saturday' };
  const hourTexts = hours.map((h) => `${h}${ordinal(h)}`).join(', ');
  const dayText = dayLabels[day] || day;

  let html = `<div class="results-summary">
    <p><strong>${dayText}</strong> | <strong>${hourTexts}</strong></p>
  </div>`;

  if (availableRooms && availableRooms.size > 0) {
    const sortedRooms = Array.from(availableRooms).sort(compareRooms);
    html += `<div class="rooms-available">
      <h3>✓ Free Classrooms (${sortedRooms.length})</h3>
      <div class="rooms-list">${sortedRooms.join(', ')}</div>
    </div>`;
  } else {
    html += `<div class="rooms-unavailable">
      <h3>✗ No Rooms Available</h3>
      <p>All classrooms are occupied during the selected time slot(s).</p>
    </div>`;
  }

  showResult('success', html);
}

/**
 * Display result message
 */
function showResult(type, message) {
  const resultEl = document.getElementById('result');
  resultEl.className = `result result-${type}`;
  resultEl.innerHTML = message;
}

/**
 * Clear all selections
 */
function clearSelections() {
  document.querySelectorAll('.hour-btn').forEach((btn) => btn.classList.remove('selected'));
  document.getElementById('result').innerHTML = '';
}

/**
 * Initialize UI when page loads
 */
window.addEventListener('DOMContentLoaded', () => {
  buildDaySelect();
  buildHourButtons();

  document.getElementById('checkBtn').addEventListener('click', checkAvailability);
  document.getElementById('clearBtn').addEventListener('click', clearSelections);

  // Allow Enter key to check
  document.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && document.activeElement !== document.getElementById('daySelect')) {
      checkAvailability();
    }
  });
});
