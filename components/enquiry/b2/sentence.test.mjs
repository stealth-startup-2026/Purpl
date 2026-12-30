// node --test components/enquiry/b2/sentence.test.mjs   (Node 23 or later reads the .ts file directly)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY, KINDS, LIMIT, LONG_LINK, clean, closed, emailLink, isEmail, leftToDo, message, problemWith, problems, subject } from './sentence.ts';

const full = { ...EMPTY, name: 'sam', what: 'website', who: 'my bakery', slow: 'orders come in on paper', email: 'sam@example.com' };
const read = link => {
  const url = new URL(link);
  return { to: url.pathname, subject: url.searchParams.get('subject'), body: url.searchParams.get('body'), keys: [...url.searchParams.keys()] };
};

test('the email reads as the page does', () => {
  assert.equal(message(full), "hi purpl,\n\ni'd like a website for my bakery.\ni'm sam. my email is sam@example.com\n\nthe hard part is orders come in on paper.");
  assert.equal(subject(full), 'enquiry from sam');
});
test('a skipped last answer leaves no trace', () => {
  assert.equal(message({ ...full, slow: ' \n ' }), "hi purpl,\n\ni'd like a website for my bakery.\ni'm sam. my email is sam@example.com");
});
test('every choice reads properly', () => {
  for (const { kind } of KINDS) assert.doesNotMatch(message({ ...full, what: kind }), /undefined/);
  assert.match(message({ ...full, what: 'other' }), /i'd like something else for my bakery\./);
});
test('punctuation is not doubled', () => {
  assert.match(message({ ...full, who: 'my shop...' }), /for my shop\.\n/);
  assert.match(message({ ...full, who: 'my shop!' }), /for my shop!\n/);
  assert.match(message({ ...full, name: 'Sam Jr.' }), /i'm Sam Jr\. my email/);
  assert.deepEqual(closed('my shop. '), ['my shop', '.']);
  assert.deepEqual(closed('why so slow?'), ['why so slow?', '']);
});
test('the link goes to purpl and cannot be given extra fields', () => {
  const nasty = { ...full, name: 'A&bcc=x@y.z?cc=q#"><img src=x onerror=alert(1)>\r\nBcc: x@y.z', who: '100% & more + a/b' };
  const link = emailLink(nasty), got = read(link);
  assert.equal(got.to, 'contact@purpl.au');
  assert.deepEqual(got.keys, ['subject', 'body']);
  assert.doesNotMatch(got.subject, /[\r\n]/);
  assert.doesNotMatch(link, /[<>"\s]/);
  assert.equal(got.body, message(nasty).replace(/\n/g, '\r\n'));
});
test('other scripts and emoji survive, and half an emoji does not crash the link', () => {
  for (const name of ['李小龙', 'محمد', 'Zoë 👩🏽‍🌾']) assert.ok(read(emailLink({ ...full, name })).body.includes(name));
  assert.equal(clean('hi \ud83d'), 'hi');
  assert.doesNotThrow(() => emailLink({ ...full, name: 'Sam \ud83d' }));
  assert.equal(clean('a\u202eb\u0000c'), 'ab c');
});
test('longest ordinary answers fit, and a longer link is known to be long', () => {
  const words = n => 'word '.repeat(n).slice(0, n);
  const long = { ...full, name: words(LIMIT.name), who: words(LIMIT.who), slow: words(LIMIT.slow) };
  assert.ok(emailLink(long).length < LONG_LINK);
  assert.ok(emailLink({ ...long, slow: '字'.repeat(LIMIT.slow) }).length > LONG_LINK);
});
test('email check is forgiving, and knows no address from half of one', () => {
  for (const good of ['a@b.co', ' sam+x@mail.example.com ', 'josé@exämple.com']) assert.ok(isEmail(good), good);
  for (const bad of ['', 'sam', 'sam@', 'sam@x', 'sam@x.', 'a b@c.de', 'a@@b.co']) assert.ok(!isEmail(bad), bad);
  assert.equal(problemWith('email', ' '), 'missing');
  assert.equal(problemWith('email', 'sam'), 'not-email');
  assert.equal(problemWith('email', 'sam@ex'), 'email');
  assert.equal(problemWith('slow', ''), undefined);
});
test('the page asks for no less of an address than the server takes', () => {
  for (const good of ['a@b.co', "o'neil@example.com", 'josé@exämple.com']) assert.equal(problemWith('email', good), undefined, good);
  for (const bad of ['sam@gmail..com', 'sam..x@example.com', 'sam@.example.com', '"sam"@example.com', 'mailto:sam@example.com', 'sam@example.com,']) assert.equal(problemWith('email', bad), 'email', bad);
});
test('what is left follows the order of the page and skips the optional blank', () => {
  const order = ['what', 'who', 'name', 'email', 'slow'];
  assert.deepEqual(problems(EMPTY, order).map(p => p.field), ['what', 'who', 'name', 'email']);
  assert.deepEqual(problems(full, order), []);
  assert.deepEqual(problems({ ...full, what: 'spaceship' }, order), [{ field: 'what', problem: 'missing' }]);
  assert.equal(leftToDo(problems({ ...full, name: ' ', email: '' }, order), { name: 'your name', email: 'your email' }), 'two blanks to go: your name, your email.');
  assert.equal(leftToDo(problems({ ...full, email: 'sam@' }, order), {}), 'that email address looks unfinished.');
});
