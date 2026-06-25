-- Resource-Provider RBAC — relational data model (illustrative).
-- Companion to DEFENSIVE-PUBLICATION.md Section 8. PostgreSQL dialect.
-- AGPL-3.0-or-later or a commercial license from Gus IT LLC. Copyright 2026 Gus IT LLC (Florida, USA).
--
-- This schema is invariant to the permission vocabulary: adding a domain,
-- resource type, or action inserts ROWS only — it never alters these tables.

-- Resource-provider registry: each domain registers its catalogue at boot (R1).
CREATE TABLE IF NOT EXISTS resource_providers (
  domain          VARCHAR(100) NOT NULL,
  resource_type   VARCHAR(100) NOT NULL,
  actions         TEXT[]       NOT NULL,           -- e.g. {read,write,delete}
  schema_json     JSONB,
  searchable      BOOLEAN      NOT NULL DEFAULT false,
  shareable       BOOLEAN      NOT NULL DEFAULT false,
  registered_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (domain, resource_type)              -- idempotent re-registration (R2)
);

-- Roles: sets of permission patterns (may be {scope}-templated) (R4, R8).
CREATE TABLE IF NOT EXISTS roles (
  id              VARCHAR(100) PRIMARY KEY,
  name            VARCHAR(255) NOT NULL,
  description     TEXT,
  permissions     TEXT[]       NOT NULL,           -- e.g. {'crm:*:*','finance:invoices:read'}
  assignable_by   TEXT[]       NOT NULL DEFAULT '{platform-admin}',
  is_builtin      BOOLEAN      NOT NULL DEFAULT false,
  created_by      VARCHAR(255),
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Role assignments: WHO (typed principal) + WHAT role + WHERE (scope) (R5, R7, R12).
CREATE TABLE IF NOT EXISTS role_assignments (
  id                  BIGSERIAL PRIMARY KEY,
  principal_type      VARCHAR(20)  NOT NULL          -- user | group | token | persona
                       CHECK (principal_type IN ('user','group','token','persona')),
  principal_id        VARCHAR(255) NOT NULL,
  role_id             VARCHAR(100) NOT NULL REFERENCES roles(id),
  scope               VARCHAR(500) NOT NULL DEFAULT '/',
  custom_permissions  TEXT[]       NOT NULL DEFAULT '{}',  -- explicit token scopes (claim 17)
  granted_by          VARCHAR(255),
  granted_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  expires_at          TIMESTAMPTZ,                          -- optional expiry (R12)
  UNIQUE (principal_type, principal_id, role_id, scope)
);

CREATE INDEX IF NOT EXISTS idx_assignments_principal
  ON role_assignments (principal_type, principal_id);
CREATE INDEX IF NOT EXISTS idx_assignments_scope
  ON role_assignments (scope);

-- Cross-domain shares: time-boxed, audited, shareable-gated grants (R9, R12).
CREATE TABLE IF NOT EXISTS resource_shares (
  id                BIGSERIAL PRIMARY KEY,
  resource_address  VARCHAR(500) NOT NULL,          -- e.g. 'crm.leads/123'
  shared_by         VARCHAR(100) NOT NULL,          -- source domain
  shared_with       VARCHAR(255) NOT NULL,          -- target domain or principal
  permissions       TEXT[]       NOT NULL,          -- action literals, e.g. {read}
  reason            TEXT,
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Append-only audit log: grants, shares, role edits, optional decisions (R10).
CREATE TABLE IF NOT EXISTS audit_log (
  id            BIGSERIAL PRIMARY KEY,
  event_type    VARCHAR(60)  NOT NULL,              -- assignment:granted | resource:shared | decision | ...
  principal_id  VARCHAR(255),                        -- actor
  target        VARCHAR(500),                        -- affected resource/principal
  detail        JSONB,
  at            TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at);
