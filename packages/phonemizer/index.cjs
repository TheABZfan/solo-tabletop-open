exports.phonemize = async (text, language) => (await import('./index.js')).phonemize(text, language)
exports.list_voices = async (language) => (await import('./index.js')).list_voices(language)
