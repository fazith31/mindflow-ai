from django.test import TestCase
from django.urls import reverse

from ai_lab.models import AIExploration


class MindFlowWorkflowTests(TestCase):
    def test_landing_and_ai_lab_render_cleanly_without_auth_or_demo_text(self):
        for name in ('core:landing', 'ai_lab:index'):
            resp = self.client.get(reverse(name))
            self.assertEqual(resp.status_code, 200)
            self.assertNotContains(resp, 'Sign In')
            self.assertNotContains(resp, 'Register')
            self.assertNotContains(resp, 'Demo Mode')
            self.assertNotContains(resp, 'Move cursor')

    def test_live_typing_tokenize_preview_api(self):
        resp = self.client.post(
            reverse('api-ai-lab-tokenize-preview'),
            data={'text': 'Explain Python in simple words', 'model': 'gpt-4o'},
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertGreater(data['token_count'], 0)
        self.assertEqual(data['word_count'], 5)

    def test_ai_lab_explore_workflow_and_session_history(self):
        resp = self.client.post(
            reverse('api-ai-lab-explore'),
            data={'prompt': 'Explain Python in simple words', 'model': 'gpt-4o', 'force_demo': True},
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data['educational_simulation']['stages']), 5)
        self.assertTrue(data['educational_simulation']['is_conceptual_visualization'])
        self.assertNotIn('Demo Mode', data['educational_simulation']['transparency_notice'])
        self.assertIn('Python', data['ai_generation']['response'])
        self.assertEqual(AIExploration.objects.count(), 1)

        hist_resp = self.client.get(reverse('api-ai-lab-history'))
        self.assertEqual(hist_resp.status_code, 200)
        self.assertEqual(len(hist_resp.json()['results']), 1)

    def test_ai_lab_rejects_blank_prompt(self):
        resp = self.client.post(
            reverse('api-ai-lab-explore'),
            data={'prompt': '   '},
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 400)
