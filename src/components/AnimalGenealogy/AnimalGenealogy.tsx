import { RanchTable } from '../RanchTable/RanchTable'

export type AuthorizedAncestor = {
  id: string
  generation: 1 | 2 | 3
  relationship: string
  label: string
  origin: 'Compartido' | 'Externo' | 'Desconocido'
  certainty?: string
}

const generations = [
  { depth: 1, label: 'Padres' },
  { depth: 2, label: 'Abuelos' },
  { depth: 3, label: 'Bisabuelos' },
] as const

export function AnimalGenealogy({ animalLabel, ancestors = [] }: { animalLabel: string; ancestors?: readonly AuthorizedAncestor[] }) {
  return (
    <section aria-label={`Genealogía de ${animalLabel}`}>
      <RanchTable label="Ascendencia autorizada" columns={['Generación', 'Parentesco', 'Identificación', 'Origen', 'Certeza']}
        rows={generations.flatMap(({ depth, label }) => ancestors.filter(({ generation }) => generation === depth).map((ancestor) => ({
          id: ancestor.id,
          cells: [label, ancestor.relationship, ancestor.label, ancestor.origin, ancestor.certainty ?? '—'],
        })))} />
    </section>
  )
}
