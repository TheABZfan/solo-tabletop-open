/**
 * Four-legged animals seen from above, facing north: wolf, dog, bear, boar, cat, horse, rat,
 * crocodile, and the ones about a farm or a wood (cow, sheep, goat, pig, donkey, deer, fox, rabbit...). Each kind has its own build (a spine of stations for the head and body), so a bear is a
 * humped, shaggy mass with a broad short-muzzled head and a horse a long body, a long neck and a narrow
 * face. One continuous outline joins head and body; the coat is lit from the upper left and has fur
 * that lies back along the body. Original drawing code.
 */

import { OUT, both, cubic, dark, f, light, line, mirror, path, taper, taperPts, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { isLying } from './pose'
import { at, cloud, furPoints, furStrokes, rng, tube, type Station } from './furKit'

export const QUAD_KINDS = ['wolf', 'dog', 'bear', 'boar', 'cat', 'horse', 'rat', 'crocodile', 'badger', 'weasel',
  'sheepdog', 'terrier', 'house-cat', 'cow', 'sheep', 'goat', 'pig', 'donkey', 'deer', 'camel', 'fox', 'rabbit', 'squirrel', 'raccoon', 'skunk', 'beaver',
  'giraffe', 'kangaroo', 'panda', 'lemur', 'sloth', 'anteater', 'armadillo', 'mole'] as const
export type QuadKind = (typeof QUAD_KINDS)[number]

type Pair = [number, number] // y, half-width (on the midline x = 100)

interface Build {
  head: Pair[] // nose tip first, back of the neck last
  body: Pair[] // chest first, rump last (a crocodile's tail too)
  jag: number // fur tufts on the outline
  fur: number // fur stroke length (0: smooth hide)
  eye: [number, number, number] // y, x, size
  ear: { kind: 'point' | 'round' | 'flop' | 'cat' | 'side' | 'long' | 'none'; y: number; x: number; size: number }
  muzzle: number // where the paler muzzle ends (y), 0 for none
  nose: number // nose width
  fore: [number, number] // leg root (y, x)
  hind: [number, number]
  legW: number
  out: number // how far the feet stand out past the body's edge
  reach: number // how far ahead (fore) or behind (hind) of the root the feet stand
  paw: 'paw' | 'big' | 'hoof' | 'croc' | 'pink'
  pawR: number
  tail: { kind: 'bushy' | 'thin' | 'whip' | 'hair' | 'stub' | 'tuft' | 'puff' | 'curl' | 'paddle' | 'none'; len: number; w: number }
  whiskers?: boolean
  /** The head sits over the shoulders with its own outline (a bear's broad skull). */
  headOver?: boolean
  /** What is at the front of the face: a dog's nose leather (usual), a horse's nostrils, a cow's broad wet nose, a pig's snout. */
  face?: 'nostrils' | 'cow' | 'pig'
  /** The lower legs are in the marking colour (a fox's black stockings). */
  stockings?: boolean
  scale: number // drawn this much larger about the middle
}

const B: Record<QuadKind, Build> = {
  wolf: {
    head: [[22, 3.5], [27, 6], [35, 8], [43, 11], [49, 15.5], [55, 17], [61, 14], [67, 11.5], [73, 12]],
    body: [[66, 12], [72, 19], [80, 25], [90, 25.5], [100, 22], [110, 18.5], [120, 19.5], [129, 22], [137, 20], [144, 13], [148, 6]],
    jag: 1.1, fur: 6, eye: [45.5, 8, 2.3], ear: { kind: 'point', y: 56, x: 9.5, size: 9 }, muzzle: 45, nose: 4.4,
    fore: [84, 13], hind: [130, 13], legW: 9.5, out: 3, reach: 19, paw: 'paw', pawR: 5.2, tail: { kind: 'bushy', len: 40, w: 10 }, scale: 1.14
  },
  dog: {
    head: [[26, 5], [30, 7.5], [37, 9.5], [44, 13], [51, 16.5], [58, 17], [64, 14], [70, 12], [75, 12.5]],
    body: [[68, 12.5], [74, 19.5], [82, 25], [92, 25], [102, 22], [112, 19], [122, 20], [131, 22], [139, 19], [145, 12], [149, 5]],
    jag: 0.5, fur: 5, eye: [47, 8.5, 2.4], ear: { kind: 'flop', y: 53, x: 12, size: 10 }, muzzle: 45, nose: 4.8,
    fore: [85, 13], hind: [131, 13], legW: 9.5, out: 3, reach: 19, paw: 'paw', pawR: 5.2, tail: { kind: 'thin', len: 28, w: 5 }, scale: 1.12
  },
  bear: {
    head: [[28, 7], [31, 9.5], [36, 11], [41, 13], [45, 17], [50, 22], [56, 24.5], [62, 24], [68, 21.5], [73, 16], [76, 6]],
    body: [[64, 20], [70, 28], [80, 34], [92, 35], [104, 32], [116, 30], [128, 31.5], [139, 30], [148, 23], [155, 12], [158, 5]],
    jag: 1.5, fur: 7, eye: [45, 10, 2.3], ear: { kind: 'round', y: 55, x: 20.5, size: 7.5 }, muzzle: 38, nose: 6.2,
    fore: [82, 23], hind: [138, 23], legW: 16, out: 3, reach: 20, paw: 'big', pawR: 9, tail: { kind: 'stub', len: 8, w: 7 }, headOver: true, scale: 1.06
  },
  boar: {
    head: [[21, 6.5], [25, 7], [33, 8], [41, 10.5], [49, 14], [56, 17], [62, 17.5], [67, 13], [70, 5]],
    body: [[57, 19], [67, 26.5], [81, 30], [99, 29], [117, 27], [131, 26], [141, 20], [147, 8]],
    jag: 1.6, fur: 5, eye: [43, 9.5, 2], ear: { kind: 'point', y: 51, x: 13, size: 9 }, muzzle: 0, nose: 6.4,
    fore: [78, 19], hind: [134, 19], legW: 9, out: 2, reach: 17, paw: 'hoof', pawR: 4.6, tail: { kind: 'tuft', len: 16, w: 3 }, headOver: true, scale: 1.08
  },
  cat: {
    head: [[31, 5.5], [34, 9], [39, 12.5], [46, 15.5], [53, 16], [59, 13], [64, 9.5], [70, 9], [75, 4]],
    body: [[64, 11], [70, 18], [78, 23.5], [88, 23], [98, 19.5], [110, 18], [120, 20], [130, 22], [139, 20], [146, 12], [150, 5]],
    jag: 0, fur: 4, eye: [42, 7, 2.6], ear: { kind: 'cat', y: 50, x: 10.5, size: 7.5 }, muzzle: 40, nose: 3.4,
    fore: [82, 11], hind: [132, 11], legW: 9.5, out: 3, reach: 19, paw: 'paw', pawR: 5.6, tail: { kind: 'whip', len: 52, w: 5.5 }, whiskers: true, scale: 1.15
  },
  horse: {
    head: [[12, 6], [16, 8.5], [23, 9], [30, 10], [36, 12.5], [42, 13], [48, 11], [56, 11.5], [64, 14.5], [72, 18]],
    body: [[62, 15], [68, 21], [76, 25.5], [86, 27], [98, 27.5], [110, 26.5], [122, 27], [134, 28.5], [145, 26], [153, 17], [158, 6]],
    jag: 0, fur: 0, eye: [38, 12.5, 2.4], ear: { kind: 'point', y: 46, x: 6.5, size: 8 }, muzzle: 22, nose: 6.5,
    fore: [78, 17], hind: [140, 18], legW: 9.5, out: 2, reach: 20, paw: 'hoof', pawR: 5.4, tail: { kind: 'hair', len: 42, w: 10 }, scale: 1
  },
  rat: {
    head: [[33, 2.5], [37, 5], [44, 8], [51, 12], [57, 13.5], [63, 12], [68, 12]],
    body: [[61, 12.5], [71, 18], [87, 22], [103, 25], [117, 25], [129, 21], [137, 12], [141, 5]],
    jag: 0.9, fur: 4, eye: [51, 8.5, 2.2], ear: { kind: 'round', y: 60, x: 12.5, size: 5.4 }, muzzle: 0, nose: 2.6,
    fore: [73, 13], hind: [124, 17], legW: 7, out: 3, reach: 13, paw: 'pink', pawR: 4.2, tail: { kind: 'thin', len: 54, w: 5 }, whiskers: true, scale: 1.15
  },
  badger: {
    head: [[30, 4.5], [34, 6.5], [42, 8], [50, 11.5], [57, 14], [63, 14], [69, 15]],
    body: [[62, 16], [70, 26], [82, 32], [96, 34], [112, 34], [126, 31], [137, 23], [144, 9]],
    jag: 1.7, fur: 8, eye: [48, 7.5, 1.9], ear: { kind: 'round', y: 58, x: 13, size: 4.4 }, muzzle: 0, nose: 4.6,
    fore: [76, 22], hind: [128, 23], legW: 12, out: 3, reach: 17, paw: 'big', pawR: 6.6, tail: { kind: 'bushy', len: 20, w: 7 }, scale: 1.12
  },
  weasel: {
    head: [[24, 2.6], [28, 5], [34, 7], [41, 10], [48, 11.5], [55, 10.5], [62, 10]],
    body: [[56, 10], [64, 13.5], [76, 15], [92, 14], [108, 14], [124, 16], [138, 15], [146, 7]],
    jag: 0.7, fur: 5, eye: [39, 6.6, 2], ear: { kind: 'round', y: 48, x: 10.5, size: 4.6 }, muzzle: 38, nose: 2.8,
    fore: [72, 8], hind: [132, 9], legW: 7, out: 3, reach: 15, paw: 'paw', pawR: 4.4, tail: { kind: 'bushy', len: 42, w: 6 }, whiskers: true, scale: 1.15
  },
  crocodile: {
    head: [[10, 5], [16, 7], [28, 8.5], [38, 10], [46, 12.5], [54, 14], [61, 13]],
    body: [[55, 13.5], [65, 19], [81, 22], [99, 22], [113, 19], [123, 14], [139, 10], [155, 7], [171, 4], [186, 1.5]],
    jag: 0, fur: 0, eye: [49, 10.5, 2.4], ear: { kind: 'none', y: 0, x: 0, size: 0 }, muzzle: 0, nose: 3,
    fore: [69, 14], hind: [113, 15], legW: 8, out: 12, reach: 4, paw: 'croc', pawR: 4.5, tail: { kind: 'none', len: 0, w: 0 }, scale: 1
  },
  // ---- about the farm and the house
  sheepdog: {
    head: [[25, 4], [29, 6.5], [36, 8.5], [43, 12], [50, 15.5], [57, 16], [63, 14], [69, 13], [74, 14]],
    body: [[66, 14], [72, 21], [80, 26], [91, 26], [102, 23.5], [112, 21.5], [122, 22.5], [131, 24], [139, 21], [146, 13], [150, 5]],
    jag: 1.8, fur: 8, eye: [46, 8, 2.2], ear: { kind: 'flop', y: 53, x: 11.5, size: 7 }, muzzle: 45, nose: 4.2,
    fore: [85, 14], hind: [131, 14], legW: 10, out: 3, reach: 18, paw: 'paw', pawR: 5.2, tail: { kind: 'bushy', len: 35, w: 9 }, scale: 1.12
  },
  terrier: {
    head: [[29, 4.5], [33, 7.5], [40, 9.5], [47, 13.5], [54, 16.5], [60, 16], [66, 13], [71, 12.5]],
    body: [[66, 12.5], [73, 19], [82, 22.5], [93, 22], [104, 20.5], [115, 20.5], [125, 21], [134, 17], [140, 7]],
    jag: 1.2, fur: 5, eye: [49, 8.5, 2.4], ear: { kind: 'point', y: 55, x: 10.5, size: 9 }, muzzle: 46, nose: 4.6,
    fore: [84, 12], hind: [126, 13], legW: 8.5, out: 3, reach: 15, paw: 'paw', pawR: 4.8, tail: { kind: 'thin', len: 18, w: 4.5 }, scale: 1.18
  },
  'house-cat': {
    head: [[36, 4], [39, 8], [44, 12.5], [51, 15.5], [58, 15.5], [64, 12], [69, 9.5]],
    body: [[64, 9.5], [71, 14], [81, 16.5], [93, 16], [106, 16.5], [119, 19], [131, 19.5], [140, 15], [146, 6]],
    jag: 0.5, fur: 4, eye: [48, 7.4, 3], ear: { kind: 'cat', y: 54, x: 10, size: 9.5 }, muzzle: 45, nose: 2.6,
    fore: [80, 9], hind: [128, 11], legW: 7, out: 2.5, reach: 16, paw: 'paw', pawR: 4.4, tail: { kind: 'whip', len: 40, w: 4.4 }, whiskers: true, scale: 1.2
  },
  cow: {
    head: [[17, 7.5], [21, 9.6], [27, 9.4], [35, 10], [42, 12.5], [49, 14], [55, 13], [61, 13.5], [67, 17]],
    body: [[60, 16], [67, 24], [77, 29], [90, 30.5], [104, 32], [118, 33], [130, 32.5], [141, 30.5], [150, 23], [157, 8]],
    jag: 0, fur: 0, eye: [41.5, 12, 2.4], ear: { kind: 'side', y: 50, x: 12.5, size: 13 }, muzzle: 27, nose: 6.6, face: 'cow',
    fore: [79, 19], hind: [139, 21], legW: 10, out: 2, reach: 18, paw: 'hoof', pawR: 5.6, tail: { kind: 'tuft', len: 26, w: 3 }, scale: 1.02
  },
  sheep: {
    head: [[23, 4.5], [27, 7], [34, 8], [41, 10], [48, 11.5], [55, 11], [61, 9]],
    body: [[48, 9], [55, 19], [66, 28], [80, 33], [96, 35], [112, 35], [126, 32.5], [138, 26], [147, 13]],
    jag: 0, fur: 0, eye: [41, 9.6, 2.1], ear: { kind: 'side', y: 47, x: 10, size: 12 }, muzzle: 0, nose: 3.6,
    fore: [72, 18], hind: [128, 19], legW: 7.5, out: 1, reach: 17, paw: 'hoof', pawR: 4.4, tail: { kind: 'puff', len: 10, w: 7 }, headOver: true, scale: 1.1
  },
  goat: {
    head: [[23, 4.4], [27, 6.6], [35, 7.4], [43, 10], [50, 10.8], [57, 9.6], [64, 11]],
    body: [[61, 12], [69, 18.5], [81, 21.5], [95, 22.5], [109, 24], [122, 23.5], [133, 19.5], [141, 9]],
    jag: 1.2, fur: 7, eye: [42, 9.4, 2.2], ear: { kind: 'side', y: 49, x: 9, size: 11 }, muzzle: 34, nose: 3.8,
    fore: [78, 13], hind: [126, 15], legW: 8, out: 2.5, reach: 18, paw: 'hoof', pawR: 4.6, tail: { kind: 'stub', len: 9, w: 5 }, scale: 1.13
  },
  pig: {
    head: [[24, 6.5], [28, 7.6], [35, 9], [43, 13], [51, 17], [59, 19], [66, 19.5]],
    body: [[57, 20], [67, 27], [81, 31], [98, 32.5], [114, 33], [128, 31.5], [139, 25.5], [147, 10]],
    jag: 0, fur: 0, eye: [44, 10.5, 1.9], ear: { kind: 'point', y: 54, x: 13, size: 12 }, muzzle: 0, nose: 6.6, face: 'pig',
    fore: [76, 19], hind: [131, 20], legW: 9.5, out: 2, reach: 15, paw: 'hoof', pawR: 4.6, tail: { kind: 'curl', len: 16, w: 3 }, scale: 1.08
  },
  donkey: {
    head: [[14, 6], [18, 8.5], [25, 9], [32, 10], [38, 12.3], [44, 12.8], [50, 11], [57, 10.5], [65, 13], [72, 16]],
    body: [[63, 13.5], [69, 19], [77, 23], [88, 24.5], [100, 25.5], [112, 25], [124, 25], [135, 25.5], [144, 22.5], [151, 14], [155, 5]],
    jag: 0, fur: 3, eye: [40, 12.2, 2.4], ear: { kind: 'long', y: 48, x: 7.5, size: 27 }, muzzle: 27, nose: 6.4, face: 'nostrils',
    fore: [79, 15], hind: [138, 16], legW: 8.6, out: 2, reach: 19, paw: 'hoof', pawR: 4.9, tail: { kind: 'tuft', len: 26, w: 3.4 }, scale: 1.02
  },
  camel: {
    head: [[9, 5], [13, 6.8], [19, 7], [26, 9], [32, 9.8], [38, 8.2], [47, 8], [57, 9.6], [66, 13]],
    body: [[60, 13], [68, 20], [80, 25], [94, 28], [108, 29.5], [122, 28.5], [136, 25], [147, 17], [153, 7]],
    jag: 0.8, fur: 6, eye: [27, 8.8, 2.2], ear: { kind: 'round', y: 35, x: 8.6, size: 3.2 }, muzzle: 18, nose: 5, face: 'nostrils',
    fore: [78, 16], hind: [136, 16], legW: 9, out: 2, reach: 21, paw: 'hoof', pawR: 6, tail: { kind: 'tuft', len: 26, w: 3.2 }, scale: 1
  },
  // ---- in the woods and fields
  deer: {
    head: [[19, 3.8], [23, 6], [30, 7], [37, 9.2], [43, 10.4], [49, 9.4], [56, 8.4], [64, 10], [70, 13]],
    body: [[62, 11.5], [69, 17.5], [79, 20.5], [92, 20], [106, 19.5], [119, 21], [131, 21.5], [141, 17], [148, 7]],
    jag: 0.4, fur: 4, eye: [38, 9.2, 2.6], ear: { kind: 'side', y: 46, x: 8, size: 13 }, muzzle: 28, nose: 3.8,
    fore: [78, 12], hind: [132, 13], legW: 7.2, out: 2.5, reach: 21, paw: 'hoof', pawR: 4.2, tail: { kind: 'puff', len: 11, w: 5 }, scale: 1.1
  },
  fox: {
    head: [[23, 2.6], [28, 4.6], [36, 6.6], [43, 10.5], [49, 14.5], [55, 15.5], [61, 12], [67, 9.5]],
    body: [[63, 9.5], [70, 14.5], [79, 17.5], [90, 17], [102, 15.5], [114, 16], [125, 17.5], [134, 14.5], [140, 6]],
    jag: 0.9, fur: 5, eye: [45.5, 7.4, 2.3], ear: { kind: 'point', y: 55, x: 9.5, size: 11.5 }, muzzle: 45, nose: 3.4,
    fore: [81, 10], hind: [125, 11], legW: 7, out: 3, reach: 17, paw: 'paw', pawR: 4.2, tail: { kind: 'bushy', len: 46, w: 12 }, stockings: true, scale: 1.13
  },
  rabbit: {
    head: [[36, 3.6], [39, 6.6], [45, 9.6], [52, 12], [59, 12], [65, 10]],
    body: [[61, 10], [69, 15], [81, 19], [95, 23], [110, 26.5], [123, 26.5], [134, 21], [141, 9]],
    jag: 1, fur: 5, eye: [48, 10, 2.5], ear: { kind: 'long', y: 57, x: 6, size: -32 }, muzzle: 43, nose: 2.6,
    fore: [73, 10], hind: [120, 18], legW: 8, out: 2, reach: 14, paw: 'paw', pawR: 5, tail: { kind: 'puff', len: 10, w: 8.5 }, whiskers: true, scale: 1.2
  },
  squirrel: {
    head: [[33, 2.8], [37, 5.8], [43, 9], [50, 12], [57, 12], [63, 9.6]],
    body: [[59, 9], [67, 12.5], [79, 14.5], [92, 16.5], [104, 18], [114, 16.5], [122, 8]],
    jag: 0.9, fur: 4.5, eye: [46, 8.8, 2.4], ear: { kind: 'point', y: 55, x: 9.5, size: 8 }, muzzle: 41, nose: 2.4,
    fore: [73, 8], hind: [108, 12], legW: 6.6, out: 3.5, reach: 13, paw: 'paw', pawR: 4, tail: { kind: 'bushy', len: 58, w: 17 }, whiskers: true, scale: 1.18
  },
  raccoon: {
    head: [[30, 3.4], [34, 5.6], [41, 8.5], [48, 14], [55, 17], [61, 15.5], [67, 13.5]],
    body: [[62, 14], [70, 20], [82, 24], [96, 26.5], [110, 27.5], [122, 26], [132, 20], [139, 9]],
    jag: 1.5, fur: 7, eye: [47, 7.6, 2.3], ear: { kind: 'round', y: 57, x: 13.5, size: 5.2 }, muzzle: 41, nose: 3.6,
    fore: [78, 15], hind: [122, 17], legW: 8, out: 3, reach: 15, paw: 'paw', pawR: 4.8, tail: { kind: 'bushy', len: 38, w: 9.5 }, whiskers: true, scale: 1.14
  },
  skunk: {
    head: [[31, 3], [35, 5.2], [42, 7.6], [49, 10.5], [56, 11.5], [63, 11.5]],
    body: [[59, 11.5], [68, 16], [80, 19.5], [94, 22], [108, 23.5], [120, 22.5], [130, 17], [137, 8]],
    jag: 1.5, fur: 7, eye: [46, 7, 1.9], ear: { kind: 'round', y: 55, x: 9.6, size: 3.6 }, muzzle: 0, nose: 3,
    fore: [76, 12], hind: [120, 15], legW: 7.5, out: 3, reach: 14, paw: 'paw', pawR: 4.6, tail: { kind: 'bushy', len: 48, w: 15 }, scale: 1.14
  },
  beaver: {
    head: [[33, 5], [36, 8], [43, 11], [51, 14.5], [58, 15.5], [65, 16]],
    body: [[59, 16], [68, 23], [80, 28], [95, 31.5], [110, 32], [123, 28], [133, 19], [140, 9]],
    jag: 1.4, fur: 7, eye: [47, 10, 1.9], ear: { kind: 'round', y: 57, x: 14, size: 3.8 }, muzzle: 0, nose: 4.6,
    fore: [76, 18], hind: [122, 21], legW: 8.5, out: 2.5, reach: 14, paw: 'big', pawR: 5.4, tail: { kind: 'paddle', len: 46, w: 13 }, whiskers: true, scale: 1.12
  },
  // ---- from far lands
  giraffe: {
    head: [[4, 4.2], [8, 6], [14, 6.4], [20, 8.4], [26, 8.8], [32, 7], [42, 7.2], [56, 9], [70, 12], [82, 16]],
    body: [[74, 15], [82, 22], [92, 25], [104, 26], [116, 25], [128, 24.5], [140, 21], [149, 14], [154, 5]],
    jag: 0, fur: 0, eye: [22, 8, 2.4], ear: { kind: 'side', y: 29, x: 7, size: 10 }, muzzle: 14, nose: 4.6, face: 'nostrils',
    fore: [92, 15], hind: [136, 15], legW: 8.4, out: 3, reach: 24, paw: 'hoof', pawR: 5.2, tail: { kind: 'tuft', len: 28, w: 3 }, scale: 1.02
  },
  kangaroo: {
    head: [[24, 3.8], [28, 5.6], [35, 7], [42, 9.6], [48, 10.4], [55, 8.6], [62, 8]],
    body: [[58, 8.5], [66, 12.5], [77, 15], [89, 19], [102, 25.5], [114, 28], [125, 25], [134, 17], [140, 9]],
    jag: 0.6, fur: 4, eye: [43, 8.8, 2.4], ear: { kind: 'long', y: 49, x: 6.5, size: 22 }, muzzle: 33, nose: 3.6,
    fore: [72, 9], hind: [112, 21], legW: 8.4, out: 3, reach: 17, paw: 'paw', pawR: 5, tail: { kind: 'thin', len: 50, w: 9.5 }, scale: 1.1
  },
  panda: {
    head: [[30, 6.5], [33, 9.5], [38, 12], [43, 15.5], [48, 21], [54, 24.5], [60, 25], [66, 22], [72, 15], [75, 6]],
    body: [[64, 20], [70, 28], [80, 33], [92, 34], [104, 33], [116, 33], [128, 33], [139, 30], [148, 22], [154, 9]],
    jag: 1.3, fur: 7, eye: [47, 9.6, 2.2], ear: { kind: 'round', y: 56, x: 21.5, size: 7.6 }, muzzle: 41, nose: 5,
    fore: [82, 23], hind: [136, 23], legW: 16, out: 3, reach: 19, paw: 'big', pawR: 8.6, tail: { kind: 'stub', len: 8, w: 7 }, headOver: true, stockings: true, scale: 1.06
  },
  lemur: {
    head: [[34, 2.8], [38, 5.4], [44, 8.4], [51, 11.6], [57, 11.6], [63, 9.4]],
    body: [[59, 8.6], [67, 12.5], [80, 14.5], [94, 16], [107, 17], [118, 14.5], [126, 7]],
    jag: 1, fur: 5, eye: [48, 7.6, 2.8], ear: { kind: 'round', y: 57, x: 11, size: 5.4 }, muzzle: 42, nose: 2.6,
    fore: [73, 8], hind: [112, 11], legW: 6.8, out: 4, reach: 15, paw: 'paw', pawR: 4.2, tail: { kind: 'bushy', len: 62, w: 7.5 }, scale: 1.15
  },
  sloth: {
    head: [[42, 5], [45, 9], [51, 12.4], [58, 13.4], [64, 12], [70, 11]],
    body: [[64, 12], [71, 18], [82, 22], [96, 24], [110, 24], [122, 21], [132, 14], [138, 6]],
    jag: 2, fur: 9, eye: [51, 6.8, 2], ear: { kind: 'none', y: 58, x: 12, size: 0 }, muzzle: 47, nose: 3.4,
    fore: [76, 14], hind: [122, 14], legW: 9.5, out: 11, reach: 25, paw: 'big', pawR: 5, tail: { kind: 'stub', len: 5, w: 4 }, scale: 1.12
  },
  anteater: {
    head: [[8, 2], [14, 2.8], [24, 3.6], [34, 5], [43, 7.4], [51, 9.4], [59, 10], [66, 11]],
    body: [[60, 11.5], [69, 17], [80, 20], [93, 20.5], [107, 20], [120, 20], [131, 16], [138, 8]],
    jag: 1.5, fur: 8, eye: [44, 6.6, 1.8], ear: { kind: 'round', y: 54, x: 9.6, size: 3.4 }, muzzle: 0, nose: 2.2,
    fore: [77, 13], hind: [123, 14], legW: 10, out: 3, reach: 17, paw: 'big', pawR: 5.6, tail: { kind: 'bushy', len: 56, w: 19 }, scale: 1.04
  },
  armadillo: {
    head: [[28, 2.4], [33, 4.4], [40, 6.4], [47, 8.6], [54, 9.4], [61, 9], [68, 9]],
    body: [[62, 13], [69, 22], [80, 27], [95, 29], [110, 28], [123, 23.5], [133, 14], [138, 7]],
    jag: 0, fur: 0, eye: [46, 7.2, 1.8], ear: { kind: 'long', y: 54, x: 6, size: 15 }, muzzle: 0, nose: 2.4,
    fore: [76, 16], hind: [122, 17], legW: 7.5, out: 2, reach: 14, paw: 'big', pawR: 4.4, tail: { kind: 'thin', len: 42, w: 6 }, scale: 1.16
  },
  mole: {
    head: [[38, 2.6], [42, 4.6], [49, 8.5], [57, 13], [65, 17]],
    body: [[58, 14], [67, 21], [80, 25.5], [95, 27], [110, 26], [122, 21], [130, 11], [134, 5]],
    jag: 0.7, fur: 4, eye: [52, 6.5, 1.1], ear: { kind: 'none', y: 0, x: 0, size: 0 }, muzzle: 0, nose: 3,
    fore: [70, 18], hind: [120, 17], legW: 9, out: 7, reach: 7, paw: 'pink', pawR: 8.6, tail: { kind: 'thin', len: 18, w: 3.4 }, whiskers: true, scale: 1.22
  }
}

const st = (pairs: Pair[]): Station[] => pairs.map(([y, w]) => [100, y, w])

/** Half-width of a build's body at y (straight interpolation between stations). */
function widthAt(pairs: Pair[], y: number): number {
  if (y <= pairs[0][0]) return pairs[0][1]
  for (let i = 1; i < pairs.length; i++) {
    const [y1, w1] = pairs[i]
    const [y0, w0] = pairs[i - 1]
    if (y <= y1) return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0)
  }
  return pairs[pairs.length - 1][1]
}

/** Where a horse's body and head are in its 200 box (for riders, saddles and barding drawn on top). */
export function horseFrame(): { cy: number; ry: number; wid: number; top: number; bot: number; headY: number; headR: number } {
  const b = B.horse
  const top = b.body[0][0] + 1
  const bot = b.body[b.body.length - 1][0] - 2
  return { cy: (top + bot) / 2, ry: (bot - top) / 2, wid: 27.5, top, bot, headY: b.eye[0], headR: 12 }
}

/** A gradient set for one coat. */
function coatDefs(id: string, c: Colors, W: number): string {
  const b = c.body
  const x0 = 100 - W
  const x1 = 100 + W
  return (
    // across the body: lit from the upper left, the far flank in shade
    `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="${f(x0)}" y1="0" x2="${f(x1)}" y2="12">` +
    `<stop offset="0" stop-color="${dark(b, 0.4)}"/><stop offset="0.14" stop-color="${dark(b, 0.16)}"/><stop offset="0.3" stop-color="${b}"/><stop offset="0.43" stop-color="${light(b, 0.3)}"/>` +
    `<stop offset="0.55" stop-color="${light(b, 0.12)}"/><stop offset="0.72" stop-color="${dark(b, 0.12)}"/><stop offset="0.88" stop-color="${dark(b, 0.3)}"/><stop offset="1" stop-color="${dark(b, 0.5)}"/></linearGradient>` +
    // legs: a little darker
    `<linearGradient id="${id}j" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark(b, 0.12)}"/><stop offset="0.45" stop-color="${light(b, 0.05)}"/><stop offset="1" stop-color="${dark(b, 0.42)}"/></linearGradient>` +
    // the darker line of the back, soft at its edges
    `<linearGradient id="${id}k" gradientUnits="userSpaceOnUse" x1="${f(100 - W * 0.55)}" y1="0" x2="${f(100 + W * 0.55)}" y2="0">` +
    `<stop offset="0" stop-color="${c.back}" stop-opacity="0"/><stop offset="0.5" stop-color="${c.back}" stop-opacity="0.9"/><stop offset="1" stop-color="${c.back}" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="${id}l"><stop offset="0" stop-color="${light(b, 0.6)}" stop-opacity="0.6"/><stop offset="1" stop-color="${light(b, 0.55)}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${id}d"><stop offset="0" stop-color="#0b0806" stop-opacity="0.38"/><stop offset="1" stop-color="#0b0806" stop-opacity="0"/></radialGradient>` +
    // the muzzle: pale at the front, the coat behind
    `<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light(c.belly, 0.1)}"/><stop offset="0.7" stop-color="${c.belly}"/><stop offset="1" stop-color="${c.belly}" stop-opacity="0"/></linearGradient>`
  )
}

/** One leg of an animal lying on its side: straight out from the belly, the far one a little behind and darker. */
function sideLeg(b: Build, c: Colors, fore: boolean, far: boolean): string {
  const dir = fore ? -1 : 1
  const y = (fore ? b.fore[0] : b.hind[0]) + (far ? -dir * 4 : dir * 5)
  const edge = widthAt(b.body, y)
  const L = b.reach + b.legW * 1.5 + 8
  const knee: Pt = [100 + edge + L * 0.45, y + dir * (far ? 1 : 9)]
  const foot: Pt = [100 + edge + L * (far ? 0.88 : 1), y + dir * (far ? -7 : 5)]
  const col = dark(c.body, far ? 0.42 : 0.16)
  const hoof = b.paw === 'hoof'
  return (
    path(taper([[100 + edge * 0.45, y], [100 + edge * 0.9, y + dir * 2], knee, knee], b.legW * 1.9, b.legW * 1.05), col, OUT, 1.2) +
    path(taper([knee, [(knee[0] + foot[0]) / 2, knee[1]], foot, foot], b.legW * 1.1, b.legW * 0.7), col, OUT, 1.1) +
    `<ellipse cx="${f(foot[0] + 2)}" cy="${f(foot[1])}" rx="${f(b.pawR * (hoof ? 0.9 : 1.25))}" ry="${f(b.pawR * 0.95)}" fill="${hoof ? c.claw : b.paw === 'pink' ? '#d89a90' : dark(c.body, far ? 0.5 : 0.28)}" stroke="${OUT}" stroke-width="1"/>`
  )
}

export function drawQuadruped(kind: QuadKind, c: Colors, o: Opts, phase: number): Drawn {
  const b = B[kind]
  const id = `q${kind.slice(0, 3)}`
  const dire = o.dire === true
  const headless = o.headless === true
  const horse = kind === 'horse'
  const equine = horse || kind === 'donkey'
  const croc = kind === 'crocodile'
  const feline = kind === 'cat' || kind === 'house-cat'
  const woolly = kind === 'sheep'
  const lion = o.mane === true && kind !== 'horse' && b.paw !== 'hoof'
  const jag = b.jag + (dire ? 1 : 0)
  const W = Math.max(...b.body.map((p) => p[1])) + 3
  let defs = coatDefs(id, c, W)
  // a sheep's face and legs are bare, in their own colour
  const skin = woolly ? c.mark : c.body
  if (woolly) defs += coatDefs(`${id}f`, { ...c, body: skin }, 13)
  const s: string[] = []
  // a centaur's horse has no neck: its chest rounds up into the rider's waist instead
  const bodySt = st(headless ? [[b.body[0][0] - 9, 7], [b.body[0][0] - 4, b.body[0][1] + 1], ...b.body.slice(1)] : b.body)
  const headSt = st(b.head)
  const bodyTop = b.body[0][0]
  const bodyBot = b.body[b.body.length - 1][0]
  const neck: Pt = [100, b.head[b.head.length - 1][0]]
  // a slow look about, and breathing
  // on the ground it lies on its side: the head droops, the legs stretch out to one side
  const lying = isLying() && !headless
  const turn = lying ? 17 : 3.5 * wave(phase, 0.2)
  const headT = `rotate(${f(turn)} ${f(neck[0])} ${f(neck[1])})`
  const breathe = 1 + 0.022 * wave(phase)
  const bodyT = `translate(100 0) scale(${f(breathe)} 1) translate(-100 0)`

  // ---------------- legs (under everything); a slow walk in place, diagonal pairs together
  const legFill = `url(#${id}${woolly ? 'fj' : 'j'})`
  const leg = (fore: boolean, side: number, off: number): string => {
    // a centaur's forelegs stand further back and wider, out from under the rider's shoulders
    const cf = headless && fore
    const [ry, rx] = cf ? [b.fore[0] + 14, b.fore[1]] : fore ? b.fore : b.hind
    const swing = 3.2 * wave(phase, off)
    const edge = widthAt(b.body, ry)
    const root: Pt = [100 + side * rx, ry]
    const foot: Pt = [100 + side * (edge * 0.92 + b.out + (cf ? 5 : 0)), ry + (fore ? -b.reach * (cf ? 0.5 : 1) : b.reach) - swing]
    // the elbow (or knee) bulges out past the flank, the lower leg comes in a little to the paw
    const elbow: Pt = [100 + side * (edge + b.out * 0.55), ry + (fore ? -b.reach * 0.35 : b.reach * 0.35) - swing * 0.5]
    let g = path(taper([root, [root[0] + side * (edge - rx) * 0.8, root[1]], elbow, elbow], b.legW * 1.7, b.legW * 1.05, 10), legFill, OUT, 1.1)
    g += path(taper([elbow, [elbow[0] + (foot[0] - elbow[0]) * 0.4, elbow[1] + (foot[1] - elbow[1]) * 0.4], foot, foot], b.legW * 1.05, b.legW * 0.68, 10), legFill, OUT, 1)
    g += `<ellipse cx="${f(elbow[0] + side * -1)}" cy="${f(elbow[1])}" rx="${f(b.legW * 0.42)}" ry="${f(b.legW * 0.55)}" fill="${light(skin, 0.18)}" opacity="0.45"/>`
    if (b.stockings) g += path(taper([elbow, [elbow[0] + (foot[0] - elbow[0]) * 0.4, elbow[1] + (foot[1] - elbow[1]) * 0.4], foot, foot], b.legW * 0.9, b.legW * 0.68, 10), c.mark, OUT, 0.8)
    const fx = foot[0]
    const fy = foot[1]
    const r = b.pawR
    if (b.paw === 'hoof') {
      const socks = horse && (o.markings === 'socks' || o.markings === 'blaze')
      if (socks) g += path(taper([[100 + side * (edge * 0.98 + b.out * 0.8), fy + (fore ? 9 : -9)], [fx, fy + (fore ? 6 : -6)], [fx, fy + 2], [fx, fy]], b.legW * 0.85, b.legW * 0.7), '#efe9de', OUT, 0.6)
      if (equine) g += `<ellipse cx="${f(fx)}" cy="${f(fy + 2.4)}" rx="${f(r * 1.05)}" ry="${f(r * 0.7)}" fill="${socks ? '#e8e0d0' : dark(c.body, 0.3)}" opacity="0.85"/>`
      g += `<path d="M${f(fx - r)} ${f(fy + 1)} Q${f(fx - r)} ${f(fy - r * 1.05)} ${f(fx)} ${f(fy - r * 1.05)} Q${f(fx + r)} ${f(fy - r * 1.05)} ${f(fx + r)} ${f(fy + 1)} Q${f(fx)} ${f(fy - r * 0.2)} ${f(fx - r)} ${f(fy + 1)} Z" fill="${c.claw}" stroke="${OUT}" stroke-width="0.8"/>`
      if (!equine) g += line(`M${f(fx)} ${f(fy - r)} L${f(fx)} ${f(fy - r * 0.2)}`, OUT, 0.8)
    } else if (b.paw === 'croc') {
      g += `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(r)}" ry="${f(r * 0.8)}" fill="${dark(c.body, 0.1)}" stroke="${OUT}" stroke-width="0.8"/>`
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI / 2 + side * (fore ? 0.35 : 0.8) + i * 0.36
        const tx = fx + Math.cos(a) * r * 1.9
        const ty = fy + Math.sin(a) * r * 1.9
        g += line(`M${f(fx)} ${f(fy)} L${f(tx)} ${f(ty)}`, dark(c.body, 0.15), 2.2) + `<circle cx="${f(tx)}" cy="${f(ty)}" r="0.9" fill="${c.claw}"/>`
      }
    } else {
      const big = b.paw === 'big'
      const pad = b.paw === 'pink' ? '#d89a90' : b.stockings ? c.mark : dark(c.body, 0.18)
      g += `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(r)}" ry="${f(r * 1.1)}" fill="${pad}" stroke="${OUT}" stroke-width="0.9"/>`
      // toes at the front of the paw, claws beyond them
      const toes = big ? 5 : 4
      for (let i = 0; i < toes; i++) {
        const a = -Math.PI / 2 + (i - (toes - 1) / 2) * (big ? 0.38 : 0.45)
        const tx = fx + Math.cos(a) * r * 0.82
        const ty = fy + Math.sin(a) * r * 0.82
        g += `<circle cx="${f(tx)}" cy="${f(ty)}" r="${f(r * (big ? 0.3 : 0.32))}" fill="${light(pad, 0.06)}" stroke="${OUT}" stroke-width="0.5"/>`
        if (!feline) {
          const cl = big ? r * 0.9 : r * 0.45
          g += `<path d="M${f(tx - 0.9)} ${f(ty - r * 0.15)} Q${f(tx + Math.cos(a) * cl * 0.5 - 0.6)} ${f(ty + Math.sin(a) * cl * 0.6)} ${f(tx + Math.cos(a) * cl)} ${f(ty + Math.sin(a) * cl)} Q${f(tx + 0.9)} ${f(ty)} ${f(tx + 0.9)} ${f(ty - r * 0.15)} Z" fill="${c.claw}" stroke="${OUT}" stroke-width="0.4"/>`
        }
      }
    }
    return side < 0 ? g : mirror(g.replace(/__/g, ''))
  }
  // mirror() flips about x = 100, so the right legs are drawn as left ones and flipped
  const legL = (fore: boolean, off: number): string => leg(fore, -1, off)
  if (lying && !croc) {
    const lc = { ...c, body: b.stockings ? c.mark : skin }
    s.push(sideLeg(b, lc, true, true) + sideLeg(b, lc, false, true) + sideLeg(b, lc, true, false) + sideLeg(b, lc, false, false))
  }
  else {
    s.push(legL(true, 0) + mirror(legL(true, 0.5)))
    s.push(legL(false, 0.5) + mirror(legL(false, 0)))
  }

  // ---------------- tail (under the rump)
  const tb = bodyBot - 4
  const sway = 6 * wave(phase, 0.15)
  const tailSt = (len: number, w0: number, w1: number, curl = 0): Station[] => {
    const n = 5
    return Array.from({ length: n }, (_, i): Station => {
      const t = i / (n - 1)
      return [100 + sway * t * 1.3 + curl * t * t * 14, tb + len * t - Math.abs(curl) * t * t * 6, w0 + (w1 - w0) * t]
    })
  }
  const tk = b.tail.kind
  if (tk === 'bushy') {
    const ts = tailSt(b.tail.len, b.tail.w * 0.75, 2, 0)
    ts[1][2] = b.tail.w
    ts[2][2] = b.tail.w * 0.95
    const d = tube(ts, { jag: 1.8, seed: 3, from: 0.1, to: 0.9 })
    s.push(path(d, `url(#${id}g)`, OUT, 1.2))
    if (kind === 'raccoon' || kind === 'lemur') {
      // rings round the tail
      for (let i = 0; i < 5; i++) {
        const [a, m, e] = [-1, 0, 1].map((v) => at(ts, 0.18 + i * 0.18, v * 0.94))
        s.push(line(`M${f(a[0])} ${f(a[1])} Q${f(m[0])} ${f(m[1] + 5)} ${f(e[0])} ${f(e[1])}`, c.mark, 4.6, 'stroke-linecap="butt" opacity="0.9"'))
      }
    } else if (kind === 'skunk' || kind === 'squirrel') s.push(`<path d="${tube(ts.map(([x, y, w]): Station => [x, y, w * (kind === 'skunk' ? 0.6 : 0.5)]), { jag: 2, seed: 5 })}" fill="${kind === 'skunk' ? c.mark : light(c.body, 0.35)}" opacity="0.85"/>`)
    else s.push(`<path d="${tube(ts.slice(2).map(([x, y, w], i): Station => [x, y, w * (0.8 - i * 0.1)]), { jag: 1.2, seed: 5 })}" fill="${c.belly}" opacity="0.8"/>`)
    s.push(furStrokes(furPoints(ts, 16, 4, { spread: 0.7 }), 5, dark(c.body, 0.4), 0.9, 0.5))
    if (kind !== 'skunk') s.push(line(`M${f(ts[0][0])} ${f(ts[0][1])} Q${f(ts[2][0])} ${f(ts[2][1])} ${f(ts[3][0])} ${f(ts[3][1])}`, c.back, 3, 'opacity="0.55"'))
  } else if (tk === 'thin' || tk === 'whip' || tk === 'tuft') {
    const curl = kind === 'dog' || kind === 'terrier' ? 1 : tk === 'whip' ? -1.2 : 0
    const ts = tailSt(b.tail.len, b.tail.w, tk === 'whip' ? b.tail.w * 0.75 : 1, curl)
    const col = kind === 'rat' ? light(c.nose, 0.5) : `url(#${id}g)`
    s.push(path(tube(ts), col, OUT, 0.9))
    if (kind === 'rat') for (let i = 1; i < 9; i++) s.push(line(`M${f(at(ts, i / 9, -1)[0])} ${f(at(ts, i / 9, -1)[1])} L${f(at(ts, i / 9, 1)[0])} ${f(at(ts, i / 9, 1)[1])}`, dark(c.nose, 0.1), 0.5, 'opacity="0.5"'))
    if (tk === 'whip') {
      const e = ts[ts.length - 1]
      s.push(`<ellipse cx="${f(e[0])}" cy="${f(e[1])}" rx="${f(b.tail.w * 0.8)}" ry="${f(b.tail.w)}" fill="${o.mane === true || kind === 'house-cat' ? c.back : c.mark}" stroke="${OUT}" stroke-width="0.6"/>`)
    }
    if (tk === 'tuft') {
      const e = ts[ts.length - 1]
      if (kind === 'boar') s.push(path(`M${f(e[0] - 2)} ${f(e[1] - 2)} L${f(e[0] - 3)} ${f(e[1] + 6)} L${f(e[0])} ${f(e[1] + 3)} L${f(e[0] + 3)} ${f(e[1] + 6)} L${f(e[0] + 2)} ${f(e[1] - 2)} Z`, c.back, OUT, 0.5))
      else s.push(path(tube([[e[0], e[1] - 5, 1.6], [e[0], e[1] + 1, 4], [e[0] + sway * 0.2, e[1] + 7, 3.4], [e[0] + sway * 0.3, e[1] + 12, 0.8]], { jag: 1.2, seed: 4 }), c.back, OUT, 0.8))
    }
  } else if (tk === 'hair') {
    const ts = tailSt(b.tail.len, b.tail.w * 0.7, b.tail.w * 0.9)
    ts[2][2] = b.tail.w
    const hair = c.back
    s.push(path(tube(ts, { jag: 1.4, seed: 9, from: 0.3, to: 1 }), hair, OUT, 1))
    const lines: string[] = []
    for (let i = -3; i <= 3; i++) {
      const a = at(ts, 0.1, i / 4)
      const m = at(ts, 0.55, i / 3.5)
      const e = at(ts, 0.97, i / 3.2)
      lines.push(`M${f(a[0])} ${f(a[1])} Q${f(m[0])} ${f(m[1])} ${f(e[0])} ${f(e[1])}`)
    }
    s.push(line(lines.join(''), light(hair, 0.22), 1, 'opacity="0.7"'))
    s.push(`<ellipse cx="100" cy="${f(tb + 2)}" rx="5" ry="6" fill="${dark(hair, 0.1)}"/>`)
  } else if (tk === 'puff') {
    // a scut: a deer's or rabbit's shows white; a sheep's is a lump of wool
    const col = woolly ? `url(#${id}g)` : c.belly
    s.push(path(cloud([[100, tb - 2, b.tail.w * 0.7], [100 + sway * 0.1, tb + b.tail.len * 0.5, b.tail.w], [100 + sway * 0.2, tb + b.tail.len, b.tail.w * 0.6]], 4.5), col, OUT, 0.9))
  } else if (tk === 'curl') {
    const w = sway * 0.25
    s.push(line(`M100 ${f(tb)} q${f(1 + w)} 8 7 8 q6 -1 4 -5.5 q-3 -4 -7 0 q-3 5 ${f(3 + w)} 9`, OUT, b.tail.w + 1.6) + line(`M100 ${f(tb)} q${f(1 + w)} 8 7 8 q6 -1 4 -5.5 q-3 -4 -7 0 q-3 5 ${f(3 + w)} 9`, dark(c.body, 0.12), b.tail.w))
  } else if (tk === 'paddle') {
    const ts: Station[] = [[100, tb, 5], [100 + sway * 0.15, tb + 9, 7], [100 + sway * 0.4, tb + 23, b.tail.w], [100 + sway * 0.6, tb + 36, b.tail.w * 0.85], [100 + sway * 0.7, tb + b.tail.len, 4]]
    const net: string[] = []
    for (let i = 1; i < 9; i++) for (const k of [-1, 1]) net.push(`M${at(ts, i / 10, -0.9 * k).map(f).join(' ')} L${at(ts, Math.min(1, i / 10 + 0.16), 0.9 * k).map(f).join(' ')}`)
    s.push(path(tube(ts), dark(c.mark, 0.05), OUT, 1.2) + line(net.join(''), light(c.mark, 0.28), 0.6, 'opacity="0.6"'))
  } else if (tk === 'stub') s.push(path(tube([[100, tb, 4], [100 + sway * 0.2, tb + 6, 6], [100 + sway * 0.3, tb + 11, 3]], { jag: 1, seed: 2 }), `url(#${id}g)`, OUT, 0.9))

  const shadowParts = s.slice()
  // ---------------- the body and head: one outline (each part outlined under, all filled over)
  const bodyD = woolly ? cloud(bodySt, 9) : tube(bodySt, { jag, seed: kind.length * 3, from: croc ? 0 : 0.12, to: 0.88 })
  const headD = tube(headSt, { jag: equine || croc || woolly ? 0 : jag * 0.6, seed: 11, from: 0.55, to: 1 })
  const headParts = headless ? [] : [headD]
  const clip = `${id}c`
  // each outline is written once (in defs) and used by reference: the outline, fill, clips and light all share it
  defs += `<path id="${id}B" d="${bodyD}"/>` + (headless ? '' : `<path id="${id}H" d="${headD}"/>`)
  const ref = (d: string): string => (d === bodyD ? `${id}B` : `${id}H`)
  const outline = (d: string, t: string): string => `<use href="#${ref(d)}" transform="${t}" fill="${OUT}" stroke="${OUT}" stroke-width="2.6" stroke-linejoin="round"/>`
  const fill = (d: string, t: string): string => `<use href="#${ref(d)}" transform="${t}" fill="url(#${id}${woolly && d === headD ? 'f' : ''}g)"/>`
  const parts: [string, string][] = [[bodyD, bodyT], ...headParts.map((d): [string, string] => [d, headT])]
  // A lion's mane sits between the body and the head: the head gets its own outline over it.
  const joined = lion || b.headOver ? parts.slice(0, 1) : parts
  // (used inside groups that already carry the body's and the head's own transforms)
  defs += `<clipPath id="${clip}b"><use href="#${id}B"/></clipPath>`
  defs += `<clipPath id="${clip}h"><use href="#${id}H"/></clipPath>`
  s.push(joined.map(([d, t]) => outline(d, t)).join('') + joined.map(([d, t]) => fill(d, t)).join(''))

  // ---------------- on the body (clipped to it): the back, markings, muscle light and shade, fur
  const r = rng(kind.length * 17 + 5)
  const ov: string[] = []
  const len = bodyBot - bodyTop
  // a darker saddle down the back
  if (!croc) {
    const k = o.markings === 'saddle' ? 1 : horse ? 0.25 : 0.7
    ov.push(`<path d="${tube(st(b.body.map(([y, w]) => [y, w * 0.62])), { per: 3 })}" fill="url(#${id}k)" opacity="${k}"/>`)
  }
  const shoulder = b.fore[0] + 4
  const hip = b.hind[0] - 6
  // muscle: shoulders and haunches catch the light on the left, the far side falls into shade
  for (const y of [shoulder, hip]) {
    const w = widthAt(b.body, y)
    ov.push(`<ellipse cx="${f(100 - w * 0.42)}" cy="${f(y)}" rx="${f(w * 0.55)}" ry="${f(len * 0.17)}" fill="url(#${id}l)"/>`)
    ov.push(`<ellipse cx="${f(100 + w * 0.36)}" cy="${f(y - 2)}" rx="${f(w * 0.4)}" ry="${f(len * 0.13)}" fill="url(#${id}l)" opacity="0.5"/>`)
    ov.push(`<ellipse cx="${f(100 + w * 0.7)}" cy="${f(y + 4)}" rx="${f(w * 0.5)}" ry="${f(len * 0.16)}" fill="url(#${id}d)" opacity="0.6"/>`)
  }
  // the head throws a soft shadow back onto the shoulders
  if (!headless) ov.push(`<ellipse cx="${f(100 + 2)}" cy="${f(neck[1] + 3)}" rx="${f(widthAt(b.head, neck[1] - 6) * 1.25)}" ry="${f(horse ? 10 : 8)}" fill="url(#${id}d)"/>`)
  // the ribcage's shadow between them
  ov.push(`<ellipse cx="100" cy="${f((shoulder + hip) / 2)}" rx="${f(W * 0.95)}" ry="${f(len * 0.1)}" fill="url(#${id}d)" opacity="0.45"/>`)
  // markings
  const m = o.markings
  if (m === 'stripes') {
    for (let i = 0; i < 9; i++) {
      const u = 0.1 + i * 0.095
      for (const side of [-1, 1]) {
        const a = at(bodySt, u, side * 0.08)
        const mid = at(bodySt, u + 0.03, side * 0.55)
        const e = at(bodySt, u + (i % 2 ? 0.065 : 0.045), side * 1.08)
        ov.push(path(taper([a, mid, mid, e], 3.4 - (i % 3) * 0.5, 0.6), c.mark, 'none', 0, 'opacity="0.9"'))
      }
    }
  } else if (m === 'spots') {
    for (let i = 0; i < 34; i++) {
      const u = 0.06 + r() * 0.88
      const v = (r() * 2 - 1) * 0.9
      const p = at(bodySt, u, v)
      const rr = 1.8 + r() * 1.1
      // a rosette: a broken ring of spots
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + i
        ov.push(`<circle cx="${f(p[0] + Math.cos(a) * rr)}" cy="${f(p[1] + Math.sin(a) * rr)}" r="${f(rr * 0.5)}" fill="${c.mark}" opacity="0.85"/>`)
      }
    }
  } else if (m === 'pinto' || m === 'piebald') {
    const blobs: [number, number, number, number][] = [[-0.55, 0.12, 0.6, 0.11], [0.5, 0.3, 0.65, 0.13], [-0.35, 0.62, 0.7, 0.1], [0.45, 0.82, 0.5, 0.08], [-0.15, 0.4, 0.3, 0.05]]
    blobs.forEach(([v, u, rx, ry], i) => {
      const p = at(bodySt, u, v)
      ov.push(path(tube([[p[0], p[1] - ry * len, 2], [p[0] + v * 3, p[1], rx * W * 0.7], [p[0], p[1] + ry * len, 2]], { jag: 1.6, seed: i, from: 0, to: 1 }), '#f2eee6', 'none', 0))
    })
  } else if (m === 'dapple') {
    for (let i = 0; i < 30; i++) {
      const p = at(bodySt, 0.08 + r() * 0.84, (r() * 2 - 1) * 0.85)
      ov.push(`<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(2.6 + r() * 1.6)}" fill="none" stroke="${light(c.body, 0.45)}" stroke-width="1.5" opacity="0.7"/>`)
    }
  } else if (m === 'appaloosa') {
    const p = at(bodySt, 0.75, 0)
    ov.push(`<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(W)}" ry="${f(len * 0.3)}" fill="#f2eee6"/>`)
    for (let i = 0; i < 16; i++) {
      const q = at(bodySt, 0.55 + r() * 0.42, (r() * 2 - 1) * 0.8)
      ov.push(`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(1.6 + r() * 1.2)}" fill="${c.mark}"/>`)
    }
  }
  if (m === 'patches') {
    // big uneven blotches in the marking colour (a dairy cow, a spotted pig, a calico cat)
    for (const [v, u, rx, ry, k] of [[-0.62, 0.16, 0.5, 0.12, 0], [0.62, 0.3, 0.46, 0.15, 1], [-0.42, 0.56, 0.62, 0.13, 2], [0.5, 0.78, 0.56, 0.12, 3], [-0.75, 0.88, 0.3, 0.07, 4], [0.1, 0.05, 0.4, 0.06, 5]]) {
      const p = at(bodySt, u, v)
      ov.push(`<path d="${tube([[p[0] - v * 4, p[1] - ry * len, 3], [p[0] + v * 4, p[1] - ry * len * 0.4, rx * W * 0.62], [p[0], p[1] + ry * len * 0.35, rx * W * 0.8], [p[0] + v * 5, p[1] + ry * len, 3]], { jag: 1.3, seed: k + 2, from: 0, to: 1 })}" fill="${k === 3 && kind === 'house-cat' ? c.back : c.mark}" opacity="0.94"/>`)
    }
  } else if (m === 'dots') {
    // a fawn's (or a fallow deer's) rows of pale spots
    for (let i = 0; i < 26; i++) {
      const p = at(bodySt, 0.14 + (i % 9) * 0.085 + r() * 0.03, (i < 9 ? -0.62 : i < 18 ? 0.62 : i % 2 ? 0.3 : -0.3) + (r() - 0.5) * 0.12)
      ov.push(`<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="1.7" ry="2" fill="${c.belly}" opacity="0.9"/>`)
    }
  }
  if (kind === 'panda') {
    // the black yoke over its shoulders
    ov.push(`<path d="${tube([[100, bodyTop - 4, 30], [100, bodyTop + 8, 36], [100, bodyTop + 22, 36], [100, bodyTop + 32, 30]], { jag: 2.2, seed: 5, from: 0, to: 1 })}" fill="${c.mark}"/>`)
  } else if (kind === 'giraffe') {
    // big crazed blotches with pale lines between
    for (let row = 0; row < 7; row++) {
      for (let i = -2; i <= 2; i++) {
        const p = at(bodySt, 0.07 + row * 0.137 + (i % 2 ? 0.066 : 0), i * 0.42)
        const k = (Math.abs(i) === 2 ? 4 : 5) + r() * 0.7
        ov.push(`<path d="M${Array.from({ length: 6 }, (_, n) => `${f(p[0] + Math.cos(n * 1.047 + 0.4) * k * (0.8 + r() * 0.35))} ${f(p[1] + Math.sin(n * 1.047 + 0.4) * k * (0.85 + r() * 0.35))}`).join(' L')} Z" fill="${c.mark}" stroke="${c.mark}" stroke-width="1" stroke-linejoin="round" opacity="0.92"/>`)
      }
    }
  } else if (kind === 'armadillo') {
    // plates over the shoulders and the rump, bands that slide between them
    for (let i = 0; i < 13; i++) {
      const u = 0.08 + i * 0.066
      const [a, q, e] = [-1.02, 0, 1.02].map((v) => at(bodySt, u, v))
      const band = i > 3 && i < 10
      ov.push(line(`M${f(a[0])} ${f(a[1])} Q${f(q[0])} ${f(q[1] + 7)} ${f(e[0])} ${f(e[1])}`, dark(c.body, 0.55), band ? 1.9 : 0.8, 'opacity="0.8"') + (band ? line(`M${f(a[0])} ${f(a[1] + 1.8)} Q${f(q[0])} ${f(q[1] + 8.8)} ${f(e[0])} ${f(e[1] + 1.8)}`, light(c.body, 0.4), 1, 'opacity="0.7"') : ''))
      for (let k = 0; k < 9; k++) { const p = at(bodySt, u + 0.034, -0.85 + k * 0.212); ov.push(`<circle cx="${f(p[0])}" cy="${f(p[1] + 3.6 * (1 - Math.abs(k - 4) / 4))}" r="${band ? 1 : 1.5}" fill="${dark(c.body, 0.22)}" stroke="${light(c.body, 0.25)}" stroke-width="0.4"/>`) }
    }
  } else if (kind === 'anteater') {
    // the black sash from its throat back over each shoulder, edged with white
    ov.push(both(path(taper([[92, bodyTop], [86, bodyTop + 12], [82, bodyTop + 26], [90, bodyTop + 42]], 11, 3), light(c.belly, 0.2), 'none', 0) + path(taper([[92, bodyTop], [86, bodyTop + 12], [82, bodyTop + 24], [89, bodyTop + 38]], 8, 1.4), c.mark, 'none', 0)))
  } else if (kind === 'sheepdog') {
    // the white collar round its neck, and white haunches
    ov.push(`<path d="${tube([[100, bodyTop - 2, 26], [100, bodyTop + 6, 27], [100, bodyTop + 13, 22], [100, bodyTop + 19, 8]], { jag: 2, seed: 3, from: 0, to: 1 })}" fill="${c.belly}"/>`)
  } else if (kind === 'skunk') {
    for (const v of [-0.42, 0.42]) ov.push(path(taper([at(bodySt, 0, v * 0.3), at(bodySt, 0.25, v), at(bodySt, 0.65, v), at(bodySt, 1, v * 0.4)], 6, 10), c.mark, 'none', 0))
  } else if (kind === 'deer') {
    // the pale rump about the tail
    ov.push(`<ellipse cx="100" cy="${f(bodyBot - 3)}" rx="11" ry="10" fill="${c.belly}" opacity="0.85"/>`)
  } else if (kind === 'donkey') {
    // the dark cross: down the back and over the shoulders
    ov.push(line(`M100 ${f(bodyTop + 4)} L100 ${f(bodyBot)}`, c.back, 3, 'opacity="0.85"') + both(line(`M100 ${f(shoulder + 4)} Q${f(100 - W * 0.6)} ${f(shoulder + 1)} ${f(100 - W)} ${f(shoulder + 8)}`, c.back, 2.8, 'opacity="0.75"')))
  } else if (kind === 'cow') {
    // the hip bones stand out either side of the tail
    ov.push(both(`<ellipse cx="${f(100 - W * 0.6)}" cy="${f(hip + 3)}" rx="6" ry="8" fill="url(#${id}l)"/>`) + both(line(`M${f(100 - W * 0.32)} ${f(hip - 3)} Q${f(100 - W * 0.5)} ${f(hip + 9)} ${f(100 - W * 0.3)} ${f(hip + 20)}`, dark(c.body, 0.4), 1.1, 'opacity="0.4"')))
  }
  if (croc) {
    // armoured back: rows of raised scutes, and the scale texture
    defs += `<pattern id="${id}s" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M0 5 Q3 0 6 5" fill="none" stroke="${dark(c.body, 0.45)}" stroke-width="0.6" opacity="0.7"/></pattern>`
    ov.push(`<use href="#${id}B" fill="url(#${id}s)"/>`)
    for (let i = 0; i < 16; i++) {
      const u = 0.06 + i * 0.055
      for (const v of i < 9 ? [-0.5, -0.18, 0.18, 0.5] : [-0.2, 0.2]) {
        const p = at(bodySt, u, v)
        ov.push(`<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(2.3 - i * 0.07)}" ry="2.6" fill="${dark(c.body, 0.18)}" stroke="${dark(c.body, 0.5)}" stroke-width="0.5"/><ellipse cx="${f(p[0] - 0.5)}" cy="${f(p[1] - 0.6)}" rx="1" ry="1.1" fill="${light(c.body, 0.25)}" opacity="0.6"/>`)
      }
    }
  }
  if (woolly) {
    // wool: tight curls all over, dark in the hollows and light on top
    const curls = (n: number, seed: number, k: number): string => furPoints(bodySt, n, seed, { from: 0.04, to: 0.97, spread: 0.92 }).map(({ p }, i) => `M${f(p[0] - k)} ${f(p[1])} a${k} ${k} 0 1 ${i % 2} ${k} ${f(k * 0.9)}`).join('')
    ov.push(line(curls(70, 4, 3), dark(c.body, 0.4), 1, 'opacity="0.5"') + line(curls(46, 9, 2.6), light(c.body, 0.55), 1, 'opacity="0.7"'))
  }
  // fur lying back along the body: dark in the shade, light where it catches the light
  if (b.fur > 0) {
    const n = Math.round(len * 1.1)
    const pts = furPoints(bodySt, n, kind.length * 7 + 1, { from: 0.05, to: 0.97, fan: 0.9 })
    ov.push(furStrokes(pts.filter((p) => p.v > -0.3), b.fur, dark(c.body, 0.45), 0.9, 0.55))
    ov.push(furStrokes(pts.filter((p) => p.v < 0.1).slice(0, Math.round(n * 0.4)), b.fur * 0.8, light(c.body, 0.3), 0.8, 0.5))
  } else if (!croc && !woolly) {
    // a short coat: a sheen along the back and the lines of the muscles
    const sh = at(bodySt, 0.45, -0.35)
    ov.push(`<ellipse cx="${f(sh[0])}" cy="${f(sh[1])}" rx="${f(W * 0.22)}" ry="${f(len * 0.32)}" fill="url(#${id}l)"/>`)
    for (const [u, v] of [[0.2, -0.75], [0.24, 0.75], [0.74, -0.7], [0.78, 0.7]] as Pt[]) {
      const a = at(bodySt, u, v)
      const e = at(bodySt, u + 0.12, v * 0.75)
      ov.push(line(`M${f(a[0])} ${f(a[1])} Q${f((a[0] + e[0]) / 2 + v * 3)} ${f((a[1] + e[1]) / 2)} ${f(e[0])} ${f(e[1])}`, dark(c.body, 0.35), 1, 'opacity="0.45"'))
    }
    ov.push(line(`M100 ${f(bodyTop + len * 0.15)} L100 ${f(bodyBot - len * 0.12)}`, dark(c.body, 0.25), 1.2, 'opacity="0.4"'))
  }
  if (dire) {
    ov.push(both(line(`M${f(100 - W * 0.6)} ${f(shoulder + 6)} l10 12 M${f(100 - W * 0.45)} ${f(shoulder + 4)} l8 9`, light(c.body, 0.45), 1.3, 'opacity="0.7"')))
  }
  // the coat rounds away at its edges (but not where the neck runs on into the head)
  defs += `<clipPath id="${clip}r"><rect x="0" y="${f(headless ? 0 : bodyTop + 14)}" width="200" height="200"/></clipPath>`
  ov.push(`<g clip-path="url(#${clip}r)">`)
  ov.push(`<use href="#${id}B" fill="none" stroke="${dark(c.body, 0.6)}" stroke-width="10" opacity="0.14"/><use href="#${id}B" fill="none" stroke="${dark(c.body, 0.6)}" stroke-width="5" opacity="0.2"/>`)
  // the spine: a groove between the shoulder blades and down the back
  if (!croc) ov.push(line(`M100 ${f(bodyTop + len * 0.08)} Q${f(100.5)} ${f(bodyTop + len * 0.5)} 100 ${f(bodyBot - len * 0.08)}`, dark(c.body, 0.45), horse ? 1.4 : 1.8, 'opacity="0.45"'))
  // light along the upper-left edges, shade along the lower right
  ov.push(`<use href="#${id}B" fill="none" stroke="${light(c.body, 0.4)}" stroke-width="2.2" opacity="0.55" transform="translate(1.6 1.8)"/>`)
  ov.push(`<use href="#${id}B" fill="none" stroke="${dark(c.body, 0.55)}" stroke-width="2.6" opacity="0.45" transform="translate(-1.8 -1.4)"/>`)
  ov.push('</g>')
  s.push(`<g transform="${bodyT}"><g clip-path="url(#${clip}b)">${ov.join('')}</g></g>`)

  // a ridge of bristles (boar, dire beasts)
  if (kind === 'boar' || dire) {
    // a crest of long, stiff hairs down the spine, tallest over the shoulders
    const ridge: Station[] = Array.from({ length: 6 }, (_, i): Station => {
      const p = at(bodySt, 0.02 + i * 0.15, 0)
      return [p[0], p[1], (kind === 'boar' ? 5.5 : 4) * (1 - i / 7)]
    })
    s.push(`<g transform="${bodyT}">` + path(tube(ridge, { jag: 2.2, seed: 8, from: 0, to: 1 }), c.back, OUT, 0.8) + furStrokes(furPoints(ridge, 26, 9, { fan: 1.6 }), 5, light(c.back, 0.25), 0.7, 0.7) + '</g>')
  }
  // a camel's hump, shaggy on top
  if (kind === 'camel') {
    defs += `<radialGradient id="${id}u" cx="38%" cy="32%" r="72%"><stop offset="0" stop-color="${light(c.body, 0.42)}"/><stop offset="0.6" stop-color="${c.body}"/><stop offset="1" stop-color="${dark(c.body, 0.42)}"/></radialGradient>`
    const hump: Station[] = [[100, 82, 7], [100, 89, 16], [100, 101, 20], [100, 113, 16], [100, 121, 6]]
    s.push(`<g transform="${bodyT}"><ellipse cx="104" cy="106" rx="23" ry="22" fill="url(#${id}d)"/>` + path(tube(hump, { jag: 1.4, seed: 6, from: 0, to: 1 }), `url(#${id}u)`, dark(c.body, 0.6), 1) + furStrokes(furPoints(hump, 26, 3, { fan: 1.5 }), 6, dark(c.back, 0.1), 1, 0.6) + '</g>')
  }
  // loads for a journey: a blanket, a pack frame, a basket or sack either side
  if (o.pack === true) {
    const y = (bodyTop + bodyBot) / 2 - 2
    const w = widthAt(b.body, y)
    const pan = path(`M${f(100 - w - 11)} ${f(y - 13)} Q${f(100 - w - 14)} ${f(y)} ${f(100 - w - 11)} ${f(y + 15)} Q${f(100 - w - 1)} ${f(y + 19)} ${f(100 - w + 9)} ${f(y + 15)} L${f(100 - w + 9)} ${f(y - 13)} Q${f(100 - w - 1)} ${f(y - 17)} ${f(100 - w - 11)} ${f(y - 13)} Z`, '#a07c48', OUT, 1.2)
    const weave = line([-8, -2, 4, 10].map((k) => `M${f(100 - w - 11)} ${f(y + k)} q10 3.4 19 0`).join('') + [-6, 0, 5].map((k) => `M${f(100 - w + k)} ${f(y - 14)} l0 29`).join(''), '#5e4424', 1, 'opacity="0.75"')
    const lid = path(`M${f(100 - w - 8)} ${f(y - 9)} Q${f(100 - w - 1)} ${f(y - 14)} ${f(100 - w + 6)} ${f(y - 9)} L${f(100 - w + 6)} ${f(y + 5)} Q${f(100 - w - 1)} ${f(y + 9)} ${f(100 - w - 8)} ${f(y + 5)} Z`, '#d8c8a0', OUT, 0.9)
    s.push(path(`M${f(100 - w - 1)} ${f(y - 17)} L${f(100 + w + 1)} ${f(y - 17)} L${f(100 + w + 1)} ${f(y + 19)} L${f(100 - w - 1)} ${f(y + 19)} Z`, '#7a3a2c', OUT, 1) + line(`M${f(100 - w)} ${f(y - 13)} L${f(100 + w)} ${f(y - 13)} M${f(100 - w)} ${f(y + 15)} L${f(100 + w)} ${f(y + 15)}`, '#d0a860', 1.6))
    s.push(both(pan + weave) + both(lid))
    // the bedroll across the top, roped down
    s.push(path(`M${f(100 - w * 0.62)} ${f(y - 6)} Q100 ${f(y - 9)} ${f(100 + w * 0.62)} ${f(y - 6)} L${f(100 + w * 0.62)} ${f(y + 7)} Q100 ${f(y + 10)} ${f(100 - w * 0.62)} ${f(y + 7)} Z`, '#6a7052', OUT, 1.1) + line(`M${f(100 - w * 0.55)} ${f(y - 3)} Q100 ${f(y - 6)} ${f(100 + w * 0.55)} ${f(y - 3)}`, '#98a07a', 1.4, 'opacity="0.8"') + both(line(`M${f(100 - w * 0.3)} ${f(y - 16)} L${f(100 - w * 0.3)} ${f(y + 18)}`, '#e0cc98', 1.3)))
  }
  // a saddle and its girth
  if (o.saddle === true) {
    const y = horse ? 102 : (bodyTop + bodyBot) / 2
    const w = widthAt(b.body, y)
    s.push(`<path d="M${f(100 - w - 1)} ${f(y - 5)} L${f(100 + w + 1)} ${f(y - 5)} L${f(100 + w + 1)} ${f(y - 1)} L${f(100 - w - 1)} ${f(y - 1)} Z" fill="#3a2414" stroke="${OUT}" stroke-width="0.6"/>`)
    s.push(path(`M${f(100 - w * 0.74)} ${f(y - 18)} Q100 ${f(y - 24)} ${f(100 + w * 0.74)} ${f(y - 18)} L${f(100 + w * 0.8)} ${f(y + 14)} Q100 ${f(y + 19)} ${f(100 - w * 0.8)} ${f(y + 14)} Z`, '#6a4426', OUT, 1.1))
    s.push(path(`M${f(100 - w * 0.5)} ${f(y - 14)} Q100 ${f(y - 18)} ${f(100 + w * 0.5)} ${f(y - 14)} L${f(100 + w * 0.52)} ${f(y + 9)} Q100 ${f(y + 12)} ${f(100 - w * 0.52)} ${f(y + 9)} Z`, '#8a5c34', OUT, 0.7))
    s.push(path(`M${f(100 - 6)} ${f(y - 22)} Q100 ${f(y - 27)} ${f(100 + 6)} ${f(y - 22)} L${f(100 + 5)} ${f(y - 15)} L${f(100 - 5)} ${f(y - 15)} Z`, '#5a3a20', OUT, 0.7))
    s.push(both(`<rect x="${f(100 - w - 3)}" y="${f(y - 4)}" width="4" height="7" rx="1" fill="#b8a070" stroke="${OUT}" stroke-width="0.5"/>`))
    s.push(line(`M${f(100 - w * 0.3)} ${f(y - 10)} Q100 ${f(y - 12)} ${f(100 + w * 0.3)} ${f(y - 10)}`, light('#8a5c34', 0.3), 0.8, 'opacity="0.7"'))
  }
  // the pale belly shows along the side the legs are on
  if (lying && !croc) s.push(`<g transform="${bodyT}" clip-path="url(#${clip}b)"><path d="${tube(b.body.map(([y, w]): Station => [100 + w * 1.02, y, w * 0.42]), { jag })}" fill="${c.belly}" opacity="0.75"/></g>`)
  const wrap = (x: string): string => (lying ? `<g transform="translate(${f(100 - W * 0.42)} 97) scale(${f(b.scale * (W > 32 ? 7.8 : 8.8)) / 10}) translate(-100 -100)">${x}</g>` : b.scale === 1 ? x : `<g transform="translate(100 100) scale(${b.scale}) translate(-100 -100)">${x}</g>`)
  // the drop shadow needs only the silhouette: legs, tail, body and head
  const sil = shadowParts.join('') + parts.map(([d, t]) => outline(d, t)).join('')
  const done = (): Drawn => ({ defs, body: wrap(s.join('')), shadow: wrap(sil) })
  if (headless) return done()

  // ---------------- a lion's mane (a shaggy ruff round the head and neck)
  if (lion) {
    const my = b.head[b.head.length - 1][0] - 6
    const mane: Station[] = [[100, my - 27, 5], [100, my - 20, 25], [100, my - 5, 30], [100, my + 10, 27], [100, my + 19, 10]]
    s.push(`<g transform="${headT}">` + path(tube(mane, { jag: 3.2, seed: 4, from: 0, to: 1, per: 8 }), `url(#${id}m2)`, OUT, 1.3) + furStrokes(furPoints(mane, 60, 3, { fan: 1.4 }), 6, dark(c.back, 0.4), 1, 0.6) + '</g>')
    defs += `<radialGradient id="${id}m2" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="${light(c.back, 0.25)}"/><stop offset="0.7" stop-color="${c.back}"/><stop offset="1" stop-color="${dark(c.back, 0.45)}"/></radialGradient>`
    s.push(outline(headD, headT) + fill(headD, headT))
  }

  if (b.headOver && !lion) s.push(outline(headD, headT) + fill(headD, headT))
  // ---------------- the head (turns a little as a whole)
  const ear = b.ear
  const h: string[] = []
  const [ey, ex, er] = b.eye
  const hw = (y: number): number => widthAt(b.head, y)
  const nose = b.head[0][0]
  // a horse's mane runs down the top of its neck, with a forelock between the ears
  if (horse) {
    const mn: Station[] = [[100, b.ear.y - 1, 3.5], [101.5, 52, 5], [103.5, 60, 6.5], [104.5, 68, 7], [103.5, 76, 6], [101, 82, 2.5]]
    const hair = c.back
    h.push(`<path d="${tube(mn, { jag: 1.6, seed: 6, from: 0, to: 1 })}" fill="${hair}" stroke="${OUT}" stroke-width="0.9"/>`)
    h.push(line(Array.from({ length: 8 }, (_, i) => {
      const p = at(mn, 0.08 + i * 0.11, -0.3)
      return `M${f(p[0])} ${f(p[1])} q${f(3 + (i % 3))} 2 ${f(4 + (i % 2) * 2)} 6`
    }).join(''), light(hair, 0.25), 0.9, 'opacity="0.75"'))
  }
  // the pale muzzle, darker nose leather, ears, eyes (all on the head, clipped to it)
  const hov: string[] = []
  if (b.muzzle > 0) {
    const mz = st(b.head.filter(([y]) => y <= b.muzzle + 4).map(([y, w]) => [y, w * 0.86]))
    defs += `<linearGradient id="${id}z" gradientUnits="userSpaceOnUse" x1="0" y1="${f(nose)}" x2="0" y2="${f(b.muzzle + 3)}"><stop offset="0" stop-color="${horse ? dark(c.body, 0.35) : kind === 'cow' ? light(c.nose, 0.3) : light(c.belly, 0.1)}"/><stop offset="0.65" stop-color="${horse ? dark(c.body, 0.15) : kind === 'cow' ? light(c.nose, 0.45) : c.belly}"/><stop offset="1" stop-color="${horse || kind === 'cow' ? c.body : c.belly}" stop-opacity="0"/></linearGradient>`
    hov.push(`<path d="${tube(mz)}" fill="url(#${id}z)"/>`)
    // cheeks: the pale fur reaches back along the sides of the jaw
    if (kind === 'wolf' || feline || kind === 'fox') hov.push(both(`<ellipse cx="${f(100 - hw(ey + 6) * 0.85)}" cy="${f(ey + 6)}" rx="${f(hw(ey + 6) * 0.38)}" ry="5" fill="${c.belly}" opacity="0.75"/>`))
  }
  // the crown catches the light
  hov.push(`<ellipse cx="${f(100 - hw(ey + 8) * 0.3)}" cy="${f(ey + 7)}" rx="${f(hw(ey + 8) * 0.7)}" ry="${f(equine ? 14 : 9)}" fill="url(#${id}l)"/>`)
  // fur on the head lies back from the nose
  if (b.fur > 0) {
    const hp = furPoints(headSt, 26, 13, { from: 0.25, to: 0.95, fan: 1.2 })
    hov.push(furStrokes(hp.filter((p) => p.v > -0.2), b.fur * 0.6, dark(c.body, 0.42), 0.7, 0.45))
  }
  // a dark brow line and the dip between the eyes
  if (!croc && !b.face && !woolly) hov.push(both(line(`M${f(100 - ex + 1)} ${f(ey - 2.5)} Q${f(100 - ex * 0.4)} ${f(ey - 4.5)} 100 ${f(ey - 3)}`, dark(c.body, 0.4), 1, 'opacity="0.5"')))
  if (equine || kind === 'cow') {
    hov.push(line(`M100 ${f(ey + 3)} L100 ${f(nose + 14)}`, light(c.body, 0.3), 2.2, 'opacity="0.4"'))
    hov.push(both(line(`M${f(100 - 9)} ${f(ey - 2)} Q${f(100 - 8.5)} ${f(nose + 16)} ${f(100 - 6)} ${f(nose + 8)}`, dark(c.body, 0.4), 0.9, 'opacity="0.55"')))
  }
  if (m === 'stripes') for (let i = 0; i < 3; i++) hov.push(both(line(`M${f(100 - 2 - i * 3)} ${f(ey + 4 + i * 4)} q-3 2 -5 6`, c.mark, 1.6, 'opacity="0.85"')))
  if (kind === 'sheepdog') hov.push(path(tube([[100, nose - 1, 5], [100, 40, 4.6], [100, 48, 3], [100, 60, 4], [100, 76, 14]]), c.belly, 'none', 0))
  if (kind === 'panda' || kind === 'lemur') hov.push(both(`<ellipse cx="${f(100 - ex + 0.5)}" cy="${f(ey + 1)}" rx="${kind === 'panda' ? 6 : 4.6}" ry="${kind === 'panda' ? 7.4 : 5}" fill="${c.mark}" transform="rotate(28 ${f(100 - ex)} ${f(ey)})"/>`))
  if (kind === 'sloth') hov.push(`<ellipse cx="100" cy="${f(ey + 1)}" rx="10.5" ry="9" fill="${light(c.belly, 0.15)}"/>` + both(path(taper([[96, ey - 1], [93, ey + 0.5], [90, ey + 2], [86, ey + 5]], 4.6, 2.4), c.mark, 'none', 0)))
  if (kind === 'giraffe') for (let i = 0; i < 9; i++) hov.push(both(`<path d="M${f(94 - (i % 2) * 2.4)} ${f(33 + i * 5.6)} l4 0.6 l1 3.4 l-3.6 1.4 l-3.6 -1.8 Z" fill="${c.mark}" opacity="0.9"/>`))
  if (kind === 'skunk') hov.push(path(taper([[100, 38], [100, 46], [100, 54], [100, 66]], 1.6, 8), c.mark, 'none', 0))
  // a raccoon's black mask, pale above and below
  if (kind === 'raccoon') hov.push(both(path(taper([[98.5, 44], [94, 46.5], [89, 49], [83, 55]], 7, 9), c.mark, 'none', 0) + line('M97 41 Q91 42 85 48', c.belly, 2.4, 'opacity="0.9"')))
  if (m === 'patches' && kind !== 'pig') hov.push(both(path(tube([[90, ey - 8, 2], [87, ey, 7], [88, ey + 9, 8], [91, ey + 17, 5]], { jag: 0.8, seed: 3 }), kind === 'house-cat' ? c.back : c.mark, 'none', 0)))
  // a badger's face: white, with a black band through each eye
  if (kind === 'badger') {
    hov.push(`<use href="#${id}H" fill="#ece6d8"/>`)
    hov.push(both(path(taper([[97, 34], [92, 44], [90, 56], [87, 72]], 4, 11), '#1c1816', 'none', 0)))
  }
  if (m === 'blaze') hov.push(path(`M100 ${f(ey + 5)} Q${f(97)} ${f(ey)} ${f(98.2)} ${f(ey - 6)} Q${f(98.6)} ${f(nose + 9)} ${f(97.2)} ${f(nose + 4)} Q100 ${f(nose + 2.5)} ${f(102.8)} ${f(nose + 4)} Q${f(101.4)} ${f(nose + 9)} ${f(101.8)} ${f(ey - 6)} Q${f(103)} ${f(ey)} 100 ${f(ey + 5)} Z`, '#f2eee6', 'none', 0))
  if (croc) {
    hov.push(`<use href="#${id}H" fill="url(#${id}s)"/>`)
    hov.push(line(`M100 ${f(nose + 6)} L100 ${f(ey - 4)}`, dark(c.body, 0.3), 0.9, 'opacity="0.6"'))
  }
  // light along the front edges of the face (not where the head runs into the neck)
  defs += `<clipPath id="${clip}f"><rect x="0" y="0" width="200" height="${f(neck[1] - 12)}"/></clipPath>`
  hov.push(`<g clip-path="url(#${clip}f)"><use href="#${id}H" fill="none" stroke="${light(c.body, 0.4)}" stroke-width="2" opacity="0.5" transform="translate(1.4 1.6)"/></g>`)
  h.push(`<g clip-path="url(#${clip}h)">${hov.join('')}</g>`)

  // nose leather at the very front
  if (kind === 'boar') {
    h.push(`<ellipse cx="100" cy="${f(nose + 2)}" rx="${f(b.nose)}" ry="${f(b.nose * 0.62)}" fill="${c.nose}" stroke="${OUT}" stroke-width="0.8"/>` + both(`<ellipse cx="97.6" cy="${f(nose + 2.2)}" rx="1.1" ry="1.6" fill="${OUT}"/>`))
    // tusks curling up and out from the jaw
    h.push(both(path(`M${f(100 - 6)} ${f(nose + 9)} Q${f(100 - 13)} ${f(nose + 8)} ${f(100 - 12.5)} ${f(nose - 1)} Q${f(100 - 10.5)} ${f(nose + 5.5)} ${f(100 - 5.5)} ${f(nose + 11.5)} Z`, '#efe6d0', OUT, 0.7)))
  } else if (b.face === 'cow') {
    h.push(path(`M${f(100 - 6.4)} ${f(nose + 4)} Q${f(100 - 7)} ${f(nose)} 100 ${f(nose - 0.6)} Q${f(100 + 7)} ${f(nose)} ${f(100 + 6.4)} ${f(nose + 4)} Q100 ${f(nose + 8.5)} ${f(100 - 6.4)} ${f(nose + 4)} Z`, c.nose, OUT, 0.7) + both(`<ellipse cx="${f(100 - 3.8)}" cy="${f(nose + 3)}" rx="1.3" ry="1.8" fill="${OUT}" transform="rotate(-24 ${f(100 - 3.8)} ${f(nose + 3)})"/>`) + `<ellipse cx="98" cy="${f(nose + 1)}" rx="2.4" ry="0.8" fill="#fff" opacity="0.35"/>`)
    // the curly poll between the horns
    h.push(path(tube([[100, ear.y - 7, 3], [100, ear.y - 2, 7], [100, ear.y + 4, 6], [100, ear.y + 8, 2]], { jag: 1.5, seed: 5, from: 0, to: 1 }), m === 'patches' ? c.body : dark(c.body, 0.14), dark(c.body, 0.55), 0.8))
  } else if (b.face === 'pig') {
    h.push(both(line(`M${f(100 - 7)} ${f(nose + 9)} Q100 ${f(nose + 11.5)} 100 ${f(nose + 11.5)} M${f(100 - 7.6)} ${f(nose + 13)} Q100 ${f(nose + 15.5)} 100 ${f(nose + 15.5)}`, dark(c.body, 0.35), 0.8, 'opacity="0.55"')))
    h.push(`<ellipse cx="100" cy="${f(nose + 1.6)}" rx="${b.nose + 0.6}" ry="4.4" fill="${c.nose}" stroke="${OUT}" stroke-width="0.9"/><ellipse cx="98" cy="${f(nose - 0.4)}" rx="3" ry="1" fill="#fff" opacity="0.35"/>` + both(`<ellipse cx="97.4" cy="${f(nose + 1.8)}" rx="1.1" ry="1.7" fill="${OUT}"/>`))
  } else if (b.face === 'nostrils' || horse) {
    h.push(both(`<ellipse cx="${f(100 - 3.6)}" cy="${f(nose + 3.6)}" rx="1.4" ry="2.2" fill="${OUT}" opacity="0.85" transform="rotate(-18 ${f(100 - 3.6)} ${f(nose + 3.6)})"/>`))
  } else if (croc) {
    h.push(both(`<circle cx="98" cy="${f(nose + 3)}" r="1.1" fill="${OUT}"/>`))
    // teeth along the jaw line
    h.push(both(Array.from({ length: 6 }, (_, i) => {
      const y = nose + 8 + i * 6.5
      const x = 100 - hw(y) - 0.4
      return `<path d="M${f(x + 1)} ${f(y)} L${f(x - 1.6)} ${f(y + 1.4)} L${f(x + 1)} ${f(y + 2.8)} Z" fill="#f0ead8" stroke="${OUT}" stroke-width="0.3"/>`
    }).join('')))
  } else {
    const nw = b.nose
    const ny = nose + (feline ? 2.6 : 1.4)
    const leather = kind === 'cat' ? light(c.nose, 0.1) : c.nose
    // a goat's beard shows past its chin
    if (kind === 'goat') h.push(path(`M${f(100 - 3)} ${f(nose + 2)} Q${f(100 - 3)} ${f(nose - 5)} 100 ${f(nose - 11)} Q${f(100 + 3)} ${f(nose - 5)} ${f(100 + 3)} ${f(nose + 2)} Z`, c.belly, OUT, 0.8) + line(`M99 ${f(nose - 1)} L99.6 ${f(nose - 7)} M101 ${f(nose - 1)} L100.6 ${f(nose - 6)}`, dark(c.belly, 0.4), 0.6))
    h.push(path(`M${f(100 - nw)} ${f(ny)} Q${f(100 - nw)} ${f(ny - nw * 0.6)} 100 ${f(ny - nw * 0.62)} Q${f(100 + nw)} ${f(ny - nw * 0.6)} ${f(100 + nw)} ${f(ny)} Q${f(100 + nw * 0.4)} ${f(ny + nw * 0.75)} 100 ${f(ny + nw * 0.9)} Q${f(100 - nw * 0.4)} ${f(ny + nw * 0.75)} ${f(100 - nw)} ${f(ny)} Z`, leather, OUT, 0.6))
    h.push(`<ellipse cx="${f(100 - nw * 0.3)}" cy="${f(ny - nw * 0.25)}" rx="${f(nw * 0.28)}" ry="${f(nw * 0.16)}" fill="#ffffff" opacity="0.35"/>`)
    if (b.whiskers) h.push(both(line(Array.from({ length: 3 }, (_, i) => `M${f(100 - nw - 1)} ${f(ny + 2 + i * 1.6)} q-6 ${f(-1 + i * 1.5)} -${f(12 + i * 2)} ${f(-2 + i * 3)}`).join(''), light(c.belly, 0.5), 0.5, 'opacity="0.75"')))
  }
  // ears (upright ears seen from above are foreshortened wedges; a hound's hang down its cheeks)
  const innerEar = kind === 'rat' || kind === 'rabbit' || kind === 'pig' ? '#d89a90' : dark(c.belly, 0.25)
  if (ear.kind === 'point' || ear.kind === 'cat') {
    const sz = ear.size
    const x = 100 - ear.x
    const y = ear.y
    const tipX = x - sz * (horse ? 0.1 : ear.kind === 'cat' ? 0.25 : 0.35)
    const tipY = y - sz * (horse ? 1.15 : 0.95)
    const round = ear.kind === 'cat' ? 0.25 : 0
    h.push(both(path(`M${f(x - sz * 0.45)} ${f(y + sz * 0.2)} Q${f(tipX - sz * round)} ${f(tipY + sz * round)} ${f(tipX)} ${f(tipY)} Q${f(x + sz * 0.3)} ${f(tipY + sz * 0.4)} ${f(x + sz * 0.5)} ${f(y + sz * 0.1)} Z`, dark(c.body, 0.12), OUT, 0.9) + path(`M${f(x - sz * 0.15)} ${f(y)} Q${f(tipX)} ${f(tipY + sz * 0.45)} ${f(tipX + sz * 0.1)} ${f(tipY + sz * 0.35)} Q${f(x + sz * 0.2)} ${f(tipY + sz * 0.55)} ${f(x + sz * 0.25)} ${f(y)} Z`, innerEar, 'none', 0)))
  } else if (ear.kind === 'round') {
    h.push(both(`<circle cx="${f(100 - ear.x)}" cy="${f(ear.y)}" r="${f(ear.size)}" fill="${kind === 'panda' ? c.mark : dark(c.body, 0.15)}" stroke="${OUT}" stroke-width="0.9"/><circle cx="${f(100 - ear.x + 0.4)}" cy="${f(ear.y - 0.6)}" r="${f(ear.size * 0.55)}" fill="${kind === 'panda' ? light(c.mark, 0.12) : innerEar}"/>`))
  } else if (ear.kind === 'side') {
    // a leaf-shaped ear held out sideways, tipped a little back
    const [x, y, sz] = [100 - ear.x, ear.y, ear.size]
    const lug = (k: number): string => `M${f(x + 2)} ${f(y - sz * 0.16 * k)} Q${f(x - sz * 0.5)} ${f(y - sz * 0.42 * k)} ${f(x - sz * (0.25 + 0.75 * k))} ${f(y + sz * 0.16)} Q${f(x - sz * 0.42)} ${f(y + sz * 0.5 * k)} ${f(x + 2)} ${f(y + sz * 0.22 * k)} Z`
    h.push(both(path(lug(1), dark(skin, 0.1), OUT, 0.9) + path(lug(0.6), woolly ? '#b88a7e' : innerEar, 'none', 0)))
  } else if (ear.kind === 'long') {
    // long ears: a donkey's stand up and forward, a rabbit's lie back over its shoulders
    const [x, y, L] = [100 - ear.x, ear.y, ear.size]
    const e = Math.abs(L) * (L > 0 ? 0.2 : 0.17)
    const tx = x - Math.abs(L) * (L > 0 ? 0.5 : 0.22)
    const tip: Pt = [tx, y - L * (L > 0 ? 0.8 : 1)]
    const lug = (k: number): string => path(tube([[x, y, e * 0.7 * k], [x + (tx - x) * 0.35, y - L * 0.3, e * k], [x + (tx - x) * 0.75, y - L * 0.62, e * 0.85 * k], [tip[0], y + (tip[1] - y) * (0.8 + 0.2 * k), 0.6]]), k === 1 ? dark(c.body, 0.1) : innerEar, k === 1 ? OUT : 'none', k === 1 ? 0.9 : 0)
    h.push(both(lug(1) + lug(L > 0 ? 0.55 : 0.3) + (L > 0 ? `<circle cx="${f(tip[0])}" cy="${f(tip[1] + 1)}" r="1.8" fill="${c.back}"/>` : '')))
  } else if (ear.kind === 'flop') {
    const x = 100 - ear.x
    const y = ear.y
    h.push(both(path(`M${f(x + 2)} ${f(y - 3)} Q${f(x - 7)} ${f(y - 3)} ${f(x - 6.5)} ${f(y + ear.size * 0.8)} Q${f(x - 4)} ${f(y + ear.size * 1.3)} ${f(x + 1)} ${f(y + ear.size * 0.9)} Q${f(x + 3)} ${f(y + 3)} ${f(x + 2)} ${f(y - 3)} Z`, c.back, OUT, 0.9)))
  }
  // a donkey's short stiff mane, a sheep's woolly topknot
  if (kind === 'donkey') h.push(path(tube([[100, 45, 2.4], [100, 52, 4], [100, 62, 4], [100, 74, 3.4], [100, 82, 1.4]], { jag: 1.2, seed: 6, from: 0, to: 1 }), c.back, OUT, 0.8))
  if (kind === 'giraffe') {
    // a short upright mane down the neck, and two knobbed horns
    h.push(path(tube([[100, 34, 1.4], [100, 44, 2.4], [100, 60, 2.4], [100, 78, 1.2]], { jag: 0.8, seed: 6, from: 0, to: 1 }), dark(c.mark, 0.2), OUT, 0.6))
    h.push(both(line(`M97 ${f(ear.y + 1)} L95 ${f(ear.y - 8)}`, OUT, 4) + line(`M97 ${f(ear.y + 1)} L95 ${f(ear.y - 8)}`, c.body, 2.4) + `<circle cx="95" cy="${f(ear.y - 8)}" r="2.4" fill="${c.nose}"/>`))
  }
  if (woolly) h.push(path(cloud([[100, 42, 5], [100, 48, 9], [100, 55, 11], [100, 62, 8]], 6), `url(#${id}g)`, OUT, 1))
  // horns and antlers rise from the crown
  const hr = hw(ear.y) + 2
  if (o.horns === 'antlers') {
    const tine = kind === 'deer' || c.claw === '#2a2420' ? '#d8c8a4' : light(c.claw, 0.5)
    const y = ear.y + 1
    h.push(both(line(`M${f(100 - 4)} ${f(y)} Q${f(100 - hr - 8)} ${f(y + 2)} ${f(100 - hr - 22)} ${f(y - 12)} M${f(100 - hr - 6)} ${f(y + 0.5)} l-3 -9 M${f(100 - hr - 13)} ${f(y - 3)} l1 -10 M${f(100 - hr - 18)} ${f(y - 7)} l-7 -4 M${f(100 - hr - 18)} ${f(y - 7)} l-1 -10`, OUT, 3.6) + line(`M${f(100 - 4)} ${f(y)} Q${f(100 - hr - 8)} ${f(y + 2)} ${f(100 - hr - 22)} ${f(y - 12)} M${f(100 - hr - 6)} ${f(y + 0.5)} l-3 -9 M${f(100 - hr - 13)} ${f(y - 3)} l1 -10 M${f(100 - hr - 18)} ${f(y - 7)} l-7 -4 M${f(100 - hr - 18)} ${f(y - 7)} l-1 -10`, tine, 2.2)))
  } else if (o.horns === 'unicorn') {
    // one long spiralled horn from the brow, pointing ahead past the nose
    const y0 = ear.y - 2
    const y1 = b.head[0][0] - 10
    h.push(path(`M${f(100 - 3.2)} ${f(y0)} L100 ${f(y1)} L${f(100 + 3.2)} ${f(y0)} Z`, '#f0e4c0', OUT, 0.8))
    h.push(line(Array.from({ length: 5 }, (_, i) => `M${f(100 - 2.6 + i * 0.45)} ${f(y0 - (i + 1) * (y0 - y1) / 6.5)} l${f(5.2 - i * 0.9)} -2`).join(' '), dark('#f0e4c0', 0.35), 0.7))
  } else if (o.horns === 'curled') {
    // a ram's: out from the crown, back and round beside the cheek, ridged all the way
    const y = ear.y - 1
    const turn2 = Array.from({ length: 17 }, (_, i): Pt => {
      const a = -0.6 - (i / 16) * 5.2
      const rr = 11.5 - (i / 16) * 6.5
      return [100 - hr - 6 + Math.cos(a) * rr, y + 1 + Math.sin(a) * rr]
    })
    const crown = [[96, y - 3], ...turn2] as Pt[]
    h.push(both(path(taperPts(crown, 9, 1.6), '#c8b48c', OUT, 0.9) + line(turn2.slice(1, 13).map((p, i) => { const q = turn2[i + 2]; const [dx, dy] = [q[0] - p[0], q[1] - p[1]]; const l = Math.hypot(dx, dy) || 1; const w = 3.4 - i * 0.22; return `M${f(p[0] - (dy / l) * w)} ${f(p[1] + (dx / l) * w)} L${f(p[0] + (dy / l) * w)} ${f(p[1] - (dx / l) * w)}` }).join(''), dark('#c8b48c', 0.45), 0.8)))
  } else if (o.horns === 'swept') {
    // a goat's: up from the brow and back over the neck, spreading
    const y = ear.y - 5
    const c4: [Pt, Pt, Pt, Pt] = [[96.5, y], [92, y + 6], [87, y + 16], [79, y + 25]]
    h.push(both(path(taper(c4, 7.4, 1.4), '#6e5e48', OUT, 0.9) + line([0.2, 0.36, 0.52, 0.68].map((t) => { const p = cubic(c4, t); const w = 2.3 - t * 1.6; return `M${f(p[0] - w)} ${f(p[1] - w * 0.6)} L${f(p[0] + w)} ${f(p[1] + w * 0.6)}` }).join(''), dark('#6e5e48', 0.5), 0.7)))
  } else if (o.horns === 'horns') {
    const y = ear.y - 2
    h.push(both(path(taper([[100 - hr * 0.4, y + 2], [100 - hr - 6, y + 3], [100 - hr - 10, y - 4], [100 - hr - 7, y - 11]], 5, 1.2), '#d8ccb0', OUT, 0.8) + line(`M${f(100 - hr - 2)} ${f(y + 1)} l0 2.5 M${f(100 - hr - 6)} ${f(y)} l0 2.5`, dark('#d8ccb0', 0.4), 0.6)))
  }
  // eyes on the front of the skull (a horse's set on the sides), each with a glint
  const eyeCol = o.glow === true ? '#ff6a1a' : c.eye
  const slit = feline || croc
  const eyeOne = (): string => {
    const x = 100 - ex
    let e = ''
    if (o.glow === true) e += `<circle cx="${f(x)}" cy="${f(ey)}" r="${f(er * 2.6)}" fill="${eyeCol}" opacity="0.32"/>`
    if (croc) e += `<ellipse cx="${f(x)}" cy="${f(ey + 0.6)}" rx="${f(er * 1.7)}" ry="${f(er * 1.5)}" fill="${dark(c.body, 0.1)}" stroke="${OUT}" stroke-width="0.8"/>`
    e += `<ellipse cx="${f(x)}" cy="${f(ey)}" rx="${f(er * 1.25)}" ry="${f(er * 0.8)}" fill="${OUT}"/>`
    e += `<ellipse cx="${f(x)}" cy="${f(ey)}" rx="${f(er)}" ry="${f(er * 0.62)}" fill="${eyeCol}"/>`
    e += slit ? `<ellipse cx="${f(x)}" cy="${f(ey)}" rx="${f(er * 0.22)}" ry="${f(er * 0.6)}" fill="${OUT}"/>` : `<circle cx="${f(x)}" cy="${f(ey)}" r="${f(er * 0.42)}" fill="${OUT}"/>`
    e += `<circle cx="${f(x - er * 0.35)}" cy="${f(ey - er * 0.25)}" r="${f(Math.max(0.5, er * 0.22))}" fill="#ffffff" opacity="0.85"/>`
    return e
  }
  h.push(both(eyeOne()))
  // bridle on a saddled horse
  if (horse && o.saddle === true) {
    h.push(both(line(`M${f(100 - 8.5)} ${f(nose + 10)} L${f(100 - 10.5)} ${f(ey + 6)} L${f(100 - 4)} ${f(ear.y + 1)}`, '#3a2414', 1.4)))
    h.push(line(`M${f(100 - 7.8)} ${f(nose + 11)} L${f(100 + 7.8)} ${f(nose + 11)}`, '#3a2414', 1.4) + both(`<circle cx="${f(100 - 8.6)}" cy="${f(nose + 11)}" r="1.4" fill="#c8b070" stroke="${OUT}" stroke-width="0.4"/>`))
  }
  s.push(`<g transform="${headT}">${h.join('')}</g>`)
  return done()
}
