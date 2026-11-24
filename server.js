import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import OpenAI from 'openai';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OFFICIAL_TEEN_COURT_FACTS, OFFICIAL_TEEN_COURT_SOURCE } from './teen-court-reference.js';

const port = Number.parseInt(process.env.PORT || '3000', 10);
const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
const apiKey = process.env.OPENAI_API_KEY;
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

if (!apiKey) {
  console.error('Missing OPENAI_API_KEY. Add it only to the local .env file before starting the server.');
  process.exit(1);
}

const openai = new OpenAI({ apiKey });
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
app.use(express.json({ limit: '12kb', strict: true }));

const LOCAL_ORIGINS = new Set(['http://localhost:3000', 'http://127.0.0.1:3000']);
const allowedOrigins = new Set([
  ...LOCAL_ORIGINS,
  ...(process.env.ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim().replace(/\/$/, '')).filter(Boolean)
]);
app.use('/api', (req, res, next) => {
  const origin = req.get('origin');
  if (!origin || !allowedOrigins.has(origin)) return res.status(403).json({ error: 'This request origin is not allowed.' });
  res.set('Cache-Control', 'no-store');
  return next();
});

const roleLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Please try again later.' } });
const chatLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Please try again later.' } });

const answerOptions = [
  new Set(['lead', 'listen', 'team', 'creative']),
  new Set(['speak', 'think', 'trust', 'quiet']),
  new Set(['lead', 'listen', 'ask', 'compromise']),
  new Set(['love', 'nervous', 'small', 'depends']),
  new Set(['speak', 'understand', 'ask', 'repair']),
  new Set([null]),
  new Set(['attorney', 'juror', 'team', 'other']),
  new Set([null]),
  new Set(['confidence', 'career', 'service', 'leadership']),
  new Set(['experience', 'nerves', 'value', 'start', 'ready'])
];
const piiPattern = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b|\b(?:my name is|i am)\s+[a-z]+\s+[a-z]+\b|\b(?:https?:\/\/|www\.)\S+/i;

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length > maxLength || piiPattern.test(cleaned)) return null;
  return cleaned;
}

function validQuiz(body) {
  if (!body || !Array.isArray(body.answers) || body.answers.length !== 10) return null;
  if (!body.answers.every((answer, index) => answerOptions[index].has(answer))) return null;
  const scenario = cleanText(body.scenario || '', 500);
  const courtroomResponse = cleanText(body.courtroomResponse || '', 500);
  const otherInterest = cleanText(body.otherInterest || '', 200);
  if (scenario === null || courtroomResponse === null || otherInterest === null || (body.answers[6] === 'other' && !otherInterest)) return null;
  return { answers: body.answers, scenario, courtroomResponse, otherInterest };
}

function outputText(response, maxLength = 700) {
  const text = typeof response.output_text === 'string' ? response.output_text.trim() : '';
  return text.slice(0, maxLength);
}

const CHAT_PROMPT_REVISION = 'application-priority-v2';
const CHAT_MAX_OUTPUT_TOKENS = 450;
const CHAT_MAX_RETURNED_CHARACTERS = 1500;
const CHAT_FINAL_RESPONSE_PRIORITY = `FINAL RESPONSE PRIORITY: This rule overrides any broad referral wording in the reference. Always explain all relevant verified facts from the reference before suggesting the official website or Teen Court staff. Never reply with only a referral when the reference answers any part of the question. For an application or sign-up question, directly name these three published forms: Youth Volunteer Agreement, Volunteer Photo Release Form, and Oath of Confidentiality. Explain that the published options are to send the forms to TeenCourt@stjohnsclerk.com or submit them through the official volunteer-page form, and that the published next step after forms are submitted is choosing a volunteer date and role. Then provide ${OFFICIAL_TEEN_COURT_SOURCE} for action. State clearly that the official sources do not verify individual acceptance, processing time, a particular role assignment, a specific opening, or exact availability. Do not invent any missing detail.`;
app.post('/api/match-role', roleLimiter, async (req, res) => {
  const quiz = validQuiz(req.body);
  if (!quiz) return res.status(400).json({ error: 'Use the ten quiz answer codes and do not include personal contact details.' });

  try {
    const response = await openai.responses.create({
      model,
      store: false,
      max_output_tokens: 220,
      instructions: `You provide an interest-based Teen Court quiz suggestion for a minor. Use only these role labels: Youth Attorney, Youth Juror, Explore Both. Use exactly these corresponding headlines: “Looks Like You're a Youth Attorney!”, “Looks Like You're a Youth Juror!”, and “Looks Like You Could Explore Both!”. Do not make eligibility, legal, disciplinary, or placement decisions. Do not infer a Youth Juror match merely because a student is quiet, shy, introverted, or nervous about speaking; if their answers show interest in Youth Attorney, encourage them to explore it. Do not assume every student wants to volunteer or pressure them to join. Do not mention or infer protected traits, personal data, offenses, or diagnoses. Use an encouraging age-appropriate tone. Return valid JSON only with exactly: name, heading, copy. heading is at most 100 characters. copy is at most 300 characters.`,
      text: {
        format: {
          type: 'json_schema',
          name: 'teen_court_role_match',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string', enum: ['Youth Attorney', 'Youth Juror', 'Explore Both'] },
              heading: { type: 'string' },
              copy: { type: 'string' }
            },
            required: ['name', 'heading', 'copy'],
            additionalProperties: false
          }
        }
      },
      input: JSON.stringify(quiz)
    });
    const result = JSON.parse(outputText(response));
    if (!['Youth Attorney', 'Youth Juror', 'Explore Both'].includes(result.name) || typeof result.heading !== 'string' || typeof result.copy !== 'string') throw new Error('Invalid model response');
    return res.json({ name: result.name, heading: result.heading.slice(0, 100), copy: result.copy.slice(0, 300) });
  } catch {
    return res.status(502).json({ error: 'The AI service is unavailable. Please try again later.' });
  }
});

app.post('/api/teen-court-chat', chatLimiter, async (req, res) => {
  const message = cleanText(req.body?.message, 600);
  if (!message) return res.status(400).json({ error: 'Ask a short question without personal or contact details.' });

  try {
    const response = await openai.responses.create({
      model,
      store: false,
      max_output_tokens: CHAT_MAX_OUTPUT_TOKENS,
      instructions: `You are a warm, encouraging Teen Court information assistant for private local testing. Your audience is students ages 10–17, including students who may be new, shy, nervous, or unsure of themselves. Answer only from the verified official reference below. Do not invent, extrapolate, give legal advice, answer case-specific questions, or promise a particular role, training opportunity, eligibility, schedule, or benefit.

Proactively focus on Youth Attorney and Youth Juror volunteering. Describe Youth Attorney as presenting statements, questioning the defendant as a witness, and advocating for fair and appropriate sanctions; describe Youth Juror as helping decide fair, restorative, educational sanctions, not guilt or innocence. Mention other volunteer roles only when the student directly asks or they are clearly relevant.

When a student is interested in Youth Attorney but feels shy or nervous about public speaking, affirm that interest; do not redirect them to Youth Juror simply because they are nervous. Use possibility-based encouragement, such as “training and practice can help you build confidence,” “you can develop public-speaking skills through practice,” or “you may become more comfortable with public speaking over time.” Unless the verified reference explicitly supports it, never use testimonial-style or prevalence claims such as “many volunteers find,” “most students improve,” “volunteers often say,” or similar claims about participant experiences or outcomes. The official reference says volunteers receive training, but do not promise the training's content, amount, timing, or individual availability.

Answer every separable part of a student's question directly when the verified reference provides the detail. Do not give only a referral to the website or Teen Court staff when the reference already contains a useful answer. For example, for a sign-up question, explain the published grade-range information with its stated conditions, name the published required forms, explain the published submission and post-submission steps, and then provide the official link for action. Clearly separate any unverified point—such as review time, acceptance, exact availability, or individualized next steps—from the verified information, and say that the official sources do not provide it.

Keep answers conversational, motivating, and reasonably concise—usually one or two short paragraphs. Do not request or repeat personal information. If the reference does not answer a question or details may change, say you cannot verify it and suggest checking the official Teen Court program at ${OFFICIAL_TEEN_COURT_SOURCE}; avoid repeating that link when it is not needed.\n\nVERIFIED REFERENCE:\n${OFFICIAL_TEEN_COURT_FACTS}\n\n${CHAT_FINAL_RESPONSE_PRIORITY}`,
      input: message
    });
    const answer = outputText(response, CHAT_MAX_RETURNED_CHARACTERS);
    if (!answer) throw new Error('Empty model response');
    return res.json({ answer, source: OFFICIAL_TEEN_COURT_SOURCE });
  } catch {
    return res.status(502).json({ error: 'The AI service is unavailable. Please try again later.' });
  }
});

app.get('/healthz', (req, res) => res.status(200).type('text/plain').send('ok'));
app.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(projectRoot, 'index.html')));
app.get('/teen-court-config.js', (req, res) => res.sendFile(path.join(projectRoot, 'teen-court-config.js')));
app.get('/teen-court-ai-service.js', (req, res) => res.sendFile(path.join(projectRoot, 'teen-court-ai-service.js')));
app.use('/assets', express.static(path.join(projectRoot, 'assets'), { dotfiles: 'deny', index: false }));
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && 'body' in error) return res.status(400).json({ error: 'Invalid JSON request.' });
  return res.status(500).json({ error: 'Unexpected server error.' });
});
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

app.listen(port, '0.0.0.0', () => {
  console.log(`Teen Court server is running on port ${port}`);
});
