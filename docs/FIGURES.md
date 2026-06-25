# Figures

*All Mermaid figures referenced by [../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md),
collected with captions. They render natively on GitHub.*

---

## Figure 1 — System architecture

Boot-time provider registration (left) populating a catalogue that the
vocabulary-invariant resolver reads at runtime (right). The PEP wraps both HTTP
routes and AI-agent tool-calls; the Resource Bridge adds time-boxed shares.

```mermaid
flowchart TB
    subgraph Boot["Boot phase (per domain)"]
        D1["Domain: crm<br/>resources: leads, deals, contacts"]
        D2["Domain: comms<br/>resources: emails, sms"]
        D3["Domain: finance<br/>resources: invoices"]
        DA["Domain: ai<br/>resources: personas, agents"]
    end

    REG[("Resource-Provider<br/>Registry<br/>(global catalogue)")]
    ROLES[("Role store<br/>patterns + {scope}")]
    ASSIGN[("Assignment store<br/>principal→role@scope")]

    D1 -- register --> REG
    D2 -- register --> REG
    D3 -- register --> REG
    DA -- register --> REG

    subgraph Runtime["Runtime decision path"]
        PEP["PEP: route / tool-call guard"]
        PDP["PDP: Permission Resolver<br/>(vocabulary-invariant)"]
    end

    REQ(["Principal request<br/>(user / token / persona)"]) --> PEP
    PEP -- authorize(dom,type,act) --> PDP
    REG -. catalogue (read-only) .-> PDP
    ROLES -. patterns .-> PDP
    ASSIGN -. assignments .-> PDP
    PDP -- ALLOW / DENY --> PEP
    PEP -- side effect or 403 --> REQ

    BRIDGE["Resource Bridge<br/>(time-boxed shares)"] -. grants .-> ASSIGN
    PDP -. decisions .-> AUDIT[("Audit log")]
    BRIDGE -. shares .-> AUDIT
```

---

## Figure 2 — Resolution state machine

The core decision procedure: walk the scope hierarchy from the queried path toward
the root, expanding `{scope}` templates and unioning patterns, fail-closed.

```mermaid
stateDiagram-v2
    [*] --> Normalize
    Normalize: Normalize request dom type act qPath
    Normalize --> Gather
    Gather: Gather assignments for principal
    Gather --> WalkInit
    WalkInit: node = qPath and effective = empty set
    WalkInit --> AtNode
    AtNode: For each assignment a with a.scope == node
    AtNode --> Expand: expand scope token in a.role
    Expand --> Accumulate: effective = effective union patterns of a.role
    Accumulate --> CheckCover
    CheckCover: any P in effective covers the request
    CheckCover --> ALLOW: yes
    CheckCover --> Ascend: no
    Ascend: node = parent of node
    Ascend --> RootCheck
    RootCheck: node is above the root
    RootCheck --> DENY: yes fail-closed
    RootCheck --> AtNode: no
    ALLOW --> [*]
    DENY --> [*]
```

---

## Figure 3 — Data model (ER)

Relational form of the registry, roles, assignments, shares, and audit log.

```mermaid
erDiagram
    RESOURCE_PROVIDERS {
        string domain PK
        string resource_type PK
        text_array actions
        jsonb schema_json
        bool searchable
        bool shareable
        timestamptz registered_at
    }
    ROLES {
        string id PK
        string name
        text description
        text_array permissions
        text_array assignable_by
        bool is_builtin
        string created_by
        timestamptz created_at
    }
    ROLE_ASSIGNMENTS {
        bigint id PK
        string principal_type
        string principal_id
        string role_id FK
        string scope
        text_array custom_permissions
        string granted_by
        timestamptz granted_at
        timestamptz expires_at
    }
    RESOURCE_SHARES {
        bigint id PK
        string resource_address
        string shared_by
        string shared_with
        text_array permissions
        text reason
        timestamptz expires_at
        timestamptz created_at
    }
    AUDIT_LOG {
        bigint id PK
        string event_type
        string principal_id
        string target
        jsonb detail
        timestamptz at
    }

    ROLES ||--o{ ROLE_ASSIGNMENTS : "referenced by"
    RESOURCE_PROVIDERS ||--o{ RESOURCE_SHARES : "shareable when flag set"
    ROLE_ASSIGNMENTS ||--o{ AUDIT_LOG : "logged"
    RESOURCE_SHARES ||--o{ AUDIT_LOG : "logged"
```

---

## Figure 4 — Worked-example sequence (AI persona tool-call)

End-to-end ALLOW for an autonomous persona writing a CRM lead via the same PEP→PDP
path used for humans.

```mermaid
sequenceDiagram
    participant Agent as AI persona<br/>(assistant-sales)
    participant Guard as PEP (tool-call guard)
    participant PDP as Permission Resolver
    participant ASN as Assignment store
    participant ROL as Role store

    Agent->>Guard: tool call write_lead(123) ⇒ crm:leads:write @ /crm/leads
    Guard->>PDP: authorize(persona:assistant-sales, crm, leads, write, /crm/leads)
    PDP->>ASN: assignments for persona:assistant-sales
    ASN-->>PDP: [(contributor, /crm)]
    Note over PDP: walk /crm/leads → /crm → /
    PDP->>ROL: patterns(contributor)
    ROL-->>PDP: {scope}:*:read, {scope}:*:write
    Note over PDP: expand {scope}=crm ⇒ crm:*:write
    PDP-->>Guard: covers(crm:*:write, crm:leads:write) = true ⇒ ALLOW
    Guard->>Agent: proceed (write lead 123)
```

---

## Figure 5 — Scope hierarchy

The path tree over which permissions inherit downward (and are resolved upward).

```mermaid
flowchart TD
    ROOT["/"] --> CRM["/crm"]
    ROOT --> COMMS["/comms"]
    ROOT --> FIN["/finance"]
    ROOT --> AId["/ai"]
    ROOT --> PLAT["/platform"]
    CRM --> LEADS["/crm/leads"]
    CRM --> DEALS["/crm/deals"]
    CRM --> CONTACTS["/crm/contacts"]
    COMMS --> EMAILS["/comms/emails"]
    COMMS --> SMS["/comms/sms"]
    AId --> PERSONAS["/ai/personas"]
    PLAT --> USERS["/platform/users"]
    PLAT --> CONFIG["/platform/config"]
```
