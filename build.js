// Puts the files in src/ together into one workflow that n8n can import.
const fs = require('fs');
const path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8').replace(/\r\n/g, '\n');
const nodes = [];
const add = (name, type, typeVersion, x, y, parameters, extra = {}) =>
  nodes.push({ id: name.toLowerCase().replace(/[^a-z]+/g, '_'), name, type: 'n8n-nodes-base.' + type, typeVersion, position: [x, y], parameters, ...extra });
const code = (name, file, x, y) => add(name, 'code', 2, x, y, { jsCode: src(file) });
const check = (name, left, right, x, y) => add(name, 'if', 2.2, x, y, {
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    combinator: 'and',
    conditions: [{ id: 'c1', leftValue: left, rightValue: right, operator: { type: 'string', operation: 'equals' } }],
  }, options: {},
});
const respond = (name, body, status, x, y) => add(name, 'respondToWebhook', 1.1, x, y, {
  respondWith: 'json', responseBody: body, options: { responseCode: status },
});

add('Show form', 'webhook', 2, 0, 0, { path: 'book', responseMode: 'responseNode', options: {} }, { webhookId: 'lead-booking-form' });
add('Send form', 'respondToWebhook', 1.1, 220, 0, {
  respondWith: 'text', responseBody: src('form.html'),
  options: { responseHeaders: { entries: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }] } },
});
add('New lead', 'webhook', 2, 0, 240, { httpMethod: 'POST', path: 'lead', responseMode: 'responseNode', options: {} }, { webhookId: 'lead-booking-lead' });
code('Validate', 'config-validate.js', 220, 240);
check('Is valid?', '={{ String($json.valid) }}', 'true', 440, 240);
respond('Reply with errors', '={{ JSON.stringify({ ok: false, errors: $json.errors }) }}', 400, 660, 420);
code('Build prompt', 'build-prompt.js', 660, 240);
add('Read enquiry (LLM)', 'httpRequest', 4.2, 880, 240, {
  method: 'POST', url: '={{ $json.config.ollamaUrl }}/api/generate', sendBody: true, specifyBody: 'json',
  jsonBody: "={{ JSON.stringify({ model: $json.config.model, prompt: $json.prompt, stream: false, format: 'json', options: { temperature: 0, num_ctx: 4096 } }) }}",
  options: { timeout: 60000 },
}, { onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 1000 });
code('Decide', 'decide.js', 1100, 240);
check('Qualified?', '={{ $json.decision }}', 'qualified', 1320, 240);
code('Book slot', 'book-slot.js', 1540, 160);
code('Log and write reply', 'log-reply.js', 1760, 240);
respond('Reply', '={{ JSON.stringify($json.reply) }}', '={{ $json.status }}', 1980, 240);

const connections = {};
const link = (from, to, output = 0) => {
  const main = (connections[from] ??= { main: [] }).main;
  while (main.length <= output) main.push([]);
  main[output].push({ node: to, type: 'main', index: 0 });
};
link('Show form', 'Send form');
link('New lead', 'Validate');
link('Validate', 'Is valid?');
link('Is valid?', 'Build prompt', 0);
link('Is valid?', 'Reply with errors', 1);
link('Build prompt', 'Read enquiry (LLM)');
link('Read enquiry (LLM)', 'Decide');
link('Decide', 'Qualified?');
link('Qualified?', 'Book slot', 0);
link('Qualified?', 'Log and write reply', 1);
link('Book slot', 'Log and write reply');
link('Log and write reply', 'Reply');

fs.writeFileSync(path.join(__dirname, 'workflows', 'lead-booking.json'), JSON.stringify({
  id: 'LeadBooking00001', name: 'Lead Qualifier and Booking', active: false, nodes, connections,
  settings: { executionOrder: 'v1', timezone: 'Asia/Singapore' }, pinData: {}, tags: [],
}, null, 2) + '\n');
console.log('Built workflows/lead-booking.json');
