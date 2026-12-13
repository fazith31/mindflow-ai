from django.urls import include, path

from ai_lab import views as ai_lab_views

urlpatterns = [
    # Page routes
    path('', include('core.urls')),
    path('ai-lab/', include('ai_lab.urls')),

    # DRF API endpoints
    path('api/ai-lab/explore/', ai_lab_views.explore_api_view, name='api-ai-lab-explore'),
    path('api/ai-lab/tokenize-preview/', ai_lab_views.tokenize_preview_api, name='api-ai-lab-tokenize-preview'),
    path('api/ai-lab/history/', ai_lab_views.history_api_view, name='api-ai-lab-history'),
]
