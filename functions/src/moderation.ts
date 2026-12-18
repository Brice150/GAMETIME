import list from './data/moderation.json';

export interface ModerationList {
  words: string[];
  allow: string[];
}

export const INAPPROPRIATE = 'inappropriate';

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  $: 's',
  '5': 's',
  '7': 't',
};

export function normalizeText(text: string): string {
  const letters = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0134@$57]/g, (char) => LEET[char]);
  const tokens = letters.split(/[^a-z]+/).filter(Boolean);
  const merged: string[] = [];
  let run = '';
  tokens.forEach((token) => {
    if (token.length === 1) {
      run += token;
      return;
    }
    if (run) merged.push(run);
    run = '';
    merged.push(token);
  });
  if (run) merged.push(run);
  return merged.join(' ');
}

function termPattern(term: string): string {
  return normalizeText(term).replace(
    /([a-z])\1*/g,
    (letters, letter: string) =>
      letters.length === 1 ? `${letter}+` : `${letter}{${letters.length},}`,
  );
}

function wholeWords(term: string): RegExp {
  return new RegExp(`(?:^| )${termPattern(term)}(?= |$)`, 'g');
}

export function createModerator(source: ModerationList) {
  const words = source.words.map((word) => ({
    word,
    pattern: wholeWords(word),
  }));
  const allowed = source.allow.map(wholeWords);

  return (text: string): string | null => {
    let normalized = normalizeText(text);
    allowed.forEach((pattern) => {
      normalized = normalized.replace(pattern, ' ');
    });
    normalized = normalized.replace(/ +/g, ' ').trim();
    const match = words.find(({ pattern }) => {
      pattern.lastIndex = 0;
      return pattern.test(normalized);
    });
    return match?.word ?? null;
  };
}

export const MODERATION_LIST: ModerationList = list;

export const findInappropriate = createModerator(MODERATION_LIST);
