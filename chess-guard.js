// Protection against cheating, the same idea as in the math app (script.js): stored values carry a
// check number, and whoever changes them is banned for 1, then 2, then 3 weeks. Used by page and server.
((root) => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const HS_SALT = 'm4th3-s4lz-7Qx!';
    function checksum(text) {
        // cyrb53-Hash
        let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        for (let i = 0; i < text.length; i++) {
            const ch = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    }
    const sign = value => value + '.' + checksum(HS_SALT + value + HS_SALT);
    const unsign = stored => {
        if (typeof stored !== 'string') return null;
        const value = stored.slice(0, stored.lastIndexOf('.'));
        return sign(value) === stored ? value : null;
    };
    const banTime = strikes => [7, 14, 21][Math.min(Math.max(strikes, 1), 3) - 1] * DAY_MS;

    const api = { sign, unsign, banTime };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.ChessGuard = api;
})(this);
