 # API Testing Guide (local development)

 This document contains a compact set of commands and checks you can run locally to verify the backend API(s) for the Unbias project.

 It covers both the Node/Express backend (default port 5000, falls back to next free port) and the FastAPI Python backend (port 8000). Use the commands below from the project root. The examples assume a macOS zsh shell.

 ---

 ## Prerequisites

 - Node server: `node` installed (we use `node backend/server.js`).
 - Python FastAPI server (optional): `python3`, `venv`, and `uvicorn` if you want to run `backend/main.py`.
 - MongoDB: if you want persistence, run a local MongoDB instance on port 27017 or provide an Atlas URI in `backend/.env` as `MONGODB_URI`.
 - `jq` (optional) for pretty JSON in terminal.

 If you don't have MongoDB locally, the Node backend can run in mock mode (`ALLOW_MOCK_AUTH=true`) so you can exercise endpoints without persistence.

 ---

 ## Environment (backend/.env)

 Minimal `backend/.env` for local development (example):

 ```bash
 MONGODB_URI="mongodb://localhost:27017/unbias"   # or your Atlas URI
 JWT_SECRET="your_jwt_secret_key_here_min_32_chars"
 ALLOW_MOCK_AUTH=false   # set true to use in-memory auth instead of DB
 PORT=5000
 GEMINI_API_KEY=       # optional for FastAPI LLM integration
 GEMINI_MODEL=gemini-1.5
 ```

 If you change `ALLOW_MOCK_AUTH` to `true`, the server will use in-memory users and will accept signup/login without a DB.

 ---

 ## Start servers

 - Start Node backend (from the repository root):

 ```bash
 cd backend
 node server.js &
 ```

 The server will attempt ports 5000..5009 and pick the first available. If 5000 is occupied it will use 5001, 5002, etc. Check which port it bound to by reading the console log (it prints `Server listening on port XXXX`).

 - Start the Python FastAPI backend (optional):

 ```bash
 cd backend
 python3 -m venv .venv
 source .venv/bin/activate
 pip install -r requirements.txt    # if you have one, otherwise install fastapi uvicorn python-dotenv
 uvicorn main:app --reload --host 127.0.0.1 --port 8000 &
 ```

 The FastAPI server listens on port 8000 by default.

 ---

 ## Quick health checks

 - Node backend root (replace 5001 with the real bound port if different):

 ```bash
 curl -sS http://127.0.0.1:5001/ | jq
 # expected: { "status": "ok", "message": "Backend running" }
 ```

 - FastAPI backend root (if running):

 ```bash
 curl -sS http://127.0.0.1:8000/ | jq
 # expected: FastAPI root response or 404 depending on the app
 ```

 ---

 ## Auth endpoints (Node)

 Notes:
 - If `ALLOW_MOCK_AUTH=false` and MongoDB isn't connected, `/api/auth/signup` and `/api/auth/login` will return 503.
 - If `ALLOW_MOCK_AUTH=true`, the server will accept and respond using in-memory users.

 Create a test user (signup):

 ```bash
 curl -sS -X POST http://127.0.0.1:5001/api/auth/signup \
   -H "Content-Type: application/json" \
   -d '{"email":"localtest+1@example.com","password":"pass1234","name":"Local Test"}' | jq

 # Expected success (if DB connected or mock enabled):
 # { "id": "<id>", "email": "localtest+1@example.com", "name": "Local Test", "token": "..." }

 # If DB not connected and mock disabled you'll get: { "error": "Database unavailable. Please try again shortly." }
 ```

 Login (obtain token):

 ```bash
 curl -sS -X POST http://127.0.0.1:5001/api/auth/login \
   -H "Content-Type: application/json" \
   -d '{"email":"localtest+1@example.com","password":"pass1234"}' | jq

 # Expected (success): { "id":"..","email":"..","name":"..","token":"<JWT>" }
 ```

 Use the returned `token` for endpoints that require authorization.

 ---

 ## PDF parsing + analysis (Node)

 Parse a PDF (returns extracted text):

 ```bash
 curl -sS -X POST http://127.0.0.1:5001/api/parse-pdf \
   -F "file=@/path/to/sample.pdf" | jq

 # Response: { text: "...extracted text...", ocrAttempted: true }
 ```

 Analyze and persist (this endpoint expects a file upload and saves a document in the DB):

 ```bash
 curl -sS -X POST http://127.0.0.1:5001/api/analyze \
   -F "file=@/path/to/sample.pdf" \
   -H "x-user-id: <userId>" \
   -H "Authorization: Bearer <token>" | jq

 # Response contains: analysisId, originalText, flaggedTerms, totalImpact, biasCount
 ```

 If MongoDB isn't running the server will still attempt to run analysis code but saving may fail; check server logs for details.

 ---

 ## Analyses listing + stats

 List saved analyses (optionally supply `x-user-id` header):

 ```bash
 curl -sS http://127.0.0.1:5001/api/analyses | jq

 # Response: { "analyses": [ { _id, originalText, flaggedTerms, totalImpact, biasCount, createdAt }, ... ] }
 ```

 Get aggregated stats:

 ```bash
 curl -sS http://127.0.0.1:5001/api/stats | jq

 # Response: { totalAnalyses, totalImpact, totalBiasedTerms, averageImpactPerReview }
 ```

 ---

 ## FastAPI text analysis (if you run backend/main.py)

 The Python FastAPI endpoint is `POST /analyze` and accepts JSON: { "text": "..." }

 Example request:

 ```bash
 curl -sS -X POST http://127.0.0.1:8000/analyze \
   -H "Content-Type: application/json" \
   -d '{"text":"She is bossy and overly emotional in meetings."}' | jq

 # Expected: { "issues": [ { id, type, severity, message, suggestion, startIndex, endIndex }, ... ] }
 ```

 The FastAPI server may return deterministic rule-based issues from `biasedTerms.json` if an LLM key is not available.

 ---

 ## Troubleshooting

 - If `503 Database unavailable` occurs:
   - Start mongod locally (Homebrew / Docker) or provide an Atlas URI in `backend/.env`.
   - Alternatively, set `ALLOW_MOCK_AUTH=true` in `backend/.env` to enable mock auth for quick UI testing.

 - If file uploads fail:
   - Ensure `Content-Type` is not forced to `application/json` when using `-F` with curl.

 - If the server starts but on a different port (5001, 5002, ...), update the frontend `API_BASE_URL` to that port or rebind to 5000 by freeing it.

 ---

 ## Quick checklist

 - [ ] Start MongoDB (or use Atlas) if you want persistence
 - [ ] Set `backend/.env` (MONGODB_URI, JWT_SECRET, ALLOW_MOCK_AUTH=false)
 - [ ] Start Node backend: `cd backend && node server.js &`
 - [ ] Test signup/login, parse-pdf, analyze as shown above
 - [ ] If using FastAPI also start `uvicorn` and test `/analyze`

 ---

 If you want, I can also generate a Postman collection or a small automated test script (node script using axios or mocha) that runs these checks end-to-end — tell me which format you prefer.
