import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
REGISTRY_PATH = REPO_ROOT / 'tools' / 'remotion' / 'src' / 'compositions' / 'registry.ts'
ROOT_PATH = REPO_ROOT / 'tools' / 'remotion' / 'src' / 'Root.tsx'
DYNAMIC_V4_PATH = REPO_ROOT / 'tools' / 'remotion' / 'src' / 'compositions' / 'DailyAiNewsDynamicV4.tsx'


class DynamicV4RendererWiringTests(unittest.TestCase):
    def test_dynamic_v4_composition_and_registry_wiring_exist(self) -> None:
        self.assertTrue(DYNAMIC_V4_PATH.exists(), 'DailyAiNewsDynamicV4.tsx must exist for Task 3')

        registry_text = REGISTRY_PATH.read_text(encoding='utf-8')
        self.assertIn("import {DailyAiNewsDynamicV4} from './DailyAiNewsDynamicV4';", registry_text)
        self.assertIn("id: 'DailyAiNewsDynamicV4'", registry_text)
        self.assertIn('component: DailyAiNewsDynamicV4', registry_text)

        root_text = ROOT_PATH.read_text(encoding='utf-8')
        self.assertIn("templateId: 'DailyAiNewsDynamicV4'", root_text)

    def test_dynamic_v4_source_covers_phase1_page_types_and_render_plan_fields(self) -> None:
        self.assertTrue(DYNAMIC_V4_PATH.exists(), 'DynamicV4 source file missing')
        text = DYNAMIC_V4_PATH.read_text(encoding='utf-8')
        for token in [
            'hook_blast',
            'stat_spotlight',
            'comparison_split',
            'timeline_flow',
            'quote_focus',
            'explainer_stack',
            'impact_matrix',
            'takeaway_punch',
            'captionGroups',
            'audioCues',
            'beats',
            'normalizedText',
        ]:
            self.assertIn(token, text)


if __name__ == '__main__':
    unittest.main()
