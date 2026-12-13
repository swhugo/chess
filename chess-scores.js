// The leader board: Elo ratings of everybody who played online, saved by the server.
// You start at 100. A win gives 16 (25 against a higher rating), a loss takes 5 (10 against a lower
// rating), a draw changes nothing.
const Guard = require('./chess-guard');
const { tidy, sameKey, nameProblem } = require('./chess-names');

const WIN = 16, BIG_WIN = 25, LOSS = 5, BIG_LOSS = 10;
const cleanId = id => (/^[a-f0-9]{32}$/.test(id) ? id : '');

// players: everybody by their secret id; save(id) is called whenever one of them changes
function createScores(players, save) {
    const known = id => (Object.prototype.hasOwnProperty.call(players, id) ? players[id] : null);

    // ---------- names: nobody can have a rude one or somebody else's ----------
    const nameOf = id => { const p = known(id); return p && p.name && !nameProblem(p.name) ? p.name : ''; };
    function claim(id, wanted) {
        const name = tidy(wanted);
        const problem = nameProblem(name);
        if (problem) return { error: problem };
        if (Object.keys(players).some(other => other !== id && sameKey(players[other].name) === sameKey(name))) return { error: 'Somebody else already has this name.' };
        const p = known(id) || { elo: 100, games: 0, wins: 0 };
        players[id] = { ...p, name };
        save(id);
        return { name };
    }

    // ---------- bans for cheating: 1 week, then 2, then 3 ----------
    function banned(id) {
        const p = known(id);
        return p && p.until > Date.now() ? { until: p.until, strikes: p.strikes } : null;
    }
    function ban(id, name) {
        if (!id) return null;
        if (banned(id)) return banned(id); // a running ban does not count twice
        const p = known(id) || { name, elo: 100, games: 0, wins: 0 };
        p.strikes = (p.strikes || 0) + 1;
        p.until = Date.now() + Guard.banTime(p.strikes);
        players[id] = p;
        save(id);
        return banned(id);
    }
    // every player's own list of finished online games, newest first
    function note(me, other, winner, color, how, change) {
        if (!me.id) return;
        const p = known(me.id) || { name: me.name, elo: me.elo, games: 0, wins: 0 };
        const result = !winner ? 'draw' : winner === color ? 'won' : 'lost';
        p.history = [{ when: Date.now(), opponent: other.name, result, how, change }, ...(p.history || [])].slice(0, 100);
        players[me.id] = p;
        save(me.id);
    }
    const history = id => (known(id) && known(id).history) || [];

    // Counts a finished game for both players and returns their new ratings and the changes
    function settle(seats, winner, how) {
        const after = { w: seats.w.elo, b: seats.b.elo };
        const change = { w: 0, b: 0 };
        // playing against yourself (two tabs, two browsers or a second window on one device) does not count
        if (seats.w.id && seats.w.id === seats.b.id) return { after, change };
        if (seats.w.ip && seats.w.ip === seats.b.ip) {
            // no Elo, but the game still shows up in "My games"
            note(seats.w, seats.b, winner, 'w', how, 0);
            note(seats.b, seats.w, winner, 'b', how, 0);
            return { after, change };
        }
        ['w', 'b'].forEach(c => {
            const me = seats[c], other = seats[c === 'w' ? 'b' : 'w'];
            const before = known(me.id) ? known(me.id).elo : me.elo;
            after[c] = !winner ? before : winner === c ? before + (other.elo > me.elo ? BIG_WIN : WIN) : Math.max(0, before - (other.elo < me.elo ? BIG_LOSS : LOSS));
            change[c] = after[c] - before;
            if (!me.id) return;
            const old = known(me.id) || { games: 0, wins: 0 };
            players[me.id] = { ...old, name: nameOf(me.id) || me.name, elo: after[c], games: old.games + 1, wins: old.wins + (winner === c ? 1 : 0) };
            note(me, other, winner, c, how, change[c]);
        });
        return { after, change };
    }

    // Best first. The ids stay on the server: whoever knows one could play as that player.
    function top(id) {
        const list = Object.entries(players)
            .filter(([key, p]) => p.games && !banned(key)) // cheaters are not on the list while banned
            .map(([key, p]) => ({ name: nameOf(key) || 'Player', elo: p.elo, games: p.games, wins: p.wins, you: key === id }))
            .sort((a, b) => b.elo - a.elo || b.wins - a.wins);
        return { players: list.slice(0, 50), you: known(id) ? known(id).elo : null, ban: banned(id) };
    }

    return { known, nameOf, claim, settle, top, banned, ban, history };
}

module.exports = { createScores, cleanId };
