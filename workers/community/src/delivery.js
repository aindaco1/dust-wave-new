import { readBoundedJson } from '@dustwave/worker-core/response-body';
import { outboxRetryDelayMs } from '@dustwave/worker-core/outbox';
import { classifyResendFailure } from '@dustwave/worker-core/resend';
import { localMode } from './security.js';

const MAX_ATTEMPTS = 8;
// Leave a margin inside Resend's 24-hour idempotency window.
const RETRY_WINDOW = 23 * 60 * 60 * 1000;
const LEASE_MS = 60 * 1000;

// Only internal adapters select a table. Recipients and eligibility remain job-specific.
export async function drainEmails(env, table, cancellationReason, { fetcher = fetch, now = Date.now, maxJobs = 20 } = {}) {
  if (!['community_email_outbox','form_mail'].includes(table)) throw new Error('invalid_outbox');
  if (localMode(env) || !env.RESEND_API_KEY) return;
  const db = env.COMMUNITY_DB, started = now();
  const due = await db.prepare(
    `SELECT id FROM ${table} WHERE (status='pending' AND next_attempt_at<=?)
     OR (status='sending' AND lease_until<=?) ORDER BY created_at,id LIMIT ?`
  ).bind(started, started, maxJobs).all();
  for (const candidate of due.results) {
    if (now() - started >= 20000) break;
    const time = now(), lease = crypto.randomUUID();
    const job = await db.prepare(
      `UPDATE ${table} SET ambiguous=CASE WHEN status='sending' THEN 1 ELSE ambiguous END,
       status='sending',lease_token=?,lease_until=?
       WHERE id=? AND ((status='pending' AND next_attempt_at<=?) OR (status='sending' AND lease_until<=?)) RETURNING *`
    ).bind(lease, time + LEASE_MS, candidate.id, time, time).first();
    if (!job) continue;
    const finish = (status, error = '', provider = '', nextAttempt = 0, ambiguous = job.ambiguous) => db.prepare(
      `UPDATE ${table} SET status=?,last_error=?,provider_id=?,next_attempt_at=?,ambiguous=?,lease_until=0,lease_token=''
       WHERE id=? AND lease_token=?`
    ).bind(status, error, provider, nextAttempt, ambiguous, job.id, lease).run();
    if (job.first_attempt_at !== null && (time - job.first_attempt_at >= RETRY_WINDOW || job.attempts >= MAX_ATTEMPTS)) {
      await finish(job.ambiguous ? 'uncertain' : 'failed', 'retry_limit');
      continue;
    }
    const reason = await cancellationReason(env, job);
    if (reason) { await finish(job.ambiguous ? 'uncertain' : 'cancelled', reason); continue; }
    const attempt = job.attempts + 1;
    const claimed = await db.prepare(`UPDATE ${table} SET attempts=?,first_attempt_at=COALESCE(first_attempt_at,?) WHERE id=? AND lease_token=?`)
      .bind(attempt, time, job.id, lease).run();
    if (!claimed.meta.changes) continue;
    let response, result, failure;
    try {
      response = await fetcher('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': job.id },
        body: job.payload, redirect: 'manual', signal: AbortSignal.timeout(10000)
      });
      result = await readBoundedJson(response, 16384).catch(() => null);
      if (response.ok && typeof result?.id === 'string' && result.id) {
        await finish('accepted', '', result.id);
        continue;
      }
      failure = response.ok ? { retryable: true, ambiguous: true, retryAfterSeconds: 0 }
        : classifyResendFailure(response.status, { retryAfter: response.headers.get('Retry-After'), nowMs: time });
      // Only a request already in flight is a retryable 409. A changed payload
      // under an existing key must be reconciled, never resent with another key.
      if (response.status === 409 && result?.name !== 'concurrent_idempotent_requests') failure = { ...failure, retryable: false, ambiguous: true };
    } catch {
      failure = classifyResendFailure(0);
    }
    const ambiguous = job.ambiguous || Number(failure.ambiguous);
    const delay = Math.max(60000, outboxRetryDelayMs(failure, attempt - 1));
    const next = now() + delay, first = job.first_attempt_at ?? time;
    const retry = failure.retryable && attempt < MAX_ATTEMPTS && next - first < RETRY_WINDOW;
    await finish(retry ? 'pending' : ambiguous ? 'uncertain' : 'failed', response ? `provider_${response.status}` : 'network_error', '', retry ? next : 0, ambiguous);
    // Avoid hammering the account after provider rate limiting or an outage.
    if (failure.retryable) break;
  }
}
