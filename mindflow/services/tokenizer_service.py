"""
Tokenizer service for MindFlow AI.

Uses `tiktoken` when an exact BPE encoding is available and cached/accessible,
and falls back cleanly to a deterministic subword estimator when offline or
for non-OpenAI model presets. Always reports `mode` and `is_exact` honestly.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

try:
    import tiktoken
except ImportError:  # pragma: no cover
    tiktoken = None


MODEL_TOKENIZER_SPECS: dict[str, dict[str, Any]] = {
    "gpt-4o": {
        "label": "GPT-4o (o200k_base BPE)",
        "encoding": "o200k_base",
        "supports_tiktoken": True,
        "context_window": 128000,
    },
    "gpt-4": {
        "label": "GPT-4 / GPT-3.5 (cl100k_base BPE)",
        "encoding": "cl100k_base",
        "supports_tiktoken": True,
        "context_window": 128000,
    },
    "gemini-2.5": {
        "label": "Gemini 2.5 (Estimated Subword)",
        "encoding": "cl100k_base",
        "supports_tiktoken": False,
        "context_window": 1000000,
    },
    "claude-3.5": {
        "label": "Claude 3.5 (Estimated Subword)",
        "encoding": "cl100k_base",
        "supports_tiktoken": False,
        "context_window": 200000,
    },
}

_SUBWORD_SUFFIXES = (
    "ization",
    "ational",
    "fulness",
    "ousness",
    "iveness",
    "ement",
    "ation",
    "ingly",
    "edly",
    "able",
    "ible",
    "ment",
    "ness",
    "tion",
    "sion",
    "ance",
    "ence",
    "ship",
    "ing",
    "ers",
    "ies",
    "est",
    "ous",
    "ful",
    "ive",
    "ize",
    "ise",
    "ly",
    "ed",
    "er",
    "es",
)

_TOKEN_REGEX = re.compile(r"\s*[A-Za-z]+|\s*[0-9]+|\s*[^\sA-Za-z0-9]+|\s+")


def _classify_token(piece: str) -> str:
    stripped = piece.strip()
    if not stripped:
        return "whitespace"
    if stripped.isdigit():
        return "number"
    if all(not ch.isalnum() for ch in stripped):
        return "punctuation"
    return "word"


def _format_display(piece: str) -> str:
    if piece == " ":
        return "␠"
    if piece == "\n":
        return "↵"
    if piece == "\t":
        return "⇥"
    return piece.replace(" ", "·").replace("\n", "↵").replace("\t", "⇥")


def _heuristic_subwords(text: str) -> list[str]:
    """Split text into realistic BPE-like subword pieces deterministically."""
    if not text:
        return []
    pieces: list[str] = []
    for match in _TOKEN_REGEX.finditer(text):
        chunk = match.group(0)
        leading_space = ""
        body = chunk
        if chunk.startswith(" ") and len(chunk) > 1:
            leading_space = " "
            body = chunk[1:]

        if body.isalpha() and len(body) > 7:
            lower = body.lower()
            split_done = False
            for suffix in _SUBWORD_SUFFIXES:
                if lower.endswith(suffix) and len(body) - len(suffix) >= 3:
                    stem = body[: len(body) - len(suffix)]
                    tail = body[len(body) - len(suffix) :]
                    pieces.append(leading_space + stem)
                    pieces.append(tail)
                    split_done = True
                    break
            if not split_done:
                mid = len(body) // 2
                pieces.append(leading_space + body[:mid])
                pieces.append(body[mid:])
        elif body.isdigit() and len(body) > 3:
            for idx in range(0, len(body), 3):
                prefix = leading_space if idx == 0 else ""
                pieces.append(prefix + body[idx : idx + 3])
        else:
            pieces.append(chunk)
    return pieces


def _deterministic_token_id(piece: str) -> int:
    digest = hashlib.sha256(piece.encode("utf-8")).hexdigest()
    return 1000 + (int(digest[:6], 16) % 98000)


def analyze_tokens(text: str, model_key: str = "gpt-4o") -> dict[str, Any]:
    """Tokenize text and return detailed statistics and token visualization metadata."""
    spec = MODEL_TOKENIZER_SPECS.get(model_key, MODEL_TOKENIZER_SPECS["gpt-4o"])
    if model_key not in MODEL_TOKENIZER_SPECS:
        model_key = "gpt-4o"

    cleaned = text or ""
    char_count = len(cleaned)
    words = [w for w in re.split(r"\s+", cleaned.strip()) if w]
    word_count = len(words)

    tokens_out: list[dict[str, Any]] = []
    mode = "estimated"
    is_exact = False
    note = (
        f"Educational subword estimation for {spec['label']}. "
        "Actual proprietary tokenizers may split rare words or symbols slightly differently."
    )

    if cleaned and tiktoken is not None and spec["supports_tiktoken"]:
        try:
            enc = tiktoken.get_encoding(spec["encoding"])
            token_ids = enc.encode(cleaned)
            for idx, tid in enumerate(token_ids):
                raw_bytes = enc.decode_single_token_bytes(tid)
                piece = raw_bytes.decode("utf-8", errors="replace")
                tokens_out.append(
                    {
                        "index": idx,
                        "id": tid,
                        "text": piece,
                        "display": _format_display(piece),
                        "char_count": len(piece),
                        "byte_length": len(raw_bytes),
                        "category": _classify_token(piece),
                        "color_index": idx % 6,
                    }
                )
            mode = "tiktoken"
            is_exact = True
            note = (
                f"Real BPE tokens generated using tiktoken ({spec['encoding']}). "
                "Each chip shows the exact token ID and byte slice the model sees."
            )
        except Exception:
            tokens_out = []

    if cleaned and not tokens_out:
        pieces = _heuristic_subwords(cleaned)
        for idx, piece in enumerate(pieces):
            tokens_out.append(
                {
                    "index": idx,
                    "id": _deterministic_token_id(piece),
                    "text": piece,
                    "display": _format_display(piece),
                    "char_count": len(piece),
                    "byte_length": len(piece.encode("utf-8")),
                    "category": _classify_token(piece),
                    "color_index": idx % 6,
                }
            )
        if spec["supports_tiktoken"]:
            note = (
                f"Offline BPE subword estimation ({spec['label']}). "
                "Exact tiktoken vocabulary tables could not be fetched in this environment."
            )

    token_count = len(tokens_out)
    avg_chars = round(char_count / token_count, 2) if token_count else 0.0
    tokens_per_word = round(token_count / word_count, 2) if word_count else 0.0

    return {
        "model": model_key,
        "model_label": spec["label"],
        "encoding": spec["encoding"],
        "context_window": spec["context_window"],
        "mode": mode,
        "is_exact": is_exact,
        "note": note,
        "text": cleaned,
        "tokens": tokens_out,
        "token_count": token_count,
        "word_count": word_count,
        "char_count": char_count,
        "avg_chars_per_token": avg_chars,
        "tokens_per_word": tokens_per_word,
    }
