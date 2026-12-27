import {randomToken, sha256Hex} from '@dustwave/worker-core/crypto';
import {fail} from './domain.js';

export function pilotOwner(env,session){
  return session.role==='super_admin' && session.email===env.DASHBOARD_PRIMARY?.trim().toLowerCase();
}

export async function issue(env,session,{challenge,purpose}){
  if(!pilotOwner(env,session))fail('forbidden',403);
  if(typeof challenge!=='string'||!/^[0-9a-f]{64}$/.test(challenge)||!['login','link'].includes(purpose))fail('invalid_fields',400);
  const db=env.COMMUNITY_DB, ticket=randomToken(), now=Date.now();
  // A switch never extends the age of the original authentication.
  const issuedAt=session.expires_at-43200000;
  if(issuedAt<=now-(purpose==='link'?900000:28800000))fail('recent_authentication_required',403);
  const results=await db.batch([
    db.prepare('DELETE FROM community_tickets WHERE used=0 AND expires_at<=?').bind(now),
    db.prepare(`INSERT OR IGNORE INTO community_dashboard_subjects(email,subject)
      SELECT email,? FROM community_sessions WHERE hash=? AND expires_at>?`).bind(randomToken(),session.hash,now),
    db.prepare(`INSERT INTO community_tickets(hash,challenge,purpose,subject,session_hash,expires_at)
      SELECT ?,?,?,d.subject,s.hash,? FROM community_sessions s
      JOIN community_dashboard_subjects d ON s.email=d.email WHERE s.hash=? AND s.expires_at>?`)
      .bind(await sha256Hex(ticket),challenge,purpose,now+60000,session.hash,now)
  ]);
  if(results[2].meta.changes!==1)fail('unauthorized',401);
  return {ticket};
}

// Only the Podcast Worker's named binding can call these. Never return account data.
async function source(env,subject,reference){
  const owner=env.DASHBOARD_PRIMARY?.trim().toLowerCase();
  if(!owner)return null;
  return env.COMMUNITY_DB.prepare(`SELECT s.expires_at FROM community_tickets t
    JOIN community_sessions s ON s.hash=t.session_hash
    JOIN community_dashboard_subjects d ON d.subject=t.subject AND s.email=d.email
    WHERE t.hash=? AND t.used=1 AND d.subject=? AND d.email=? AND s.expires_at>?`)
    .bind(reference,subject,owner,Date.now()).first();
}

export async function active(env,subject,reference){
  return Boolean(await source(env,subject,reference));
}

export async function redeem(env,ticket,challenge,purpose){
  if(!env.DASHBOARD_PRIMARY||typeof ticket!=='string'||ticket.length>128)return null;
  const reference=await sha256Hex(ticket);
  const row=await env.COMMUNITY_DB.prepare(`UPDATE community_tickets SET used=1
    WHERE hash=? AND challenge=? AND purpose=? AND used=0 AND expires_at>?
    RETURNING subject`).bind(reference,challenge,purpose,Date.now()).first();
  const session=row&&await source(env,row.subject,reference);
  return session?{subject:row.subject,reference,issuedAt:session.expires_at-43200000}:null;
}
