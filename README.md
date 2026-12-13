# MindFlow AI – Visual AI Processing Workflow

**Live Website:** [https://mindflow-ai-three.vercel.app](https://mindflow-ai-three.vercel.app)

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


## Running Tests

```powershell
python manage.py test
```
