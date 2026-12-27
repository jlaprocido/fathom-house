// Progress keys: the whole save, compressed into text the player can keep. No DOM.
const Key = (() => {
  const PREFIX = 'FATHOM1-';
  const pipe = (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream));

  // A key can come from a stranger and its values end up in HTML, so markup characters are refused outright.
  const parse = text => JSON.parse(text, (k, v) => {
    if (/[<>&"`]/.test(k) || (typeof v === 'string' && /[<>&"`]/.test(v))) throw new Error('unsafe text');
    return v;
  });

  async function make(save) {
    const bytes = new Uint8Array(await pipe(JSON.stringify(save), new CompressionStream('deflate')).arrayBuffer());
    return PREFIX + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  }
  // Throws on anything damaged: deflate carries its own checksum.
  async function read(key) {
    key = key.replace(/\s/g, '');
    if (!key.startsWith(PREFIX) || key.length > 20000) throw new Error('not a key');
    const raw = atob(key.slice(PREFIX.length).replaceAll('-', '+').replaceAll('_', '/'));
    const save = parse(await pipe(Uint8Array.from(raw, c => c.charCodeAt(0)), new DecompressionStream('deflate')).text());
    if (!save?.meta || typeof save.meta !== 'object' || (save.run && save.run.v !== 3)) throw new Error('not a save');
    return save;
  }
  // Loading a key only ever adds to the records already here.
  function merge(mine, theirs, runners) {
    const top = (k, max = 1e9) => Math.max(mine[k], Math.min(max, Math.floor(Number(theirs[k])) || 0));
    const extra = Array.isArray(theirs.unlocked) ? theirs.unlocked : [];
    return { ...mine, runs: top('runs'), wins: top('wins'), best: top('best'), endings: ['walk', 'sit', 'fold'].filter(k => mine.endings?.includes(k) || (Array.isArray(theirs.endings) && theirs.endings.includes(k))), maxDepth: top('maxDepth', 8), helped: mine.helped || !!theirs.helped,
      unlocked: runners.filter(k => mine.unlocked.includes(k) || extra.includes(k)) };
  }
  return { make, read, merge, parse };
})();
if (typeof module !== 'undefined') module.exports = Key;
