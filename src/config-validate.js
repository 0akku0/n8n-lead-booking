// Business rules live here. Change these to fit another business.
const config = {
  business: 'Brightside Web Studio',
  services: ['website', 'automation', 'chatbot'],
  minBudget: 500,
  utcOffset: '+08:00',
  openHour: 10,
  closeHour: 17,
  slotMinutes: 30,
  daysAhead: 14,
  ollamaUrl: $env.OLLAMA_URL || 'http://127.0.0.1:11434',
  model: 'llama3.2',
};

const body = $input.first().json.body || {};
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
const lead = {
  name: clean(body.name, 80),
  email: clean(body.email, 120).toLowerCase(),
  message: clean(body.message, 1500),
  budget: String(body.budget ?? '').trim() === '' ? NaN : Number(body.budget),
  preferredDate: clean(body.preferredDate, 10),
  partOfDay: ['morning', 'afternoon'].includes(body.partOfDay) ? body.partOfDay : 'any',
};

const errors = [];
if (lead.name.length < 2) errors.push('Please enter your name.');
if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/.test(lead.email)) errors.push('Please enter a valid email.');
if (lead.message.length < 15) errors.push('Please describe what you need in a sentence or two.');
if (!Number.isFinite(lead.budget) || lead.budget < 0) errors.push('Please enter your budget as a number.');
if (lead.preferredDate) {
  const d = new Date(lead.preferredDate + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lead.preferredDate) || Number.isNaN(d.getTime())
      || d.toISOString().slice(0, 10) !== lead.preferredDate) errors.push('Please choose a valid date.');
}
// Hidden form field. People never see it, simple bots fill it in.
if (clean(body.website, 50)) errors.push('Could not accept this enquiry.');

return [{ json: { config, lead, valid: errors.length === 0, errors } }];
