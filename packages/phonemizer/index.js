// The real module's address is set by src/main/phonemizer.ts once it is on this computer.
let real = null
export async function phonemize(text, language) {
  const from = globalThis.__tabletopPhonemizer
  if (!from) throw new Error('The narrator voice is not downloaded yet.')
  real ??= await import(from)
  return real.phonemize(text, language)
}
export async function list_voices(language) {
  real ??= await import(globalThis.__tabletopPhonemizer)
  return real.list_voices(language)
}
