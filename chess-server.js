// Online chess: the games are kept in memory on the server; both players ask for the newest state.
const crypto = require('crypto');
const os = require('os');
const Chess = require('./chess-rules');
const Scores = require('./chess-scores');

const rooms = new Map();
const MAX_ROOMS = 500;
const IDLE_MS = 24 * 60 * 60 * 1000; // a game nobody looked at for a day is removed
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const send = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
};
const cleanName = name => String(name || '').trim().slice(0, 20) || 'Player';
const newToken = () => crypto.randomBytes(16).toString('hex');

function newCode() {
    let code;
    do code = Array.from({ length: 5 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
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
    const id = Scores.cleanId(body.id);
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
}

function view(room, color) {
    const g = room.game;
    return {
        code: room.code, color, board: g.board, turn: g.turn, castle: g.castle, ep: g.ep, last: g.last,
        names: { w: room.players.w ? room.players.w.name : '', b: room.players.b ? room.players.b.name : '' },
        history: room.history,
        elos: { w: room.players.w ? room.players.w.elo : 0, b: room.players.b ? room.players.b.elo : 0 },
        result: room.result, winner: room.winner, rematch: room.rematch, clock: clockNow(room),
        after: room.result ? room.after[color] : null, change: room.result ? room.change[color] : 0
    };
}

const refused = ban => [403, { error: 'You are banned for cheating.', ban }];

function action(name, body, ip) {
    const id = Scores.cleanId(body.id);
    // the page found changed values in the browser
    if (name === 'cheat') return [200, { ban: Scores.ban(id, cleanName(body.name)) }];
    if (name === 'games') return [200, { games: Scores.history(id) }];
    if (name === 'create' || name === 'join') {
        if (!id) return [400, { error: 'Reload the page.' }];
        if (Scores.banned(id)) return refused(Scores.banned(id));
    }
    if (name === 'create') {
        const now = Date.now();
        rooms.forEach((room, code) => { if (now - room.used > IDLE_MS) rooms.delete(code); });
        if (rooms.size >= MAX_ROOMS) return [503, { error: 'Too many games right now. Try again later.' }];
        const room = { code: newCode(), game: Chess.start(), history: [], players: { w: null, b: null }, result: '', winner: '', rematch: '', used: now };
        room.minutes = cleanMinutes(body.minutes);
        room.clock = newClock(room.minutes);
        room.players.w = seat(body, ip);
        rooms.set(room.code, room);
        return [200, { token: room.players.w.token, ...view(room, 'w') }];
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
        return [200, { token: room.players[free].token, ...view(room, free) }];
    }

    if (!color) return [403, { error: 'You are not a player in this game.' }];
    const both = room.players.w && room.players.b;
    if (name === 'state') return [200, view(room, color)];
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
            return refused(Scores.ban(me.id, me.name));
        }
        room.clock = clockNow(room);
        room.since = Date.now();
        room.history.push(Chess.notation(room.game, body.from, body.to, body.promo));
        room.game = next;
        room.result = Chess.result(next);
        room.winner = room.result === 'checkmate' ? color : '';
        if (room.result) finish(room);
        return [200, view(room, color)];
    }
    if (name === 'resign') {
        if (both && !room.result) {
            room.clock = clockNow(room);
            room.result = 'resign';
            room.winner = color === 'w' ? 'b' : 'w';
            finish(room);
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
            return [200, view(room, color === 'w' ? 'b' : 'w')];
        }
        room.rematch = color;
        return [200, view(room, color)];
    }
    return [404, { error: 'Unknown request.' }];
}

// one name for every address of this computer
function device(req) {
    // on Render every request comes through their computers, which pass on the player's address in a header
    const passedOn = process.env.RENDER && (req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim());
    if (passedOn) return String(passedOn);
    const ip = String(req.socket.remoteAddress).replace(/^::ffff:/, '');
    const own = Object.values(os.networkInterfaces()).flat().some(a => a.address === ip);
    return own || ip === '::1' || ip.startsWith('127.') ? 'this computer' : ip;
}

// Answers requests under /api/chess/
function handle(req, res, pathname, port) {
    const name = pathname.slice('/api/chess/'.length);
    if (req.method === 'GET' && name === 'info') {
        // addresses under which friends in the same Wi-Fi reach this computer
        const addresses = Object.values(os.networkInterfaces()).flat()
            .filter(a => a.family === 'IPv4' && !a.internal)
            .map(a => `http://${a.address}:${port}`);
        return send(res, 200, { addresses });
    }
    if (req.method !== 'POST' || !String(req.headers['content-type']).startsWith('application/json')) return send(res, 405, { error: 'Not allowed.' });
    let text = '';
    req.on('data', chunk => {
        text += chunk;
        if (text.length > 1000) req.destroy();
    });
    req.on('end', () => {
        let body;
        try { body = JSON.parse(text) || {}; } catch (error) { return send(res, 400, { error: 'Bad request.' }); }
        const [status, data] = action(name, body, device(req));
        send(res, status, data);
    });
}

module.exports = { handle };
