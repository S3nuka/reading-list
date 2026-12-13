import type { BookFormat } from '@/src/types/book';

export const CORE_GENRES = [
  'Fiction',
  'Sci-Fi',
  'Fantasy',
  'Mystery',
  'Thriller',
  'Non-Fiction',
  'Biography',
  'History',
  'Self-Help',
  'Romance',
  'Adventure',
  'Science',
  'Philosophy',
  'Horror',
  'Classic',
  'Business',
  'Psychology',
] as const;

export const DISCOVER_GENRES = [
  'Sci-Fi',
  'Mystery',
  'Fantasy',
  'Thriller',
  'Biography',
  'History',
  'Self-Help',
  'Fiction',
  'Romance',
  'Science',
  'Philosophy',
  'Horror',
] as const;

const NON_FICTION_GENRES = new Set([
  'Non-Fiction',
  'Biography',
  'History',
  'Self-Help',
  'Science',
  'Philosophy',
  'Business',
  'Psychology',
]);

const FICTION_GENRES = new Set([
  'Fiction',
  'Sci-Fi',
  'Fantasy',
  'Mystery',
  'Thriller',
  'Romance',
  'Adventure',
  'Horror',
  'Classic',
]);

interface GenreRule {
  pattern: RegExp;
  genre: string;
}

const GENRE_RULES: GenreRule[] = [
  { pattern: /\b(sci[- ]?fi|science fiction|cyberpunk|space opera|dystopi|speculative)\b/i, genre: 'Sci-Fi' },
  { pattern: /\b(fantasy|magical realism|magic|mythology|epic fantasy|urban fantasy)\b/i, genre: 'Fantasy' },
  { pattern: /\b(mystery|detective|whodunit|crime fiction|cozy mystery)\b/i, genre: 'Mystery' },
  { pattern: /\b(thriller|suspense|espionage|noir|psychological thriller)\b/i, genre: 'Thriller' },
  { pattern: /\b(horror|gothic|ghost|supernatural|occult)\b/i, genre: 'Horror' },
  { pattern: /\b(romance|love stor)/i, genre: 'Romance' },
  { pattern: /\b(adventure|action & adventure|expedition|survival)\b/i, genre: 'Adventure' },
  { pattern: /\b(classic|classics|literary classic)\b/i, genre: 'Classic' },
  { pattern: /\b(biography|autobiography|memoir|biographical)\b/i, genre: 'Biography' },
  { pattern: /\b(self[- ]?help|personal growth|productivity|habits|motivational|mindfulness)\b/i, genre: 'Self-Help' },
  { pattern: /\b(history|historical(?! fiction)|world war|ancient|civilization|anthropology)\b/i, genre: 'History' },
  { pattern: /\b(psychology|neuroscience|behavioral|mental health|cognitive)\b/i, genre: 'Psychology' },
  { pattern: /\b(business|economics|finance|investing|entrepreneur|leadership|management)\b/i, genre: 'Business' },
  { pattern: /\b(philosophy|ethics|stoicism|existential)\b/i, genre: 'Philosophy' },
  { pattern: /\b(science|physics|biology|astronomy|mathematics|technology|nature|popular science)\b/i, genre: 'Science' },
  { pattern: /\b(non[- ]?fiction|essays|journalism|true crime|politics|sociology|social science)\b/i, genre: 'Non-Fiction' },
  { pattern: /\b(fiction|novel|literary|contemporary|young adult|short stories)\b/i, genre: 'Fiction' },
];

export function normalizeGenres(rawCategories?: string[] | null): {
  genres: string[];
  format: BookFormat | null;
} {
  if (!rawCategories || rawCategories.length === 0) {
    return { genres: [], format: null };
  }

  const found: string[] = [];
  const joined = rawCategories.join(' | ');

  // Detect explicit non-fiction / fiction hints before specific mapping
  const hasNonFictionHint = /\b(non[- ]?fiction|biography|memoir|self[- ]?help|business|economics|psychology|history(?!.*fiction)|popular science|essays|philosophy)\b/i.test(
    joined
  );
  const hasFictionHint = /\b(fiction|novel|sci[- ]?fi|fantasy|mystery|thriller|romance|horror|stories)\b/i.test(
    joined
  );

  for (const raw of rawCategories) {
    const parts = raw.split(/[/,&>]+/).map((p) => p.trim());
    for (const part of parts) {
      if (!part) continue;
      for (const rule of GENRE_RULES) {
        if (rule.pattern.test(part)) {
          if (!found.includes(rule.genre)) {
            found.push(rule.genre);
          }
          break;
        }
      }
    }
  }

  // Prefer specific genres over generic "Fiction" when we already have 2+ specific fiction genres
  let genres = found;
  if (genres.length > 1 && genres.includes('Fiction')) {
    const specificFiction = genres.filter((g) => g !== 'Fiction' && FICTION_GENRES.has(g));
    if (specificFiction.length > 0) {
      genres = [...specificFiction, ...genres.filter((g) => !FICTION_GENRES.has(g))];
    }
  }
  if (genres.length > 1 && genres.includes('Non-Fiction')) {
    const specificNonFiction = genres.filter((g) => g !== 'Non-Fiction' && NON_FICTION_GENRES.has(g));
    if (specificNonFiction.length > 0) {
      genres = [...specificNonFiction, ...genres.filter((g) => !NON_FICTION_GENRES.has(g))];
    }
  }

  genres = genres.slice(0, 3);

  let format: BookFormat | null = null;
  if (genres.some((g) => NON_FICTION_GENRES.has(g)) && !genres.some((g) => FICTION_GENRES.has(g))) {
    format = 'non_fiction';
  } else if (genres.some((g) => FICTION_GENRES.has(g))) {
    format = 'fiction';
  } else if (hasNonFictionHint && !hasFictionHint) {
    format = 'non_fiction';
  } else if (hasFictionHint) {
    format = 'fiction';
  }

  return { genres, format };
}
