import { z } from 'zod'

/** A say line's sound hints for look-alike words (lead: "led" or "leed"), heard by the narrator only. */
export const SAY_SOUNDS = z
  .array(
    z.object({
      word: z.string().trim().min(1).max(40),
      as: z.string().trim().min(1).max(60)
    })
  )
  .max(12)
  .optional()
  .describe(
    'Narrator voice only: how look-alike words in this line sound, e.g. [{"word":"lead","as":"led"}]. "as" is one of the spelled-out sounds ' +
      'in the look-alike list (gm_guide narrator). Same word twice with different sounds: give two entries in order. Leave out when none.'
  )
