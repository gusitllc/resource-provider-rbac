# Prior-Art Landscape

*Companion to [../DEFENSIVE-PUBLICATION.md](../DEFENSIVE-PUBLICATION.md). This file
expands §4–§5 and Appendix A of the whitepaper.*

---

## 1. Purpose

This document situates the disclosed access-control method against the existing
art so that a reader (architect, examiner, or auditor) can quickly see **what is
already known**, **what the closest sources lack**, and **what this disclosure
adds**. It is published to make the disclosed combination unavailable as novel
subject matter to a later filer.

## 2. Well-trodden ground (treat as known art)

| Area | Representative sources | Established idea |
|------|------------------------|------------------|
| Role-based access control | NIST RBAC (ANSI INCITS 359-2004); Sandhu, Coyne, Feinstein, Youman (1996) | Roles as the indirection between users and permissions; role hierarchies; least privilege. |
| Cloud resource RBAC | Microsoft Azure Resource Manager RBAC | `Provider/resourceType/action` strings, `*` wildcards, scope inheritance across a resource tree (management group → subscription → resource group → resource). |
| Cloud IAM | AWS Identity and Access Management | `service:Action` namespacing, wildcard policy statements, ARN-based resource scoping. |
| Cluster RBAC | Kubernetes RBAC | `apiGroups × resources × verbs` Roles/ClusterRoles; namespaced vs. cluster scope; CRDs introducing new resource types. |
| Relationship/tuple authz | Google Zanzibar (2019) | A single, uniform authorization tuple store consulted by all services at scale. |
| Policy frameworks | OASIS XACML 3.0; NIST SP 800-162 (ABAC) | PDP/PEP/PIP separation; attribute-based policy; combining algorithms. |
| Token scoping | OAuth 2.0 (RFC 6749) | Scopes binding a token to a permission subset. |
| Module capability registration | OSGi Declarative Services / Eclipse Equinox | Modules registering capabilities/services at activation time. |

## 3. Candidate-novel synthesis (the disclosed combination)

None of the above, individually or in their documented combinations, provides all
of the following together:

1. **Boot-time, application-domain-owned registration** of
   `{resourceType, actions, schema, flags}` into a catalogue, where the providers
   are the *app's own loaded modules*, not a fixed vendor namespace.
2. A **resolver-invariant registration contract**: adding a domain, resource type,
   or action provably changes *only* catalogue rows — never the resolver, the
   storage schema, or any role definition.
3. **AI personas as first-class, typed, scoped principals**, whose autonomous
   **tool-calls** are enforced by the *same* resolver as human requests.
4. **`{scope}`-templated roles** that apply across heterogeneous business domains
   and to resource types registered *after* the role was authored.
5. A **cross-domain resource bridge** — time-boxed, audited shares gated by a
   per-type `shareable` flag — expressed in the same tuple model.

## 4. Prior-art delta table

| Prior source | What it has | What it LACKS | What THIS adds |
|--------------|-------------|---------------|----------------|
| Azure RM RBAC | `Provider/type/action`, `*` wildcards, scope inheritance over a fixed cloud tree. | Open, app-domain-owned vocabulary self-registered at boot; persona principals. | Domains register `{type,actions,schema}` at boot; resolver invariant to vocabulary. |
| AWS IAM | `service:Action`, wildcard policies, ARN scoping. | Hierarchical scope-path inheritance walk; catalogue that grows with the app catalogue; persona principals. | Root-ward scope traversal unioning patterns; boot-registered catalogue; typed persona/token principals. |
| Kubernetes RBAC | `apiGroups×resources×verbs`, namespaced/cluster scope, CRDs add types. | One `{scope}`-templated role across heterogeneous domains; cross-domain sharing; agent tool-call enforcement. | `{scope}` templates; time-boxed cross-domain shares; same resolver guards tool-calls. |
| Google Zanzibar | Uniform authz tuples; relationship graph; scale. | Boot-time provider-registration contract owned by app modules; per-axis `domain:type:action` wildcards; declarative schemas. | Boot self-registration; three-axis wildcard tuples; discovery surface. |
| OASIS XACML | PDP/PEP/PIP, ABAC, combining algorithms. | Lightweight domain-self-describing model; boot registration; persona principals. | Minimal pattern model + registry-as-PIP populated at boot; AI principal taxonomy. |
| Flat app RBAC | Simplicity. | Granularity, custom roles, scope, cross-domain, discovery, non-human principals. | All of the above via registry + tuple + scope-walk. |

## 5. Patentability posture (why defensive publication)

An independent screen rated this subject matter approximately **US 55/100** and
**DE/EPO 42/100**, citing heavy prior art (Azure RBAC, AWS IAM, Kubernetes RBAC)
and noting that the AI-agent-specific framing is the only meaningful differentiator
but with limited licensing potential. The recommended posture was **defensive
publication**. This repository implements that recommendation: a complete, enabling,
timestamped disclosure that bars later patenting of the combination by others.

## 6. Honesty attestation

The searches and comparisons in this document and in the whitepaper are
**directional, not exhaustive**. No formal freedom-to-operate analysis or
professional novelty/prior-art search was commissioned for this publication. Source
characterizations reflect the authors' understanding as of the publication date and
may be incomplete. Nothing here is a legal opinion. The purpose is to place a
clear, dated, enabling technical description in the public domain — not to assert or
deny the validity of any patent claim, ours or anyone else's.
