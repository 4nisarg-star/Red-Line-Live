import { afterEach, describe, expect, it, vi } from 'vitest';
import { budgetMessage, notify } from '../../netlify/lib/alert.mts';

const ok = () => vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
const quiet = () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
};
afterEach(() => vi.restoreAllMocks());

describe('budgetMessage', () => {
  it('says what happened and what it means at each level', () => {
    expect(budgetMessage(50, 20_000, 40_000).body).toContain('20,000 of 40,000');
    expect(budgetMessage(80, 32_000, 40_000).body).toContain('stretched');
    expect(budgetMessage(100, 40_000, 40_000).body).toContain('paused until midnight');
  });
});

describe('notify', () => {
  it('sends plain text with a title header to ntfy and other receivers', async () => {
    const send = ok();
    expect(await notify('Title', 'Body', 'https://ntfy.sh/topic', send)).toBe(true);
    const [url, init] = send.mock.calls[0];
    expect(String(url)).toBe('https://ntfy.sh/topic');
    expect(init.body).toBe('Body');
    expect(init.headers.title).toBe('Title');
  });

  it('sends the shape Discord expects', async () => {
    const send = ok();
    await notify('Title', 'Body', 'https://discord.com/api/webhooks/1/abc', send);
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ content: '**Title**\nBody' });
  });

  it('sends the shape Slack expects', async () => {
    const send = ok();
    await notify('Title', 'Body', 'https://hooks.slack.com/services/T/B/x', send);
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ text: '*Title*\nBody' });
  });

  it('does nothing when no address is set, or when it is not https', async () => {
    quiet();
    const send = ok();
    expect(await notify('T', 'B', undefined, send)).toBe(false);
    expect(await notify('T', 'B', 'http://ntfy.sh/topic', send)).toBe(false);
    expect(await notify('T', 'B', 'not a url', send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('reports failure without throwing, and without logging the address', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = vi.fn().mockRejectedValue(new Error('boom https://ntfy.sh/secret-topic'));
    expect(await notify('T', 'B', 'https://ntfy.sh/secret-topic', down)).toBe(false);
    const refused = vi.fn().mockResolvedValue(new Response('no', { status: 403 }));
    expect(await notify('T', 'B', 'https://ntfy.sh/secret-topic', refused)).toBe(false);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-topic');
  });
});
