// Online chess: the rooms, the clocks and the moves. Used by the server on this computer
// (chess-server.js) and by the one on Cloudflare (worker.js), which decide where things are saved.
const Chess = require('./chess-rules');
const { createScores, cleanId } = require('./chess-scores');

// Returns action(name, body, ip) -> [status, answer]
function createLobby({ players, rooms, savePlayer, saveRoom, dropRoom }) {
const Scores = createScores(players, savePlayer);

    const MAX_ROOMS = 500;
    const IDLE_MS = 24 * 60 * 60 * 1000; // a game nobody looked at for a day is removed
    const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    const cleanName = name => String(name || '').trim().slice(0, 20) || 'Player';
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
        return { id, ip, name: cleanName(body.name), elo: old ? old.elo : 100, token: newToken() };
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

    function view(room, color) {
        const g = room.game;
        return {
            code: room.code, color, board: g.board, turn: g.turn, castle: g.castle, ep: g.ep, last: g.last,
            names: { w: room.players.w ? room.players.w.name : '', b: room.players.b ? room.players.b.name : '' },
            history: room.history,
            elos: { w: room.players.w ? room.players.w.elo : 0, b: room.players.b ? room.players.b.elo : 0 },
            result: room.result, winner: room.winner, rematch: room.rematch, clock: clockNow(room), open: !!room.open,
            after: room.result ? room.after[color] : null, change: room.result ? room.change[color] : 0
        };
    }

    const refused = ban => [403, { error: 'You are banned for cheating.', ban }];

    function action(name, body, ip) {
        const id = cleanId(body.id);
        // every open page says "I am here"; the answer is how many others are
        if (name === 'online') {
            const now = Date.now();
            if (id) seen.set(id, now);
            seen.forEach((time, other) => { if (now - time > 25000) seen.delete(other); });
            return [200, { others: seen.size - (seen.has(id) ? 1 : 0) }];
        }
        // the page found changed values in the browser
        if (name === 'cheat') return [200, { ban: Scores.ban(id, cleanName(body.name)) }];
        if (name === 'games') return [200, { games: Scores.history(id) }];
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
            room.history.push(Chess.notation(room.game, body.from, body.to, body.promo));
            room.game = next;
            room.result = Chess.result(next);
            room.winner = room.result === 'checkmate' ? color : '';
            if (room.result) finish(room);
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
                room.result = room.winner = room.rematch = '';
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
