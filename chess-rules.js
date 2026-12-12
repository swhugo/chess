// Chess rules, used by the browser (index.html) and by the server (server.js).
// The board is an array of 64 squares, 0 = a8, 63 = h1. White pieces are 'PNBRQK', black 'pnbrqk', empty ''.
(function (root) {
    const start = () => {
        const board = Array(64).fill('');
        const back = 'rnbqkbnr';
        for (let i = 0; i < 8; i++) {
            board[i] = back[i];
            board[8 + i] = 'p';
            board[48 + i] = 'P';
            board[56 + i] = back[i].toUpperCase();
        }
        const game = { board, turn: 'w', castle: 'KQkq', ep: -1, half: 0, seen: {}, last: null };
        game.seen[key(game)] = 1;
        return game;
    };
    const key = g => g.board.map(p => p || '.').join('') + g.turn + g.castle + g.ep;
    const colorOf = p => (p === p.toUpperCase() ? 'w' : 'b');
    const other = c => (c === 'w' ? 'b' : 'w');

    const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const inside = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;

    // Is the square attacked by a piece of the colour "by"?
    function attacked(board, sq, by) {
        const x = sq % 8, y = Math.floor(sq / 8);
        const is = (dx, dy, types) => {
            if (!inside(x + dx, y + dy)) return false;
            const p = board[(y + dy) * 8 + x + dx];
            return !!p && colorOf(p) === by && types.includes(p.toLowerCase());
        };
        const pawnDy = by === 'w' ? 1 : -1; // white pawns stand below the square they attack
        if (is(-1, pawnDy, 'p') || is(1, pawnDy, 'p')) return true;
        if (KNIGHT.some(([dx, dy]) => is(dx, dy, 'n'))) return true;
        if (DIAGONAL.concat(STRAIGHT).some(([dx, dy]) => is(dx, dy, 'k'))) return true;
        const ray = (dirs, types) => dirs.some(([dx, dy]) => {
            for (let i = 1; inside(x + dx * i, y + dy * i); i++) {
                if (board[(y + dy * i) * 8 + x + dx * i]) return is(dx * i, dy * i, types);
            }
            return false;
        });
        return ray(DIAGONAL, 'bq') || ray(STRAIGHT, 'rq');
    }

    const inCheck = (board, color) => attacked(board, board.indexOf(color === 'w' ? 'K' : 'k'), other(color));

    // All moves a piece could make, before looking at whether the own king stays safe
    function pseudo(g, from) {
        const piece = g.board[from];
        const color = colorOf(piece), type = piece.toLowerCase();
        const x = from % 8, y = Math.floor(from / 8);
        const moves = [];
        const add = (to, extra) => moves.push({ from, to, ...extra });
        const step = (dx, dy) => {
            if (!inside(x + dx, y + dy)) return false;
            const to = (y + dy) * 8 + x + dx, target = g.board[to];
            if (target && colorOf(target) === color) return false;
            add(to);
            return !target;
        };
        if (type === 'p') {
            const dir = color === 'w' ? -1 : 1, home = color === 'w' ? 6 : 1, end = color === 'w' ? 0 : 7;
            const pawn = (to, extra) => add(to, Math.floor(to / 8) === end ? { ...extra, promotes: true } : extra);
            const one = from + 8 * dir;
            if (!g.board[one]) {
                pawn(one);
                if (y === home && !g.board[one + 8 * dir]) add(one + 8 * dir, { double: true });
            }
            [-1, 1].forEach(dx => {
                if (!inside(x + dx, y + dir)) return;
                const to = one + dx, target = g.board[to];
                if (target && colorOf(target) !== color) pawn(to);
                else if (to === g.ep) add(to, { enPassant: true });
            });
        } else if (type === 'n') {
            KNIGHT.forEach(([dx, dy]) => step(dx, dy));
        } else if (type === 'k') {
            DIAGONAL.concat(STRAIGHT).forEach(([dx, dy]) => step(dx, dy));
            const row = color === 'w' ? 56 : 0, rook = color === 'w' ? 'R' : 'r', enemy = other(color);
            const can = side => g.castle.includes(color === 'w' ? side : side.toLowerCase());
            const free = list => list.every(f => !g.board[row + f]);
            const safe = list => list.every(f => !attacked(g.board, row + f, enemy));
            if (from === row + 4) {
                if (can('K') && g.board[row + 7] === rook && free([5, 6]) && safe([4, 5, 6])) add(row + 6, { castle: 'K' });
                if (can('Q') && g.board[row] === rook && free([1, 2, 3]) && safe([4, 3, 2])) add(row + 2, { castle: 'Q' });
            }
        } else {
            const dirs = type === 'b' ? DIAGONAL : type === 'r' ? STRAIGHT : DIAGONAL.concat(STRAIGHT);
            dirs.forEach(([dx, dy]) => { for (let i = 1; step(dx * i, dy * i); i++); });
        }
        return moves;
    }

    function apply(board, move, promo) {
        const next = board.slice();
        let piece = next[move.from];
        if (move.promotes) {
            const to = 'qrbn'.includes(promo) && promo ? promo : 'q';
            piece = colorOf(piece) === 'w' ? to.toUpperCase() : to;
        }
        next[move.to] = piece;
        next[move.from] = '';
        if (move.enPassant) next[Math.floor(move.from / 8) * 8 + (move.to % 8)] = '';
        if (move.castle) {
            const row = Math.floor(move.from / 8) * 8;
            const [a, b] = move.castle === 'K' ? [row + 7, row + 5] : [row, row + 3];
            next[b] = next[a];
            next[a] = '';
        }
        return next;
    }

    // The legal moves of the piece on "from"
    function movesFrom(g, from) {
        const piece = g.board[from];
        if (!piece || colorOf(piece) !== g.turn) return [];
        return pseudo(g, from).filter(m => !inCheck(apply(g.board, m), g.turn));
    }
    const hasMove = g => g.board.some((p, i) => p && movesFrom(g, i).length > 0);

    // Plays a move and returns the new game, or null if the move is not allowed
    function play(g, from, to, promo) {
        const move = Number.isInteger(from) && from >= 0 && from < 64 ? movesFrom(g, from).find(m => m.to === to) : null;
        if (!move) return null;
        const piece = g.board[from];
        const taken = g.board[to] || (move.enPassant ? 'p' : '');
        // castling is lost once the king or the rook has moved, or the rook was taken
        const lost = { 60: 'KQ', 63: 'K', 56: 'Q', 4: 'kq', 7: 'k', 0: 'q' };
        const gone = (lost[from] || '') + (lost[to] || '');
        const next = {
            board: apply(g.board, move, promo),
            turn: other(g.turn),
            castle: g.castle.split('').filter(c => !gone.includes(c)).join(''),
            ep: move.double ? (from + to) / 2 : -1,
            half: taken || piece.toLowerCase() === 'p' ? 0 : g.half + 1,
            seen: { ...g.seen },
            last: { from, to }
        };
        const k = key(next);
        next.seen[k] = (next.seen[k] || 0) + 1;
        return next;
    }

    // '' while the game goes on
    function result(g) {
        if (!hasMove(g)) return inCheck(g.board, g.turn) ? 'checkmate' : 'stalemate';
        const rest = g.board.filter(p => p && p.toLowerCase() !== 'k').map(p => p.toLowerCase());
        if (rest.length === 0 || (rest.length === 1 && 'bn'.includes(rest[0]))) return 'material';
        if (g.half >= 100) return 'fifty';
        if (g.seen[key(g)] >= 3) return 'repetition';
        return '';
    }

    // How a move is written down: e4, Nf3, exd5, O-O, e8=Q, Qh4#  (call it before playing the move)
    function notation(g, from, to, promo) {
        const move = movesFrom(g, from).find(m => m.to === to);
        const next = play(g, from, to, promo);
        if (!move || !next) return '';
        const name = sq => 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8));
        const piece = g.board[from], type = piece.toLowerCase();
        const takes = g.board[to] || move.enPassant;
        let text;
        if (move.castle) text = move.castle === 'K' ? 'O-O' : 'O-O-O';
        else if (type === 'p') text = (takes ? name(from)[0] + 'x' : '') + name(to) + (move.promotes ? '=' + next.board[to].toUpperCase() : '');
        else {
            // if two pieces of the same kind can go there, say which one
            const twins = g.board.map((p, i) => i).filter(i => i !== from && g.board[i] === piece && movesFrom(g, i).some(m => m.to === to));
            const which = !twins.length ? '' : twins.every(i => i % 8 !== from % 8) ? name(from)[0] : twins.every(i => Math.floor(i / 8) !== Math.floor(from / 8)) ? name(from)[1] : name(from);
            text = type.toUpperCase() + which + (takes ? 'x' : '') + name(to);
        }
        if (inCheck(next.board, next.turn)) text += hasMove(next) ? '+' : '#';
        return text;
    }

    // who wins when the time of "loser" is up: nobody if the other side has only the king left
    const timeWinner = (board, loser) => {
        const other = loser === 'w' ? 'b' : 'w';
        return board.some(p => p && colorOf(p) === other && p.toLowerCase() !== 'k') ? other : '';
    };

    const api = { start, movesFrom, play, result, inCheck, colorOf, notation, pseudo, apply, timeWinner };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Chess = api;
})(this);
