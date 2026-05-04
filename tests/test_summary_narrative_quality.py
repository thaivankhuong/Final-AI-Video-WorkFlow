import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / 'scripts'))

from content.scripts.daily_ai_news import normalizer
from scene_planner.claim_units import extract_claim_units
from scene_planner.editorial_scene_plan import build_scene_plan_v2
from scene_planner.story_beats import build_story_beats


class SummaryAndNarrativeQualityTests(unittest.TestCase):
    def test_normalizer_strips_media_tags_and_promo_lines(self) -> None:
        raw = {
            'title': 'Is AI ruining… fashion?',
            'link': 'https://example.com/fashion',
            'published': '2026-05-01T17:14:18+00:00',
            'summary': 'There are compelling reasons to believe that slop is no longer just limited to the internet. [Media: https://www.youtube.com/watch?v=abc123]',
            'content': [
                {
                    'value': 'There are compelling reasons to believe that slop is no longer just limited to the internet. From AI design tools to trend scraping and fast fashion, the same aesthetic keeps repeating.\n\nA free daily digest of the news that matters most.'
                }
            ],
        }

        article = normalizer._normalize_theverge(raw)

        self.assertIsNotNone(article)
        assert article is not None
        self.assertNotIn('[Media:', article['summary'])
        self.assertNotIn('A free daily digest of the news that matters most.', article['content'])
        self.assertIn('From AI design tools to trend scraping and fast fashion', article['content'])

    def test_claim_extraction_prefers_segment_claims_over_summary_teaser(self) -> None:
        video_input = {
            'article': {
                'title': 'Is AI ruining… fashion?',
                'url': 'https://example.com/fashion',
                'summary': 'This video makes a compelling argument that AI plays a role in why so few fashion brands have unique identities anymore.',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'Các công cụ thiết kế AI quét xu hướng toàn cầu và biến chúng thành mẫu quần áo sản xuất hàng loạt.'},
                    {'index': 2, 'text': 'Khi mọi thương hiệu cùng tối ưu theo một nguồn dữ liệu, bản sắc riêng bị bào mòn rất nhanh.'},
                    {'index': 3, 'text': 'Fast fashion khiến chu kỳ copy diễn ra nhanh hơn và rẻ hơn, nên sự đồng nhất lan rộng khắp thị trường.'},
                    {'index': 4, 'text': 'Điều đáng lo là sáng tạo bị đẩy về lựa chọn an toàn nhất thay vì thử nghiệm cá tính mới.'},
                ]
            },
        }

        claims = extract_claim_units(video_input)['claims']

        top_texts = [claim['claimText'] for claim in claims[:4]]
        self.assertTrue(any('quét xu hướng toàn cầu' in text for text in top_texts))
        self.assertFalse(any('This video makes a compelling argument' in text for text in top_texts))

    def test_claim_extraction_preserves_narrative_metadata_and_prefers_complete_units(self) -> None:
        video_input = {
            'article': {
                'title': 'AI đang làm thời trang đồng phục hóa?',
                'url': 'https://example.com/fashion',
                'summary': 'There are compelling reasons to believe design sameness is spreading.',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'Tuy nhiên, khi mọi thương hiệu cùng học từ một nguồn dữ liệu giống nhau, sản phẩm khác tên nhưng lại chung một công thức thẩm mỹ.'},
                    {'index': 2, 'text': 'Điều đó buộc nhiều hãng phải chọn phương án an toàn nhất thay vì thử một bản sắc mới.'},
                ]
            },
        }

        claims = extract_claim_units(video_input)['claims']
        first_claim = claims[0]

        self.assertIn('unitType', first_claim)
        self.assertIn(first_claim['unitType'], {'sentence', 'clause'})
        self.assertIn('standalone', first_claim)
        self.assertIsInstance(first_claim['standalone'], bool)
        self.assertIn('narrativeRoleHints', first_claim)
        self.assertIsInstance(first_claim['narrativeRoleHints'], list)
        self.assertIn('relationType', first_claim)
        self.assertNotEqual(first_claim['claimText'].lower(), 'khi mọi thương hiệu cùng học từ một nguồn dữ liệu giống nhau')

    def test_editorial_scene_plan_generates_complete_spoken_sentences(self) -> None:
        video_input = {
            'article': {
                'title': 'Is AI ruining… fashion?',
                'url': 'https://example.com/fashion',
                'source': 'theverge',
                'summary': 'AI design tools and fast fashion may be flattening brand identity.',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'Bạn có nhận ra ngày càng nhiều thương hiệu thời trang nhìn giống nhau không?', 'estimatedDurationSec': 4.0},
                    {'index': 2, 'text': 'Các công cụ AI quét xu hướng, dựng thiết kế và đẩy vào dây chuyền sản xuất hàng loạt với chi phí rất thấp.', 'estimatedDurationSec': 5.0},
                    {'index': 3, 'text': 'Khi mọi hãng cùng dựa vào một bộ dữ liệu giống nhau, kết quả là sản phẩm khác tên nhưng cùng một công thức thẩm mỹ.', 'estimatedDurationSec': 5.0},
                    {'index': 4, 'text': 'Điều đó khiến sáng tạo bị kéo về lựa chọn an toàn nhất thay vì bản sắc riêng của từng thương hiệu.', 'estimatedDurationSec': 5.0},
                ]
            },
        }

        claim_units = extract_claim_units(video_input)
        story_beats = build_story_beats(video_input, claim_units)
        scene_plan = build_scene_plan_v2(video_input, claim_units, story_beats)

        spoken_texts = [scene['spokenText'] for scene in scene_plan['scenes']]

        self.assertTrue(any('The Verge mới đây đưa ra một nhận định đáng chú ý' not in text for text in spoken_texts))
        for text in spoken_texts:
            self.assertGreaterEqual(len(text.split()), 8)
            self.assertRegex(text, r'[.?!]$')
            self.assertNotRegex(text, r':\s+[A-ZÀ-Ỹa-zà-ỹ]+.*\.$')
            self.assertNotIn('thứ mà giới công.', text)
            self.assertNotIn('tại sao ngày càng ít thương hiệu thời trang.', text)

    def test_editorial_scene_plan_uses_source_segments_instead_of_truncated_claim_fragments(self) -> None:
        video_input = {
            'article': {
                'title': 'Is AI ruining… fashion?',
                'url': 'https://example.com/fashion',
                'source': 'theverge',
                'summary': 'There are compelling reasons to believe that slop is no longer just limited to the internet.',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'Bạn có bao giờ nhận ra rằng những chiếc áo, những đôi giày hay túi xách từ các thương hiệu khác nhau ngày càng trông giống nhau?', 'estimatedDurationSec': 6.0},
                    {'index': 2, 'text': 'Có những lý do thuyết phục để tin rằng thứ mà giới công nghệ gọi là slop không còn bị giới hạn trên không gian mạng nữa. Nó đã len lỏi vào ngành thời trang.', 'estimatedDurationSec': 7.0},
                    {'index': 3, 'text': 'Khi tất cả đều dựa trên cùng một nguồn dữ liệu, cùng một thuật toán, thì kết quả tất yếu là sự đồng nhất đáng lo ngại.', 'estimatedDurationSec': 6.0},
                    {'index': 4, 'text': 'Nhưng khi máy móc quyết định điều gì là đúng để mặc, thì ranh giới giữa các thương hiệu và giữa các cá nhân đang dần bị xóa nhòa.', 'estimatedDurationSec': 6.0},
                ]
            },
        }

        claim_units = extract_claim_units(video_input)
        story_beats = build_story_beats(video_input, claim_units)
        scene_plan = build_scene_plan_v2(video_input, claim_units, story_beats)
        spoken_text = ' '.join(scene['spokenText'] for scene in scene_plan['scenes'])

        self.assertNotIn('thứ mà giới công.', spoken_text)
        self.assertNotIn('đồng thời và đây.', spoken_text)
        self.assertNotIn('thì kết quả.', spoken_text)
        self.assertNotIn('các thương hiệu, thậm.', spoken_text)

    def test_story_beats_and_scene_plan_expose_core_conflict_and_scene_progression(self) -> None:
        video_input = {
            'article': {
                'title': 'AI đang bào mòn bản sắc thời trang?',
                'url': 'https://example.com/fashion',
                'source': 'theverge',
                'summary': 'AI design tools and fast fashion may be flattening brand identity.',
            },
            'narration': {
                'segments': [
                    {'index': 1, 'text': 'Bạn có nhận ra ngày càng nhiều thương hiệu thời trang nhìn giống nhau không?', 'estimatedDurationSec': 4.0},
                    {'index': 2, 'text': 'Các công cụ AI quét xu hướng và đẩy thiết kế vào sản xuất hàng loạt với chi phí rất thấp.', 'estimatedDurationSec': 5.0},
                    {'index': 3, 'text': 'Khi mọi hãng cùng dựa vào một bộ dữ liệu giống nhau, sản phẩm khác tên nhưng cùng một công thức thẩm mỹ.', 'estimatedDurationSec': 5.0},
                    {'index': 4, 'text': 'Nhưng điều đó cũng khiến ranh giới giữa các thương hiệu bị xóa nhòa nhanh hơn.', 'estimatedDurationSec': 5.0},
                    {'index': 5, 'text': 'Hệ quả là người tiêu dùng khó nhận ra đâu là bản sắc thật và đâu chỉ là lựa chọn an toàn của thuật toán.', 'estimatedDurationSec': 5.0},
                ]
            },
        }

        claim_units = extract_claim_units(video_input)
        story_beats = build_story_beats(video_input, claim_units)
        scene_plan = build_scene_plan_v2(video_input, claim_units, story_beats)

        self.assertIn('coreConflict', story_beats)
        self.assertIn('setup', story_beats['coreConflict'])
        self.assertIn('contradiction', story_beats['coreConflict'])
        contradiction_beats = [beat for beat in story_beats['beats'] if beat['beatType'] == 'contradiction']
        self.assertTrue(contradiction_beats)
        self.assertIn('inputState', contradiction_beats[0])
        self.assertIn('outputState', contradiction_beats[0])
        self.assertNotEqual(scene_plan['scenes'][0]['contentSummary'], ' '.join(claim['claimText'] for claim in claim_units['claims'][:len(scene_plan['scenes'][0]['factSource']['claimIds'])]))


if __name__ == '__main__':
    unittest.main()
