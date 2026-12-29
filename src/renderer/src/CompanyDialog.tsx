import { useEffect, useMemo, useState } from 'react'
import { CompaniesFileSchema, checkCompanies, companyArt, slugId, type CompaniesFile, type Company, type CompanyLook, type Member, type Squad } from '../../shared/companies'
import { PATTERNS, TOKEN_SHAPES } from '../../shared/tokenArt'
import { Dialog } from './SheetParts'
import { ColourField, RIM_PRESETS, RankSelect, RimStyleSelect, SymbolChooser, svgUrl } from './LookParts'

/**
 * Company colours: one look for all of a company's tokens (shape, colours, rim) and a symbol for
 * each squad. Every token named on a squad's list wears it, on every map.
 */

const NEW_LOOK: CompanyLook = { shape: 'circle', color: '#141210', pattern: 'plain', borderColor: '#d9a93a', borderStyle: 'single', glyphColor: '#e8c25a' }

const memberText = (m: Member): string => [m.name, ...(m.aliases ?? [])].join(', ')

function MemberRow(props: { company: Company; squad: Squad; member: Member; onChange: (m: Member) => void; onRemove: () => void }): JSX.Element {
  const { member } = props
  const [names, setNames] = useState(memberText(member))
  useEffect(() => setNames(memberText(member)), [member])
  const commitNames = (): void => {
    const [name, ...aliases] = names
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
    if (!name) return setNames(memberText(member))
    props.onChange({ ...member, name, ...(aliases.length ? { aliases } : { aliases: undefined }) })
  }
  return (
    <div className="company-member" data-testid={`member-${member.name}`}>
      <img src={svgUrl(companyArt({ company: props.company, squad: props.squad, member }))} alt="" width={30} height={30} />
      <input value={names} onChange={(e) => setNames(e.target.value)} onBlur={commitNames} title="The name on the token; add other names after commas (Maret Holt, Maret)" />
      <RankSelect value={member.rank} onChange={(r) => props.onChange({ ...member, rank: r === 'none' ? undefined : r })} />
      <label className="small" title="Keep the symbol and initials of the look chosen on the character's sheet; only the colours change">
        <input type="checkbox" checked={!!member.keepSymbol} onChange={(e) => props.onChange({ ...member, keepSymbol: e.target.checked || undefined })} /> own symbol
      </label>
      <button type="button" className="icon" onClick={props.onRemove} title="Take off the list" aria-label={`Remove ${member.name}`}>
        ×
      </button>
    </div>
  )
}

function SquadCard(props: { company: Company; squad: Squad; taken: Record<string, string>; onChange: (s: Squad) => void; onRemove: () => void }): JSX.Element {
  const { squad } = props
  const [adding, setAdding] = useState('')
  const add = (): void => {
    const name = adding.trim()
    if (!name) return
    props.onChange({ ...squad, members: [...squad.members, { name }] })
    setAdding('')
  }
  const sample = companyArt({ company: props.company, squad, member: { name: squad.name } })
  return (
    <div className="company-squad" data-testid={`squad-${squad.id}`}>
      <div className="company-squad-head">
        <img src={svgUrl(sample)} alt="" width={54} height={54} />
        <input className="company-squad-name" value={squad.name} onChange={(e) => props.onChange({ ...squad, name: e.target.value })} />
        <button type="button" className="link-button small" onClick={props.onRemove}>
          Remove squad
        </button>
      </div>
      <SymbolChooser label="Squad symbol" value={squad.glyph} taken={props.taken} onPick={(g) => g && props.onChange({ ...squad, glyph: g })} />
      {squad.members.map((m, i) => (
        <MemberRow
          key={`${m.name}-${i}`}
          company={props.company}
          squad={squad}
          member={m}
          onChange={(nm) => props.onChange({ ...squad, members: squad.members.map((x, j) => (j === i ? nm : x)) })}
          onRemove={() => props.onChange({ ...squad, members: squad.members.filter((_, j) => j !== i) })}
        />
      ))}
      <div className="company-add">
        <input value={adding} placeholder="Add someone (name on the token)" onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button type="button" onClick={add} disabled={!adding.trim()}>
          Add
        </button>
      </div>
    </div>
  )
}

export function CompanyDialog(props: { onClose: () => void; onError: (m: string) => void }): JSX.Element {
  const [file, setFile] = useState<CompaniesFile | null>(null)
  const [pick, setPick] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  useEffect(() => {
    void window.tabletop.companies.get().then(setFile)
  }, [])
  const company = file?.companies[pick]
  const setCompany = (c: Company): void => setFile((f) => (f ? { ...f, companies: f.companies.map((x, i) => (i === pick ? c : x)) } : f))
  const setLook = (patch: Partial<CompanyLook>): void => company && setCompany({ ...company, look: { ...company.look, ...patch } })
  const taken = useMemo(() => Object.fromEntries((company?.squads ?? []).map((s) => [s.glyph, s.name])), [company])
  const addCompany = (): void => {
    const name = newName.trim()
    if (!name || !file) return
    setFile({ ...file, companies: [...file.companies, { id: slugId(name), name, look: NEW_LOOK, squads: [] }] })
    setPick(file.companies.length)
    setNewName('')
  }
  const addSquad = (): void => {
    if (!company) return
    let n = company.squads.length + 1
    while (company.squads.some((s) => s.id === `squad-${n}`)) n++
    const free = ['banner', 'swords', 'shield', 'axe', 'bow', 'star'].find((g) => !taken[g]) ?? 'star'
    setCompany({ ...company, squads: [...company.squads, { id: `squad-${n}`, name: `New squad ${n}`, glyph: free, members: [] }] })
  }
  const save = async (): Promise<void> => {
    if (!file) return
    const parsed = CompaniesFileSchema.safeParse(file)
    if (!parsed.success) return setProblem(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
    try {
      checkCompanies(parsed.data)
    } catch (err) {
      return setProblem((err as Error).message)
    }
    const r = await window.tabletop.companies.save(parsed.data)
    if (!r.ok) setProblem(r.error ?? 'That did not work.')
    else props.onClose()
  }
  return (
    <Dialog title="Company colours" onClose={props.onClose} testId="company-colours" wide>
      {!file ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="company-dialog">
          <p className="muted small">
            Everyone in a company wears the same token, with their squad’s symbol. A token whose name is on a list wears it on every map, whatever picture the GM gives it. A token named “Joos (as Otto)” is in disguise and doesn’t.
          </p>
          {file.companies.length > 1 && (
            <div className="company-tabs">
              {file.companies.map((c, i) => (
                <button key={c.id} type="button" className={i === pick ? 'on' : ''} onClick={() => setPick(i)}>
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {company && (
            <>
              <div className="company-look">
                <label>
                  Company
                  <input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} data-testid="company-name" />
                </label>
                <label>
                  Shape
                  <select value={company.look.shape} onChange={(e) => setLook({ shape: e.target.value as CompanyLook['shape'] })}>
                    {TOKEN_SHAPES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Colour
                  <ColourField value={company.look.color} onChange={(v) => setLook({ color: v })} presets={[['Black', '#141210'], ['Oxblood', '#4a1414'], ['Navy', '#1f2f5a'], ['Forest', '#24402a']]} />
                </label>
                <label>
                  Pattern
                  <select value={company.look.pattern} onChange={(e) => setLook({ pattern: e.target.value as CompanyLook['pattern'] })}>
                    {PATTERNS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {company.look.pattern !== 'plain' && (
                  <label>
                    Pattern colour
                    <ColourField value={company.look.accent ?? '#5a5a62'} onChange={(v) => setLook({ accent: v })} />
                  </label>
                )}
                <label>
                  Rim colour
                  <ColourField value={company.look.borderColor} onChange={(v) => setLook({ borderColor: v })} presets={RIM_PRESETS} />
                </label>
                <label>
                  Rim
                  <RimStyleSelect value={company.look.borderStyle} onChange={(v) => setLook({ borderStyle: v })} />
                </label>
                <label>
                  Symbol colour
                  <ColourField value={company.look.glyphColor} onChange={(v) => setLook({ glyphColor: v })} presets={RIM_PRESETS.slice(0, 2)} />
                </label>
              </div>
              <div className="company-squads">
                {company.squads.map((s, i) => (
                  <SquadCard
                    key={s.id}
                    company={company}
                    squad={s}
                    taken={Object.fromEntries(Object.entries(taken).filter(([g]) => g !== s.glyph))}
                    onChange={(ns) => setCompany({ ...company, squads: company.squads.map((x, j) => (j === i ? ns : x)) })}
                    onRemove={() => setCompany({ ...company, squads: company.squads.filter((_, j) => j !== i) })}
                  />
                ))}
              </div>
              <div className="dialog-actions left">
                <button type="button" onClick={addSquad} data-testid="add-squad">
                  Add a squad
                </button>
                <button
                  type="button"
                  className="link-button small"
                  onClick={() => {
                    setFile({ ...file, companies: file.companies.filter((_, i) => i !== pick) })
                    setPick(0)
                  }}
                >
                  Remove this company
                </button>
              </div>
            </>
          )}
          <div className="company-add">
            <input value={newName} placeholder={file.companies.length ? 'Another company’s name' : 'Company name (e.g. the Thornwick Blacks)'} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCompany()} data-testid="new-company" />
            <button type="button" onClick={addCompany} disabled={!newName.trim()}>
              Set up a company
            </button>
          </div>
          {problem && <p className="campaign-message error">{problem}</p>}
          <div className="dialog-actions">
            <button className="primary" onClick={() => void save()} data-testid="company-save">
              Save
            </button>
            <button onClick={props.onClose}>Cancel</button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
