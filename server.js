import http from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { SYSTEM, TASKS } from './server/tasks.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, 'public');
const VENDOR = { '/vendor/pdfjs/': path.join(here, 'node_modules/pdfjs-dist/build') };
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const MODEL = process.env.WORDHOARD_MODEL || 'claude-opus-5-5';
const MAX_BODY = 200_000;

// The SDK finds credentials itself: ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN,
// or an `ant auth login` profile. With none, the app runs without AI help.
const client = new Anthropic();
let aiReady = Boolean(
  process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE ||
  process.env.ANTHROPIC_IDENTITY_TOKEN_FILE || existsSync(path.join(homedir(), '.config', 'anthropic')),
);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.map': 'application/json',
};

function send(res, status, body, headers = {}) {
  const json = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': json ? 'application/json' : 'text/plain; charset=utf-8', ...headers });
  res.end(json ? JSON.stringify(body) : body);
}

async function serveFile(res, root, rel) {
  const file = path.join(root, rel);
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 403, 'Forbidden');
  try {
    const data = await readFile(file);
    send(res, 200, data, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  } catch {
    send(res, 404, 'Not found');
  }
}

// A small per-address limit so an open deployment cannot be used to drain the key.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 120;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function runTask(name, data) {
  const task = TASKS[name];
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: 'user', content: task.build(data) }],
    output_config: { effort: task.effort, format: betaZodOutputFormat(task.schema) },
    // If the model declines a request, the API retries it on a fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  if (response.stop_reason === 'refusal') throw Object.assign(new Error('The model declined this request.'), { status: 422 });
  if (response.stop_reason === 'max_tokens' || !response.parsed_output) throw Object.assign(new Error('The answer was cut short. Try again.'), { status: 502 });
  return response.parsed_output;
}

async function handleAi(req, res) {
  if (!aiReady) return send(res, 503, { error: 'AI help is not set up on this server.' });
  if (limited(req.socket.remoteAddress)) return send(res, 429, { error: 'Too many requests. Wait a few minutes and try again.' });
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (e) {
    return send(res, e.status || 400, { error: 'Bad request.' });
  }
  if (!body || !Object.hasOwn(TASKS, body.task) || typeof body.data !== 'object' || body.data === null) {
    return send(res, 400, { error: 'Unknown task.' });
  }
  try {
    send(res, 200, { result: await runTask(body.task, body.data) });
  } catch (e) {
    if (e?.name === 'CredentialsError' || e?.constructor?.name === 'CredentialsError') {
      aiReady = false;
      return send(res, 503, { error: 'AI help is not set up on this server.' });
    }
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      console.error('Anthropic credentials were rejected:', e.message);
      return send(res, 503, { error: 'AI help is not set up correctly on this server.' });
    }
    if (e instanceof Anthropic.RateLimitError) return send(res, 429, { error: 'The AI service is busy. Try again in a moment.' });
    if (e instanceof Anthropic.APIConnectionError) return send(res, 502, { error: 'Could not reach the AI service. Try again.' });
    if (e instanceof Anthropic.APIError) {
      console.error('Anthropic API error:', e.status, e.message);
      return send(res, 502, { error: 'The AI service returned an error. Try again.' });
    }
    if (e.status) return send(res, e.status, { error: e.message });
    console.error(e);
    send(res, 500, { error: 'Something went wrong. Try again.' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'Bad request'); }

  if (p === '/api/status' && req.method === 'GET') return send(res, 200, { ai: aiReady });
  if (p === '/api/ai' && req.method === 'POST') return handleAi(req, res);
  if (p.startsWith('/api/')) return send(res, 404, { error: 'Not found' });
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');

  for (const [prefix, root] of Object.entries(VENDOR)) {
    if (p.startsWith(prefix)) return serveFile(res, root, p.slice(prefix.length));
  }
  return serveFile(res, PUBLIC, p === '/' ? 'index.html' : p.slice(1));
});

server.listen(PORT, HOST, () => {
  console.log(`Wordhoard is running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (!aiReady) console.log('No Anthropic credentials found: AI help is off. Run `ant auth login` or set ANTHROPIC_API_KEY.');
});
