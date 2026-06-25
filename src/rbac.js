'use strict';

/**
 * Resource-Provider RBAC — clean-room, illustrative reference implementation.
 *
 * Defensive publication companion code. Demonstrates the disclosed method:
 *   - boot-time resource-provider registration into a vocabulary-invariant registry
 *   - domain:resourceType:action permission tuples with per-axis '*' wildcards
 *   - {scope}-templated roles
 *   - path-scoped role assignments with optional expiry
 *   - root-ward scope-hierarchy resolution (fail-closed)
 *   - time-boxed, shareable-gated cross-domain shares
 *   - typed principals (user / group / token / persona)
 *
 * This is original, dependency-free, illustrative code — NOT production code.
 * No persistence, no auth, no concurrency control. Dual-licensed
 * AGPL-3.0-or-later or a commercial license from Gus IT LLC.
 * Copyright 2026 Gus IT LLC (Florida, USA).
 */

/** Split a permission tuple string "dom:type:act" into its three axes. */
function parsePattern(str) {
  const parts = String(str).split(':');
  if (parts.length !== 3) {
    throw new Error(`invalid permission pattern (need dom:type:act): ${str}`);
  }
  return { dom: parts[0], type: parts[1], act: parts[2] };
}

/** Per-axis match: a pattern axis matches if it is '*' or equals the request axis. */
function axisMatch(patternAxis, requestAxis) {
  return patternAxis === '*' || patternAxis === requestAxis;
}

/** A pattern covers a requested tuple iff all three axes match. */
function covers(pattern, req) {
  const p = parsePattern(pattern);
  return axisMatch(p.dom, req.dom) &&
         axisMatch(p.type, req.type) &&
         axisMatch(p.act, req.act);
}

/** Derive a scope token from a scope path: '/crm' -> 'crm', '/' -> '*'. */
function scopeToken(scopePath) {
  const trimmed = String(scopePath).replace(/^\/+|\/+$/g, '');
  if (trimmed === '') return '*';        // root scope binds {scope} to wildcard
  return trimmed.split('/')[0];          // first path segment = domain
}

/** Substitute the {scope} placeholder in a pattern using the assignment scope. */
function expandScope(pattern, scopePath) {
  return pattern.replace('{scope}', scopeToken(scopePath));
}

/** Ancestor-or-self scope paths, queried path first, root last. */
function ancestorsInclusive(scopePath) {
  const norm = '/' + String(scopePath).replace(/^\/+|\/+$/g, '');
  if (norm === '/') return ['/'];
  const segs = norm.split('/').filter(Boolean);
  const out = [];
  for (let i = segs.length; i >= 1; i--) out.push('/' + segs.slice(0, i).join('/'));
  out.push('/');
  return out;
}

/** Parse a resource address "crm.leads/123" into { domain, type, id }. */
function parseAddress(address) {
  const [head, id] = String(address).split('/');
  const [domain, type] = String(head).split('.');
  return { domain, type, id: id || null };
}

class RbacEngine {
  constructor(opts = {}) {
    this.rejectUnknownTuples = !!opts.rejectUnknownTuples;
    this.auditDecisions = !!opts.auditDecisions;
    this.now = opts.now || (() => new Date());
    this.registry = new Map();      // `${domain}.${type}` -> { actions, schema, shareable }
    this.roles = new Map();         // id -> { permissions: [patterns] }
    this.assignments = [];          // { principalType, principalId, roleId, scope, customPermissions, expiresAt }
    this.shares = [];               // { address, sharedWith, permissions, expiresAt }
    this.audit = [];                // append-only event log
  }

  // ── Boot-time provider registration (R1, R2) ──────────────────────────────
  // NOTE: this method, and authorize() below, contain NO domain-specific symbol.
  registerProvider(domain, resources) {
    for (const [type, decl] of Object.entries(resources)) {
      this.registry.set(`${domain}.${type}`, {
        actions: decl.actions || [],
        schema: decl.schema || {},
        searchable: !!decl.searchable,
        shareable: !!decl.shareable,
        registeredAt: this.now().toISOString(),
      });
    }
    this._log('provider:registered', domain, { types: Object.keys(resources) });
  }

  metadata() {
    const out = {};
    for (const [key, v] of this.registry.entries()) {
      const [domain, type] = key.split('.');
      out[domain] = out[domain] || {};
      out[domain][type] = { actions: v.actions, schema: v.schema,
        searchable: v.searchable, shareable: v.shareable };
    }
    return out;
  }

  // ── Roles (R4, R8) ────────────────────────────────────────────────────────
  defineRole(id, permissions, meta = {}) {
    this.roles.set(id, { permissions: permissions.slice(), ...meta });
    this._log('role:defined', meta.createdBy || 'system', { roleId: id });
  }

  // ── Assignments (R5, R7, R12) ─────────────────────────────────────────────
  assign(principalType, principalId, roleId, scope, opts = {}) {
    if (!this.roles.has(roleId)) throw new Error(`unknown role: ${roleId}`);
    this.assignments.push({
      principalType, principalId, roleId,
      scope: '/' + String(scope).replace(/^\/+|\/+$/g, ''),
      customPermissions: opts.customPermissions || [],
      expiresAt: opts.expiresAt || null,
    });
    this._log('assignment:granted', opts.grantedBy || 'system',
      { principalType, principalId, roleId, scope });
  }

  // ── Cross-domain shares (R9, R10, R12) ────────────────────────────────────
  share(address, sharedWith, permissions, opts = {}) {
    const { domain, type } = parseAddress(address);
    const entry = this.registry.get(`${domain}.${type}`);
    if (!entry) throw new Error(`unknown resource: ${domain}.${type}`);
    if (!entry.shareable) throw new Error(`resource not shareable: ${domain}.${type}`);
    this.shares.push({ address, domain, type, sharedWith,
      permissions: permissions.slice(), expiresAt: opts.expiresAt || null });
    this._log('resource:shared', opts.sharedBy || domain,
      { address, sharedWith, permissions, reason: opts.reason || null });
  }

  // ── Resolution (R3, R6, R11) ──────────────────────────────────────────────
  authorize(principalType, principalId, dom, type, act, scopePath, ctx = {}) {
    const req = { dom, type, act };
    const decision = this._resolve(principalType, principalId, req, scopePath, ctx);
    if (this.auditDecisions) {
      this._log('decision', `${principalType}:${principalId}`,
        { req: `${dom}:${type}:${act}`, scope: scopePath, allow: decision.allow });
    }
    return decision;
  }

  _resolve(principalType, principalId, req, scopePath, ctx) {
    if (this.rejectUnknownTuples && req.dom !== '*' &&
        !this.registry.has(`${req.dom}.${req.type}`)) {
      return { allow: false, reason: 'unknown-tuple' };
    }
    const now = this.now();
    const mine = this.assignments.filter(a =>
      a.principalType === principalType && a.principalId === principalId &&
      (!a.expiresAt || new Date(a.expiresAt) > now));

    const path = ancestorsInclusive(scopePath);
    for (const node of path) {                   // root-ward walk (R6)
      for (const a of mine.filter(x => x.scope === node)) {
        const role = this.roles.get(a.roleId);
        const patterns = (role ? role.permissions : [])
          .map(p => expandScope(p, a.scope))      // {scope} expansion (R8)
          .concat(a.customPermissions);           // token explicit perms (claim 17)
        for (const pat of patterns) {
          if (covers(pat, req)) {
            return { allow: true, reason: 'role', via: { roleId: a.roleId,
              scope: node, pattern: pat } };
          }
        }
      }
    }

    // Cross-domain shares (R9): additive, time-boxed, shareable-gated.
    if (ctx.resourceAddress) {
      const sw = ctx.sharedWith || `${principalType}:${principalId}`;
      for (const s of this.shares) {
        if (s.expiresAt && new Date(s.expiresAt) <= now) continue;
        if (s.address !== ctx.resourceAddress) continue;
        if (s.sharedWith !== sw && s.sharedWith !== ctx.targetDomain) continue;
        if (s.domain === req.dom && s.type === req.type &&
            s.permissions.includes(req.act)) {
          return { allow: true, reason: 'share', via: { address: s.address } };
        }
      }
    }

    return { allow: false, reason: 'no-match' };  // fail-closed (R11)
  }

  _log(eventType, principalId, detail) {
    this.audit.push({ eventType, principalId, detail, at: this.now().toISOString() });
  }
}

function createEngine(opts) { return new RbacEngine(opts); }

module.exports = {
  createEngine, RbacEngine,
  // exported for unit tests / illustration:
  parsePattern, axisMatch, covers, scopeToken, expandScope,
  ancestorsInclusive, parseAddress,
};
