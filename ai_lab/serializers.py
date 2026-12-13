from rest_framework import serializers
from .models import AIExploration


class ExploreRequestSerializer(serializers.Serializer):
    prompt = serializers.CharField(max_length=2500, allow_blank=False, trim_whitespace=True)
    model = serializers.ChoiceField(
        choices=['gpt-4o', 'gpt-4', 'gemini-2.5', 'claude-3.5'],
        default='gpt-4o',
        required=False,
    )
    force_demo = serializers.BooleanField(default=False, required=False)


class AIExplorationSerializer(serializers.ModelSerializer):
    class Meta:
        model = AIExploration
        fields = [
            'id',
            'prompt',
            'model_name',
            'input_tokens_count',
            'output_tokens_count',
            'is_live_api',
            'provider',
            'latency_ms',
            'created_at',
        ]
