# tool-call-assemble

Assemble streamed OpenAI, Anthropic and Gemini chunks into full text and complete tool calls, with partial arguments while streaming.

Zero dependencies. ESM, with TypeScript types. Node 18+.

```sh
npm install tool-call-assemble
```

## Usage

```js
import { createAssembler, collect } from "tool-call-assemble";
import { json } from "sse-stream-lite";       // or any source of parsed stream events

const a = createAssembler();
for await (const event of json(response)) {
  a.push(event);                              // OpenAI chunk, Anthropic event or Gemini chunk (auto-detected)
  process.stdout.write(/* new text */ "");
  console.log(a.toolCalls[0]?.args);          // partial arguments so far, for live UI
}
const { text, toolCalls, finishReason } = a.result();
// toolCalls: [{ id, name, args: { ... }, rawArgs: "{...}", complete: true }]

const result = await collect(json(response));   // or do it in one call
```

It removes the code every agent project rewrites: joining `delta.tool_calls` fragments by index, `input_json_delta` pieces by block, and parsing half-finished JSON.

## License

MIT, by Ahmad Hassan Khan (Hassan AI Labs).
