import { createOutboxJobId } from '@dustwave/worker-core/outbox';
import { prepareResendEmail } from '@dustwave/worker-core/email';
import { drainEmails } from './delivery.js';
import { locale } from './domain.js';
import { loadUsers, findAdmin } from './users.js';
import { communityNotice } from './notice.js';
import { siteOrigin } from './security.js';

export const EMAIL_CRON = '*/5 * * * *';
export function scriptEmail(env, kind, script, recipient) {
  const es = kind !== 'admin' && locale(script.language) === 'es';
  const readings = `${siteOrigin(env)}${es ? '/es' : ''}/writers-group.html#readings`;
  const details = es
    ? `Guion: ${script.title}\nAutoría: ${script.author}\nPáginas: ${script.pages}\nReferencia: ${script.id}`
    : `Script: ${script.title}\nAuthor: ${script.author}\nPages: ${script.pages}\nReference: ${script.id}`;
  let subject, blocks;
  if (kind === 'received') {
    subject = es ? 'Recibimos tu guion | Dust Wave' : 'We received your script | Dust Wave';
    blocks = es
      ? [
        `Gracias por enviar tu guion al Grupo de Guion de Dust Wave. Guardamos tu envío y tu PDF privado.`,
        details,
        `Revisamos los envíos antes de añadirlos a la lista de lecturas. Te enviaremos otro correo cuando tu guion sea aprobado. Este recibo no confirma una fecha de lectura.`,
        `Puedes responder a este correo si tienes preguntas.`
      ]
      : [
        `Thanks for submitting your script to Dust Wave Writers Group. Your submission and private PDF are saved.`,
        details,
        `We review submissions before adding them to the reading queue. We'll email you again when your script is approved. This receipt does not confirm a reading date.`,
        `You can reply to this email with any questions.`
      ];
  } else if (kind === 'approved') {
    subject = es ? 'Tu guion fue aprobado | Dust Wave' : 'Your script is approved | Dust Wave';
    blocks = es
      ? [
        `Tu guion fue aprobado y añadido a la lista de lecturas del Grupo de Guion de Dust Wave.`,
        details,
        { label: 'Consulta la programación actual aquí', href: readings },
        `Las fechas pueden cambiar si se ajusta el orden de lectura o las reuniones. Consulta la programación antes de asistir. Tu PDF sigue siendo privado.`,
        `Puedes responder a este correo si tienes preguntas.`
      ]
      : [
        `Your script has been approved and added to the Dust Wave Writers Group reading queue.`,
        details,
        { label: 'See the current reading schedule here', href: readings },
        `Dates may change when the queue or meetings are adjusted. Please check the schedule before attending. Your PDF remains private.`,
        `You can reply to this email with any questions.`
      ];
  } else if (kind === 'admin') {
    subject = 'New script submission | Dust Wave';
    blocks = [
      `A new script is ready for review in Dust Wave Community admin.`,
      details,
      { label: 'Open the Script queue to review the submission and its private PDF', href: siteOrigin(env) + '/admin/community/' },
      `Sign in with your Community admin email. The PDF is available only in the authenticated admin area.`
    ];
  } else throw new Error('invalid_script_email');
  const text = blocks.map(block => typeof block === 'string' ? block : block.label + ':\n' + block.href).join('\n\n');
  const html = communityNotice(subject.split(' | ')[0], blocks, es ? 'es' : 'en');
  return prepareResendEmail({
    from: env.RESEND_FROM || 'Dust Wave Writers Group <community@dustwave.xyz>',
    to: [recipient], subject, text, html
  }, { replyTo: env.RESEND_REPLY_TO || 'info@dustwave.xyz' });
}

// Return guarded statements for the existing atomic domain commit. No provider
// requests occur here. One permanent job ID per event/record/recipient also
// protects against duplicate actions after the provider's deduplication window.
export async function scriptEmailStatements(env, kind, script, now = Date.now()) {
  if (env.SCRIPT_EMAILS_ENABLED !== 'true' || script.source === 'admin') return [];
  const recipients = kind === 'admin'
    ? (await loadUsers(env.COMMUNITY_DB)).users.filter(user => ['super_admin', 'limited_admin'].includes(user.role)).map(user => user.email)
    : [script.email].filter(Boolean);
  return Promise.all([...new Set(recipients)].map(async recipient => {
    const key = await createOutboxJobId({ kind: `community-script-${kind}`, dedupeKey: `${script.id}/${recipient}` });
    const payload = JSON.stringify(scriptEmail(env, kind, script, recipient));
    return ({ guard, revision, mutation }) => env.COMMUNITY_DB.prepare(
      `INSERT INTO community_email_outbox(id,kind,record_id,recipient,payload,created_at,next_attempt_at)
       SELECT ?,?,?,?,?,?,? WHERE ${guard} ON CONFLICT(id) DO NOTHING`
    ).bind(key, kind, script.id, recipient, payload, now, now, revision, mutation);
  }));
}

async function cancellationReason(env, job) {
  if (env.APP_MODE !== 'production') {
    const allowed = String(env.SCRIPT_EMAIL_TEST_RECIPIENTS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
    if (!allowed.includes(job.recipient)) return 'preview_recipient_blocked';
  }
  const row = await env.COMMUNITY_DB.prepare("SELECT data FROM community_records WHERE kind='script' AND id=?").bind(job.record_id).first();
  if (!row) return 'script_removed';
  const script = JSON.parse(row.data);
  if (job.kind === 'admin') return await findAdmin(env.COMMUNITY_DB, job.recipient) ? '' : 'admin_removed';
  if (script.email !== job.recipient) return 'recipient_changed';
  if (job.kind === 'approved' && script.status !== 'approved') return 'approval_withdrawn';
  return '';
}

export async function drainScriptEmails(env, options) {
  if (env.SCRIPT_EMAILS_ENABLED === 'true') return drainEmails(env, 'community_email_outbox', cancellationReason, options);
}

export async function deliverScriptEmails(env) {
  try { await drainScriptEmails(env); }
  catch { console.error('community_script_email_dispatch_failed'); }
}
