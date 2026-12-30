// node --test lib/enquiry/enquiry.test.mjs   (Node 23.5 or later). Never touches the network: fetch is replaced below.
import './resolve-ts.mjs';
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';

const { KINDS, LIMIT, message, subject } = await import('@/components/enquiry/b2/sentence');
const { checkEnquiry, isAddress } = await import('./schema.ts');
const { buildMessage } = await import('./message.ts');
const { pickProvider } = await import('./providers/index.ts');
const { createHandler } = await import('./handle.ts');

const full = { name: 'sam', what: 'website', who: 'my bakery', slow: 'orders come in on paper', email: 'sam@example.com' };
const id = 'a'.repeat(32);
let calls, reply, logged;
beforeEach(() => {
  calls = []; logged = []; reply = () => new Response('{}', { status: 200 });
  globalThis.fetch = async (url, options) => { calls.push({ url: String(url), ...options, json: options?.body && JSON.parse(options.body) }); return reply(calls.length); };
  mock.method(console, 'error', (...words) => logged.push(words.join(' ')));
});
const problemsOf = raw => { const got = checkEnquiry(raw); return got.ok ? {} : Object.fromEntries(got.errors.map(e => [e.field, e.problem])); };

// Validation
test('a good enquiry is tidied and keeps only our five answers', () => {
  const got = checkEnquiry({ ...full, name: '  sam \n\t o\u0000neil ', email: ' sam@example.com\u200b', extra: 'x' });
  assert.deepEqual(got, { ok: true, enquiry: { ...full, name: 'sam o neil' } });
});
test('nothing, or not even an object, names every gap', () => {
  const all = { name: 'missing', what: 'missing', who: 'missing', email: 'missing' };
  for (const raw of [undefined, null, 'x', 7, [], {}]) assert.deepEqual(problemsOf(raw), all);
  assert.deepEqual(problemsOf({ ...full, name: ' \u200b\u200d ' }), { name: 'missing' });
  assert.deepEqual(problemsOf({ ...full, slow: '' }), {});
});
test('only text is taken', () => {
  assert.deepEqual(problemsOf({ ...full, name: { a: 1 }, slow: 5 }), { name: 'not-text', slow: 'not-text' });
});
test('limits are the page\'s own', () => {
  for (const field of ['name', 'who', 'slow']) {
    assert.deepEqual(problemsOf({ ...full, [field]: 'x'.repeat(LIMIT[field]) }), {});
    assert.deepEqual(problemsOf({ ...full, [field]: 'x'.repeat(LIMIT[field] + 1) }), { [field]: 'too-long' });
  }
  assert.deepEqual(problemsOf({ ...full, email: `${'x'.repeat(LIMIT.email)}@example.com` }), { email: 'too-long' });
});
test('email check is sound, not strict', () => {
  for (const good of ['a@b.co', 'sam+x@mail.example.com', "o'neil@example.com", 'josé@exämple.com']) assert.ok(isAddress(good), good);
  for (const bad of ['sam', 'sam@x', 'a@x.co,b@x.co', 'a,b@x.co', 'sam <a@x.co>', 'a@.co.uk', 'a@x..co', 'a;b@x.co']) assert.ok(!isAddress(bad), bad);
  assert.deepEqual(problemsOf({ ...full, email: 'a@x.co\r\nBcc: b@x.co' }), { email: 'email' });
});
test('only the page\'s choices', () => {
  for (const { kind } of KINDS) assert.deepEqual(problemsOf({ ...full, what: kind }), {});
  for (const what of ['spaceship', '__proto__', 'Website']) assert.deepEqual(problemsOf({ ...full, what }), { what: 'missing' });
});
test('pasted HTML and emoji are kept as typed', () => {
  const got = checkEnquiry({ ...full, who: '<b>my shop</b>', name: 'Zoë 👩🏽‍🌾' });
  assert.equal(got.enquiry.who, '<b>my shop</b>');
  assert.equal(got.enquiry.name, 'Zoë 👩🏽‍🌾');
});

// Message
test('the email says what the page says, and reply goes to the visitor', () => {
  const got = buildMessage(full);
  assert.equal(got.text, message(full));
  assert.equal(got.subject, subject(full));
  assert.equal(got.replyTo, full.email);
  assert.equal(got.html, '<p dir="auto">hi purpl,</p>\n<p dir="auto">i&#39;d like a website for my bakery.<br>i&#39;m sam. my email is sam@example.com</p>\n<p dir="auto">the hard part is orders come in on paper.</p>');
});
test('nothing typed becomes markup', () => {
  const { html } = buildMessage({ ...full, name: '"><script>alert(1)</script>', who: '<img src=x onerror=alert(1)> & co', slow: "'x'" });
  assert.deepEqual([...new Set(html.match(/<[^>]*>/g))], ['<p dir="auto">', '</p>', '<br>']);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; &amp; co/);
});

// Providers
const deliver = env => pickProvider(env).provider.send({ enquiry: full, message: buildMessage(full), id });
test('resend gets the request its docs describe', async () => {
  assert.deepEqual(await deliver({ ENQUIRY_API_KEY: ' k1 ' }), { ok: true });
  const [{ url, method, headers, json, redirect }] = calls;
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(method, 'POST');
  assert.equal(redirect, 'manual');
  assert.equal(headers.Authorization, 'Bearer k1');
  assert.equal(headers['Content-Type'], 'application/json');
  assert.equal(headers['Idempotency-Key'], id);
  assert.ok(headers['User-Agent']);
  const { html, ...rest } = json;
  assert.ok(html.startsWith('<p'));
  assert.deepEqual(rest, { from: 'purpl enquiry <enquiry@purpl.au>', to: ['contact@purpl.au'], subject: 'enquiry from sam', text: message(full), reply_to: ['sam@example.com'] });
});
test('from and to can be changed', async () => {
  await deliver({ ENQUIRY_PROVIDER: 'Resend', RESEND_API_KEY: 'k2', ENQUIRY_FROM: 'hi@purpl.au', ENQUIRY_TO: 'test@purpl.au' });
  assert.equal(calls[0].headers.Authorization, 'Bearer k2');
  assert.equal(calls[0].json.from, 'hi@purpl.au');
  assert.deepEqual(calls[0].json.to, ['test@purpl.au']);
});
test('a webhook gets plain fields, and slack one escaped text', async () => {
  await deliver({ ENQUIRY_PROVIDER: 'webhook', ENQUIRY_WEBHOOK_URL: 'https://example.com/hook', RESEND_API_KEY: 'secret' });
  assert.equal(calls[0].url, 'https://example.com/hook');
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.deepEqual(calls[0].json, { id, name: 'sam', email: 'sam@example.com', subject: 'enquiry from sam', message: message(full), what: 'a website', who: 'my bakery', hard_part: 'orders come in on paper' });
  const nasty = { ...full, who: '<!channel> & co' };
  await pickProvider({ ENQUIRY_PROVIDER: 'webhook', ENQUIRY_WEBHOOK_URL: 'https://hooks.slack.com/services/x' }).provider.send({ enquiry: nasty, message: buildMessage(nasty), id });
  assert.deepEqual(Object.keys(calls[1].json), ['text']);
  assert.match(calls[1].json.text, /&lt;!channel&gt; &amp; co/);
});
test('provider trouble comes back as a reason, not an exception', async () => {
  reply = () => new Response('secret detail', { status: 403 });
  assert.deepEqual(await deliver({ RESEND_API_KEY: 'k' }), { ok: false, reason: 'api-error', status: 403 });
  reply = () => { throw new TypeError('fetch failed'); };
  assert.deepEqual(await deliver({ RESEND_API_KEY: 'k' }), { ok: false, reason: 'network-error' });
  reply = () => { throw new DOMException('slow', 'TimeoutError'); };
  assert.deepEqual(await deliver({ RESEND_API_KEY: 'k' }), { ok: false, reason: 'timeout' });
});
test('nothing set is quietly off, half set says which name is wrong', () => {
  assert.deepEqual(pickProvider({}), { provider: null });
  for (const [env, name] of [
    [{ ENQUIRY_PROVIDER: 'resend' }, 'ENQUIRY_API_KEY'],
    [{ ENQUIRY_PROVIDER: 'pigeon' }, 'ENQUIRY_PROVIDER'],
    [{ ENQUIRY_PROVIDER: 'webhook' }, 'ENQUIRY_WEBHOOK_URL'],
    [{ ENQUIRY_PROVIDER: 'webhook', ENQUIRY_WEBHOOK_URL: 'http://example.com' }, 'ENQUIRY_WEBHOOK_URL'],
    [{ RESEND_API_KEY: 'hush', ENQUIRY_FROM: 'purpl' }, 'ENQUIRY_FROM'],
    [{ RESEND_API_KEY: 'hush', ENQUIRY_TO: 'a@x.co, b@x.co' }, 'ENQUIRY_TO'],
  ]) {
    const got = pickProvider(env);
    assert.equal(got.provider, null);
    assert.ok(got.problem.startsWith(name), got.problem);
    assert.doesNotMatch(got.problem, /hush/);
  }
});

// Route
function setup(result = { ok: true }) {
  const sent = [], clock = { now: 0 };
  const provider = { name: 'fake', send: async delivery => { sent.push(delivery); return result; } };
  const handle = createHandler({ pick: () => ({ provider: result ? provider : null }), now: () => clock.now });
  const post = async (change = {}, headers = {}, raw) => {
    const response = await handle(new Request('http://purpl.test/api/enquiry', {
      method: 'POST',
      headers: { host: 'purpl.test', origin: 'https://purpl.test', 'content-type': 'application/json', 'x-real-ip': '1.1.1.1', ...headers },
      body: raw ?? JSON.stringify({ answers: full, trap: '', elapsed: 9000, id, ...change }),
    }));
    return { status: response.status, ...await response.json() };
  };
  return { post, sent, clock };
}
test('a good enquiry is sent once, and a retry of the same press is not sent again', async () => {
  const { post, sent } = setup();
  assert.deepEqual(await post(), { status: 200, ok: true });
  assert.deepEqual(await post(), { status: 200, ok: true });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], { enquiry: full, message: buildMessage(full), id });
  await post({ id: 'b'.repeat(32) });
  assert.equal(sent.length, 2);
});
test('only this site may post', async () => {
  const { post, sent } = setup();
  for (const origin of ['https://evil.test', 'null', 'https://purpl.test.evil.test', '']) assert.deepEqual(await post({}, { origin }), { status: 403, ok: false, reason: 'bad-origin' }, origin);
  assert.equal(sent.length, 0);
  assert.equal((await post({}, { host: '127.0.0.1:3420', origin: 'http://127.0.0.1:3420' })).status, 200);
  assert.equal((await post({}, { host: 'x', 'x-forwarded-host': 'purpl-git-x.vercel.app', origin: 'https://purpl-git-x.vercel.app' })).status, 200);
});
test('referer stands in for a missing origin', async () => {
  const { post } = setup();
  const headers = { host: 'purpl.test', 'content-type': 'application/json', referer: 'https://purpl.test/lab/enquiry/b2' };
  const handle = createHandler({ pick: () => ({ provider: null }) });
  const ask = more => handle(new Request('http://x.test', { method: 'POST', headers: { ...headers, ...more }, body: '{}' })).then(r => r.status);
  assert.equal(await ask({}), 400);
  assert.equal(await ask({ referer: 'https://evil.test/purpl.test' }), 403);
  assert.equal((await post()).status, 200);
});
test('the trap and the clock refuse', async () => {
  const { post, sent } = setup();
  for (const change of [{ trap: 'x' }, { trap: undefined }, { elapsed: 500 }, { elapsed: 'soon' }, { elapsed: undefined }]) assert.deepEqual(await post(change), { status: 400, ok: false, reason: 'refused' });
  assert.equal(sent.length, 0);
});
test('five in ten minutes from one address, then a wait', async () => {
  const { post, clock } = setup();
  for (let i = 0; i < 5; i++) assert.equal((await post()).status, 200);
  assert.deepEqual(await post(), { status: 429, ok: false, reason: 'too-many' });
  assert.equal((await post({}, { 'x-real-ip': '2.2.2.2' })).status, 200);
  clock.now = 10 * 60_000;
  assert.equal((await post()).status, 200);
});
test('forty a day from one copy, whoever asks, then the email app until tomorrow', async () => {
  const { post, sent, clock } = setup();
  const press = n => post({ id: String(n).padStart(32, 'c') }, { 'x-real-ip': `9.9.${n}.1` });
  for (let n = 0; n < 40; n++) assert.equal((await press(n)).status, 200);
  assert.deepEqual(await press(40), { status: 429, ok: false, reason: 'too-many' });
  assert.equal(sent.length, 40);
  clock.now = 24 * 60 * 60_000;
  assert.equal((await press(41)).status, 200);
});
test('bad bodies are turned away', async () => {
  const { post, sent } = setup();
  assert.equal((await post({}, {}, '{nope')).status, 400);
  assert.equal((await post({}, {}, 'null')).status, 400);
  assert.equal((await post({}, {}, `"${'x'.repeat(10_001)}"`)).status, 413);
  assert.equal((await post({}, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post({ id: 'x' })).status, 400);
  assert.equal(sent.length, 0);
});
test('the longest enquiry in a wide script fits under the size cap', async () => {
  const wide = n => '字'.repeat(n);
  const { post } = setup();
  assert.equal((await post({ answers: { ...full, name: wide(LIMIT.name), who: wide(LIMIT.who), slow: wide(LIMIT.slow) } })).status, 200);
});
test('a bad answer is named but never repeated', async () => {
  const { post, sent } = setup();
  assert.deepEqual(await post({ answers: { ...full, email: 'sam@secret' } }), { status: 422, ok: false, reason: 'invalid', fields: [{ field: 'email', problem: 'email' }] });
  assert.equal(sent.length, 0);
});
test('not configured and provider failure, with nothing about the visitor in the log', async () => {
  assert.deepEqual(await setup(null).post(), { status: 503, ok: false, reason: 'not-configured' });
  const { post, sent } = setup({ ok: false, reason: 'api-error', status: 401 });
  assert.deepEqual(await post(), { status: 502, ok: false, reason: 'not-sent' });
  assert.deepEqual(logged, ['[enquiry] fake api-error 401']);
  await post();
  assert.equal(sent.length, 2, 'a failed press may be tried again');
});

// The page's side
let copies = 0;
const loadSend = () => import(`../../components/enquiry/b2/send.ts?copy=${copies++}`);
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const meta = { startedAt: Date.now() - 60_000, trap: '' };
test('the page asks once whether sending is on, and does not post when it is off', async () => {
  const { isConfigured, sendEnquiry } = await loadSend();
  reply = () => json({ configured: false });
  assert.equal(await isConfigured(), false);
  assert.equal(await sendEnquiry(full, meta), 'not-configured');
  assert.equal(calls.length, 1);
});
test('the page sends what the route accepts', async () => {
  const { sendEnquiry } = await loadSend();
  reply = n => json(n === 1 ? { configured: true } : { ok: true });
  assert.equal(await sendEnquiry(full, meta), 'sent');
  assert.equal(calls[1].url, '/api/enquiry');
  assert.equal((await setup().post(calls[1].json)).status, 200);
});
test('a lost connection is tried once more with the same id', async () => {
  const { sendEnquiry } = await loadSend();
  reply = n => { if (n === 2) throw new TypeError('lost'); return json(n === 1 ? { configured: true } : { ok: true }); };
  assert.equal(await sendEnquiry(full, meta), 'sent');
  assert.equal(calls[1].json.id, calls[2].json.id);
});
test('everything else is failed, without a retry', async () => {
  for (const bad of [() => json({ ok: false, reason: 'not-sent' }, 502), () => new Response('<html>', { status: 200 })]) {
    const { sendEnquiry } = await loadSend();
    calls = [];
    reply = n => (n === 1 ? json({ configured: true }) : bad());
    assert.equal(await sendEnquiry(full, meta), 'failed');
    assert.equal(calls.length, 2);
  }
});
test('a form filled in a flash waits until the server will believe it', async () => {
  const { sendEnquiry } = await loadSend();
  reply = n => json(n === 1 ? { configured: true } : { ok: true });
  const startedAt = Date.now() - 2800;
  assert.equal(await sendEnquiry(full, { startedAt, trap: '' }), 'sent');
  assert.ok(Date.now() - startedAt >= 3000);
  assert.ok(calls[1].json.elapsed >= 3000);
});
