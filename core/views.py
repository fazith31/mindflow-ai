from django.shortcuts import render


def landing_view(request):
    faqs = [
        {
            'q': 'Do I need an OpenAI or Gemini API key to explore MindFlow AI?',
            'a': 'No! MindFlow AI works immediately out of the box with its built-in educational engine, and automatically connects to OpenAI or Gemini if you configure an API key in your .env file.',
        },
        {
            'q': 'Are the neural network animations showing real hidden model weights?',
            'a': 'No—input/output token splits (via tiktoken when available) and live AI replies are real, whereas the animated neural network layers, attention arcs, and next-token probability bars are conceptual visualizations showing how transformers work.',
        },
        {
            'q': 'What happens when I submit a prompt in the AI Workflow Lab?',
            'a': 'You watch your question move through an animated 5-stage pipeline: Prompt Ingestion, Tokenization & Vector Embeddings, Transformer Neural & Self-Attention Graphics, Next-Token Streaming, and Final Response Decoding.',
        },
    ]
    return render(request, 'core/landing.html', {'faqs': faqs})
