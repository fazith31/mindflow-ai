from django.db import models


class AIExploration(models.Model):
    session_key = models.CharField(max_length=64, blank=True, db_index=True)
    prompt = models.TextField()
    model_name = models.CharField(max_length=64, default='gpt-4o')
    input_tokens_count = models.PositiveIntegerField(default=0)
    output_tokens_count = models.PositiveIntegerField(default=0)
    tokens_json = models.JSONField(default=list)
    response_text = models.TextField()
    is_live_api = models.BooleanField(default=False)
    provider = models.CharField(max_length=32, default='demo')
    latency_ms = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        snippet = self.prompt[:50] + ('...' if len(self.prompt) > 50 else '')
        return f'Exploration: {snippet}'
