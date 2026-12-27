import { WorkerEntrypoint } from 'cloudflare:workers';
import { createApp } from './app.js';
import { active, redeem } from './dashboard.js';

export class CommunityAccess extends WorkerEntrypoint {
  redeem(ticket, challenge, purpose) { return redeem(this.env, ticket, challenge, purpose); }
  active(subject, reference) { return active(this.env, subject, reference); }
}

export default createApp();
