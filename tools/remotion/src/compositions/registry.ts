import type {FC} from 'react';
import {DailyAiNews} from './DailyAiNews';
import {DailyAiNewsV2} from './DailyAiNewsV2';
import {DailyAiNewsDynamicV1} from './DailyAiNewsDynamicV1';
import {DailyAiNewsDynamicV2} from './DailyAiNewsDynamicV2';
import {DailyAiNewsDynamicV3} from './DailyAiNewsDynamicV3';
import {DailyAiNewsDynamicV4} from './DailyAiNewsDynamicV4';
// [BEGIN_GENERATED_IMPORTS]
import {DailyAiNewsDynamicV16} from './generated/DailyAiNewsDynamicV16';
// [END_GENERATED_IMPORTS]
import type {TimelineProps} from '../types';

export type DailyAiNewsTemplateDefinition = {
  id: string;
  label: string;
  styleFamily: string;
  component: FC<TimelineProps>;
};

export const DAILY_AI_NEWS_TEMPLATES: DailyAiNewsTemplateDefinition[] = [
  {
    id: 'DailyAiNews',
    label: 'Daily AI News Classic',
    styleFamily: 'legacy',
    component: DailyAiNews,
  },
  {
    id: 'DailyAiNewsV2',
    label: 'Daily AI News V2',
    styleFamily: 'cinematic',
    component: DailyAiNewsV2,
  },
  {
    id: 'DailyAiNewsDynamicV1',
    label: 'Daily AI News Dynamic V1',
    styleFamily: 'content_driven',
    component: DailyAiNewsDynamicV1,
  },
  {
    id: 'DailyAiNewsDynamicV2',
    label: 'Daily AI News Dynamic V2',
    styleFamily: 'content_driven',
    component: DailyAiNewsDynamicV2,
  },
  {
    id: 'DailyAiNewsDynamicV3',
    label: 'Daily AI News Dynamic V3',
    styleFamily: 'content_driven_viral',
    component: DailyAiNewsDynamicV3,
  },
  {
    id: 'DailyAiNewsDynamicV4',
    label: 'Daily AI News Dynamic V4',
    styleFamily: 'content_driven_compiler',
    component: DailyAiNewsDynamicV4,
  },
  // [BEGIN_GENERATED_TEMPLATES]
  {
    id: 'DailyAiNewsDynamicV16',
    label: 'Daily AI News Dynamic V16',
    styleFamily: 'content_driven_compiler',
    component: DailyAiNewsDynamicV16,
  },
  // [END_GENERATED_TEMPLATES]
];

export const DEFAULT_DAILY_AI_NEWS_TEMPLATE_ID = 'DailyAiNewsDynamicV4';

export const getDailyAiNewsTemplate = (templateId?: string): DailyAiNewsTemplateDefinition => {
  return (
    DAILY_AI_NEWS_TEMPLATES.find((template) => template.id === templateId) ??
    DAILY_AI_NEWS_TEMPLATES.find((template) => template.id === DEFAULT_DAILY_AI_NEWS_TEMPLATE_ID) ??
    DAILY_AI_NEWS_TEMPLATES[0]
  );
};
