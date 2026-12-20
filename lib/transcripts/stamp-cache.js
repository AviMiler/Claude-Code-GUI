/** A small keyed cache whose entries are good only while their stamp (file mtime + size) is unchanged; the oldest entry goes first. */

/** @param {number} max entries kept @returns {{get:(key:string, stamp:string)=>any, set:(key:string, stamp:string, value:any)=>void}} */
function createStampCache(max) {
  const entries = new Map(); // key -> { stamp, value }, in insertion order
  return {
    /** @returns {any} the value stored for key when its stamp is the same, else undefined */
    get(key, stamp) {
      const entry = entries.get(key);
      return entry && entry.stamp === stamp ? entry.value : undefined;
    },
    set(key, stamp, value) {
      entries.delete(key);
      entries.set(key, { stamp, value });
      if (entries.size > max) entries.delete(entries.keys().next().value);
    },
  };
}

module.exports = { createStampCache };
