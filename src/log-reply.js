const fs = require('fs');
const path = require('path');
const ctx = $input.first().json;
const { config, lead, ai, decision, reason, booking } = ctx;
const first = lead.name.split(' ')[0];

const messages = {
  qualified: () => `Thanks ${first}, your intro call is booked for ${booking.localTime} (Singapore time).`,
  already_booked: () => `Thanks ${first}, there is already an upcoming call for this email. We will be in touch if anything needs to change.`,
  not_a_fit: () => `Thanks ${first}. Our projects start at S$${config.minBudget}, so we may not be the right fit for this one.`,
  human_review: () => `Thanks ${first}, we have your enquiry. A person will read it and reply by email.`,
};

let logged = true;
try {
  fs.mkdirSync($env.BOOKING_DATA_DIR, { recursive: true });
  fs.appendFileSync(path.join($env.BOOKING_DATA_DIR, 'leads.jsonl'),
    JSON.stringify({ at: new Date().toISOString(), decision, reason, lead, ai, booking }) + '\n');
} catch (e) { logged = false; }

// Never promise a follow up if the lead was not saved anywhere.
if (!logged && decision !== 'qualified') {
  return [{ json: { status: 500, reply: { ok: false, errors: ['Something went wrong. Please try again later.'] } } }];
}
const reply = { ok: true, decision, message: messages[decision]() };
if (booking) reply.start = booking.start;
return [{ json: { status: 200, reply } }];
