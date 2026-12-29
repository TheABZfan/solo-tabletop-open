import type { AURA_PRESETS } from './auras'

/**
 * Auras that 5e class features leave (dndFeatures.ts): a paladin's auras, a druid's sanctuary. Kept apart from the spell auras; auras.ts takes them into AURA_PRESETS.
 */
export const FEATURE_AURAS: typeof AURA_PRESETS = {
  // Cleric and Paladin
  'aura-of-courage': { name: 'Aura of Courage', shape: 'circle', size: 10, look: 'holy', color: '#ffb36b', color2: '#fff4e0', strength: 0.35, note: 'You and allies inside can\'t be Frightened.' },
  'aura-of-devotion': { name: 'Aura of Devotion', shape: 'circle', size: 10, look: 'holy', color: '#bfe0ff', color2: '#ffffff', strength: 0.35, note: 'You and allies inside can\'t be Charmed.' },
  'holy-nimbus': { name: 'Holy Nimbus', shape: 'circle', size: 30, look: 'holy', color: '#ffe27a', color2: '#ffffff', strength: 0.5, rounds: 10, light: { bright: 30, dim: 30 }, note: 'Bright light; enemies starting their turn in it take radiant damage; advantage on saves against fiends and undead.' },
  // Ranger and Druid
  'natures-sanctuary': { name: "Nature's Sanctuary", shape: 'square', size: 15, look: 'thorns', color: '#5fae3a', color2: '#d8f5b0', strength: 0.4, rounds: 10, note: 'Spectral trees and vines: half cover for allies inside, and they have your Nature\'s Ward resistance.' },
}
