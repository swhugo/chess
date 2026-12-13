// Online chess: the rooms, the clocks and the moves. Used by the server on this computer
// (chess-server.js) and by the one on Cloudflare (worker.js), which decide where things are saved.
const Chess = require('./chess-rules');
const { createScores, cleanId } = require('./chess-scores');

// Returns action(name, body, ip) -> [status, answer]
function createLobby({ players, rooms, visits, savePlayer, saveRoom, dropRoom, saveDay, dropDay }) {
const Scores = createScores(players, savePlayer);

    const MAX_ROOMS = 500;
    const IDLE_MS = 24 * 60 * 60 * 1000; // a game nobody looked at for a day is removed
    const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    const random = count => Array.from(crypto.getRandomValues(new Uint8Array(count)));
    const newToken = () => random(16).map(n => n.toString(16).padStart(2, '0')).join('');

    function newCode() {
        let code;
        do code = random(5).map(n => LETTERS[n % LETTERS.length]).join('');
        while (rooms.has(code));
        return code;
    }

    // ---------- the chess clocks: the server keeps the time ----------
    const cleanMinutes = minutes => ([1, 3, 5, 10, 20, 30].includes(Number(minutes)) ? Number(minutes) : 0);
    const newClock = minutes => (minutes ? { w: minutes * 60000, b: minutes * 60000 } : null);
    // the clocks start after the first move
    const running = room => !!(room.clock && !room.result && room.history.length && room.players.w && room.players.b);
    function clockNow(room) {
        if (!room.clock) return null;
        const clock = { ...room.clock };
        const turn = room.game.turn;
        if (running(room)) clock[turn] = Math.max(0, clock[turn] - (Date.now() - room.since));
        return clock;
    }
    // a finished game goes on the leader board
    function finish(room) {
        const { after, change } = Scores.settle(room.players, room.winner, room.result);
        room.after = after;
        room.change = change;
    }
    // the rating comes from the leader board only, everybody new starts at 100
    function seat(body, ip) {
        const id = cleanId(body.id);
        const old = Scores.known(id);
        return { id, ip, name: Scores.nameOf(id) || 'Player', elo: old ? old.elo : 100, token: newToken() };
    }
    function checkTime(room) {
        const turn = room.game.turn;
        if (!running(room) || clockNow(room)[turn] > 0) return;
        room.clock[turn] = 0;
        room.result = 'time';
        room.winner = Chess.timeWinner(room.game.board, turn);
        finish(room);
        saveRoom(room);
    }

    // a new game with the one who asked for it in the seat "color"
    function newRoom(body, ip, color, minutes, open) {
        const now = Date.now();
        rooms.forEach((room, code) => {
            if (now - room.used <= IDLE_MS) return;
            rooms.delete(code);
            dropRoom(code);
        });
        if (rooms.size >= MAX_ROOMS) return [503, { error: 'Too many games right now. Try again later.' }];
        const room = { code: newCode(), game: Chess.start(), history: [], players: { w: null, b: null }, result: '', winner: '', rematch: '', used: now, open };
        room.minutes = minutes;
        room.clock = newClock(minutes);
        room.players[color] = seat(body, ip);
        rooms.set(room.code, room);
        saveRoom(room);
        return [200, { token: room.players[color].token, ...view(room, color) }];
    }

    // somebody who waits for a random player with the same timer and is still there
    function waiting(id, minutes) {
        const now = Date.now();
        return [...rooms.values()].find(room => {
            const there = room.players.w || room.players.b;
            return room.open && !(room.players.w && room.players.b) && room.minutes === minutes && now - room.used < 15000 && there.id !== id && !Scores.banned(there.id);
        });
    }

    const seen = new Map(); // who has the page open: id -> last sign of life

    // who was online, day by day (UTC): visits is { '2026-01-31': { ids: [short ids], most: 3 } },
    // "most" is how many were there at the same time. One week is kept.
    const DAY_MS = 24 * 60 * 60 * 1000;
    const dayOf = time => new Date(time).toISOString().slice(0, 10);
    function visit(id, now) {
        if (!id) return;
        const today = dayOf(now);
        const day = visits[today] || { ids: [], most: 0 };
        const short = id.slice(0, 12); // enough to tell players apart, useless for playing as them
        const isNew = !day.ids.includes(short) && day.ids.length < 5000;
        if (!isNew && seen.size <= day.most) return;
        visits[today] = { ids: isNew ? [...day.ids, short] : day.ids, most: Math.max(day.most, seen.size) };
        saveDay(today);
        Object.keys(visits).filter(old => old < dayOf(now - 6 * DAY_MS)).forEach(old => {
            delete visits[old];
            dropDay(old);
        });
    }
    // newest first: today and the six days before, as far as anybody was there
    const week = now => [0, 1, 2, 3, 4, 5, 6]
        .map(ago => ({ ago, day: dayOf(now - ago * DAY_MS) }))
        .filter(d => d.ago === 0 || visits[d.day])
        .map(d => ({ ...d, count: visits[d.day] ? visits[d.day].ids.length : 0, most: visits[d.day] ? visits[d.day].most : 0 }));

    function view(room, color) {
        const g = room.game;
        return {
            code: room.code, color, board: g.board, turn: g.turn, castle: g.castle, ep: g.ep, last: g.last,
            names: { w: room.players.w ? room.players.w.name : '', b: room.players.b ? room.players.b.name : '' },
            history: room.history,
            elos: { w: room.players.w ? room.players.w.elo : 0, b: room.players.b ? room.players.b.elo : 0 },
            result: room.result, winner: room.winner, rematch: room.rematch, clock: clockNow(room), open: !!room.open,
            draw: room.draw || '', asked: !!room.asked && room.asked[color] === room.history.length,
            after: room.result ? room.after[color] : null, change: room.result ? room.change[color] : 0
        };
    }

    const refused = ban => [403, { error: 'You are banned for cheating.', ban }];

    function action(name, body, ip) {
        const id = cleanId(body.id);
        // every open page says "I am here"; the answer is how many others are, and how many were each day
        if (name === 'online') {
            const now = Date.now();
            if (id) seen.set(id, now);
            seen.forEach((time, other) => { if (now - time > 25000) seen.delete(other); });
            visit(id, now);
            return [200, { others: seen.size - (seen.has(id) ? 1 : 0), days: week(now) }];
        }
        // a running game of this player, to go back to it after leaving the page
        if (name === 'mine') {
            const seatOf = room => ['w', 'b'].find(c => room.players[c] && room.players[c].id === id);
            const mine = [...rooms.values()].filter(room => {
                checkTime(room);
                // a stranger is not looked for any more once the page is gone
                return id && !room.result && seatOf(room) && !(room.open && !(room.players.w && room.players.b));
            }).sort((a, b) => b.used - a.used)[0];
            if (!mine) return [200, {}];
            const other = mine.players[seatOf(mine) === 'w' ? 'b' : 'w'];
            return [200, { code: mine.code, opponent: other ? other.name : '' }];
        }
        // without a name in the request: what am I called? With one: I want to be called that
        if (name === 'name') {
            if (!id) return [400, { error: 'Reload the page.' }];
            if (body.name === undefined) return [200, { name: Scores.nameOf(id) }];
            const answer = Scores.claim(id, body.name);
            return [answer.error ? 409 : 200, answer];
        }
        // the page found changed values in the browser
        if (name === 'cheat') return [200, { ban: Scores.ban(id, Scores.nameOf(id) || 'Player') }];
        if (name === 'games') return [200, { games: Scores.history(id), elo: Scores.known(id) ? Scores.known(id).elo : 100 }];
        if (name === 'create' || name === 'join' || name === 'random') {
            if (!id) return [400, { error: 'Reload the page.' }];
            if (Scores.banned(id)) return refused(Scores.banned(id));
        }
        if (name === 'create') return newRoom(body, ip, 'w', cleanMinutes(body.minutes), false);
        if (name === 'random') {
            // a game against a stranger always has a timer, so nobody waits for ever
            const minutes = cleanMinutes(body.minutes) || 10;
            const room = waiting(id, minutes);
            if (!room) return newRoom(body, ip, random(1)[0] % 2 ? 'w' : 'b', minutes, true);
            const color = room.players.w ? 'b' : 'w';
            room.used = Date.now();
            room.players[color] = seat(body, ip);
            saveRoom(room);
            return [200, { token: room.players[color].token, ...view(room, color) }];
        }

        if (name === 'leaders') return [200, Scores.top(id)];

        const room = rooms.get(String(body.code || '').toUpperCase());
        if (!room) return [404, { error: 'There is no game with this code.' }];
        room.used = Date.now();
        checkTime(room);
        const color = ['w', 'b'].find(c => room.players[c] && room.players[c].token === body.token);

        if (name === 'join') {
            if (color) return [200, { token: body.token, ...view(room, color) }];
            // the same player in a new tab (or after closing the page) gets the old seat back
            const own = ['w', 'b'].find(c => room.players[c] && room.players[c].id === id);
            if (own) return [200, { token: room.players[own].token, ...view(room, own) }];
            const free = ['w', 'b'].find(c => !room.players[c]);
            if (!free) return [409, { error: 'This game is already full.' }];
            room.players[free] = seat(body, ip);
            saveRoom(room);
            return [200, { token: room.players[free].token, ...view(room, free) }];
        }

        if (!color) return [403, { error: 'You are not a player in this game.' }];
        const both = room.players.w && room.players.b;
        if (name === 'state') return [200, view(room, color)];
        // stopped waiting: the game nobody joined is removed
        if (name === 'cancel') {
            if (!both) {
                rooms.delete(room.code);
                dropRoom(room.code);
            }
            return [200, {}];
        }
        if (name === 'move') {
            if (!both) return [409, { error: 'Wait for your friend to join.' }];
            if (room.result || room.game.turn !== color) return [409, { error: 'It is not your turn.' }];
            const me = room.players[color];
            if (Scores.banned(me.id)) return refused(Scores.banned(me.id));
            const next = Chess.play(room.game, body.from, body.to, body.promo);
            if (!next) {
                // the page never sends a move against the rules: somebody changed it
                room.clock = clockNow(room);
                room.result = 'cheat';
                room.winner = color === 'w' ? 'b' : 'w';
                finish(room);
                saveRoom(room);
                return refused(Scores.ban(me.id, me.name));
            }
            room.clock = clockNow(room);
            room.since = Date.now();
            if (room.draw !== color) room.draw = ''; // moving on says no to an offer
            room.history.push(Chess.notation(room.game, body.from, body.to, body.promo));
            room.game = next;
            room.result = Chess.result(next);
            room.winner = room.result === 'checkmate' ? color : '';
            if (room.result) finish(room);
            saveRoom(room);
            return [200, view(room, color)];
        }
        // a draw needs both: one offers, the other one accepts
        if (name === 'draw') {
            if (!both || room.result) return [200, view(room, color)];
            const offered = room.draw && room.draw !== color;
            if (offered && body.answer !== 'decline') {
                room.clock = clockNow(room);
                room.result = 'agreed';
                room.winner = room.draw = '';
                finish(room);
            } else if (offered) {
                room.draw = '';
            } else if (body.answer === 'offer' && (room.asked || {})[color] !== room.history.length) {
                // only one offer per move, so nobody can nag
                room.draw = color;
                room.asked = { ...room.asked, [color]: room.history.length };
            }
            saveRoom(room);
            return [200, view(room, color)];
        }
        if (name === 'resign') {
            if (both && !room.result) {
                room.clock = clockNow(room);
                room.result = 'resign';
                room.winner = color === 'w' ? 'b' : 'w';
                finish(room);
                saveRoom(room);
            }
            return [200, view(room, color)];
        }
        if (name === 'rematch') {
            if (!room.result) return [409, { error: 'The game is still running.' }];
            if (room.rematch && room.rematch !== color) {
                // both want to play again: the colours are swapped
                room.players = { w: room.players.b, b: room.players.w };
                ['w', 'b'].forEach(c => { room.players[c].elo = room.after[c === 'w' ? 'b' : 'w']; });
                room.game = Chess.start();
                room.history = [];
                room.clock = newClock(room.minutes);
                room.result = room.winner = room.rematch = room.draw = '';
            room.asked = null;
                saveRoom(room);
                return [200, view(room, color === 'w' ? 'b' : 'w')];
            }
            room.rematch = color;
            saveRoom(room);
            return [200, view(room, color)];
        }
        return [404, { error: 'Unknown request.' }];
    }

    return action;
}

module.exports = { createLobby };
