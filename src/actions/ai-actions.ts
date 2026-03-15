'use server';

import { GoogleGenerativeAI } from '@google/generative-ai';
import { withErrorLogging, logWarn } from '@/lib/logger';

// ─── Gemini client ────────────────────────────────────────────────────────────

function getModel() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not set. Add it to your .env file.');
  }
  const genAI = new GoogleGenerativeAI(key);
  // gemini-2.0-flash-lite has the most generous free-tier quota (1 500 req/day).
  return genAI.getGenerativeModel({
    model: 'gemini-2.0-flash-lite',
    generationConfig: { responseMimeType: 'application/json' },
  });
}

/** Strip markdown code fences in case the model includes them despite the mime type. */
function parseJSON<T>(raw: string): T {
  const cleaned = raw.replace(/^```(?:json)?\n?|\n?```$/gm, '').trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Returns true when the error is a Gemini 429 / quota-exceeded response.
 * We detect it by status code or by the error message text so we can
 * degrade gracefully instead of letting Next.js surface it as a 500.
 */
function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as Record<string, unknown>;
  if (e.status === 429) return true;
  const msg = String(e.message ?? '');
  return msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('rate limit');
}

// ─── 1. Magic Input ───────────────────────────────────────────────────────────

export interface ParsedTask {
  title: string;
  description: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  assigneeName: string | null;
  dueDateHint: string | null;
}

/**
 * Converts a natural-language string into a structured task object.
 *
 * @example
 * "Draft a meeting agenda and assign to Ahmed for next Tuesday"
 * → { title: "Draft meeting agenda", priority: "MEDIUM", assigneeName: "Ahmed", … }
 */
export const parseNaturalLanguageTask = withErrorLogging(
  async (input: string): Promise<ParsedTask> => {
    const model = getModel();

    const prompt = `
You are a project management assistant. Parse the following natural-language
task description into a structured JSON object.

Input: "${input}"

Return ONLY a valid JSON object with exactly these fields:
{
  "title": "concise task title (max 80 chars)",
  "description": "more detailed description or empty string",
  "priority": "LOW" | "MEDIUM" | "HIGH",
  "assigneeName": "first name of assignee or null",
  "dueDateHint": "natural-language date hint like 'next Tuesday' or null"
}

Rules:
- Infer priority from urgency words: urgent/critical/ASAP → HIGH, soon/this week → MEDIUM, else LOW
- Extract assignee names after "assign to", "for", "@", etc.
- Keep the title short and action-oriented (verb first)
`.trim();

    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      try {
        return parseJSON<ParsedTask>(text);
      } catch {
        logWarn('Gemini returned non-JSON for parseNaturalLanguageTask', 'ai-actions', { text });
        return { title: input.slice(0, 80), description: '', priority: 'MEDIUM', assigneeName: null, dueDateHint: null };
      }
    } catch (err) {
      if (isRateLimitError(err)) {
        logWarn('Gemini rate limit hit — degrading gracefully', 'parseNaturalLanguageTask');
        throw new Error('AI_RATE_LIMIT');
      }
      throw err;
    }
  },
  'parseNaturalLanguageTask',
);

// ─── 2. Smart Comment Summaries ───────────────────────────────────────────────

export interface CommentSummary {
  bullets: [string, string, string];
}

/**
 * Condenses a comment thread into exactly 3 bullet points.
 */
export const summarizeComments = withErrorLogging(
  async (comments: { user: string; content: string; createdAt: string }[]): Promise<CommentSummary> => {
    if (comments.length === 0) {
      return { bullets: ['No comments yet.', '', ''] };
    }

    const model = getModel();

    const thread = comments
      .map((c) => `[${c.user}] ${c.content}`)
      .join('\n');

    const prompt = `
Summarize the following task comment thread into exactly 3 concise bullet points.
Focus on decisions made, blockers raised, and next steps agreed upon.

Comment thread:
${thread}

Return ONLY a valid JSON object:
{ "bullets": ["bullet 1", "bullet 2", "bullet 3"] }
`.trim();

    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      try {
        return parseJSON<CommentSummary>(text);
      } catch {
        logWarn('Gemini returned non-JSON for summarizeComments', 'ai-actions', { text });
        return { bullets: ['Summary unavailable.', '', ''] };
      }
    } catch (err) {
      if (isRateLimitError(err)) {
        logWarn('Gemini rate limit hit — degrading gracefully', 'summarizeComments');
        throw new Error('AI_RATE_LIMIT');
      }
      throw err;
    }
  },
  'summarizeComments',
);

// ─── 3. Auto-Priority Suggestion ─────────────────────────────────────────────

export interface PrioritySuggestion {
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  reason: string;
}

/**
 * Analyses a task description and suggests an appropriate priority level.
 */
export const suggestPriority = withErrorLogging(
  async (title: string, description: string): Promise<PrioritySuggestion> => {
    if (!title && !description) {
      return { priority: 'MEDIUM', reason: 'No content to analyse.' };
    }

    const model = getModel();

    const prompt = `
You are a project management AI. Based on the task below, suggest a priority level.

Task title: "${title}"
Task description: "${description}"

Criteria:
- HIGH: production incidents, blockers, security issues, deadline in <48 h
- MEDIUM: features needed this sprint, minor bugs, improvements
- LOW: nice-to-haves, documentation, refactoring without urgency

Return ONLY a valid JSON object:
{
  "priority": "LOW" | "MEDIUM" | "HIGH",
  "reason": "one-sentence explanation (max 120 chars)"
}
`.trim();

    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      try {
        return parseJSON<PrioritySuggestion>(text);
      } catch {
        logWarn('Gemini returned non-JSON for suggestPriority', 'ai-actions', { text });
        return { priority: 'MEDIUM', reason: 'Could not determine priority automatically.' };
      }
    } catch (err) {
      if (isRateLimitError(err)) {
        logWarn('Gemini rate limit hit — degrading gracefully', 'suggestPriority');
        throw new Error('AI_RATE_LIMIT');
      }
      throw err;
    }
  },
  'suggestPriority',
);
