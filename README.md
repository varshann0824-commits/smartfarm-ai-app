# SmartFarm AI — FarmPilot

**A voice-first AI farming assistant built for Indian farmers.** FarmPilot brings conversational agricultural support, farm information, and multilingual voice interaction into one web application.

- **Live demo:** https://smartfarm-ai-app.vercel.app/
- **Source code:** https://github.com/varshann0824-commits/smartfarm-ai-app
- **Hackathon branch:** `farm-pilot-hackathon`

## The problem

Farmers often need to navigate scattered information about crop health, weather, market prices, government support, and farm decisions. Access can be harder when information is not available in a farmer's preferred language or when typing is inconvenient.

## What FarmPilot does

The current prototype brings together:

- **Voice-first interaction:** ask questions by speaking or typing, then listen to responses.
- **Multilingual support:** voice workflows for Telugu, Hindi, and English, with language-aware chat and response handling.
- **Agricultural assistance:** conversational help for crop, soil, irrigation, pest-monitoring, and general farm questions.
- **Farm information tools:** weather, market-price, crop-health, scheme-awareness, and related farming workflows.
- **Safety-aware responses:** the assistant is designed to ask for context and avoid treating uncertain crop symptoms as a confirmed diagnosis or giving unsupported chemical dosages.

Availability and freshness of individual data-backed tools depend on their upstream data providers and location coverage.

## Sarvam AI products used

Sarvam services are integrated server-side through Supabase Edge Functions. API credentials are kept in Supabase secrets and are not exposed in the browser.

| Sarvam product / model | FarmPilot use |
|---|---|
| **Sarvam Chat Completions — `sarvam-105b`** | Conversational assistant responses |
| **Saaras v4** | Speech-to-text for Telugu, Hindi, and English, including automatic language detection |
| **Bulbul v4 Pro** | Text-to-speech voice responses |
| **EmbeddingGemma 2** | 768-dimensional document and query embeddings for the RAG prototype |

## RAG architecture

The FarmPilot RAG prototype uses a separate Supabase project to isolate agricultural knowledge storage from the main application.

```mermaid
flowchart TD
    A[SmartFarm AI user] --> B[Main farm-pilot-llm Edge Function]
    B --> C[Sarvam EmbeddingGemma 2]
    C --> D[Authenticated RAG gateway]
    D --> E[Supabase PostgreSQL + pgvector]
    E --> D
    D --> B
    B --> F[Sarvam Chat Completions]
    F --> G[Assistant response]
```

The database schema, vector-search RPCs, review controls, and provisional publication path are deployed in the isolated RAG project. The gateway validates a server-to-server token and accepts 768-dimensional EmbeddingGemma 2 vectors. The original retrieval RPC remains **approved-only**. A separate provisional retrieval RPC returns only non-rejected passages and sources whose publication status is `provisional` or `published`; its execution is limited to `service_role`. The gateway returns publisher, source URL, region, review state, and publication state to the main LLM.

### Knowledge-corpus status

The initial knowledge catalogue contains **11 source records and 10 paraphrased passages**. The current records are published as `provisional` while retaining their actual review status of `pending_agronomist_review`. This does **not** claim expert approval. The isolated database has a separate `publication_status` field so publication and agronomic review are not conflated.

Provisional passages are eligible for retrieval only after genuine 768-dimensional EmbeddingGemma 2 vectors are generated and stored. The upload RPC accepts only matching chunk IDs and content hashes, checks the model and vector dimensions, requires the isolated project's `service_role`, and preserves the pending review fields. The gateway token is required for both retrieval and storage. The main LLM is instructed to disclose provisional status, cite publisher/title/URL, preserve source geography, and avoid turning general principles into fertilizer rates, pesticide doses, chemical prescriptions, or fixed irrigation schedules.

Some material comes from Tamil Nadu university references. These passages are geographically tagged and must not be presented as Andhra Pradesh or Telangana recommendations. The NIPHM rice IPM package is from 2014 and requires current local verification. Source reuse permissions have not been independently verified; the stored passages are original paraphrases and source metadata, not copied source text.

No reviewer approval is claimed. Qualified agronomic review, source reuse verification, local validation, and retrieval-quality testing remain future quality milestones. A normal chat answer alone does not prove that a reference was retrieved.

## Technology stack

- React 18, TypeScript, Vite
- Tailwind CSS, Framer Motion, Three.js / React Three Fiber
- Supabase Auth, PostgreSQL, Edge Functions, and pgvector in the isolated RAG project
- Sarvam AI chat, speech, and embedding APIs
- Vercel deployment

## Run the frontend locally

Requirements: Node.js 20 or a current supported LTS release, npm, and access to the configured Supabase project.

1. Clone the repository and switch to the hackathon branch:

   ```bash
   git clone https://github.com/varshann0824-commits/smartfarm-ai-app.git
   cd smartfarm-ai-app
   git checkout farm-pilot-hackathon
   npm install
   ```

2. Create a local `.env.local` file:

   ```dotenv
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

   Vite prints the local development URL in the terminal.

## Backend configuration

The frontend invokes Supabase Edge Functions. For a complete deployment, configure the Supabase project URL and publishable/anon key for the frontend, then deploy/configure the backend functions.

**Main application Supabase project:**

- `farm-pilot-llm` — chat and market-price question routing
- `market-prices` — AGMARKNET / data.gov.in market-price proxy
- `farm-pilot-stt` — speech-to-text
- `farm-pilot-tts` — text-to-speech

**Separate RAG Supabase project:**

- `farm-pilot-rag-retrieve` — authenticated agricultural knowledge retrieval gateway

Configure provider credentials only in Supabase Edge Function secrets. The backend uses `SARVAM_API_KEY`; the TTS function requires `TTS_MODEL=bulbul:v4-pro` and a compatible `TTS_SPEAKER`. The main LLM project uses `RAG_RETRIEVAL_URL` and `RAG_GATEWAY_TOKEN`; the isolated RAG project uses the matching `FARM_PILOT_RAG_GATEWAY_TOKEN`.

**Never place Sarvam API keys, Supabase service-role keys, or the RAG gateway token in frontend variables, committed files, screenshots, or public issue comments.** Only the Supabase anon/publishable key belongs in the frontend configuration.

## Generate and upload provisional embeddings (PowerShell)

The normal ingestion mode is a dry run. To generate real vectors for the pending-review corpus and store them as provisional without changing review status, run this on your development machine after pulling the branch:

```powershell
$env:SARVAM_API_KEY = [System.Net.NetworkCredential]::new("", (Read-Host "Sarvam API key" -AsSecureString)).Password
$env:RAG_GATEWAY_TOKEN = [System.Net.NetworkCredential]::new("", (Read-Host "RAG gateway token" -AsSecureString)).Password
$env:RAG_GATEWAY_URL = "https://avrwwpgmtjovehbmpcmg.supabase.co/functions/v1/farm-pilot-rag-retrieve"

node scripts/ingest-farm-pilot-knowledge.mjs --embed --provisional --upload-provisional

Remove-Item Env:SARVAM_API_KEY, Env:RAG_GATEWAY_TOKEN, Env:RAG_GATEWAY_URL
```

The script calls Sarvam's EmbeddingGemma 2 API directly from the local process. It sends vectors to the isolated gateway over HTTPS using the gateway token. It never needs the Supabase service-role key. Do not paste secrets into chat, commit them, or place them in frontend environment variables. Review status remains `pending_agronomist_review` after upload.

To preview vectors without database writes, add `--output .\\tmp\\farm-pilot-embeddings.jsonl` and omit `--upload-provisional`. Keep that output file out of Git.

## Validation

Useful project checks:

```bash
npm run typecheck
npm run test:rag
npm run test:regression
npm run build
```

These checks validate code and build behavior; they do not, by themselves, prove a live RAG retrieval or agronomic correctness. For the RAG path, separately verify gateway authentication, live function logs, approved-corpus retrieval, and the source details returned to the user.

## Demo walkthrough

For a short demonstration:

1. Introduce the problem of fragmented farm information and language barriers.
2. Show a farmer asking a question through the voice assistant.
3. Demonstrate speech transcription, the assistant response, and spoken audio.
4. Briefly show the farm-information tools and explain the isolated RAG architecture.
5. Explain that the initial knowledge set is provisional and pending agronomist review. If genuine embeddings have been stored and the authenticated RAG gateway is configured and reachable, eligible provisional passages can be retrieved; the assistant must identify them as provisional and preserve their source geography. If retrieval is unavailable or returns no eligible passage, the assistant falls back to its general response. A normal chat answer alone does not prove that a reference was retrieved; demonstrate the source details when available.

## Project status

FarmPilot is a student hackathon prototype, not a certified agricultural advisory service. Farmers should confirm crop-specific decisions, pesticide use, fertilizer rates, and region-sensitive practices with their local agricultural university, KVK, or qualified extension officer.
