// The computer opponents. They search ahead (iterative deepening with alpha-beta and a memory of positions)
// and judge a position by the pieces and the squares they stand on.
(function (root) {
    const Chess = typeof module !== 'undefined' && module.exports ? require('./chess-rules') : root.Chess;

    // Bots named for fun: they are all the same computer program, not the real people.
    // The rating says how strong a bot is compared with the others here; it is not a measured Elo.
    // depth: moves it looks ahead at most, time: milliseconds it may think,
    // noise: how inexactly it judges, blunder: how often it just plays any move
    const BOTS = [
        { elo: 400, name: 'MrBeast', depth: 1, time: 200, noise: 120, blunder: 0.45 },
        { elo: 700, name: 'Taylor Swift', depth: 1, time: 300, noise: 100, blunder: 0.2 },
        { elo: 1000, name: 'Cristiano Ronaldo', depth: 2, time: 500, noise: 110, blunder: 0.08 },
        { elo: 1200, name: 'Lionel Messi', depth: 2, time: 600, noise: 60, blunder: 0.04 },
        { elo: 1500, name: 'Albert Einstein', depth: 3, time: 900, noise: 40, blunder: 0 },
        { elo: 1800, name: 'Hugo', depth: 4, time: 1200, noise: 20, blunder: 0 },
        { elo: 2200, name: 'Levy Rozman', depth: 6, time: 2000, noise: 6, blunder: 0 },
        { elo: 2800, name: 'Magnus Carlsen', depth: 20, time: 5000, noise: 0, blunder: 0 }
    ];

    const VALUE = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
    const MATE = 100000;

    // How good is a square for a piece (seen from white)? Index 0 = a8.
    const table = fn => Array.from({ length: 64 }, (_, i) => fn(i % 8, Math.floor(i / 8)));
    const mid = (x, y) => 7 - Math.abs(x - 3.5) - Math.abs(y - 3.5); // 0 in a corner, 6 in the middle
    const SQUARE = {
        p: table((x, y) => (6 - y) * (6 - y) * 3 + (x === 3 || x === 4 ? (y === 4 ? 25 : y === 3 ? 30 : y === 6 ? -20 : 0) : 0)),
        n: table((x, y) => mid(x, y) * 10 - 30 - (y === 7 ? 15 : 0)),
        b: table((x, y) => mid(x, y) * 6 - 15 - (y === 7 ? 15 : 0)),
        r: table((x, y) => (y === 1 ? 20 : 0) + (x === 3 || x === 4 ? 8 : 0)),
        q: table((x, y) => mid(x, y) * 3 - 8),
        k: table((x, y) => (y === 7 ? (x <= 2 || x >= 6 ? 30 : 0) : -20 - (7 - y) * 8)), // early on: stay at home, in a corner
        e: table((x, y) => mid(x, y) * 12 - 30)                                            // endgame: the king goes to the middle
    };

    // How good the position is for the side to move
    function score(g) {
        let sum = 0, big = 0, kingW = 0, kingB = 0, bishopsW = 0, bishopsB = 0;
        const pawnsW = Array(8).fill(0), pawnsB = Array(8).fill(0);
        for (let i = 0; i < 64; i++) {
            const p = g.board[i];
            if (!p) continue;
            const type = p.toLowerCase(), white = p !== type;
            if (type === 'k') { if (white) kingW = i; else kingB = i; continue; }
            if (type === 'p') (white ? pawnsW : pawnsB)[i % 8]++;
            else big += VALUE[type];
            if (type === 'b') { if (white) bishopsW++; else bishopsB++; }
            const v = VALUE[type] + SQUARE[type][white ? i : i ^ 56];
            sum += white ? v : -v;
        }
        const k = big < 2600 ? SQUARE.e : SQUARE.k;
        sum += k[kingW] - k[kingB ^ 56];
        sum += (bishopsW > 1 ? 30 : 0) - (bishopsB > 1 ? 30 : 0);
        for (let x = 0; x < 8; x++) sum -= (Math.max(0, pawnsW[x] - 1) - Math.max(0, pawnsB[x] - 1)) * 18; // doubled pawns
        return g.turn === 'w' ? sum : -sum;
    }

    // All moves before testing whether the king stays safe, the most promising first
    function candidates(g, capturesOnly, first) {
        const list = [];
        for (let i = 0; i < 64; i++) {
            const p = g.board[i];
            if (!p || Chess.colorOf(p) !== g.turn) continue;
            for (const m of Chess.pseudo(g, i)) {
                const taken = g.board[m.to] || (m.enPassant ? 'p' : '');
                if (capturesOnly && !taken && !m.promotes) continue;
                m.order = taken ? 1000 + VALUE[taken.toLowerCase()] * 10 - VALUE[p.toLowerCase()] : m.promotes ? 900 : 0;
                if (first && first.from === m.from && first.to === m.to) m.order = 1e6;
                list.push(m);
            }
        }
        return list.sort((a, b) => b.order - a.order);
    }

    // The position after a move, or null if it would leave the own king in check
    function after(g, m) {
        const board = Chess.apply(g.board, m);
        if (Chess.inCheck(board, g.turn)) return null;
        const piece = g.board[m.from];
        let castle = g.castle;
        if (castle) {
            const lost = { 60: 'KQ', 63: 'K', 56: 'Q', 4: 'kq', 7: 'k', 0: 'q' };
            const gone = (lost[m.from] || '') + (lost[m.to] || '');
            if (gone) castle = castle.split('').filter(c => !gone.includes(c)).join('');
        }
        const quietMove = !g.board[m.to] && !m.enPassant && piece.toLowerCase() !== 'p';
        return { board, turn: g.turn === 'w' ? 'b' : 'w', castle, ep: m.double ? (m.from + m.to) / 2 : -1, half: quietMove ? g.half + 1 : 0 };
    }
    const key = g => g.board.map(p => p || '.').join('') + g.turn + g.castle + g.ep;

    const TIMEOUT = {};
    function makeSearch(game, deadline) {
        const memory = new Map(); // key -> { depth, value, flag, move }
        const path = new Set(Object.keys(game.seen || {})); // positions that already happened
        let nodes = 0;
        const clock = () => { if (++nodes % 512 === 0 && Date.now() > deadline()) throw TIMEOUT; };

        // only captures, so the bot does not stop in the middle of an exchange
        function quiet(g, alpha, beta, left) {
            clock();
            const now = score(g);
            if (now >= beta || !left) return now;
            if (now > alpha) alpha = now;
            for (const m of candidates(g, true)) {
                const next = after(g, m);
                if (!next) continue;
                const v = -quiet(next, -beta, -alpha, left - 1);
                if (v >= beta) return v;
                if (v > alpha) alpha = v;
            }
            return alpha;
        }

        function search(g, depth, alpha, beta, ply) {
            clock();
            const k = key(g);
            if (path.has(k) || g.half >= 100) return 0; // a repeated position is as good as a draw
            const check = Chess.inCheck(g.board, g.turn);
            if (check && ply < 30) depth++;               // look further while in check
            if (depth <= 0) return quiet(g, alpha, beta, 6);
            const old = memory.get(k);
            if (old && old.depth >= depth && (old.flag === 0 || (old.flag > 0 && old.value >= beta) || (old.flag < 0 && old.value <= alpha))) return old.value;

            const start = alpha;
            let bestValue = -Infinity, bestMove = null;
            path.add(k);
            try {
                for (const m of candidates(g, false, old && old.move)) {
                    const next = after(g, m);
                    if (!next) continue;
                    const v = -search(next, depth - 1, -beta, -alpha, ply + 1);
                    if (v > bestValue) { bestValue = v; bestMove = m; }
                    if (v > alpha) alpha = v;
                    if (alpha >= beta) break;
                }
            } finally { path.delete(k); }
            if (!bestMove) return check ? -MATE + ply : 0; // checkmate (sooner is better) or stalemate
            memory.set(k, { depth, value: bestValue, move: bestMove, flag: bestValue >= beta ? 1 : bestValue <= start ? -1 : 0 });
            return bestValue;
        }
        return search;
    }

    const botFor = elo => BOTS.reduce((a, b) => (Math.abs(b.elo - elo) < Math.abs(a.elo - elo) ? b : a));

    // The move the bot wants to play: { from, to }
    function best(game, elo, maxTime) {
        const bot = botFor(Number(elo) || 1000);
        const legal = [];
        game.board.forEach((p, i) => { if (p) legal.push(...Chess.movesFrom(game, i)); });
        if (!legal.length) return null;
        // every bot takes a mate in one
        const mate = legal.find(m => Chess.result(Chess.play(game, m.from, m.to)) === 'checkmate');
        if (mate) return mate;
        if (Math.random() < bot.blunder) return legal[Math.floor(Math.random() * legal.length)];

        const stop = Date.now() + Math.min(bot.time, maxTime || Infinity); // hurries when its clock is low
        let depthDone = 0;
        const search = makeSearch(game, () => (depthDone ? stop : Infinity)); // the first round is always finished
        let moves = candidates(game).map(m => ({ m, next: after(game, m), luck: Math.random() * bot.noise })).filter(x => x.next);
        let top = moves[0].m;
        for (let depth = 1; depth <= bot.depth; depth++) {
            try {
                let alpha = -Infinity;
                for (const x of moves) {
                    // with noise every move needs its exact value, without noise a bound is enough
                    x.value = -search(x.next, depth - 1, -Infinity, bot.noise ? Infinity : -alpha, 1) + x.luck;
                    if (x.value > alpha) { alpha = x.value; x.rank = 1; } else x.rank = 0;
                }
            } catch (error) {
                if (error !== TIMEOUT) throw error;
                break;
            }
            depthDone = depth;
            // best first for the next, deeper round (the last new best move is the best one)
            moves = bot.noise ? moves.sort((a, b) => b.value - a.value) : bestFirst(moves);
            top = moves[0].m;
            if (moves[0].value > MATE - 100 || Date.now() > stop) break;
        }
        return { from: top.from, to: top.to, depth: depthDone };
    }
    function bestFirst(moves) {
        const winner = [...moves].reverse().find(x => x.rank === 1) || moves[0];
        return [winner, ...moves.filter(x => x !== winner)];
    }

    const api = { BOTS, botFor, best };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.ChessBot = api;
})(this);
