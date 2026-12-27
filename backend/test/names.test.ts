// Intent: guests have "a searchable name#1234 they can change (rude words filtered)".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkName, readTag, startingName, tagOf } from '../server/names.ts';

const refused = (name: string) => 'error' in checkName(name);

test('rude words are refused in English and Spanish, however they are spelled', () => {
  for (const name of ['fuck you', 'Fuuuck', 'F u c k', 'f_u-c_k', 'sh1t', 'Sh1tL0rd', 'BigAss', 'a55', 'ass99', 'n1gger', 'Nigga', 'b1tch', 'C0ck', 's1ut', 'Pendejo', 'cabrón', 'Puta', 'el bicho', 'Coño', 'Mierda22']) {
    assert.ok(refused(name), name);
  }
});

test('ordinary names with a rude word inside are allowed', () => {
  for (const name of ['Scunthorpe', 'Grasshopper', 'Peacock', 'Dickens', 'Grape Soda', 'Nigeria', 'Yoshito', 'Essex', 'Computadora', 'Vergara', 'Cono', 'Therapist', 'José 24', 'Ana-María', 'Iñigo']) {
    assert.deepEqual(checkName(name), { name });
  }
});

test('a name has 3 to 16 Latin letters, numbers, spaces, dashes and underscores, and one letter at least', () => {
  assert.deepEqual(checkName('  Jade   Heron '), { name: 'Jade Heron' });
  for (const name of ['ab', 'a name of seventeen', '12345', 'Jade#Heron', '<b>Jade</b>', 'fuсk', 'Jade\u200bHeron', '花间战士']) assert.ok(refused(name), name);
  for (const given of [undefined, null, 7, {}, 'x'.repeat(5000)]) assert.ok('error' in checkName(given));
});

test('every name a new player can be given is allowed', () => {
  // 144 names; 5,000 picks miss one with a chance below 1 in 10^12
  for (const name of new Set(Array.from({ length: 5000 }, startingName))) assert.deepEqual(checkName(name), { name });
});

test('a tag is written with four digits and read in any letter case', () => {
  assert.equal(tagOf('Jade Heron', 42), 'Jade Heron#0042');
  assert.deepEqual(readTag(' JADE  heron #0042 '), { key: 'jade heron', number: 42 });
  for (const text of ['Jade Heron', 'Jade Heron#42', '#0042', 'Jade Heron#00421', '']) assert.equal(readTag(text), null, text);
});
