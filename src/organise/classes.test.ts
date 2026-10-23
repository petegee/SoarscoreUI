import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { classChoices } from './classes'
import { must } from '../test/must'

function version(
  name: string,
  faiDesignation: string | null,
  version: string,
  publishedAt: string,
): Schema<'ClassDefinitionSummary'> {
  return {
    id: `${name}-${version}`,
    contentHash: `hash-${name}-${version}`,
    name,
    faiDesignation,
    version,
    publishedAt,
    retiredAt: null,
  }
}

describe('classChoices', () => {
  it('offers the latest version of each class, alphabetically, with earlier versions kept apart', () => {
    const groups = classChoices([
      version('RC Thermal Duration Gliders', 'F3J', '2024', '2024-01-01T00:00:00Z'),
      version('NZ Thermal 2 Metre (Class H)', null, '1', '2025-05-01T00:00:00Z'),
      version('RC Thermal Duration Gliders', 'F3J', '2026', '2026-01-01T00:00:00Z'),
      version('Aggregate', null, '1', '2025-01-01T00:00:00Z'),
    ])

    expect(groups).toEqual([
      {
        group: 'Classes',
        items: [
          { value: 'hash-Aggregate-1', label: 'Aggregate' },
          { value: 'hash-RC Thermal Duration Gliders-2026', label: 'F3J · RC Thermal Duration Gliders' },
          { value: 'hash-NZ Thermal 2 Metre (Class H)-1', label: 'NZ Thermal 2 Metre (Class H)' },
        ],
      },
      {
        group: 'Earlier versions',
        items: [
          {
            value: 'hash-RC Thermal Duration Gliders-2024',
            label: 'F3J · RC Thermal Duration Gliders (version 2024)',
          },
        ],
      },
    ])
  })

  it('treats the same name under different designations as different classes', () => {
    const [classes, ...rest] = classChoices([
      version('Hand Launch', 'F3K', '1', '2026-01-01T00:00:00Z'),
      version('Hand Launch', null, '1', '2025-01-01T00:00:00Z'),
    ])

    expect(must(classes).items.map((c) => c.label)).toEqual(['F3K · Hand Launch', 'Hand Launch'])
    expect(rest).toEqual([])
  })
})
