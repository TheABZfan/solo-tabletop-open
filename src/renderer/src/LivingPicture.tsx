import { useEffect, useMemo, useRef } from 'react'
import { cardSvg, movingCard } from '../../shared/cardArt'
import type { CardArt } from '../../shared/places'
import { playMotion } from './cardMotion'
import { usePrefs } from './prefs'

/** The picture of a place. With "Pictures of places move" on, its rain, fires, smoke and lamps move over it. */
export function LivingPicture({ art, id }: { art: CardArt; id: string }): JSX.Element {
  const { moving } = usePrefs()
  const recipe = JSON.stringify(art)
  const { svg, motion } = useMemo(() => {
    const a = JSON.parse(recipe) as CardArt
    return moving ? movingCard(a, id) : { svg: cardSvg(a, id), motion: null }
  }, [recipe, id, moving])
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => (motion && canvas.current ? playMotion(canvas.current, motion) : undefined), [motion])
  return (
    <div className="scene-card-art living">
      <div dangerouslySetInnerHTML={{ __html: svg }} />
      {motion && <canvas ref={canvas} aria-hidden data-testid="living-picture" />}
    </div>
  )
}
