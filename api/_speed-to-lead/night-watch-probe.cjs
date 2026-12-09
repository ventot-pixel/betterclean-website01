// GENERATED from Open Brain Operations/speed-to-lead — do not edit here; edit there and run sync-betterclean.js.
const { createHmac, timingSafeEqual } = require('node:crypto');

const PROTOCOL = 'night-watch-v1';
const SIGNATURE = /^([0-9]{10})\.([0-9a-f]{64})$/;

function isSignedProbe(method, url, header, secret = process.env.NIGHT_WATCH_PROBE_SECRET) {
  const match = typeof header === 'string' && SIGNATURE.exec(header);
  if (method !== 'HEAD' || !match || !secret || !url.host) return false;
  const [, timestamp, digest] = match;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 120) return false;
  const message = [PROTOCOL, timestamp, method, url.host, url.pathname + url.search].join('\n');
  const expected = createHmac('sha256', secret).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(digest, 'hex'));
}

function probeResult(channels) {
  return {
    status: Object.values(channels).every(Boolean) && Object.keys(channels).length ? 204 : 503,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Night-Watch-Protocol': PROTOCOL,
      'X-Night-Watch-Channels': JSON.stringify(channels)
    }
  };
}

async function check(test) {
  try {
    return Boolean(await test());
  } catch {
    return false;
  }
}

async function telegramHealthy(token, chatId) {
  if (!token || !chatId || !/^[0-9]+:[A-Za-z0-9_-]+$/.test(token)) return false;
  return check(async () => {
    async function read(method, query = {}) {
      const response = await fetch('https://api.telegram.org/bot' + token + '/' + method + '?' +
        new URLSearchParams(query), { redirect: 'error', signal: AbortSignal.timeout(4000) });
      if (!response.ok) return null;
      const data = await response.json();
      return data.ok === true ? data.result : null;
    }
    const [bot, chat] = await Promise.all([read('getMe'), read('getChat', { chat_id: chatId })]);
    if (!bot?.is_bot || !chat) return false;
    if (chat.type === 'private') return String(chat.id) === chatId;
    const member = await read('getChatMember', { chat_id: chatId, user_id: String(bot.id) });
    if (member?.status === 'creator') return true;
    if (member?.status === 'administrator') return chat.type !== 'channel' || member.can_post_messages === true;
    if (chat.type === 'channel') return false;
    if (member?.status === 'restricted') return member.is_member === true && member.can_send_messages === true;
    return member?.status === 'member' && chat.permissions?.can_send_messages === true;
  });
}

function senderDomain(sender) {
  const address = /<([^<>]+)>\s*$/.exec(sender)?.[1] || sender;
  const match = /^[^\s<>@]+@([a-z0-9.-]+\.[a-z]{2,})$/i.exec(address);
  return match?.[1].toLowerCase();
}

async function resendHealthy(key, sender) {
  const domain = senderDomain(sender || '');
  if (!key || !domain || domain === 'resend.dev') return false;
  // Use the actual sending key. A key denied access to domain metadata cannot
  // be verified with this non-delivering check and must fail closed.
  return check(async () => {
    const response = await fetch('https://api.resend.com/domains?limit=100', {
      headers: { Authorization: 'Bearer ' + key },
      redirect: 'error',
      signal: AbortSignal.timeout(4000)
    });
    if (!response.ok) return false;
    const { data } = await response.json();
    return Array.isArray(data) && data.some(entry =>
      entry.name === domain && entry.status === 'verified' && entry.capabilities?.sending !== 'disabled');
  });
}

async function webhookHealthy(url, secret, type, business = '') {
  if (!url || !secret) return false;
  return check(async () => {
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password) return false;
    const headers = type === 'crm'
      ? { 'x-crm-webhook-secret': secret, 'x-night-watch-business': business }
      : { 'x-sheets-webhook-secret': secret };
    const response = await fetch(target, {
      method: 'HEAD', headers, redirect: 'error', signal: AbortSignal.timeout(5000)
    });
    return response.status === 204 && response.headers.get('x-night-watch-upstream') === type + '-v1';
  });
}

module.exports = { isSignedProbe, probeResult, telegramHealthy, resendHealthy, webhookHealthy };
