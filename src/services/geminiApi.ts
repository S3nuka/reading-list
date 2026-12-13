import type {
  Book,
  BookFormat,
  RecommendedBook,
  TasteAlignment,
} from '@/src/types/book';
import { formatAuthors, normalizeBookMatchKey } from '@/src/utils/format';
import { verifyBookOnline } from '@/src/services/booksApi';

const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
] as const;

interface GeminiCandidate {
  title: string;
  author: string;
  whyFits: string;
}

interface GeminiResponseJson {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    code?: number;
  };
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function callGeminiJson(
  apiKey: string,
  prompt: string
): Promise<{ text: string; model: string }> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Add your Gemini API key in Settings to unlock AI recommendations.');
  }

  let lastError = 'Unable to reach Gemini API.';

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.75,
            responseMimeType: 'application/json',
          },
        }),
      });

      const data = (await response.json()) as GeminiResponseJson;

      if (!response.ok) {
        const msg = data.error?.message || `HTTP ${response.status}`;
        if (response.status === 401 || response.status === 403) {
          throw new Error(`Invalid Gemini API key: ${msg}`);
        }
        lastError = `${model}: ${msg}`;
        // Retry with fallback model on 404/429/500/503
        continue;
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastError = `${model}: Empty response from Gemini.`;
        continue;
      }

      return { text, model };
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Invalid Gemini API key')) {
        throw err;
      }
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(lastError);
}

export async function testGeminiConnection(
  apiKey: string
): Promise<{ ok: boolean; model?: string; message: string }> {
  try {
    const { model } = await callGeminiJson(
      apiKey,
      'Return JSON: {"status":"ok"}'
    );
    return {
      ok: true,
      model,
      message: `Connected via ${model}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Connection failed.',
    };
  }
}

function buildLibraryContext(books: Book[]): {
  tasteSummary: string;
  excludeKeys: Set<string>;
  excludeTitlesList: string;
} {
  const excludeKeys = new Set<string>();
  for (const b of books) {
    excludeKeys.add(normalizeBookMatchKey(b.title, b.authors));
  }

  const loved = books
    .filter((b) => (b.rating ?? 0) >= 4 || b.status === 'finished' || b.status === 'reading')
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 12);

  const tasteSummary =
    loved.length > 0
      ? loved
          .map(
            (b) =>
              `- "${b.title}" by ${formatAuthors(b.authors)} [${b.status}${
                b.rating ? `, rated ${b.rating}/5` : ''
              }${b.genres.length ? `, genres: ${b.genres.join(', ')}` : ''}]`
          )
          .join('\n')
      : 'No reading history logged yet.';

  const excludeTitlesList = books
    .slice(0, 60)
    .map((b) => `"${b.title}" (${formatAuthors(b.authors)})`)
    .join(', ');

  return { tasteSummary, excludeKeys, excludeTitlesList };
}

async function verifyCandidates(
  candidates: GeminiCandidate[],
  excludeKeys: Set<string>,
  googleBooksApiKey?: string | null,
  maxPicks = 5
): Promise<RecommendedBook[]> {
  const settled = await Promise.all(
    candidates.slice(0, 7).map(async (item) => {
      if (!item.title?.trim()) return null;
      const verified = await verifyBookOnline(item.title, item.author ?? '', googleBooksApiKey);
      if (!verified) return null;
      const key = normalizeBookMatchKey(verified.title, verified.authors);
      if (excludeKeys.has(key)) return null;
      return {
        book: verified,
        whyFits: item.whyFits?.trim() || 'A strong match for your reading shelf.',
      } satisfies RecommendedBook;
    })
  );

  const seen = new Set<string>();
  const finalPicks: RecommendedBook[] = [];
  for (const rec of settled) {
    if (!rec) continue;
    const key = normalizeBookMatchKey(rec.book.title, rec.book.authors);
    if (seen.has(key)) continue;
    seen.add(key);
    finalPicks.push(rec);
    if (finalPicks.length >= maxPicks) break;
  }
  return finalPicks;
}

export async function getDiscoverRecommendations(params: {
  books: Book[];
  format: 'any' | BookFormat;
  genres: string[];
  alignment: TasteAlignment;
  vibe: string;
  apiKey: string;
  googleBooksApiKey?: string | null;
}): Promise<{ picks: RecommendedBook[]; model: string }> {
  const { books, format, genres, alignment, vibe, apiKey, googleBooksApiKey } = params;
  const { tasteSummary, excludeKeys, excludeTitlesList } = buildLibraryContext(books);

  const alignmentGuidance: Record<TasteAlignment, string> = {
    my_taste: 'Closely match the pacing, prose style, and themes of the user’s favorite reads.',
    fresh: 'Suggest fresh authors and adjacent genres that feel naturally appealing without being repetitive.',
    different: 'Offer bold, acclaimed left-field picks outside their usual comfort zone.',
  };

  const formatLine =
    format === 'any'
      ? 'Any format (Fiction or Non-Fiction)'
      : format === 'fiction'
      ? 'Fiction only'
      : 'Non-Fiction only';

  const genreLine =
    genres.length > 0 ? genres.join(', ') : 'Any genre';

  const prompt = `You are a deeply knowledgeable literary curator for a personal Reading List mobile app.
Recommend 6 REAL, published, well-verified books matching these preferences:
- Format: ${formatLine}
- Genres: ${genreLine}
- Taste Alignment: ${alignment} (${alignmentGuidance[alignment]})
- Optional Vibe / Prompt: ${vibe.trim() || 'None specified'}

User's recent & top-rated library:
${tasteSummary}

NEVER recommend any book already in the user's library:
${excludeTitlesList || 'None'}

Respond strictly with valid JSON matching this schema:
{
  "recommendations": [
    {
      "title": "Exact published book title",
      "author": "Primary author full name",
      "whyFits": "One crisp, engaging sentence (12-22 words) explaining why this fits their taste or vibe."
    }
  ]
}`;

  const { text, model } = await callGeminiJson(apiKey, prompt);
  const parsed = JSON.parse(extractJsonText(text)) as {
    recommendations?: GeminiCandidate[];
  };

  const candidates = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
  if (candidates.length === 0) {
    throw new Error('Gemini returned no book suggestions. Try adjusting your vibe or filters.');
  }

  const picks = await verifyCandidates(candidates, excludeKeys, googleBooksApiKey, 5);
  if (picks.length === 0) {
    throw new Error('Could not verify suggestions on Google Books. Please try again.');
  }

  return { picks, model };
}

export async function getBecauseYouReadRecommendations(params: {
  books: Book[];
  apiKey: string;
  googleBooksApiKey?: string | null;
}): Promise<{ basedOnTitles: string[]; picks: RecommendedBook[]; model: string }> {
  const { books, apiKey, googleBooksApiKey } = params;
  const { excludeKeys, excludeTitlesList } = buildLibraryContext(books);

  const anchors = [...books]
    .filter((b) => b.status === 'finished' || b.status === 'reading')
    .sort((a, b) => {
      const ratingDiff = (b.rating ?? 3.5) - (a.rating ?? 3.5);
      if (Math.abs(ratingDiff) >= 1) return ratingDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .slice(0, 3);

  const fallbackAnchors = anchors.length > 0 ? anchors : books.slice(0, 3);
  if (fallbackAnchors.length === 0) {
    return { basedOnTitles: [], picks: [], model: '' };
  }

  const basedOnTitles = fallbackAnchors.map((b) => b.title);
  const anchorLines = fallbackAnchors
    .map(
      (b) =>
        `- "${b.title}" by ${formatAuthors(b.authors)} (${b.genres.join(', ') || 'General'})`
    )
    .join('\n');

  const prompt = `You are a book recommendation curator.
Based specifically on these recent reads:
${anchorLines}

Recommend 6 REAL, widely published books that a reader of those books would love next.
NEVER recommend any book already in the user's library:
${excludeTitlesList || 'None'}

Respond strictly with valid JSON:
{
  "recommendations": [
    {
      "title": "Exact published book title",
      "author": "Primary author full name",
      "whyFits": "Ultra-short pitch (5-10 words), e.g. 'Fast-paced multiverse thriller with heart.'"
    }
  ]
}`;

  const { text, model } = await callGeminiJson(apiKey, prompt);
  const parsed = JSON.parse(extractJsonText(text)) as {
    recommendations?: GeminiCandidate[];
  };

  const candidates = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
  const picks = await verifyCandidates(candidates, excludeKeys, googleBooksApiKey, 5);

  return { basedOnTitles, picks, model };
}
