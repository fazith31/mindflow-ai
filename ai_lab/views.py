from django.db import DatabaseError
from django.shortcuts import render
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from mindflow.services.llm_service import build_lab_pipeline
from mindflow.services.tokenizer_service import analyze_tokens
from .models import AIExploration
from .serializers import AIExplorationSerializer, ExploreRequestSerializer


def _ensure_session_key(request):
    if not request.session.session_key:
        request.session.create()
    return request.session.session_key or 'anon'


def lab_page_view(request):
    initial_prompt = request.GET.get('prompt', '').strip() or 'Explain Python in simple words'
    skey = request.session.session_key
    recent = []
    if skey:
        try:
            recent = list(AIExploration.objects.filter(session_key=skey)[:6])
        except DatabaseError:
            recent = []

    return render(
        request,
        'ai_lab/lab.html',
        {
            'initial_prompt': initial_prompt,
            'recent_explorations': recent,
        },
    )


@api_view(['POST'])
def explore_api_view(request):
    serializer = ExploreRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {'error': 'Please enter a valid question (1–2500 characters).', 'details': serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    prompt = serializer.validated_data['prompt']
    model_key = serializer.validated_data.get('model', 'gpt-4o')
    force_demo = serializer.validated_data.get('force_demo', False)

    pipeline = build_lab_pipeline(prompt=prompt, model_key=model_key, force_demo=force_demo)
    ai_gen = pipeline['ai_generation']
    in_tok = pipeline['input_tokenization']
    out_tok = pipeline['output_tokenization']

    skey = _ensure_session_key(request)
    try:
        exploration = AIExploration.objects.create(
            session_key=skey,
            prompt=prompt,
            model_name=model_key,
            input_tokens_count=in_tok['token_count'],
            output_tokens_count=out_tok['token_count'],
            tokens_json=in_tok['tokens'][:120],
            response_text=ai_gen['response'],
            is_live_api=ai_gen['is_live_api'],
            provider=ai_gen['provider'],
            latency_ms=ai_gen['latency_ms'],
        )
        pipeline['exploration_id'] = exploration.id
    except DatabaseError:
        pipeline['exploration_id'] = None

    return Response(pipeline, status=status.HTTP_200_OK)


@api_view(['POST'])
def tokenize_preview_api(request):
    text = str(request.data.get('text', ''))[:2500]
    model_key = str(request.data.get('model', 'gpt-4o'))
    return Response(analyze_tokens(text=text, model_key=model_key), status=status.HTTP_200_OK)


@api_view(['GET'])
def history_api_view(request):
    skey = request.session.session_key
    if not skey:
        return Response({'results': []})
    try:
        qs = AIExploration.objects.filter(session_key=skey)[:12]
        return Response({'results': AIExplorationSerializer(qs, many=True).data})
    except DatabaseError:
        return Response({'results': []})
