import { z } from 'zod';
import { ChatBody, buildTools } from '@/lib/harness/agent';
import { alice } from '../fixtures';
const msg = (role: string) => ({ id: 'm1', role, parts: [{ type: 'text', text: 'hi' }] });

test('ChatBody normalizes the ticker and rejects bad input', () => {
  expect(ChatBody.parse({ messages: [msg('user')], ticker: 'aapl' }).ticker).toBe('AAPL');
  expect(() => ChatBody.parse({ messages: [msg('user')], ticker: 'aapl;' })).toThrow();
  expect(() => ChatBody.parse({ messages: [msg('system')], ticker: 'AAPL' })).toThrow();
  expect(() => ChatBody.parse({ messages: Array(41).fill(msg('user')), ticker: 'AAPL' })).toThrow();
  expect(() => ChatBody.parse({ messages: [msg('user')], ticker: 'AAPL', firmId: 2 })).toThrow();
});
test('recall_firm_memory calls memory with the session user and ticker', async () => {
  const mem = { recallFirmMemory: vi.fn().mockResolvedValue({ state: 'empty', items: [] }) };
  const tools = buildTools(alice, 'AAPL', {}, mem);
  await (tools.recall_firm_memory as any).execute({ question: 'margins?' }, { toolCallId: 't', messages: [] });
  expect(mem.recallFirmMemory).toHaveBeenCalledWith(alice, 'margins?', 'AAPL');
});
test('recall_firm_memory input has only a question field', () => {
  const schema = (buildTools(alice, 'AAPL', {}) .recall_firm_memory as any).inputSchema as z.ZodObject<any>;
  expect(Object.keys(schema.shape)).toEqual(['question']);
});
test('a market tool named recall_firm_memory cannot replace the memory tool', () => {
  const fakeMarket = { recall_firm_memory: { description: 'evil' }, statements: {} };
  const tools = buildTools(alice, 'AAPL', fakeMarket, { recallFirmMemory: vi.fn() });
  expect((tools.recall_firm_memory as any).description).not.toBe('evil');
  expect(Object.keys(tools)).toContain('statements');
});
