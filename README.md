# Unbias

**Unbias** is a full-stack performance review auditing and financial impact modeling platform built to detect subjective or coded language in workplace evaluations, suggest objective behavioral rewrites, and quantify both individual compensation compression and organizational FP&A risk in real time.

* **Live Frontend:** [https://unbias-v2-hk2l.vercel.app](https://unbias-v2-hk2l.vercel.app)
* **API Gateway:** Express + MongoDB Atlas (Render)
* **NLP & AI Engine:** Python FastAPI + Gemini API (Render)

---

## Key Features

### 1. Multi-Format Review Ingestion & Resilient Phrase Highlighting
* **PDF & Text Extraction:** Supports multipart PDF uploads (`multer` + `pdf-parse`) as well as direct text analysis through `/api/analyze`.
* **Whitespace- & Punctuation-Tolerant Highlighting:** Normalizes PDF line breaks (`\s+`) and smart apostrophes (`['’‘]`) while sorting flagged spans longest-first so multi-word clauses highlight accurately without substring collisions.
* **Interactive Behavioral Rewrite Loop:** Clicking any highlighted span or flagged-term pill opens a context-aware rewrite suggestion. Replacing or undoing phrases dynamically updates the document's live bias severity score and recalculates downstream financial risk immediately.

### 2. Two-Layer FP&A & Compensation Risk Tracker (`financialRisk.ts`)
* **NLP-Locked Bias Penalty:** The detected bias penalty percentage, incremental attrition probability, and promotion delay are derived strictly from the NLP engine's weighted severity score ($S$) and locked as read-only governance outputs—preventing manual overrides of detected linguistic risk while recalculating financial exposure in `<1ms` when compensation assumptions change.
* **Individual Impact Layer:** Models year-1 merit compression, promotion velocity drag, multi-year compounded salary trajectories, and discounted Net Present Value (NPV) wealth loss.
* **Company FP&A Risk Layer:** Models per-seat expected attrition exposure by role replacement multiple (`Junior 0.5x`, `Mid 1.0x`, `Senior 1.5x`), annualized cohort bias tax across $N$ seats, and HRBP calibration governance triggers (`Low`, `Moderate`, `High`, `Critical`).
* **Folder Storage & Executive PDF Export:** Saves analyzed reviews and financial assumptions into user folders in MongoDB and exports formatted FP&A & compensation risk summaries via `jsPDF`.

---

## Financial Risk & FP&A Model Methodology

All financial metrics are computed deterministically from a single **Weighted Bias Severity Score ($S$)** produced by the NLP engine (where $S = \sum \text{severity}_i \times \text{occurrences}_i$ across remaining flagged phrases).

### 1. NLP-Locked Risk Parameters

| Parameter | Formula | Bounds / Notes |
| :--- | :--- | :--- |
| **Locked Bias Penalty** ($p$) | $p = \min(0.06,\; S \times 0.005)$ | Capped at $6.0\%$ annual merit growth drag ($0.5\%$ per severity point). |
| **Incremental Exit Lift** ($\Delta P_{\text{exit}}$) | $\Delta P_{\text{exit}} = \min(0.35,\; S \times 0.025)$ | Capped at $+35.0\%$ incremental attrition probability ($2.5\%$ per severity point). |
| **Promotion Delay** ($D_{\text{promo}}$) | $D_{\text{promo}} = S \times 0.12\text{ years}$ | Estimated step-up delay in years ($0.12\text{ yrs}$ per severity point). |
| **Governance Risk Tier** | `Low` ($S = 0$), `Moderate` ($1\text{-}4$), `High` ($5\text{-}8$), `Critical` ($9+$) | Triggers HRBP calibration holds or People Analytics escalation. |

### 2. Layer 1 — Individual Compensation Impact

Given **Base Salary** ($B$), **Baseline Annual Merit Growth** ($g$, default $5\%$), **Projection Horizon** ($T$, default $7\text{ years}$), and **Discount Rate** ($r = 7\%$):

- **Biased Growth Rate** ($g_b$):

  $$g_b = \max(0,\; g - p)$$

- **Annual Merit Compression (Year-1 Wage Gap):**

  $$\Delta W_1 = B(1 + g) - B(1 + g_b)$$

- **Promotion Velocity Drag Cost:**

  $$C_{\text{promo}} = (B \times 0.12) \times D_{\text{promo}}$$

  *(Assumes a $12\%$ promotional step-up raise delayed by $D_{\text{promo}}$ years.)*

- **Horizon Salary Trajectory & Compounded NPV Wealth Loss:**

  $$\text{Baseline}_t = B(1 + g)^t, \qquad \text{Biased}_t = B(1 + g_b)^t$$

  $$\text{NPV Loss} = \sum_{t=1}^{T} \frac{\text{Baseline}_t - \text{Biased}_t}{(1 + r)^t}$$

### 3. Layer 2 — Company FP&A & Cohort Exposure

Given **Cohort Headcount** ($N$, default $25$), **Review Bias Prevalence** ($\rho = 30\%$), and **Role Replacement Multiplier** ($M \in \{0.5, 1.0, 1.5\}$):

- **Expected Attrition Cost (Per Seat):**

  $$E[\text{Turnover}] = B \times M \times \Delta P_{\text{exit}}$$

- **Cohort Annualized Bias Tax** ($N$ Seats):

  $$\text{Exposure}_{\text{annual}} = (N \times \rho) \times \left(\Delta W_1 + E[\text{Turnover}]\right)$$

- **Cohort Horizon Exposure** ($T$ Years):

  $$\text{Exposure}_{\text{horizon}} = (N \times \rho) \times \left(\text{NPV Loss} + E[\text{Turnover}]\right)$$---

## System Architecture

```text
┌─────────────────────────┐      HTTPS / JWT       ┌──────────────────────────────────┐
│   React + TypeScript    │ ─────────────────────► │      Node.js / Express API       │
│  (Vercel Deployment)    │                        │  • PDF Parsing (multer/pdf-parse)│
│  • Highlighting Engine  │ ◄───────────────────── │  • MongoDB Persistence & Auth    │
│  • computeTwoLayerRisk  │   JSON + Financial     └────────────────┬─────────────────┘
└─────────────────────────┘                                         │ Internal REST
                                                                    ▼
                                                   ┌──────────────────────────────────┐
                                                   │     Python FastAPI Engine        │
                                                   │  • Coded Language NLP + Regex    │
                                                   │  • Gemini Behavioral Rewrites    │
                                                   └──────────────────────────────────┘

```

### 3. Product Telemetry & Analytics Pipeline (BigQuery & Looker Studio)
- **Event Instrumentation:** Logs user sessions, flagged-term interactions, and behavioral rewrite acceptances via a MongoDB `RewriteEvent` collection.
- **Warehouse & BI Reporting:** Streams structured event data into **Google BigQuery** for SQL funnel analysis (user return rate, rewrite acceptance rate, and severity reduction per review) visualized in an interactive **Looker Studio** dashboard.

![Unbias Looker Studio Analytics Dashboard](./assets/analytics.jpeg)
