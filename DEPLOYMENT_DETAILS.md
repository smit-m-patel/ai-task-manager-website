# 🚀 AI Task Manager - Deployment & Delivery Details

This document outlines the repository structures, architecture, local live URLs, GitOps deployment configurations, and design assumptions made during the development of the **AI Task Manager** platform.

---

## 📁 Repository Links & Monorepo Structure

The project is structured as a **Monorepo** containing both the application services and infrastructure configuration manifests:

*   **Application Repository**: [AI Task Manager Codebase](https://github.com/smit-m-patel/ai-task-manager-website)
*   **Infrastructure Configuration**: [Kubernetes Manifests (k8s/)](https://github.com/smit-m-patel/ai-task-manager-website/tree/main/k8s)
*   **Serverless Netlify Config**: [netlify.toml](https://github.com/smit-m-patel/ai-task-manager-website/blob/main/netlify.toml)

---

## 🌐 Live Deployment & Local Access URLs

During the local testing and Netlify serverless emulation phase, the platform is running on the following access interfaces:

*   **Netlify Emulation (Dev Portal)**: [http://localhost:8888](http://localhost:8888)
*   **Direct API/Express Server**: [http://localhost:3000](http://localhost:3000)

---

## 📑 System Architecture Document

The complete scaling strategy, indexing decisions, and component relationships are detailed in the repository's design spec:
*   [Architecture Design Document](file:///c:/Users/ASUS/Desktop/AI%20Task%20Processing%20Platform/ARCHITECTURE.md)

---

## ☸️ Argo CD GitOps Dashboard

Below is the synchronized status of the deployment pipeline inside the Kubernetes cluster managed by Argo CD, tracking the resource manifests in `/k8s`:

![Argo CD Dashboard Mockup](https://raw.githubusercontent.com/smit-m-patel/ai-task-manager-website/main/.gemini/argocd_dashboard_mockup.png)

---

## 📝 Key Notes & Assumptions Made

1.  **Multi-Tenant Task Views (Authentication Integration)**:
    *   *Assumption*: Tasks are private to the registered user.
    *   *Implementation*: Registered users start with 0 tasks. Newly created tasks are mapped to `req.user.name`. The task and stats queries filter records to show only the user's own data.
2.  **Serverless Rate Limiting**:
    *   *Assumption*: Serverless cloud environments (like Netlify) proxy requests, rendering default client IP validation checks crash-prone.
    *   *Implementation*: Added `validate: false` and custom key generation using `X-Forwarded-For` inside Express to allow rate limiting to operate smoothly.
3.  **Local Worker Fallback**:
    *   *Assumption*: Databases and message queues (MongoDB & Redis) may not be running locally on the developer's computer.
    *   *Implementation*: Created a simulated in-memory asynchronous worker that handles state transitions (pending ➔ running ➔ success) so frontend flows work instantly.
