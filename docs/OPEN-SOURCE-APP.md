# Planned Open-Source Reference App

*The eventual goal: one runnable open-source application per article. This document
sketches the app that demonstrates the resource-provider RBAC method end to end.*

---

## 1. What it does

**Resource-Provider RBAC Sandbox** — a small, self-contained web application that
lets anyone:

1. **Register domains** (resource providers) at "boot" — declare resource types,
   actions, and a `shareable` flag, mimicking a domain module's `mod.js`.
2. **Define roles** — built-in `{scope}`-templated roles (`contributor`, `reader`,
   `domain-admin`) plus custom literal-pattern roles.
3. **Assign roles** to typed principals — `user`, `group`, `token`, and a mock
   **AI persona** — at scope paths.
4. **Create time-boxed shares** across domains (the Resource Bridge).
5. **Ask the resolver** any `principal × domain:type:action @ scope` question and
   see **ALLOW/DENY with a full explanation trace** (which assignment, which scope
   node, which pattern covered it).
6. **Browse `$metadata`** — the live catalogue assembled from registrations.

Its single most important demonstration: register a **brand-new domain at runtime**
and immediately authorize against it, proving the **resolver-invariant contract**
(no resolver/schema/role change required).

## 2. Minimal architecture

```mermaid
flowchart LR
    UI["Static UI<br/>(vanilla JS + fetch)"] -- HTTP/JSON --> API["HTTP API<br/>(Node http server)"]
    API --> ENGINE["RBAC engine<br/>(src/rbac.js, this repo)"]
    ENGINE --> STORE[("Store<br/>in-memory or Postgres<br/>(src/schema.sql)")]
    API --> META["/metadata<br/>catalogue discovery"]
    API --> EXPLAIN["/authorize<br/>decision + trace"]
```

- **Engine** — the clean-room `src/rbac.js` from this repository, unchanged.
- **API** — a thin Node HTTP layer (no framework required) exposing
  `POST /domains`, `POST /roles`, `POST /assignments`, `POST /shares`,
  `POST /authorize`, `GET /metadata`.
- **Store** — in-memory by default; an optional Postgres adapter backed by
  `src/schema.sql` for persistence.
- **UI** — a single static page (vanilla JS + `fetch`, no CDN, no framework) with
  forms for each action and a decision-trace panel.

## 3. How it maps to the invention

| App element | Whitepaper section | Requirement |
|-------------|--------------------|-------------|
| "Register domain" form | §6, §7.1 boot registration | R1, R2 |
| Resource-type + actions + `shareable` | §7.1, §8 data model | R1, R9 |
| `domain:type:action` tuple input | §7.2 tuples | R3 |
| Built-in `{scope}` roles + custom roles | §7.4 templated roles | R4, R8 |
| Principal-type selector (incl. persona) | §7.6 typed principals | R7 |
| Scope-path picker | §7.3 scope hierarchy | R5, R6 |
| Decision-trace panel | §7.3 root-ward walk | R6, R11 |
| "Create share" form | §7.7 resource bridge | R9, R12 |
| `$metadata` viewer | §7.8 discovery | R10 |
| Audit-log viewer | §7.8, §11 | R10 |

## 4. Deployment sketch (generic Kubernetes / AKS)

The app ships as a single container. The manifests below are **generic templates** —
no cluster-specific identifiers. Replace `REGISTRY`, image tag, and host as needed.

```dockerfile
# Dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev || true
COPY . .
EXPOSE 8080
CMD ["node", "server.js"]
```

```yaml
# k8s/deployment.yaml (generic — fill in your own registry and host)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rbac-sandbox
  labels: { app: rbac-sandbox }
spec:
  replicas: 2
  selector: { matchLabels: { app: rbac-sandbox } }
  template:
    metadata: { labels: { app: rbac-sandbox } }
    spec:
      containers:
        - name: rbac-sandbox
          image: REGISTRY/rbac-sandbox:1.0
          ports: [ { containerPort: 8080 } ]
          env:
            - name: STORE_MODE
              value: "memory"        # or "postgres"
          readinessProbe:
            httpGet: { path: /metadata, port: 8080 }
            initialDelaySeconds: 3
          resources:
            requests: { cpu: "50m", memory: "64Mi" }
            limits:   { cpu: "250m", memory: "128Mi" }
---
apiVersion: v1
kind: Service
metadata: { name: rbac-sandbox }
spec:
  selector: { app: rbac-sandbox }
  ports: [ { port: 80, targetPort: 8080 } ]
```

```bash
# Build, push, deploy (generic; substitute your registry/host)
docker build -t REGISTRY/rbac-sandbox:1.0 .
docker push REGISTRY/rbac-sandbox:1.0
kubectl apply -f k8s/deployment.yaml
kubectl rollout status deployment/rbac-sandbox
```

A Helm chart (`helm/rbac-sandbox`) would template the registry, image tag, host,
replica count, and `STORE_MODE` as values. No secrets are required for the default
in-memory mode; the Postgres mode reads its connection string from a Kubernetes
Secret you provide (never committed).

## 5. Roadmap

| Phase | Deliverable |
|-------|-------------|
| P0 | Wrap `src/rbac.js` in the Node HTTP API; in-memory store. |
| P1 | Static UI with forms + decision-trace panel. |
| P2 | Postgres adapter backed by `src/schema.sql`; `STORE_MODE=postgres`. |
| P3 | `$metadata` discovery + audit-log viewer. |
| P4 | Containerize; publish generic K8s/Helm manifests. |
| P5 | Property tests for fail-closed coverage and resolver-invariance. |

The app is intentionally dependency-light and framework-free so it remains a clear,
auditable demonstration of the disclosed method rather than a production product.
