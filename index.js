// Assemble streamed LLM chunks (OpenAI, Anthropic, Gemini) into full text + complete tool calls.
// Feed it the parsed JSON of each stream event (works with sse-stream-lite's json()).
export function parsePartial(s) {
  if (!s) return {};
  try { return JSON.parse(s); } catch {}
  let out = '', inStr = false, esc = false; const st = [];
  for (const c of s) {
    out += c;
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') st.push('}'); else if (c === '[') st.push(']'); else if (c === '}' || c === ']') st.pop();
  }
  if (inStr) out += esc ? '\\"' : '"';
  out = out.replace(/,\s*$/, '').replace(/:\s*$/, ': null').replace(/,\s*"[^"]*"\s*$/, '').replace(/\{\s*"[^"]*"\s*$/, '{');
  while (st.length) out += st.pop();
  try { return JSON.parse(out); } catch { return {}; }
}
export function createAssembler() {
  let text = '', finishReason = null, usage = null; const calls = []; const byKey = new Map(); let seq = 0;
  const get = (key, init) => { if (!byKey.has(key)) { const c = { id: null, name: '', raw: '', args: {}, done: false, ...init, order: seq++ }; byKey.set(key, c); calls.push(c); } return byKey.get(key); };
  const view = (c) => ({ id: c.id, name: c.name, args: c.done ? safe(c.raw) : parsePartial(c.raw), rawArgs: c.raw, complete: c.done });
  const safe = (r) => { try { return r ? JSON.parse(r) : {}; } catch { return parsePartial(r); } };
  function push(e) {
    if (!e || typeof e !== 'object') return api;
    if (e.choices) { // OpenAI chat completions chunk
      const ch = e.choices[0]; if (ch) { const d = ch.delta ?? {}; if (d.content) text += d.content;
        for (const t of d.tool_calls ?? []) { const c = get('o' + (t.index ?? 0), {}); if (t.id) c.id = t.id; if (t.function?.name) c.name += t.function.name; if (t.function?.arguments) c.raw += t.function.arguments; }
        if (ch.finish_reason) { finishReason = ch.finish_reason; calls.forEach((c) => (c.done = true)); } }
      if (e.usage) usage = e.usage; return api;
    }
    if (e.type) { // Anthropic stream events
      if (e.type === 'content_block_start' && e.content_block?.type === 'tool_use') get('a' + e.index, { id: e.content_block.id, name: e.content_block.name });
      else if (e.type === 'content_block_delta') { if (e.delta?.type === 'text_delta') text += e.delta.text; else if (e.delta?.type === 'input_json_delta') get('a' + e.index, {}).raw += e.delta.partial_json ?? ''; }
      else if (e.type === 'content_block_stop') { const c = byKey.get('a' + e.index); if (c) c.done = true; }
      else if (e.type === 'message_delta') { if (e.delta?.stop_reason) finishReason = e.delta.stop_reason; if (e.usage) usage = { ...usage, ...e.usage }; }
      else if (e.type === 'message_start' && e.message?.usage) usage = e.message.usage;
      return api;
    }
    if (e.candidates) { // Gemini stream chunk
      const cand = e.candidates[0]; for (const p of cand?.content?.parts ?? []) { if (p.text) text += p.text; const f = p.functionCall; if (f) { const c = get('g' + seq, { id: f.id ?? `call_${seq}`, name: f.name }); c.raw = JSON.stringify(f.args ?? {}); c.done = true; } }
      if (cand?.finishReason) finishReason = cand.finishReason; if (e.usageMetadata) usage = e.usageMetadata; return api;
    }
    return api;
  }
  const api = { push, get text() { return text; }, get finishReason() { return finishReason; }, get usage() { return usage; }, get toolCalls() { return calls.map(view); }, get completeToolCalls() { return calls.filter((c) => c.done).map(view); }, result() { return { text, toolCalls: calls.map(view), finishReason, usage }; } };
  return api;
}
// Consume a whole stream (async iterable of parsed events). onUpdate(assembler) is called after each event.
export async function collect(stream, onUpdate) { const a = createAssembler(); for await (const e of stream) { a.push(e); onUpdate?.(a); } return a.result(); }
export default createAssembler;
