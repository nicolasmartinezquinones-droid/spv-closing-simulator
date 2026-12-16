# SPV Closing & LP Drop-Off Simulator

Interactive operational readiness tool built for UK and European angel syndicate leads and emerging solo GPs closing £150K to £750K SPVs.

## How It Works

- **Deterministic Complexity Engine (`public/engine.js`):** Evaluates whether an SPV can close before the founder's deadline based on target raise, committed LP count, assumed drop-off buffer, currency mix (`GBP`, `GBP + EUR`, `GBP + USD + EUR`), KYC vs entity KYB profile, deal type (`standard_primary` or `secondary_complex`), or the GP's optional actual last close (`lastCloseDays`). Runs 100% deterministically in the browser with zero API keys required.
- **What Odin Handles & Pricing Guardrails:** References Odin's published UK product capabilities (`joinodin.com/products/english-trust`: same-day SPV setup on most deals, 1-link automated KYC/AML with human support, dedicated GBP/USD/EUR accounts) and UK Bare Trust Investor pricing (`£4,000` min, `2.5%`, `£20,000` cap, `30%` same-terms rolling close discount per `pricing.joinodin.com`, checked Dec 2026). Optional lawyer/alt quote input allows fair comparison without inventing competitor fees.
- **Zero-Dependency OOXML Excel Export (`.xlsx`):** Builds a formatted `spv-closing-tracker.xlsx` workbook in pure JavaScript (`buildClosingTrackerXlsx` + PKZIP `STORE` writer in `public/engine.js`) with `fullCalcOnLoad="1"`, `"£"#,##0` formatting, Odin speed-compression stage comparison, live `SUMIF`/`SUMIFS`/`COUNTIF`/`MAX`/`IF` formulas, `WAITING FOR PAYMENTS` default state, and non-duplicating backup standby cash logic.
- **Compliance & Privacy Boundaries:** Independent concept, not affiliated with Odin. No confidential pitch-deck uploads, no tax or legal advice, no LP-facing financial promotion copy, and no real investor or fund names. Demo form scores leads without storing emails.
- **Lead Scoring Endpoint (`api/lead.py`):** Captures UTM parameters and qualifies into `EMAIL_ONLY` (email submitted with empty dropdowns -> stored as `unknown`), `MQL` (self-selected ICP role including `founder_rollup`), `SQL` (ICP role + self-reported `>=£150K` SPV + `<=90d` timeline), or `NON_ICP`.

## Run Locally (Python 3.12, Zero Node Required)

```powershell
cd odin-spv-simulator
python dev_server.py
```

Open `http://127.0.0.1:8787`.

Optional environment variable:
- `LEAD_WEBHOOK_URL`: optional webhook endpoint (Slack/Make/Zapier/CRM) to forward `/api/lead` JSON payloads.

## Deploy Live to Vercel in 3 Steps

1. Push the `odin-spv-simulator` folder to a **new public GitHub repository** (separate from any private repositories).
2. In **Vercel** (`vercel.com` -> *Add New Project*), import that repository. Leave build command empty (`Output Directory: public` is configured in `vercel.json`) and click **Deploy**. Zero environment variables are needed.
3. Open the deployed `.vercel.app` URL on mobile and desktop: test changing a slider, scrolling to **Stage-by-Stage** (verify the popup opens once without focusing email, and never re-opens after closing), and download + open `spv-closing-tracker.xlsx` in Excel/Google Sheets.
