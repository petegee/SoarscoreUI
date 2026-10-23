import type { Schema } from '../api/client'

type ClassDefinitionSummary = Schema<'ClassDefinitionSummary'>

export interface ClassChoice {
  value: string
  label: string
}

export interface ClassChoiceGroup {
  group: string
  items: ClassChoice[]
}

export function classLabel(summary: Pick<ClassDefinitionSummary, 'name' | 'faiDesignation'>): string {
  return summary.faiDesignation ? `${summary.faiDesignation} · ${summary.name}` : summary.name
}

/**
 * The class picker's options. A class is its name and designation: the latest
 * published version of each comes first, alphabetically. Any earlier version
 * still active is offered under "Earlier versions" rather than hidden, because
 * an organiser may need to match last season's rules.
 */
export function classChoices(summaries: readonly ClassDefinitionSummary[]): ClassChoiceGroup[] {
  const versionsByClass = new Map<string, ClassDefinitionSummary[]>()
  for (const summary of summaries) {
    const key = `${summary.faiDesignation ?? ''}|${summary.name}`
    versionsByClass.set(key, [...(versionsByClass.get(key) ?? []), summary])
  }

  const latest: ClassChoice[] = []
  const earlier: ClassChoice[] = []
  for (const versions of versionsByClass.values()) {
    const [newest, ...older] = [...versions].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    if (newest === undefined) continue
    latest.push({ value: newest.contentHash, label: classLabel(newest) })
    for (const version of older) {
      earlier.push({ value: version.contentHash, label: `${classLabel(version)} (version ${version.version})` })
    }
  }

  const byLabel = (a: ClassChoice, b: ClassChoice) => a.label.localeCompare(b.label)
  return [
    { group: 'Classes', items: latest.sort(byLabel) },
    ...(earlier.length > 0 ? [{ group: 'Earlier versions', items: earlier.sort(byLabel) }] : []),
  ]
}
