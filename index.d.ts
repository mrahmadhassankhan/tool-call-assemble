export interface ToolCall { id: string | null; name: string; args: any; rawArgs: string; complete: boolean }
export interface Assembled { text: string; toolCalls: ToolCall[]; finishReason: string | null; usage: any }
export interface Assembler { push(event: any): Assembler; readonly text: string; readonly finishReason: string | null; readonly usage: any; readonly toolCalls: ToolCall[]; readonly completeToolCalls: ToolCall[]; result(): Assembled }
export function createAssembler(): Assembler;
export function collect(stream: AsyncIterable<any>, onUpdate?: (a: Assembler) => void): Promise<Assembled>;
export function parsePartial(json: string): any;
export default createAssembler;
