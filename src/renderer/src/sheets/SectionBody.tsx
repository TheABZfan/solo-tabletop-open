import type { Section } from '../../../shared/sheet'
import { Abilities } from './Abilities'
import { Actions } from './Actions'
import { AspectsSection, EquipmentSection } from './Eidolon'
import { Features } from './Features'
import { Fields } from './FieldsSection'
import { Inventory } from './Inventory'
import { NotesSection } from './NotesSection'
import { PipsSection } from './PipsSection'
import { Resources } from './Resources'
import { Skills } from './Skills'
import { Spells } from './Spells'
import type { Ctx } from './context'

export function SectionBody({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  switch (s.kind) {
    case 'abilities':
      return <Abilities c={c} s={s} />
    case 'skills':
      return <Skills c={c} s={s} />
    case 'fields':
      return <Fields c={c} s={s} />
    case 'pips':
      return <PipsSection c={c} s={s} />
    case 'resources':
      return <Resources c={c} s={s} />
    case 'actions':
      return <Actions c={c} />
    case 'spells':
      return <Spells c={c} />
    case 'inventory':
      return <Inventory c={c} />
    case 'features':
      return <Features c={c} s={s} />
    case 'aspects':
      return <AspectsSection c={c} />
    case 'equipment':
      return <EquipmentSection c={c} />
    case 'notes':
      return <NotesSection c={c} />
  }
}
