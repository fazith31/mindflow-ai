"""
LLM integration service for MindFlow AI.

Connects securely to OpenAI or Gemini APIs using server-side environment variables,
and provides a rich educational Demo Mode when no API key is configured or when
requested. Clearly labels live API output vs demo responses and educational visuals.
"""

from __future__ import annotations

import os
import time
from typing import Any

import requests

from .tokenizer_service import analyze_tokens


SYSTEM_EDUCATOR_PROMPT = (
    "You are MindFlow AI, a clear, engaging, and accurate AI science educator. "
    "Answer the user's question concisely in well-structured markdown or plain paragraphs "
    "suitable for learners exploring technology and artificial intelligence."
)


_DEMO_KNOWLEDGE_BASE: list[tuple[tuple[str, ...], str]] = [
    (
        ("python",),
        (
            "Python is a beginner-friendly programming language designed to read almost like plain English.\n\n"
            "Think of it like giving clear step-by-step recipes to a computer:\n"
            "• **Readable syntax**: Instead of complex symbols, Python uses clean indentation and simple words.\n"
            "• **Batteries included**: It comes with thousands of ready-made libraries for web apps, data science, automation, and AI.\n"
            "• **Versatile**: Companies use Python for everything from backend servers (like Django) to training machine learning models.\n\n"
            "For example, printing a greeting takes just one line: `print('Hello, MindFlow AI!')`."
        ),
    ),
    (
        ("django",),
        (
            "Django is a high-level Python web framework that helps developers build secure, scalable websites rapidly.\n\n"
            "It follows the **MVT (Model–View–Template)** pattern:\n"
            "1. **Models** define your database tables using Python classes.\n"
            "2. **Views** handle incoming web requests, business logic, and API responses.\n"
            "3. **Templates** render the HTML pages users see in their browser.\n\n"
            "Django also includes built-in user authentication, an admin dashboard, CSRF security, and database migrations out of the box—just like the backend powering MindFlow AI!"
        ),
    ),
    (
        ("neural network", "neural networks"),
        (
            "A neural network is a computing system loosely inspired by how biological neurons pass signals in the brain.\n\n"
            "It is organized into layers of mathematical nodes (neurons):\n"
            "• **Input layer**: Receives numbers representing words, pixels, or sensor data.\n"
            "• **Hidden layers**: Multiply inputs by learned weights, add biases, and detect deeper patterns step by step.\n"
            "• **Output layer**: Produces a final prediction, such as the probability of the next token or image label.\n\n"
            "During training, the network adjusts millions or billions of weights whenever it makes mistakes, gradually improving its predictions."
        ),
    ),
    (
        ("token", "tokenization"),
        (
            "Tokenization is the translation step that converts human text into numerical chunks called **tokens** before an AI model reads it.\n\n"
            "Instead of reading one letter at a time or only full words, modern language models use **subword tokenization** (such as Byte-Pair Encoding):\n"
            "• Common words like `hello` become a single token.\n"
            "• Longer or rarer words like `unbelievable` split into meaningful pieces (`un`, `believ`, `able`).\n"
            "• Each piece is mapped to an integer ID in the model's vocabulary.\n\n"
            "Because AI models have a fixed context window measured in tokens, tokenization directly affects speed, cost, and memory."
        ),
    ),
    (
        ("llm", "large language model", "transformer", "attention"),
        (
            "A Large Language Model (LLM) is a deep neural network—typically built on the **Transformer** architecture—trained on vast collections of text to predict the next token.\n\n"
            "Its superpower is **self-attention**, which lets the model weigh how every token in your prompt relates to every other token simultaneously.\n\n"
            "Even though its core mechanism is predicting one token at a time, scaling up data, parameters, and post-training alignment allows LLMs to summarize, write code, translate, and answer complex questions."
        ),
    ),
    (
        ("hallucination",),
        (
            "An AI hallucination happens when a language model generates confident-sounding information that is factually false or fabricated.\n\n"
            "Why does this happen? Because an LLM predicts **plausible next tokens** based on statistical patterns rather than looking up verified facts in a guaranteed database.\n\n"
            "You can reduce hallucinations by giving clear context, asking the model to cite sources or admit uncertainty, and using Retrieval-Augmented Generation (RAG)."
        ),
    ),
]


def _build_demo_response(prompt: str, mode_hint: str = "standard") -> str:
    lower = (prompt or "").strip().lower()
    for keywords, answer in _DEMO_KNOWLEDGE_BASE:
        if any(kw in lower for kw in keywords):
            if mode_hint == "detailed":
                return (
                    f"{answer}\n\n"
                    "**Practical Takeaway:** Notice how your detailed prompt specifies audience, format, and constraints—this narrows the model's probability distribution toward more structured, actionable output."
                )
            return answer

    cleaned = prompt.strip() or "your question"
    return (
        f"Great question! Looking at **\"{cleaned}\"**:\n\n"
        "In simple terms, an AI language model breaks your prompt into tokens, maps those tokens into high-dimensional meaning vectors, and uses attention layers to understand how the words relate to each other. "
        "It then predicts the most helpful next token one step at a time until a complete, readable answer is formed."
    )


def get_api_status() -> dict[str, Any]:
    """Return safe configuration status without exposing any secret keys."""
    provider = os.getenv("LLM_PROVIDER", "auto").strip().lower()
    has_openai = bool(os.getenv("OPENAI_API_KEY", "").strip())
    has_gemini = bool(os.getenv("GEMINI_API_KEY", "").strip())

    active_provider = "educator"
    active_model = "MindFlow Educator"
    if provider == "openai" and has_openai:
        active_provider = "openai"
        active_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    elif provider == "gemini" and has_gemini:
        active_provider = "gemini"
        active_model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    elif provider == "auto":
        if has_openai:
            active_provider = "openai"
            active_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        elif has_gemini:
            active_provider = "gemini"
            active_model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    return {
        "configured_provider": provider,
        "active_provider": active_provider,
        "active_model": active_model,
        "is_live_available": active_provider != "educator",
    }


def _call_openai(prompt: str, system_prompt: str, temperature: float = 0.7) -> tuple[str, str]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")

    resp = requests.post(
        f"{base_url}/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": model,
            "temperature": temperature,
            "max_tokens": 550,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
        },
        timeout=25,
    )
    resp.raise_for_status()
    data = resp.json()
    content = data["choices"][0]["message"]["content"].strip()
    return content, model


def _call_gemini(prompt: str, system_prompt: str, temperature: float = 0.7) -> tuple[str, str]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    resp = requests.post(
        url,
        params={"key": api_key},
        headers={"Content-Type": "application/json"},
        json={
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": temperature, "maxOutputTokens": 650},
        },
        timeout=25,
    )
    resp.raise_for_status()
    data = resp.json()
    candidates = data.get("candidates", [])
    parts = candidates[0]["content"]["parts"] if candidates else []
    content = "".join(p.get("text", "") for p in parts).strip()
    if not content:
        raise ValueError("Empty response from Gemini API.")
    return content, model


def generate_ai_response(
    prompt: str,
    *,
    system_prompt: str = SYSTEM_EDUCATOR_PROMPT,
    force_demo: bool = False,
    mode_hint: str = "standard",
    temperature: float = 0.7,
) -> dict[str, Any]:
    """
    Generate an AI response via configured live LLM API or Demo Mode.

    Never exposes API keys and gracefully falls back to Demo Mode if an
    external API request fails.
    """
    started = time.perf_counter()
    status = get_api_status()
    fallback_reason = None
    response_text = ""
    is_live_api = False
    provider_used = "educator"
    model_used = "MindFlow Educator"

    if not force_demo and status["is_live_available"]:
        try:
            if status["active_provider"] == "openai":
                response_text, model_used = _call_openai(prompt, system_prompt, temperature)
                provider_used = "openai"
                is_live_api = True
            elif status["active_provider"] == "gemini":
                response_text, model_used = _call_gemini(prompt, system_prompt, temperature)
                provider_used = "gemini"
                is_live_api = True
        except Exception as exc:
            fallback_reason = f"External API unavailable ({exc.__class__.__name__}); using built-in MindFlow Educator."

    if not response_text:
        response_text = _build_demo_response(prompt, mode_hint=mode_hint)

    latency_ms = int((time.perf_counter() - started) * 1000)

    return {
        "response": response_text,
        "is_live_api": is_live_api,
        "provider": provider_used,
        "model": model_used,
        "latency_ms": latency_ms,
        "fallback_reason": fallback_reason,
    }


def build_lab_pipeline(prompt: str, model_key: str = "gpt-4o", force_demo: bool = False) -> dict[str, Any]:
    """
    Execute input tokenization, LLM generation, output tokenization, and package
    explicitly labeled educational visualizations for the 5-stage AI Lab.
    """
    input_analysis = analyze_tokens(prompt, model_key=model_key)
    ai_result = generate_ai_response(prompt, force_demo=force_demo)
    output_analysis = analyze_tokens(ai_result["response"], model_key=model_key)

    # Conceptual next-token probability demonstration (explicitly educational, not real logits)
    sample_candidates = []
    preview_tokens = output_analysis["tokens"][:6]
    if preview_tokens:
        first_tok = preview_tokens[0]["text"].strip() or "AI"
        sample_candidates = [
            {"token": first_tok, "probability": 0.64, "selected": True},
            {"token": "Here", "probability": 0.18, "selected": False},
            {"token": "Sure", "probability": 0.11, "selected": False},
            {"token": "Let's", "probability": 0.07, "selected": False},
        ]

    return {
        "prompt": prompt,
        "input_tokenization": input_analysis,
        "ai_generation": ai_result,
        "output_tokenization": output_analysis,
        "educational_simulation": {
            "is_conceptual_visualization": True,
            "transparency_notice": (
                "Transparency Notice: Input/output token counts and the final reply come from our "
                f"{'live LLM API' if ai_result['is_live_api'] else 'MindFlow Educator engine'} and "
                f"{'tiktoken' if input_analysis['is_exact'] else 'subword estimator'}. "
                "The neural network animation and next-token probability bars are conceptual educational "
                "visualizations—they do not reveal private model weights or hidden internal reasoning."
            ),
            "attention_concepts": [
                tok["text"].strip()
                for tok in input_analysis["tokens"]
                if tok["category"] == "word" and len(tok["text"].strip()) > 2
            ][:6],
            "next_token_candidates": sample_candidates,
            "stages": [
                {
                    "number": 1,
                    "title": "Input Prompt",
                    "short_explanation": "Your raw text enters the AI gateway and is wrapped with system instructions.",
                    "detailed_explanation": (
                        "Before the model reads anything, the application formats your question inside a structured "
                        "prompt envelope (system role + user message), checks safety and length limits, and prepares "
                        "it for numerical encoding."
                    ),
                },
                {
                    "number": 2,
                    "title": "Tokenization",
                    "short_explanation": "Text is split into subword chunks called tokens and mapped to integer IDs.",
                    "detailed_explanation": (
                        "Neural networks cannot operate directly on raw characters easily—they operate on numbers. "
                        "A tokenizer breaks sentences into frequent subword units (e.g., whole common words or prefixes/suffixes) "
                        "and looks up each token's unique vocabulary ID."
                    ),
                },
                {
                    "number": 3,
                    "title": "AI Model Processing",
                    "short_explanation": "Transformer layers embed tokens into vectors and compute self-attention across context.",
                    "detailed_explanation": (
                        "Each token ID becomes a high-dimensional vector (embedding). Through stacked Transformer layers, "
                        "self-attention scores how strongly each token relates to every other token in the prompt—building "
                        "a rich contextual representation. (Visualized conceptually here.)"
                    ),
                },
                {
                    "number": 4,
                    "title": "Response Generation",
                    "short_explanation": "The model predicts one token at a time based on probability distributions.",
                    "detailed_explanation": (
                        "At each step, the model outputs probabilities over its entire vocabulary for the next token. "
                        "Sampling settings like temperature pick a token, append it to the sequence, and repeat the loop "
                        "until an end-of-response signal is reached."
                    ),
                },
                {
                    "number": 5,
                    "title": "Final Response",
                    "short_explanation": "Generated token IDs are decoded back into clean, human-readable text.",
                    "detailed_explanation": (
                        "The output token IDs are converted back into UTF-8 text pieces, stitched together, formatted, and "
                        "streamed into the chat interface for you to read, copy, or refine."
                    ),
                },
            ],
        },
    }
