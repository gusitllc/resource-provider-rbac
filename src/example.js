'use strict';

/**
 * Worked example + self-check for the Resource-Provider RBAC engine.
 *
 * Mirrors Section 10 of DEFENSIVE-PUBLICATION.md. Boots three domains, defines
 * built-in + custom roles, makes scoped assignments (user / persona / token),
 * and asserts ALLOW/DENY outcomes — including a cross-domain share and a domain
 * registered AFTER the resolver was built (proving resolver-invariance, R2).
 *
 * Run:  node src/example.js
 * Exit code 0 = all assertions passed.  AGPL-3.0-or-later or a commercial license
 * from Gus IT LLC. Copyright 2026 Gus IT LLC.
 */

const { createEngine } = require('./rbac');

let passed = 0, failed = 0;
function check(label, got, want) {
  const ok = got === want;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  (got ${got}, want ${want})`);
  ok ? passed++ : failed++;
}

// Deterministic clock so expiry tests are stable.
const FIXED_NOW = new Date('2026-06-25T12:00:00Z');
const eng = createEngine({ now: () => FIXED_NOW, auditDecisions: true });

// ── Boot: domains register their own resource catalogues (R1) ───────────────
eng.registerProvider('crm', {
  leads:   { actions: ['read', 'write', 'delete', 'export', 'assign'], shareable: true },
  deals:   { actions: ['read', 'write', 'delete', 'close'], shareable: true },
  tickets: { actions: ['read', 'write', 'close'], shareable: false }, // internal only
});
eng.registerProvider('comms', {
  emails: { actions: ['read', 'write', 'send'], shareable: false },
});
eng.registerProvider('finance', {
  invoices: { actions: ['read', 'write', 'void'], shareable: false },
});

// ── Roles: {scope}-templated built-ins + a literal custom role (R4, R8) ─────
eng.defineRole('contributor', ['{scope}:*:read', '{scope}:*:write']);
eng.defineRole('reader', ['{scope}:*:read']);
eng.defineRole('domain-admin', ['{scope}:*:*']);
eng.defineRole('sales-manager',
  ['crm:*:*', 'finance:invoices:read', 'comms:emails:write']);
eng.defineRole('api-consumer', []); // permissions come from custom token scopes

// ── Assignments: typed principals at scope paths (R5, R7) ───────────────────
eng.assign('user', 'alice', 'sales-manager', '/');
eng.assign('user', 'bob', 'reader', '/finance');
eng.assign('persona', 'assistant-sales', 'contributor', '/crm');
eng.assign('token', 'tok_ro', 'reader', '/crm/leads');
eng.assign('token', 'tok_scoped', 'api-consumer', '/crm',
  { customPermissions: ['crm:deals:read'] }); // claim 17

// ── Cross-domain share: finance may read a specific CRM lead (R9) ───────────
eng.share('crm.leads/123', 'finance', ['read'],
  { sharedBy: 'crm', reason: 'invoice generation',
    expiresAt: '2026-07-01T00:00:00Z' });

function A(pt, pid, d, t, a, scope, ctx) {
  return eng.authorize(pt, pid, d, t, a, scope, ctx).allow;
}

// ── Assertions (Section 10 table) ───────────────────────────────────────────
check('Q1 alice crm:deals:delete @/crm/deals',
  A('user', 'alice', 'crm', 'deals', 'delete', '/crm/deals'), true);
check('Q2 bob finance:invoices:read @/finance',
  A('user', 'bob', 'finance', 'invoices', 'read', '/finance'), true);
check('Q3 bob finance:invoices:write @/finance (deny)',
  A('user', 'bob', 'finance', 'invoices', 'write', '/finance'), false);
check('Q4 persona crm:leads:write @/crm/leads (inherit)',
  A('persona', 'assistant-sales', 'crm', 'leads', 'write', '/crm/leads'), true);
check('Q5 persona crm:leads:delete @/crm/leads (deny)',
  A('persona', 'assistant-sales', 'crm', 'leads', 'delete', '/crm/leads'), false);
check('Q6 token crm:deals:read @/crm/deals (out of scope deny)',
  A('token', 'tok_ro', 'crm', 'deals', 'read', '/crm/deals'), false);
check('Q6b token custom-perm crm:deals:read @/crm/deals (allow via custom)',
  A('token', 'tok_scoped', 'crm', 'deals', 'read', '/crm/deals'), true);
check('Q7 finance share crm:leads:read on lead 123 (allow)',
  A('user', 'finance-bot', 'crm', 'leads', 'read', '/crm/leads',
    { resourceAddress: 'crm.leads/123', sharedWith: 'finance' }), true);

// Share cannot be created for a non-shareable type (R10/claim 10).
let ticketShareRefused = false;
try {
  eng.share('crm.tickets/9', 'finance', ['read']);
} catch (e) {
  ticketShareRefused = /not shareable/.test(e.message); // expected refusal
}
check('Q8 share of non-shareable crm.tickets refused', ticketShareRefused, true);

// Expiry excludes a stale assignment (R12).
eng.assign('user', 'carol', 'reader', '/crm', { expiresAt: '2026-06-01T00:00:00Z' });
check('Q9 carol expired assignment denied',
  A('user', 'carol', 'crm', 'leads', 'read', '/crm/leads'), false);

// ── Resolver-invariance proof (R2): register a NEW domain at runtime and ─────
// authorize against it WITHOUT touching the engine code or any existing role.
eng.registerProvider('projects', {
  tasks: { actions: ['read', 'write', 'complete'], shareable: false },
});
eng.assign('user', 'dave', 'contributor', '/projects');
check('R2 new domain projects:tasks:write works with unchanged resolver',
  A('user', 'dave', 'projects', 'tasks', 'write', '/projects/tasks'), true);
// contributor = {scope}:*:read + {scope}:*:write — 'complete' is neither, so deny.
check('R2 new domain fail-closed on action contributor does not cover (complete)',
  A('user', 'dave', 'projects', 'tasks', 'complete', '/projects/tasks'), false);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
