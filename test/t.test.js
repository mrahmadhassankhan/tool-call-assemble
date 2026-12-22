import test from 'node:test'; import assert from 'node:assert/strict'; import createAssembler, { collect, parsePartial } from '../index.js';
const oai = [
  { choices: [{ delta: { role: 'assistant', content: 'Let me check. ' } }] },
  { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'weather', arguments: '' } }] } }] },
  { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"ci' } }] } }] },
  { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ty":"Lah' } }] } }] },
  { choices: [{ delta: { tool_calls: [{ index: 1, id: 'call_b', function: { name: 'time', arguments: '{}' } }] } }] },
  { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ore"}' } }] } }] },
  { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
];
test('openai chunks', () => { const a = createAssembler(); oai.forEach((e) => a.push(e)); const r = a.result(); assert.equal(r.text, 'Let me check. '); assert.equal(r.toolCalls.length, 2); assert.deepEqual(r.toolCalls[0], { id: 'call_a', name: 'weather', args: { city: 'Lahore' }, rawArgs: '{"city":"Lahore"}', complete: true }); assert.equal(r.toolCalls[1].name, 'time'); assert.equal(r.finishReason, 'tool_calls'); });
test('openai partial args visible mid-stream', () => { const a = createAssembler(); oai.slice(0, 4).forEach((e) => a.push(e)); const c = a.toolCalls[0]; assert.equal(c.complete, false); assert.deepEqual(c.args, { city: 'Lah' }); assert.equal(a.completeToolCalls.length, 0); });
const anth = [
  { type: 'message_start', message: { usage: { input_tokens: 5 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hi ' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'there' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'search', input: {} } },
  { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"q":"cats' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '","n":3}' } },
  { type: 'content_block_stop', index: 1 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } },
];
test('anthropic events', () => { const a = createAssembler(); anth.forEach((e) => a.push(e)); const r = a.result(); assert.equal(r.text, 'Hi there'); assert.deepEqual(r.toolCalls[0].args, { q: 'cats', n: 3 }); assert.equal(r.toolCalls[0].id, 'toolu_1'); assert.equal(r.finishReason, 'tool_use'); assert.equal(r.usage.output_tokens, 20); assert.equal(r.usage.input_tokens, 5); });
test('gemini chunks', () => { const a = createAssembler(); a.push({ candidates: [{ content: { parts: [{ text: 'ok ' }] } }] }); a.push({ candidates: [{ content: { parts: [{ functionCall: { name: 'f', args: { x: 1 } } }] }, finishReason: 'STOP' }] }); const r = a.result(); assert.equal(r.text, 'ok '); assert.deepEqual(r.toolCalls[0].args, { x: 1 }); assert.equal(r.toolCalls[0].complete, true); });
test('collect async + onUpdate', async () => { async function* g() { for (const e of anth) yield e; } let n = 0; const r = await collect(g(), () => n++); assert.equal(n, anth.length); assert.equal(r.toolCalls.length, 1); });
test('parsePartial', () => { assert.deepEqual(parsePartial('{"a":[1,2,{"b":"x'), { a: [1, 2, { b: 'x' }] }); assert.deepEqual(parsePartial('{"a":1,"b'), { a: 1 }); assert.deepEqual(parsePartial(''), {}); assert.deepEqual(parsePartial('{"a":'), { a: null }); });
test('ignores junk', () => { const a = createAssembler(); a.push(null).push({ foo: 1 }); assert.equal(a.result().text, ''); });
