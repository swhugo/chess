// Which names are allowed. Only the server decides, so the page can't get around it.

// not allowed anywhere in a name, also not hidden inside a longer word
const ANYWHERE = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'porn', 'penis', 'vagina',
    'asshole', 'arsehole', 'dickhead', 'motherf', 'retard', 'hitler', 'nazi', 'rapist', 'idiot',
    'kuk', 'fitta', 'knull', 'javl', 'bajs', 'snopp', 'snippa', 'neger'];
// not allowed as a word of their own (inside other words they are fine, like "Cassandra")
const WORDS = ['ass', 'arse', 'sex', 'dick', 'cock', 'cum', 'tit', 'tits', 'boob', 'boobs', 'piss', 'crap', 'fag', 'fck', 'fuk',
    'pedo', 'kkk', 'hora', 'skit'];
// words the game uses itself
const TAKEN = ['player', 'you', 'randomplayer', 'yourfriend', 'white', 'black'];

// "fuuuck" is still the same word: every letter may be there more than once
const stretched = word => [...word].map(letter => letter + '+').join('');
const anywhere = new RegExp(ANYWHERE.map(stretched).join('|'));
const whole = new RegExp('^(' + WORDS.map(stretched).join('|') + ')$');

// numbers and signs that look like letters
const LOOKS_LIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };

function rude(name) {
    const plain = name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); // ä is read as a
    // once with the numbers read as letters ("sh1t"), once with them taken away ("dick1")
    return [plain.replace(/[013-578]/g, n => LOOKS_LIKE[n]), plain.replace(/\d/g, '')].some(text => {
        const words = text.split(/[^a-z]+/).filter(Boolean);
        const joined = words.join(''); // "f u c k"
        return anywhere.test(joined) || [...words, joined].some(word => whole.test(word));
    });
}

const tidy = name => String(name || '').normalize('NFC').trim().replace(/\s+/g, ' ');
// two names are the same if only capitals, spaces or . _ - are different
const sameKey = name => tidy(name).toLowerCase().replace(/[ ._-]/g, '');

// '' if the name can be used, else what is wrong with it
function nameProblem(name) {
    if (name.length < 2 || name.length > 20) return 'The name needs 2 to 20 letters.';
    // only our alphabet, so nobody can copy a name with letters that only look the same
    if (!/^[\p{Script=Latin}0-9 ._-]+$/u.test(name) || !/\p{L}/u.test(name)) return 'Use letters and numbers only.';
    if (rude(name)) return 'That name is not nice. Choose another one.';
    if (TAKEN.includes(sameKey(name))) return 'You cannot use that name.';
    return '';
}

module.exports = { tidy, sameKey, nameProblem };
