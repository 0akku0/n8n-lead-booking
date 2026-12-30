// Starts many processes that all run the booking step at the same instant.
// Usage: node --test tests/lock.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const file = path.join(__dirname, '..', 'src', 'book-slot.js');
const config = { utcOffset: '+08:00', openHour: 10, closeHour: 17, slotMinutes: 30, daysAhead: 14 };
const child = `
const run = new Function('$input', '$env', 'require', require('fs').readFileSync(${JSON.stringify(file)}, 'utf8'));
const a = JSON.parse(process.argv[1]);
while (Date.now() < a.at) {}
const out = run({ first: () => ({ json: { config: a.config, lead: a.lead, decision: 'qualified' } }) }, { BOOKING_DATA_DIR: a.dir }, require);
console.log(JSON.stringify(out[0].json));`;
const race = (dir, leads, cfg = config) => {
  const at = Date.now() + 2500;
  return Promise.all(leads.map((lead) => new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['-e', child, JSON.stringify({ at, dir, lead, config: cfg })]);
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (c) => (c ? reject(new Error(err)) : resolve(JSON.parse(out))));
  })));
};
const lead = (email) => ({ name: 'Test', email, preferredDate: '', partOfDay: 'any' });
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leadlock'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('12 processes at once never share a slot', async (t) => {
  const r = await race(temp(t), Array.from({ length: 12 }, (_, i) => lead(`p${i}@example.com`)));
  assert.ok(r.every((x) => x.decision === 'qualified'), JSON.stringify(r.map((x) => x.reason)));
  assert.equal(new Set(r.map((x) => x.booking.start)).size, 12);
});
test('8 copies of one lead make one booking', async (t) => {
  const dir = temp(t);
  const r = await race(dir, Array.from({ length: 8 }, () => lead('same@example.com')));
  assert.equal(r.filter((x) => x.decision === 'qualified').length, 1);
  assert.equal(fs.readdirSync(path.join(dir, 'slots')).filter((f) => f.endsWith('.json')).length, 1);
});
test('a full diary goes to a person and leaves no lock behind', async (t) => {
  const dir = temp(t);
  const [r] = await race(dir, [lead('late@example.com')], { ...config, daysAhead: -1 });
  assert.equal(r.decision, 'human_review');
  assert.equal(fs.readdirSync(path.join(dir, 'clients')).length, 0);
});
