// Creating a file with the "wx" flag fails if it already exists, so the
// operating system guarantees that two leads can never take the same slot.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ctx = $input.first().json;
const { config, lead } = ctx;
const root = $env.BOOKING_DATA_DIR;
const slotDir = path.join(root, 'slots');
const clientDir = path.join(root, 'clients');
const HOUR = 3600000, DAY = 24 * HOUR;
const offset = Number(config.utcOffset.slice(0, 3)) * HOUR;
const now = Date.now();

const review = (reason) => [{ json: { ...ctx, decision: 'human_review', reason } }];

function* candidateSlots() {
  const today = new Date(now + offset).toISOString().slice(0, 10);
  const first = lead.preferredDate > today ? lead.preferredDate : today;
  const from = lead.partOfDay === 'afternoon' ? Math.max(13, config.openHour) : config.openHour;
  const to = lead.partOfDay === 'morning' ? Math.min(12, config.closeHour) : config.closeHour;
  const last = Date.parse(today + 'T00:00:00Z') + config.daysAhead * DAY;
  for (let day = Date.parse(first + 'T00:00:00Z'); day <= last; day += DAY) {
    const weekday = new Date(day).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    for (let t = day + from * HOUR; t + config.slotMinutes * 60000 <= day + to * HOUR; t += config.slotMinutes * 60000) {
      const start = t - offset;
      if (start > now + 2 * HOUR) yield start; // at least two hours of notice
    }
  }
}

let clientFile;
let ownsClient = false;
let slotFile;
try {
  fs.mkdirSync(slotDir, { recursive: true });
  fs.mkdirSync(clientDir, { recursive: true });

  // One upcoming call per email, so a double click cannot book twice.
  clientFile = path.join(clientDir, crypto.createHash('sha256').update(lead.email).digest('hex') + '.json');
  for (let attempt = 0; attempt < 2 && !ownsClient; attempt++) {
    try {
      fs.writeFileSync(clientFile, JSON.stringify({ pending: true, at: now }), { flag: 'wx' });
      ownsClient = true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let old = {};
      try { old = JSON.parse(fs.readFileSync(clientFile, 'utf8')); } catch (_) { return review('Another request for this email is in progress'); }
      if (old.start && Date.parse(old.start) > now) {
        // Never reveal the existing time: anyone could type in this email.
        return [{ json: { ...ctx, decision: 'already_booked', reason: 'This email already has an upcoming call' } }];
      }
      if (old.pending && now - old.at < 120000) return review('Another request for this email is in progress');
      fs.unlinkSync(clientFile); // past booking or a stale lock
    }
  }
  if (!ownsClient) return review('Could not lock this email');

  let booking = null;
  for (const start of candidateSlots()) {
    const iso = new Date(start).toISOString();
    const file = path.join(slotDir, iso.replace(/[:.]/g, '') + '.json');
    const candidate = { id: crypto.randomUUID(), start: iso, end: new Date(start + config.slotMinutes * 60000).toISOString() };
    try {
      fs.writeFileSync(file, JSON.stringify({ ...candidate, name: lead.name, email: lead.email }, null, 2), { flag: 'wx' });
      booking = candidate;
      slotFile = file;
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e; // slot taken, try the next one
    }
  }
  if (!booking) {
    fs.unlinkSync(clientFile);
    return review(`No free slot in the next ${config.daysAhead} days`);
  }

  const stamp = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '');
  const text = (s) => s.replace(/([\\;,])/g, '\\$1');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:Lead Booking Demo', 'BEGIN:VEVENT',
    `UID:${booking.id}`, `DTSTAMP:${stamp(new Date(now).toISOString())}`,
    `DTSTART:${stamp(booking.start)}`, `DTEND:${stamp(booking.end)}`,
    `SUMMARY:${text(`Intro call: ${lead.name}`)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  fs.writeFileSync(slotFile.replace(/json$/, 'ics'), ics);
  fs.writeFileSync(clientFile, JSON.stringify({ start: booking.start }));

  const localTime = new Intl.DateTimeFormat('en-SG', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  }).format(new Date(Date.parse(booking.start) + offset));
  return [{ json: { ...ctx, booking: { ...booking, localTime } } }];
} catch (e) {
  // Undo a half finished booking so the slot is not lost.
  try { if (slotFile) fs.unlinkSync(slotFile); } catch (_) {}
  try { if (ownsClient) fs.unlinkSync(clientFile); } catch (_) {}
  return review('Booking failed: ' + e.message);
}
