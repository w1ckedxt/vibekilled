import { messageLimit } from '../shared/model';

const link = 'Leave out links, handles and contact details.';
const language = 'Keep it friendly. No swearing or personal attacks.';
const alphabet: Record<string, string> = {
  '0': 'o', '1': 'i', '2': 'z', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g',
  '@': 'a', '$': 's', '!': 'i', '|': 'i', 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x',
  'і': 'i', 'у': 'y', 'ѕ': 's', 'к': 'k', 'т': 't', 'ν': 'v', 'α': 'a', 'ο': 'o', 'ι': 'i', 'υ': 'u',
};
const hard = /f+u+c*k+|f+c+k+|b+i+t+c+h+|a+s{2,}h+o+l+e+|a+r+s+e+h+o+l+e+|c+u+n+t+|n+i+g{2,}[ae]+r?|f+a+g{2,}o+t+|w+a+n+k+e+r+|k+a+n+k+e+r+|t+y+f+u+s+|k+l+o+o+t+z+a+k+|k+u+t+z+o+o+i+|t+e+r+i+n+g+l+i+j+e+r+|s+c+h+e+i+s+s+|m+e+r+d+e+|p+u+t+a+i+n+|p+u+to+s+|m+i+e+r+d+a+|s+t+f+u+|k+i+l+l+y+o+u+r+s+e+l+f+/;
const word = /\b(?:ass|asses|prick|dick|dickhead|penis|cock|scum|twat|slut|whore|bastard|crap|damn|idiots?|morons?|stupid|losers?|piss|pussy|retard(?:ed)?|stfu|gtfo|wtf|kys|porn|nudes?|sex|lul|eikel|debiel|kut\w*|tering|tiefus|tyfus|godver\w*|verdomme|hoer\w*|slet|sukkel|rotzak|mongool|kloot\w*|idioot|kanker\w*|flikker|zakkenwasser|schijt\w*|shit\w*|fuck\w*|scheisse|arsch\w*|put[ao]|gilipollas|pendejo|connard|conne|stronzo|cazzo|caralho|kurwa|blyat)\b/;
const masked = /\b(?:f[*#_]+(?:c?k|ing)|sh[*#_]+t|b[*#_]+tch|c[*#_]+nt|k[*#_]+t)\b/i;
// In normal conversation "punt" and "dot" are words too. Only treat a spoken
// separator as part of a link when followed by a plausible domain suffix.
const suffixes = 'com net org dev app info xyz online website tech link gg cloud live chat rip shop lol games site click top work studio io nl be uk de fr it es us ca me ly co cc ai ru tv eu biz to in pw pro fun world store zip'.split(' ');
const spaced = (list: string[]) => '(?:' + list.map(s => s.split('').join('\\s*')).join('|') + ')(?![\\p{L}\\p{N}_])';
const obfuscatedDomain = new RegExp(
  String.raw`[\p{L}\d]\s*(?:[\[({]\s*(?:\.|d[o0]t|punt|point|punto)\s*[\])}]|\b(?:d[o0]t|punt|punto)\b|\s\.)\s*` + spaced(suffixes), 'iu');
// After a full stop, "AI", "in", "it", etc. frequently start a sentence.
const splitDomain = new RegExp(String.raw`\.\s+` + spaced('com net org io nl be info dev gg ly xyz cc rip co'.split(' ')), 'iu');

function hasLink(value: string) {
  const lower = value.replace(/[。｡․﹒·•∙⋅‧]/g, '.').replace(/[⁄∕／]/g, '/')
    .replace(/(?<![\w.-])(node|react|vue|next|three|express|d3|nuxt|nest|angular|ember|socket|chart)\.js(?![./\w-])/g, '$1js');
  const joined = lower.replace(/[\s\[\](){}\x60*_-]/gu, '');
  return /(?:h(?:tt|xx)ps?[:/]|ftp:|mailto:|javascript:|data:text|www\.|discordgg|telegramme|tgramme)/iu.test(joined)
    || /[@<>\\]|[/]{2}|[\p{L}\p{N}]\.[\p{L}]{2,}/u.test(lower)
    || obfuscatedDomain.test(lower) || splitDomain.test(lower)
    || /\b(?:\d{1,3}\.){3}\d{1,3}\b|\d{8,}|\.(?:com|net|org|dev|xyz|io|gg|nl|me|ai|co|ru|ly|app|uk|rip|site)(?:\/|$)/iu.test(joined)
    || /\b(?:dm me|whatsapp|onlyfans|join my|free crypto|giveaway|buy followers|follow me|promo code|send nudes)\b/i.test(lower);
}

export function moderate(raw: unknown): { text: string } | { error: string } {
  if (typeof raw !== 'string' || raw.length > messageLimit * 2 || !raw.trim()) return { error: 'Write a short message first.' };
  const text = raw.normalize('NFKC').trim().replace(/ +/g, ' ');
  if ([...text].length > messageLimit) return { error: 'Keep it under ' + (messageLimit + 1) + ' characters.' };
  if (/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}\u034f\u3164\u2800]/u.test(raw)) {
    return { error: 'Use plain text on one line.' };
  }
  const clean = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  if (hasLink(clean)) return { error: link };
  const plain = [...clean].map(c => alphabet[c] ?? c).join('');
  const compact = plain.replace(/[^a-z]/g, '');
  if (word.test(clean) || word.test(plain) || hard.test(compact) || masked.test(clean)
    || /\b(?:k+[^a-z]*u+[^a-z]*t+|k[eao]nker\w*|kotzooi|rot\s*op)\b/.test(plain)
    || /\b(?:bull|dip|horse|dog|holy|pieceof)?s+[^a-z]*h+[^a-z]*i+[^a-z]*t+\w*/.test(plain)
    || /(?:🖕|🔞|пизд|бляд|хуй|сука|操你|傻逼|死ね|씨발|(?:you|u) (?:suck|are trash|are dumb|hoe|are a hoe)|go die)/u.test(clean)) {
    return { error: language };
  }
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text) || /(.)\1{7}|(.{2,15})\2{5}/iu.test(text)
    || (text.length > 26 && /[A-Z]{5}/.test(text) && !/[a-z]/.test(text))) {
    return { error: 'Please skip spam, shouting and repeated characters.' };
  }
  return { text };
}
