import { useEffect, useRef, useState } from 'react'

/** The three questions before a campaign is deleted. "No" is always red and ready for Enter; "Yes" moves each time. */
const STEPS: { title: string; text: (name: string, played: string) => string; yes: (name: string) => string; no: string }[] = [
  {
    title: 'Delete this campaign?',
    text: (name) => `Do you want to delete "${name}"? This removes the whole campaign: the journal, sheets, maps, NPC cards and everything the GM has written.`,
    yes: () => 'Yes, delete it',
    no: 'No, keep it'
  },
  {
    title: 'Are you sure?',
    text: (name, played) => `"${name}" was last played ${played}. Once it is gone, the GM can't remember any of it, and you can't open it from the app again.`,
    yes: () => "Yes, I'm sure",
    no: 'No, go back'
  },
  {
    title: 'Last chance',
    text: (name) => `This is the final question. Are you absolutely sure you want "${name}" deleted?`,
    yes: (name) => `Delete "${name}"`,
    no: 'No! Keep my campaign'
  }
]

export function DeleteCampaignConfirm(props: { name: string; played: string; onCancel: () => void; onConfirm: () => void }): JSX.Element {
  const [step, setStep] = useState(0)
  const noRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    noRef.current?.focus()
  }, [step])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.onCancel()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [props])
  const s = STEPS[step]
  const yes = (
    <button
      key="yes"
      className="delete-yes"
      onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : props.onConfirm())}
      data-testid="delete-campaign-yes"
    >
      {s.yes(props.name)}
    </button>
  )
  const no = (
    <button key="no" ref={noRef} className="delete-no" onClick={props.onCancel} data-testid="delete-campaign-no">
      {s.no}
    </button>
  )
  return (
    <div className="dialog-back delete-campaign-back" onMouseDown={(e) => e.target === e.currentTarget && props.onCancel()}>
      <div className="dialog delete-campaign" role="alertdialog" aria-label={s.title} data-testid="delete-campaign-confirm" data-step={step + 1}>
        <div className="dialog-head">
          <span>
            {s.title} <span className="muted small">({step + 1} of {STEPS.length})</span>
          </span>
        </div>
        <div className="dialog-body">
          <p>{s.text(props.name, props.played)}</p>
          {/* The buttons sit differently on each step, so a quick double or triple click can't get through. */}
          <div className={`delete-buttons step-${step + 1}`}>
            {step === 1 ? [yes, no] : [no, yes]}
          </div>
        </div>
      </div>
    </div>
  )
}
