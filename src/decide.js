// The model only describes the enquiry. Plain code decides what happens next.
const ctx = $('Build prompt').first().json;
const { config, lead } = ctx;
const raw = $input.first().json;

let ai = null;
try {
  const parsed = typeof raw.response === 'string' ? JSON.parse(raw.response) : null;
  if (parsed && [...config.services, 'other'].includes(parsed.category) && typeof parsed.genuine === 'boolean') {
    ai = { category: parsed.category, genuine: parsed.genuine, summary: String(parsed.summary || '').slice(0, 300) };
  }
} catch (e) { /* handled below: no usable answer means a person decides */ }

let decision, reason;
if (!ai) [decision, reason] = ['human_review', 'The AI step failed or gave an unusable answer'];
else if (!ai.genuine || ai.category === 'other') [decision, reason] = ['human_review', 'Does not clearly match a service'];
else if (lead.budget < config.minBudget) [decision, reason] = ['not_a_fit', `Budget is below ${config.minBudget}`];
else [decision, reason] = ['qualified', `Matches ${ai.category} and meets the minimum budget`];

return [{ json: { config, lead, ai, decision, reason } }];
