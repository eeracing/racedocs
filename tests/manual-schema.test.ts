import assert from 'node:assert/strict';
import test from 'node:test';

import { manualSchema } from '../src/lib/manual-schema.ts';

const section = { id: 'intro', level: 2, bodyZh: '简介' };
const draft = {
  published: false,
  titleZh: '示例',
  contentType: 'reference',
  source: { type: 'official', title: '示例来源', notice: '声明' },
  sections: [section],
};

test('non-vehicle content needs no vehicle metadata and publication requires a cover', () => {
  assert.ok(manualSchema.safeParse(draft).success);
  assert.ok(!manualSchema.safeParse({ ...draft, published: true }).success);
});

test('vehicle manuals require brand and platform but allow new categories', () => {
  const car = { ...draft, contentType: 'vehicle-manual', vehicleClass: 'New class', discipline: 'New series' };
  assert.ok(!manualSchema.safeParse({ ...car, brand: 'Example' }).success);
  assert.ok(!manualSchema.safeParse({ ...car, platform: 'Sim' }).success);
  assert.ok(manualSchema.safeParse({ ...car, brand: 'Example', platform: 'Sim' }).success);
});

test('sections need content, unique anchors and valid hierarchy', () => {
  for (const sections of [
    [],
    [section, section],
    [{ ...section, id: 'invalid id' }],
    [{ ...section, bodyZh: '' }],
    [{ ...section, level: 3 }],
    [{ ...section, level: 4 }],
  ]) {
    assert.ok(!manualSchema.safeParse({ ...draft, sections }).success);
  }
  const heading = { id: 'heading', level: 2, titleEn: 'Introduction' };
  assert.ok(manualSchema.safeParse({ ...draft, sections: [heading, { ...section, level: 3 }] }).success);
});
