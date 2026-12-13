# MindFlow AI – Visual AI Processing Workflow

MindFlow AI is a focused, auth-free educational web application built with **Django**, **Django REST Framework**, **Tailwind CSS**, **GSAP**, **Three.js**, and **Lottie**. It reveals the animated workflow behind every AI question—from prompt typing and subword tokenization to self-attention, next-token prediction loops, and final response decoding.

---

## Core Features

1. **Overview Landing Page (`/`):**
   - Interactive Three.js 3D neural network visualization with Lottie accent.
   - Quick prompt launcher that jumps directly into the animated AI workflow.
   - Animated SVG pipeline flow diagram, 7-step visual breakdown, and FAQ accordions.

2. **AI Processing Workflow (`/ai-lab/`):**
   - **Live Typing Tokenizer Preview:** Token chips and counts update in real time as you type.
   - **Self-Paced 5-Stage Visual Story (`Step-by-Step` or `All 5 Stages (Scroll)`):**
     1. **Input Prompt:** Optical gateway packaging, system wrapper, and laser scanner story canvas.
     2. **Tokenization & Vectors:** Laser subword slicer, vocabulary ID lookup, and 2D semantic meaning map.
     3. **AI Model Processing:** Self-attention spotlight connecting related words with percentage beams plus labeled neural layers.
     4. **Response Generation Loop:** Autoregressive next-token prediction feedback loop with candidate ranking bars and streaming tokens.
     5. **Final Decoded Response:** Reverse text decoder story canvas and AI chat response with Copy, Regenerate, and Replay Animation controls.
   - Works out of the box with zero API key using the built-in educational engine, or connects securely to OpenAI / Gemini when keys are provided in `.env`.

---

## Local Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py runserver
```

Visit `http://127.0.0.1:8000/`.

---

## Deploy on Vercel

This project includes `vercel.json`, `build_files.sh`, `mindflow/wsgi.py` (`app`), WhiteNoise static handling, and automatic `VERCEL` environment detection (`ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, signed-cookie sessions, and `/tmp` SQLite fallback if no external database is attached).

### Option 1: Deploy via GitHub + Vercel Dashboard (Recommended)
1. Push this project to a GitHub repository:
   ```powershell
   git init
   git add .
   git commit -m "Configure MindFlow AI for Vercel"
   ```
2. Go to [vercel.com/new](https://vercel.com/new), import your GitHub repository, and click **Deploy** (Vercel automatically reads `vercel.json`).
3. In **Project Settings → Environment Variables**, add:
   - `DJANGO_SECRET_KEY`: any long random string
   - *(Optional)* `OPENAI_API_KEY` or `GEMINI_API_KEY` for live LLM replies
   - *(Optional)* `DATABASE_URL` (e.g., Neon / Supabase / Vercel Postgres) to persist exploration history across serverless cold starts.

### Option 2: Deploy via Vercel CLI
```powershell
npx vercel
npx vercel --prod
```

---

## Running Tests

```powershell
python manage.py test
```
