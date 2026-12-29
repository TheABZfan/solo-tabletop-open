import type { ReactNode } from 'react'

/** The app's own small drawings, in the colour of the text beside them (instead of the computer's colourful emoji). */
function Icon(props: { children: ReactNode; size?: number }): JSX.Element {
  return (
    <svg className="ico" width={props.size ?? 16} height={props.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {props.children}
    </svg>
  )
}

export const SoundIcon = ({ off }: { off?: boolean }): JSX.Element => (
  <Icon>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
    {off ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />}
  </Icon>
)
export const NextIcon = (): JSX.Element => (
  <Icon>
    <path d="M5 6l9 6-9 6z" fill="currentColor" />
    <path d="M18 6v12" />
  </Icon>
)
/** The same track again. */
export const LoopIcon = (): JSX.Element => (
  <Icon>
    <path d="M4 12V9.5A3.5 3.5 0 0 1 7.5 6H19M16 3l3 3-3 3M20 12v2.5a3.5 3.5 0 0 1-3.5 3.5H5M8 21l-3-3 3-3" />
  </Icon>
)
/** Tracks in no order. */
export const ShuffleIcon = (): JSX.Element => (
  <Icon>
    <path d="M3 7h3.5c4.5 0 6 10 11 10H21M18 14l3 3-3 3M3 17h3.5c1.7 0 2.9-1.4 4-3.2M13.5 10.2C14.6 8.4 15.8 7 17.5 7H21M18 4l3 3-3 3" />
  </Icon>
)
/** Someone speaking: the narrator. */
export const VoiceIcon = ({ off }: { off?: boolean }): JSX.Element => (
  <Icon>
    <path d="M5 20v-3.2C3.6 15.5 3 13.7 3 11.5 3 7.4 5.7 4.5 9.3 4.5c3.5 0 5.7 2.3 5.9 5.4l1.5 2.7-1.7.8v2.6c0 .8-.6 1.4-1.4 1.4H11.5V20" />
    {off ? <path d="M18 9l4 4M22 9l-4 4" /> : <path d="M19 9.5a4 4 0 0 1 0 4.5" />}
  </Icon>
)
/** Worn out by use: the tired phrases. */
export const WornIcon = (): JSX.Element => (
  <Icon>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.8 3.5v4.2h-4.2" />
  </Icon>
)
export const PinIcon = (): JSX.Element => (
  <Icon size={13}>
    <path d="M9 4h6l-1 6 3.5 3.5h-11L10 10z" fill="currentColor" />
    <path d="M12 13.5V21" />
  </Icon>
)
export const PouchIcon = (): JSX.Element => (
  <Icon>
    <path d="M9 7.5C5.5 10 4 13 4 15.8 4 19 6.5 20.5 12 20.5s8-1.5 8-4.7C20 13 18.5 10 15 7.5z" />
    <path d="M8.5 7.5h7M9.5 7.5L8 4l4 1.2L16 4l-1.5 3.5" />
  </Icon>
)
/** The window with its right-hand side (the GM console). */
export const ConsoleIcon = (): JSX.Element => (
  <Icon>
    <rect x="3" y="4.5" width="18" height="15" rx="2" />
    <path d="M14.5 4.5v15" />
  </Icon>
)
