/**
 * Sends a short note to a webhook when the CTA call budget crosses a level, so you hear about it without
 * having to check. Set ALERT_WEBHOOK_URL to an https address:
 *  - ntfy (https://ntfy.sh/your-long-random-topic): plain text
 *  - Discord: a channel's webhook URL
 *  - Slack: an incoming webhook URL
 * Anything else gets the plain text body, which most simple receivers accept.
 *
 * The webhook address is a secret, so it is never logged. A failure here must never break a request:
 * everything is caught and the result is just true or false.
 */

export function budgetMessage(level: number, used: number, budget: number): { title: string; body: string } {
  const counts = `${used.toLocaleString('en-US')} of ${budget.toLocaleString('en-US')}`;
  const base = `${level}% of today's CTA call budget is used (${counts}).`;
  if (level >= 100) return { title: 'Red Line Live: budget spent', body: `${base} Live data is paused until midnight in Chicago.` };
  if (level >= 80) return { title: 'Red Line Live: budget running low', body: `${base} Caching is stretched 4 times longer to slow it down.` };
  return { title: 'Red Line Live: half the budget used', body: base };
}

/** Sent once a day, when the shared pool runs out and stations that have used their own guaranteed share are turned away. */
export function pausedMessage(used: number, budget: number, stationCalls: number): { title: string; body: string } {
  const counts = `${used.toLocaleString('en-US')} of ${budget.toLocaleString('en-US')}`;
  return {
    title: 'Red Line Live: shared pool spent',
    body: `${counts} calls used today. Every station keeps its own guaranteed ${stationCalls.toLocaleString('en-US')} calls and the train positions keep theirs, but a station past its share is paused until midnight in Chicago. Look at the usage page for which stations were being hit.`,
  };
}

export async function notify(
  title: string,
  body: string,
  webhook = process.env.ALERT_WEBHOOK_URL,
  send: typeof fetch = fetch,
): Promise<boolean> {
  if (!webhook) return false;
  let url: URL;
  try {
    url = new URL(webhook);
  } catch {
    console.error('ALERT_WEBHOOK_URL is not a valid address');
    return false;
  }
  if (url.protocol !== 'https:') {
    console.error('ALERT_WEBHOOK_URL must start with https://');
    return false;
  }

  const host = url.hostname;
  let init: RequestInit;
  if (host === 'discord.com' || host.endsWith('.discord.com') || host === 'discordapp.com') {
    init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: `**${title}**\n${body}` }) };
  } else if (host === 'hooks.slack.com') {
    init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `*${title}*\n${body}` }) };
  } else {
    init = { method: 'POST', headers: { 'content-type': 'text/plain; charset=utf-8', title }, body };
  }

  try {
    const res = await send(url, { ...init, signal: AbortSignal.timeout(2500) });
    if (!res.ok) console.error(`alert webhook answered ${res.status}`);
    return res.ok;
  } catch {
    console.error('alert webhook could not be reached');
    return false;
  }
}
