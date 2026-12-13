from django.urls import path
from . import views

app_name = 'ai_lab'

urlpatterns = [
    path('', views.lab_page_view, name='index'),
]
