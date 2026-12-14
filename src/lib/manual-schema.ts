import { z } from 'astro/zod';

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const typeLabels = {
  'vehicle-manual': { zh: '车辆手册', en: 'Vehicle manual', short: 'Manual' },
  'setup-guide': { zh: '设置指南', en: 'Setup guide', short: 'Setup' },
  reference: { zh: '参数参考', en: 'Reference', short: 'Ref' },
  'driving-standards': { zh: '驾驶标准', en: 'Driving standards' },
};

const optionalText = z.preprocess(
  (value) => (value === '' || value === null ? undefined : value),
  z.string().trim().min(1).optional(),
);

const sectionSchema = z
  .object({
    id: z.string().regex(slugPattern, '章节 ID 只能使用小写英文、数字和连字符'),
    level: z.union([z.literal(2), z.literal(3)]),
    titleZh: optionalText,
    titleEn: optionalText,
    bodyZh: optionalText,
    bodyEn: optionalText,
  })
  .superRefine((section, context) => {
    if (!section.titleZh && !section.bodyZh && !section.titleEn && !section.bodyEn) {
      context.addIssue({
        code: 'custom',
        message: `章节“${section.id}”必须至少提供一种语言的标题或正文`,
      });
    }
  });

export const manualSchema = z
  .object({
    published: z.boolean(),
    titleZh: z.string().trim().min(1, '中文名称不能为空'),
    titleEn: optionalText,
    contentType: z.enum(Object.keys(typeLabels) as (keyof typeof typeLabels)[]),
    brand: optionalText,
    vehicleClass: optionalText,
    platform: optionalText,
    discipline: optionalText,
    cover: optionalText,
    source: z.object({
      type: z.enum(['synthetic', 'official']),
      title: z.string().trim().min(1, '来源名称不能为空'),
      revision: optionalText,
      publishedAt: z.coerce.date().optional(),
      notice: z.string().trim().min(1, '来源声明不能为空'),
    }),
    sections: z.array(sectionSchema).min(1, '手册必须至少包含一个章节'),
  })
  .superRefine((manual, context) => {
    if (manual.contentType === 'vehicle-manual') {
      for (const field of ['brand', 'platform'] as const) {
        if (!manual[field]) {
          context.addIssue({
            code: 'custom',
            path: [field],
            message: field === 'brand' ? '品牌不能为空' : '模拟平台不能为空',
          });
        }
      }
    }

    if (manual.published && !manual.cover) {
      context.addIssue({
        code: 'custom',
        path: ['cover'],
        message: '已发布手册必须设置封面',
      });
    }

    const sectionIds = new Set<string>();

    manual.sections.forEach((section, index) => {
      if (sectionIds.has(section.id)) {
        context.addIssue({
          code: 'custom',
          path: ['sections', index, 'id'],
          message: `章节 ID“${section.id}”重复`,
        });
      }
      sectionIds.add(section.id);

      if (index === 0 && section.level === 3) {
        context.addIssue({
          code: 'custom',
          path: ['sections', index, 'level'],
          message: `章节“${section.id}”是 H3，但它之前没有 H2`,
        });
      }
    });
  });

export type Manual = z.infer<typeof manualSchema>;
