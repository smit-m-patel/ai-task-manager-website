# Architecture & Engineering Design Document

This document provides a comprehensive technical overview of the system architecture, scaling strategies, database structures, queue recovery policies, and deployment paradigms implemented for the AI Task Processing Platform.

---

## 1. Overall System Architecture

The AI Task Processing Platform is designed on a decoupled microservices pattern to guarantee horizontal scalability, high availability, and separation of concerns.

### Architectural Flow Diagram

```mermaid
graph TD
    User([User Client]) -->|HTTP/HTTPS| Ingress[Ingress Controller / Nginx Routing]
    
    subgraph K8S [Kubernetes Namespace: orchestrator-ai]
        Ingress -->|Static Assets| Frontend[Frontend Nginx Service]
        Ingress -->|API Calls / HTTP| Backend[Express Backend Node API]
        
        Backend -->|Write metadata / Auth checks| MongoDB[(MongoDB Replica Set)]
        Backend -->|Push task payload| Redis[(Redis Master-Replica Cluster)]
        
        Worker[Python Background Worker Pods] -->|BRPOP / Subscribe| Redis
        Worker -->|Update progress / logs / results| MongoDB
    end
```

### Components Summary

1. **Frontend (Nginx Client Container)**: A lightweight Nginx service serving HTML5/JS files optimized for client rendering.
2. **Backend API (Node/Express)**: Manages authentication (JWT signing, bcrypt verification), client requests, task record initialization, and publishes payloads onto the Redis broker queue.
3. **Queue (Redis Cache Broker)**: Implements an in-memory high-throughput data list.
4. **Background Worker (Python)**: Subscribes to the Redis queue, consumes task strings, executes processing logic (`Uppercase`, `Lowercase`, `Reverse String`, `Word Count`), and updates MongoDB.
5. **Database (MongoDB)**: Serves as the persistent state store for users, profiles, tasks, results, and execution logs.

---

## 2. Worker Scaling Strategy

The Python background workers are stateless and compute-heavy. To scale them efficiently based on real-time task density:

### Horizontal Pod Autoscaler (HPA)

The system deploys a Horizontal Pod Autoscaler (`k8s/worker.yaml`) tracking CPU usage.
- **Metric**: average CPU Utilization at **75%**.
- **Boundaries**: Min: `1 Pod`, Max: `5 Pods` (scalable higher on larger clusters).
- **Scale-Up Policy**: If average CPU breaches 75% for more than 30 seconds, Kubernetes launches new worker replicas.
- **Cool-Down Policy**: A stabilization window of 300 seconds prevents rapid pod oscillation ("thrashing").

### Event-Driven Scaling (KEDA Alternative)

For systems processing erratic message bursts, **KEDA** (Kubernetes Event-driven Autoscaling) is recommended. KEDA monitors the Redis list length directly:
- If queue length > 50, scale out worker Pods immediately.
- Scales down to 0 workers if no tasks are queued, saving cluster computing resources.

---

## 3. Handling High Task Volume (100,000+ Tasks/Day)

To process **100,000+ tasks per day** (averaging ~1.15 tasks/second, with peak surges up to 10-20x average load):

### Rate Limiting & Flow Control

- **API Rate Limiter**: Configured at the backend level (`express-rate-limit`) to prevent API abuse by setting threshold limits per client IP (100 requests per 15 minutes).
- **Decoupled Asynchronous Processing**: By offloading tasks immediately to Redis, the Node.js event loop remains responsive (sub-10ms response times) even during peak surges.

### MongoDB Connection Pooling & Writes

- **Connection Pool**: Mongoose is configured with `maxPoolSize: 100` to prevent socket exhaustion during high concurrency.
- **Batched Updates**: If log volume becomes high, the worker accumulates logs in memory and updates MongoDB in batch operations or intervals rather than making database writes on every single log line.

---

## 4. MongoDB Indexing Strategy

To guarantee rapid query execution on the dashboard and tasks list under high records density, the following database indexes are implemented:

```javascript
// Index on email for rapid user lookup during authentication
db.users.createIndex({ "email": 1 }, { unique: true });

// Compound index on assignee and status for dashboard list queries
db.tasks.createIndex({ "assignee": 1, "status": 1 });

// Index on createdAt (descending) to serve sorted dashboard logs quickly
db.tasks.createIndex({ "createdAt": -1 });
```

### Rationale

- **Email Index**: Makes user authentication lookups $O(1)$ instead of scanning the entire collection.
- **Assignee-Status Index**: Optimizes the dashboard and tasks filtering UI which requests queries like `find({ assignee: 'User', status: 'running' })`.
- **Created-At Index**: Accelerates dashboard retrieval and pagination by bypassing in-memory sorting.

---

## 5. Redis Failure Handling & Recovery Strategy

Redis acts as the transient queue engine. If Redis encounters a failure, the following strategies prevent task data loss:

### 1. Persistence Configurations

In production, Redis is configured with both **RDB** (snapshots) and **AOF** (append-only file) persistence enabled:
- **AOF (Append Only File)**: Logs every write command. Configured with `appendfsync everysec` for a balance between speed and durability (maximum data loss is 1 second of transactions).
- **RDB (Redis Database)**: Creates point-in-time snapshots of the dataset at specified intervals (e.g., every 5 minutes if 10+ keys changed).

### 2. High Availability (Sentinel / Cluster)

- **Master-Replica Replication**: Redis is deployed in a Master-Replica configuration with **Redis Sentinel** nodes monitoring master health.
- **Automatic Failover**: If the master Redis node fails, Sentinel automatically elects a replica to become the new master. Node.js backend client automatically updates its connection strings.

### 3. Application Fail-Safe Fallbacks

- **Dead Letter Queue (DLQ)**: Tasks that fail execution multiple times are moved to a `tasks_dlq` queue for developer debugging, avoiding blocking the main processing loop.
- **In-Memory Graceful Degrade**: The Node.js Express server catches Redis connection failures and falls back to an in-memory async task loop, guaranteeing uptime even if the queue server is undergoing maintenance.

---

## 6. Deployment Strategy

The application employs a split deployment strategy to separate validation testing from the secure production systems.

```
+------------------+         +------------------+         +------------------+
|                  |         |                  |         |                  |
|  Local Workspace | ------> |   Staging Env    | ------> |  Production Env  |
|  Docker Compose  |  Push   |  k8s (minikube)  | GitOps  |  k8s Cluster     |
|                  |         |                  |  ArgoCD |                  |
+------------------+         +------------------+         +------------------+
```

### Staging Environment

- **Purpose**: Verify feature integrations, visual templates, and API integrations in a cluster environment identical to production.
- **Orchestration**: Runs on a local **Minikube** or lightweight **k3s** cluster.
- **GitOps Config**: Argo CD automatically syncs changes pushed to the `staging` branch of the infrastructure repository.
- **Data tier**: Deployed using local container volumes for MongoDB and Redis (saving cloud database costs).

### Production Environment

- **Purpose**: Live server endpoint serving authenticated users.
- **Orchestration**: Runs on a managed cloud Kubernetes cluster (e.g., EKS, GKE, AKS) with node auto-scaling.
- **GitOps Config**: Argo CD is configured in **Manual Sync** or strict **Automated Sync** with `Prune` and `SelfHeal` active, referencing the `main` branch of the infrastructure repository.
- **Data tier**: Leverages fully managed databases (e.g., MongoDB Atlas, AWS ElastiCache for Redis) rather than running stateful pods inside the cluster, guaranteeing automatic scaling, clustering, backup policies, and encryption at rest.
- **Security**: Strict TLS termination, HTTPS redirection, network security policies blocking cross-namespace container access, and restricted RBAC roles.
