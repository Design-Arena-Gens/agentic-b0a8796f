import { NextRequest } from 'next/server';
import { z } from 'zod';

export const runtime = 'edge';

// Lazy load AI SDK only when an API key exists to avoid bundling costs on edge
async function tryGenerateWithOpenAI(prompt: string): Promise<{ subject: string; body: string } | null> {
  if (!process.env.OPENAI_API_KEY) return null;
  try {
    const { createOpenAI } = await import('@ai-sdk/openai');
    const { generateText } = await import('ai');
    const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY! });

    const { text } = await generateText({
      model: openai('gpt-4o-mini'),
      system: [
        'You are an expert email writing assistant.',
        'Produce professional, clear, actionable emails with strong structure.',
        'Always respond as strict JSON with keys: subject, body.',
        'Subject must be concise (<= 12 words).',
      ].join(' '),
      prompt,
      temperature: 0.7,
      maxTokens: 600,
    });

    // Attempt to parse JSON directly
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    const jsonLike = start !== -1 && end !== -1 ? text.slice(start, end + 1) : text;
    const parsed = JSON.parse(jsonLike);
    if (typeof parsed.subject === 'string' && typeof parsed.body === 'string') {
      return { subject: parsed.subject, body: parsed.body };
    }
    return null;
  } catch (err) {
    // Fallback to template on any error
    return null;
  }
}

const InputSchema = z.object({
  audience: z.string().optional().default(''),
  objective: z.string().optional().default(''),
  bullets: z.string().optional().default(''),
  tone: z.string().optional().default('Professional'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
  language: z.string().optional().default('English'),
  subjectHint: z.string().optional().default(''),
  replyMode: z.enum(['new', 'reply']).default('new'),
  senderName: z.string().optional().default(''),
  customInstructions: z.string().optional().default(''),
  draft: z.object({ subject: z.string(), body: z.string() }).optional(),
  revisionInstruction: z.string().optional(),
});

function toSentenceCase(s: string): string {
  const t = s.trim();
  if (!t) return '';
  return t[0].toUpperCase() + t.slice(1);
}

function buildTemplateSubject(input: z.infer<typeof InputSchema>): string {
  const pieces: string[] = [];
  if (input.subjectHint) pieces.push(input.subjectHint.trim());
  else if (input.objective) pieces.push(input.objective.trim());
  if (input.audience) pieces.push(`for ${input.audience.trim()}`);
  return pieces.join(' ? ').replace(/\s+/g, ' ').slice(0, 120);
}

function summarizeBullets(bullets: string, length: 'short'|'medium'|'long'): string {
  const items = bullets
    .split(/\r?\n/)
    .map(s => s.replace(/^[-*]\s*/, '').trim())
    .filter(Boolean);
  const limit = length === 'short' ? 3 : length === 'medium' ? 6 : 10;
  return items.slice(0, limit).map(i => `- ${toSentenceCase(i)}`).join('\n');
}

function toneIntro(tone: string, replyMode: 'new'|'reply', audience: string): string {
  const name = audience ? ` ${audience.split(/[,|\-]/)[0].trim()}` : '';
  const hi = tone === 'Friendly' || tone === 'Warm' ? 'Hi' : 'Hello';
  if (replyMode === 'reply') return `${hi}${name},`;
  return `${hi}${name},`;
}

function toneSignoff(tone: string, senderName?: string): string {
  const sign = tone === 'Friendly' || tone === 'Warm' ? 'Best' : tone === 'Apologetic' ? 'Sincerely' : 'Kind regards';
  return `${sign},\n${senderName || ''}`.trim();
}

function expandLength(text: string, delta: number): string {
  if (delta > 0) {
    return text + '\n\nAdditional details: ' + 'Please let me know if you need any further information.'.repeat(Math.min(delta, 2));
  } else if (delta < 0) {
    return text.replace(/\n{2,}[\s\S]*$/, '');
  }
  return text;
}

function rewriteDraft(draft: {subject: string; body: string}, instruction?: string): {subject: string; body: string} {
  if (!instruction) return draft;
  let subject = draft.subject;
  let body = draft.body;
  const s = instruction.toLowerCase();
  if (s.includes('short')) body = body.split('\n').slice(0, Math.max(4, Math.floor(body.split('\n').length * 0.75))).join('\n');
  if (s.includes('long') || s.includes('detailed')) body = expandLength(body, 1);
  if (s.includes('formal')) {
    subject = subject.replace(/\bhey\b/ig, 'Hello').replace(/!+/g, '');
    body = body.replace(/\bhey\b/ig, 'Hello').replace(/!+/g, '.');
  }
  if (s.includes('casual') || s.includes('friendly')) {
    subject = subject.replace(/\bhello\b/ig, 'Hi');
  }
  if (s.includes('grammar') || s.includes('fix')) {
    subject = toSentenceCase(subject);
    body = body.replace(/\s{2,}/g, ' ').replace(/\s*\n\s*/g, '\n');
  }
  return { subject, body };
}

function buildTemplateEmail(input: z.infer<typeof InputSchema>): { subject: string; body: string } {
  if (input.draft && input.revisionInstruction) {
    return rewriteDraft(input.draft, input.revisionInstruction);
  }

  const subject = buildTemplateSubject(input);
  const intro = toneIntro(input.tone, input.replyMode, input.audience);
  const context = input.objective ? `${toSentenceCase(input.objective)}.` : '';
  const bullets = summarizeBullets(input.bullets, input.length);
  const ask = input.customInstructions ? toSentenceCase(input.customInstructions) : '';
  const signoff = toneSignoff(input.tone, input.senderName);

  let body = [
    intro,
    '',
    context,
    bullets && 'Key points:',
    bullets,
    ask && '',
    ask,
    '',
    signoff,
  ].filter(Boolean).join('\n');

  if (input.language && input.language.toLowerCase() !== 'english') {
    // Simple marker that can be adjusted later or post-edited
    body += `\n\n[Note: Translate to ${input.language}]`;
  }

  return { subject: subject || 'Quick note', body };
}

function buildLLMPrompt(input: z.infer<typeof InputSchema>): string {
  if (input.draft && input.revisionInstruction) {
    return [
      `Revise the following email per instruction. Reply as JSON: {"subject":"...","body":"..."}.`,
      `Instruction: ${input.revisionInstruction}`,
      `Draft subject: ${input.draft.subject}`,
      `Draft body: ${input.draft.body}`,
    ].join('\n');
  }

  return [
    `Write a ${input.length} ${input.tone} email in ${input.language}.`,
    input.replyMode === 'reply' ? 'This is a reply email.' : 'This is a new email.',
    input.audience ? `Audience: ${input.audience}` : '',
    input.objective ? `Objective: ${input.objective}` : '',
    input.subjectHint ? `Subject hint: ${input.subjectHint}` : '',
    input.senderName ? `Sender: ${input.senderName}` : '',
    input.customInstructions ? `Additional instructions: ${input.customInstructions}` : '',
    input.bullets ? `Key points (bullets):\n${input.bullets}` : '',
    `Respond ONLY as minified JSON: {"subject":"...","body":"..."}`,
  ].filter(Boolean).join('\n');
}

export async function POST(req: NextRequest) {
  const json = await req.json().catch(() => ({}));
  const input = InputSchema.parse(json);

  const llmPrompt = buildLLMPrompt(input);
  const llm = await tryGenerateWithOpenAI(llmPrompt);
  const result = llm ?? buildTemplateEmail(input);

  return new Response(JSON.stringify(result), {
    headers: { 'Content-Type': 'application/json' },
    status: 200,
  });
}
