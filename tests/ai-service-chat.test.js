import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the browser globals ai-service.js expects at load + call time.
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.LPF = globalThis.LPF || {};
globalThis.LPF.config = { ai: {} };
// localStorage mock (usage tracking is in-memory, but ai-service may touch it for other reads).
const store = {};
globalThis.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};
// AbortSignal.timeout exists in Node 18+; polyfill defensively for the 60s hard-timeout in chat().
if (typeof AbortSignal.timeout !== 'function') {
  AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
}

// ONE puter mock installed before import. Its chat() reads `chatImpl` at CALL time, so each test
// swaps chatImpl without reinstalling puter (avoids resetting the module-cached `ready()` promise,
// which is bound to the puter identity, not to chatImpl). mockClear() in beforeEach resets only
// call history, preserving the wrapper impl.
let chatImpl = async () => ({ message: { content: 'mock' } });
globalThis.puter = { ai: { chat: vi.fn((...args) => chatImpl(...args)) } };

await import('../js/ai-service.js');
const AI = globalThis.LPF.ai;

describe('extractText — all documented Puter response shapes', () => {
  it('plain string', () => { expect(AI.extractText('hello')).toBe('hello'); });
  it('null → empty string', () => { expect(AI.extractText(null)).toBe(''); });
  it('Puter normalized: {message:{content:"x"}}', () => {
    expect(AI.extractText({ message: { content: 'x' } })).toBe('x');
  });
  it('Puter normalized: content as block[] → joined text', () => {
    expect(AI.extractText({ message: { content: [{ text: 'a' }, { text: 'b' }] } })).toBe('ab');
  });
  it('raw OpenAI: {choices:[{message:{content:"x"}}]}', () => {
    expect(AI.extractText({ choices: [{ message: { content: 'x' } }] })).toBe('x');
  });
  it('direct fields: text / content / output / response', () => {
    expect(AI.extractText({ text: 't' })).toBe('t');
    expect(AI.extractText({ content: 'c' })).toBe('c');
    expect(AI.extractText({ output: 'o' })).toBe('o');
    expect(AI.extractText({ response: 'r' })).toBe('r');
  });
  it('unextractable {} → empty (NEVER "[object Object]")', () => {
    expect(AI.extractText({})).toBe('');
    expect(AI.extractText({ foo: 'bar' })).toBe('');
  });
});

describe('chat() — call path + v10.2 string-prompt fallback', () => {
  beforeEach(() => { globalThis.puter.ai.chat.mockClear(); });

  it('returns text from a normalized messages-array response', async () => {
    chatImpl = async () => ({ message: { content: 'پیشنهاد: عطر A' } });
    const out = await AI.chat([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    expect(out).toBe('پیشنهاد: عطر A');
    expect(globalThis.puter.ai.chat).toHaveBeenCalledTimes(1);
  });

  it('retries with a flattened STRING prompt when the array form is unextractable', async () => {
    // 1st call (messages array) → unextractable {}; 2nd call (string) → valid text.
    let calls = 0;
    chatImpl = async (arg) => {
      calls++;
      if (Array.isArray(arg)) return {};              // array form unextractable
      return { message: { content: 'retry-ok' } };    // string form works
    };
    const out = await AI.chat([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    expect(calls).toBe(2);
    expect(out).toBe('retry-ok');
  });

  it('throws code:"empty" when BOTH array + string forms are unextractable', async () => {
    chatImpl = async () => ({});                      // always unextractable
    await expect(AI.chat([{ role: 'user', content: 'hi' }])).rejects.toMatchObject({ code: 'empty' });
  });

  it('handles a plain string response', async () => {
    chatImpl = async () => 'plain string reply';
    const out = await AI.chat([{ role: 'user', content: 'hi' }]);
    expect(out).toBe('plain string reply');
  });

  it('retries once without a pinned model if the model errors', async () => {
    // 1st call with model → throws "model not found"; 2nd call without model → ok.
    let calls = 0;
    chatImpl = async (_arg, opts) => {
      calls++;
      if (opts && opts.model) { const e = new Error('model not found'); throw e; }
      return { message: { content: 'fallback-ok' } };
    };
    const out = await AI.chat(
      [{ role: 'user', content: 'hi' }],
      { model: 'gpt-bogus-5' }
    );
    expect(calls).toBe(2);
    expect(out).toBe('fallback-ok');
  });

  // v10.4: the bad_request fix — topP camelCase was an unknown OpenAI param → 400.
  it('forwards top_p (snake_case) to Puter, NOT topP (camelCase)', async () => {
    let sent = null;
    chatImpl = async (_arg, opts) => { sent = opts; return { message: { content: 'ok' } }; };
    await AI.chat([{ role: 'user', content: 'hi' }], { topP: 0.9 });
    expect(sent.top_p).toBe(0.9);     // snake_case forwarded to Puter/OpenAI
    expect(sent.topP).toBeUndefined(); // camelCase must NOT leak (causes 400 bad_request)
  });

  it('rejects an empty messages array with code:"bad-request" BEFORE calling Puter', async () => {
    chatImpl = async () => { throw new Error('should not be called'); };
    await expect(AI.chat([])).rejects.toMatchObject({ code: 'bad-request' });
    expect(globalThis.puter.ai.chat).not.toHaveBeenCalled();
  });

  it('rejects messages with all-empty content with code:"bad-request"', async () => {
    chatImpl = async () => { throw new Error('should not be called'); };
    await expect(AI.chat([{ role: 'user', content: '   ' }])).rejects.toMatchObject({ code: 'bad-request' });
    expect(globalThis.puter.ai.chat).not.toHaveBeenCalled();
  });

  it('rejects an empty string prompt with code:"bad-request"', async () => {
    chatImpl = async () => { throw new Error('should not be called'); };
    await expect(AI.chat('   ')).rejects.toMatchObject({ code: 'bad-request' });
    expect(globalThis.puter.ai.chat).not.toHaveBeenCalled();
  });
});
