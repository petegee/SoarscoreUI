import { describe, expect, it } from 'vitest'
import { metricLabel, type MetricDefinition } from './metricDisplay'

const metric = (name: string, unit: string | null) => ({ name, kind: 'Number', unit }) as MetricDefinition

// screen-polish.md WI-4: read off the name and unit alone (law 4).
describe('metricLabel', () => {
  it.each([
    ['holdingSeconds', 's', 'Holding seconds'],
    ['pauseSec', 's', 'Pause sec'],
    ['carryMetres', 'm', 'Carry metres'],
    ['carryMeter', 'm', 'Carry meter'],
    ['legs', 'legs', 'Legs'],
  ])('leaves the unit off %s, which already says %s', (name, unit, label) => {
    expect(metricLabel(metric(name, unit))).toBe(label)
  })

  it.each([
    ['holdingTime', 's', 'Holding time (s)'],
    ['carryDistance', 'm', 'Carry distance (m)'],
    // A word that only contains the unit's spelling is not the unit.
    ['secondaryMark', 's', 'Secondary mark (s)'],
    ['meteredRun', 'm', 'Metered run (m)'],
    // Nor is it the unit anywhere but at the end.
    ['secondLegTime', 's', 'Second leg time (s)'],
  ])('gives %s its unit', (name, unit, label) => {
    expect(metricLabel(metric(name, unit))).toBe(label)
  })

  it('adds nothing where there is no unit', () => {
    expect(metricLabel(metric('touched', null))).toBe('Touched')
  })
})
