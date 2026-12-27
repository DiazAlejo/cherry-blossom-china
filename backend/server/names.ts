// Player names: which are allowed, how a full tag such as "Jade Heron#0042" is written and read, and the names given to new players.

export const NAME_MIN = 3;
export const NAME_MAX = 16;

// Letters stop at the Latin script because the rude word lists below are English and Spanish: other scripts could not be checked,
// and their look-alike letters would spell the listed words unseen.
const ALLOWED = /^[\p{Script=Latin}0-9 _-]+$/u;

// Refused wherever they appear in a name.
const ANYWHERE = [
  'fuck', 'shit', 'cunt', 'bitch', 'whore', 'pussy', 'dildo', 'penis', 'vagina', 'hitler', 'porn', 'slut', 'nigger', 'nigga', 'faggot', 'tranny',
  'asshole', 'blowjob', 'retard', 'jizz', 'kkk', 'chingchong', 'mierda', 'pendejo', 'pendeja', 'cabron', 'maricon', 'chinga', 'mamabicho', 'hijueputa', 'hijoputa',
];
// Refused only as a whole word, because ordinary words and surnames contain them: grass, peacock, grape, therapist, computadora, Vergara.
const ALONE = [
  'ass', 'shit', 'cock', 'dick', 'tit', 'cum', 'fag', 'rape', 'rapist', 'anal', 'sex', 'nazi', 'coon', 'chink', 'spic', 'kike', 'dyke', 'wank', 'wanker', 'twat',
  'puta', 'puto', 'verga', 'pinga', 'bicho', 'culo', 'joder', 'crica', 'polla', 'coño',
];
// Names with a listed word inside: the English town, and Japanese ones such as Yoshito and Toshitaka.
const INNOCENT = /scunthorpe|(?:yo|to)shit(?=[ao])/g;

// Each letter may be drawn out, so "fuuuck" is caught, and a doubled letter must stay doubled, so "Niger" is not.
const drawnOut = (word: string) => word.replace(/(.)\1*/gu, (run, letter) => `${letter}{${run.length},}`);
const anywhere = new RegExp(ANYWHERE.map(drawnOut).join('|'), 'u');
const alone = new RegExp(`^(?:${ALONE.map(drawnOut).join('|')})s?$`, 'u');

const DIGITS: Record<string, string> = { 0: 'o', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
/** Digits read as the letters they stand in for. A 1 is read both ways it is used. */
const readings = (text: string) => ['i', 'l'].map((one) => text.replace(/\d/g, (d) => (d === '1' ? one : DIGITS[d] ?? d)));
// ñ is a letter of its own: without its mark a listed word would become "cono", a cone.
const plain = (text: string) => text.toLowerCase().normalize('NFC').replace(/[^ñ]/gu, (c) => c.normalize('NFD').replace(/\p{M}/gu, ''));

export function isRude(name: string): boolean {
  const words = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').split(/[ _-]+/).map(plain);
  const whole = plain(name).replace(/[ _-]/g, '');
  if (readings(whole).some((text) => anywhere.test(text.replace(INNOCENT, '')))) return true;
  return [...words, whole].some((word) => [word, word.replace(/^\d+|\d+$/g, '')].some((text) => readings(text).some((r) => alone.test(r))));
}

/** The name as it will be kept, or why it cannot be. */
export function checkName(given: unknown): { name: string } | { error: string } {
  if (typeof given !== 'string' || given.length > 200) return { error: 'Type a name.' };
  const name = given.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) return { error: `A name has ${NAME_MIN} to ${NAME_MAX} characters.` };
  if (!ALLOWED.test(name) || !/\p{L}/u.test(name)) return { error: 'Use letters, numbers, spaces, - and _, with at least one letter.' };
  if (isRude(name)) return { error: 'That name is not allowed. Choose another.' };
  return { name };
}

export const nameKey = (name: string) => name.toLowerCase();
export const tagOf = (name: string, number: number) => `${name}#${String(number).padStart(4, '0')}`;

export function readTag(text: string): { key: string; number: number } | null {
  const parts = /^\s*(.{1,40}?)\s*#\s*(\d{4})\s*$/u.exec(text);
  return parts && { key: nameKey(parts[1].normalize('NFKC').replace(/\s+/g, ' ')), number: Number(parts[2]) };
}

const FIRST = ['Swift', 'Quiet', 'Lucky', 'Brave', 'Golden', 'Jade', 'Misty', 'Rapid', 'Silver', 'Crimson', 'Amber', 'Clever'];
const SECOND = ['Heron', 'Fox', 'Lantern', 'Blossom', 'Koi', 'Crane', 'Panda', 'Willow', 'Lotus', 'Maple', 'Sparrow', 'Tiger'];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
/** What a new player is called until they choose. Never the name on their Google account, which may be their real one. */
export const startingName = () => `${pick(FIRST)} ${pick(SECOND)}`;
