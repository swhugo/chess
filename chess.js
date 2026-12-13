// The chess page: menu, board and talking to the server. The rules are in chess-rules.js.
(() => {
    const $ = id => document.getElementById(id);
    // the pieces are dressed for the season; "?season=summer" in the address shows another one
    const SEASON = (() => {
        const wanted = new URLSearchParams(location.search).get('season');
        if (['spring', 'summer', 'autumn', 'winter', 'easter', 'halloween'].includes(wanted)) return wanted;
        const now = new Date(), year = now.getFullYear(), month = now.getMonth(), day = now.getDate();
        if ((month === 9 && day >= 24) || (month === 10 && day === 1)) return 'halloween';
        // Easter Sunday (Gauss), dressed up from a week before until Easter Monday
        const a = year % 19, b = Math.floor(year / 100), c = year % 100;
        const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
        const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
        const m = Math.floor((a + 11 * h + 22 * l) / 451);
        const easter = new Date(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, (h + l - 7 * m + 114) % 31 + 1);
        const fromEaster = Math.round((new Date(year, month, day) - easter) / 86400000);
        if (fromEaster >= -7 && fromEaster <= 1) return 'easter';
        return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][month];
    })();
    const pieceImage = (color, type) => {
        const img = document.createElement('img');
        img.src = `pieces/${SEASON}/${color}${type}.svg`;
        img.alt = '';
        img.draggable = false;
        return img;
    };

    // ---------- the bots' faces: small cartoon pictures ----------
    const FACES = {
        400: { skin: '#f1c7a3', hair: '#6b4423', style: 'short', shirt: '#2aa7d6', beard: true },
        700: { skin: '#f7d3bd', hair: '#f0d071', style: 'long', shirt: '#b03a6e', lips: '#d0243c' },
        1000: { skin: '#d9a577', hair: '#1f1712', style: 'spiky', shirt: '#c62828' },
        1200: { skin: '#e8b98f', hair: '#4a2f1d', style: 'short', shirt: '#6cace4', beard: true },
        1500: { skin: '#eec6a8', hair: '#e8e8e8', style: 'wild', shirt: '#6d5a45', mustache: '#d8d8d8' },
        1800: { skin: '#f3cba8', hair: '#8a5a2b', style: 'short', shirt: '#629924' },
        2200: { skin: '#e9bd98', hair: '#2b1d14', style: 'curly', shirt: '#444', glasses: true },
        2800: { skin: '#f0c4a0', hair: '#5a3a22', style: 'swept', shirt: '#1d3557' }
    };
    function face(elo) {
        const f = FACES[elo];
        const HAIR = {
            short: '<path d="M24 46 Q22 14 50 14 Q78 14 76 46 Q70 28 50 28 Q30 28 24 46Z"/>',
            long: '<path d="M18 86 Q10 14 50 12 Q90 14 82 86 L70 86 Q78 40 66 30 Q48 38 30 32 Q22 44 30 86Z"/>',
            spiky: '<path d="M24 46 L22 22 L34 26 L40 8 L50 22 L62 8 L66 24 L80 20 L76 46 Q70 28 50 28 Q30 28 24 46Z"/>',
            wild: '<circle cx="24" cy="32" r="13"/><circle cx="36" cy="19" r="13"/><circle cx="54" cy="16" r="14"/><circle cx="70" cy="22" r="13"/><circle cx="79" cy="38" r="12"/><circle cx="19" cy="48" r="10"/><circle cx="82" cy="54" r="9"/>',
            curly: '<circle cx="28" cy="32" r="10"/><circle cx="39" cy="22" r="11"/><circle cx="54" cy="20" r="11"/><circle cx="68" cy="25" r="11"/><circle cx="74" cy="39" r="9"/><circle cx="25" cy="43" r="8"/>',
            swept: '<path d="M24 48 Q16 12 52 11 Q86 8 77 46 Q76 26 58 24 Q42 36 26 30 Q25 38 24 48Z"/>'
        };
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<circle cx="50" cy="50" r="50" fill="#8fa9c4"/>
<path d="M18 100 Q20 74 50 74 Q80 74 82 100Z" fill="${f.shirt}"/>
${f.style === 'long' ? `<g fill="${f.hair}">${HAIR.long}</g>` : ''}
<ellipse cx="50" cy="50" rx="26" ry="30" fill="${f.skin}"/>
${f.beard ? `<path d="M26 54 Q28 82 50 82 Q72 82 74 54 Q66 68 50 66 Q34 68 26 54Z" fill="${f.hair}" opacity=".75"/>` : ''}
${f.style === 'long' ? `<path d="M24 44 Q24 18 50 18 Q76 18 76 44 Q62 28 50 30 Q36 28 24 44Z" fill="${f.hair}"/>` : `<g fill="${f.hair}">${HAIR[f.style]}</g>`}
<circle cx="40" cy="48" r="3.4" fill="#222"/><circle cx="60" cy="48" r="3.4" fill="#222"/>
<path d="M34 41 Q40 38 45 41 M55 41 Q60 38 66 41" stroke="#4a3222" stroke-width="2" fill="none"/>
${f.glasses ? '<g fill="none" stroke="#222" stroke-width="2"><circle cx="40" cy="48" r="8"/><circle cx="60" cy="48" r="8"/><path d="M48 48 H52"/></g>' : ''}
<path d="M50 50 L47 58 H52" stroke="#b07f60" stroke-width="2" fill="none"/>
<path d="M39 66 Q50 75 61 66" stroke="${f.lips || '#8a3b32'}" stroke-width="3" fill="none" stroke-linecap="round"/>
${f.mustache ? `<path d="M36 65 Q43 58 50 62 Q57 58 64 65 Q57 67 50 65 Q43 67 36 65Z" fill="${f.mustache}"/>` : ''}
</svg>`;
        const img = document.createElement('img');
        img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
        img.alt = '';
        return img;
    }

    const WORD = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

    let mode = '';       // '' start screen, 'bot' or 'online'
    let versus = 'friend'; // online: against a 'friend' or a 'random' player
    let others = null;     // how many other players have the page open (null: not known)
    let me = null;       // { code, token } online, { bot: elo } against the computer
    let botTimer = 0;
    let worker = null;   // the bot thinks in here
    const stopBot = () => { clearTimeout(botTimer); if (worker) { worker.terminate(); worker = null; } };
    let state = null;    // newest game from the server
    let selected = -1;
    let drag = null;     // the piece that is being dragged
    let targets = [];
    let timer = 0;
    let busy = false;    // a move is on its way
    let shown = '';      // what is drawn at the moment

    async function api(name, body) {
        const res = await fetch('/api/chess/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (data.ban && !res.ok) applyBan(data.ban);
        if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
        return data;
    }
    const fail = text => { $('error').textContent = text || ''; };
    const message = error => (error.status ? error.message : 'No connection to the server.');

    // ---------- the chess clocks ----------
    const chosenMinutes = () => Number(localStorage.getItem('chessMinutes') ?? 10);
    let clockAt = 0;     // when state.clock was right
    const ticking = () => !!(state && state.clock && !state.result && state.history.length && state.names.w && state.names.b);
    const left = color => Math.max(0, state.clock[color] - (ticking() && state.turn === color ? performance.now() - clockAt : 0));
    const clockText = ms => {
        if (ms < 10000) return (Math.ceil(ms / 100) / 10).toFixed(1);
        const seconds = Math.ceil(ms / 1000);
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    };
    function showClocks() {
        document.querySelectorAll('.clock').forEach(el => {
            const ms = state && state.clock ? left(el.dataset.color) : chosenMinutes() * 60000;
            el.textContent = clockText(ms);
            el.classList.toggle('low', ms < 20000);
        });
    }
    // against the bot this tab keeps the time itself (online the server does)
    const botTimeUp = () => mode === 'bot' && ticking() && left(state.turn) <= 0;
    function botFlag() {
        showBot({ ...state, clock: { ...state.clock, [state.turn]: 0 }, result: 'time', winner: Chess.timeWinner(state.board, state.turn) });
    }
    setInterval(() => {
        if (botTimeUp()) botFlag();
        else showClocks();
    }, 100);
    // reloading the page must not give you time back
    window.addEventListener('pagehide', () => {
        if (!me || !me.bot || !state || !state.clock) return;
        state.clock = { w: left('w'), b: left('b') };
        clockAt = performance.now();
        remember();
    });

    // The tab remembers the game, so reloading the page keeps your seat
    const remember = () => sessionStorage.setItem('chess', JSON.stringify(me.bot ? { ...me, data: state } : me));

    // ---------- your own Elo rating ----------
    // Only games against real players count. The server works it out (chess-scores.js) and keeps the
    // leader board; the browser keeps a signed copy and a secret id, so the server knows you again.
    const myElo = () => {
        const value = ChessGuard.unsign(localStorage.getItem('chessElo'));
        return value === null ? 100 : Number(value);
    };
    const saveElo = elo => { localStorage.setItem('chessElo', ChessGuard.sign(String(elo))); showElo(); };
    const showElo = () => { $('myElo').textContent = $('menuElo').textContent = myElo(); };
    const myId = () => {
        let id = localStorage.getItem('chessId');
        if (!id) {
            id = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
            localStorage.setItem('chessId', id);
        }
        return id;
    };
    function rate(data) {
        if (me.bot || !data.result) return;
        me.change = data.change;
        saveElo(data.after);
    }

    // ---------- cheating: a ban like in the math app ----------
    // The ban is kept twice (storage and cookie) with a check number, and on the server.
    let ban = { until: 0, strikes: 0 };
    const readCookie = key => { const m = document.cookie.match(new RegExp('(?:^|; )' + key + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; };
    function writeBan() {
        const signed = ChessGuard.sign(ban.until + ':' + ban.strikes);
        localStorage.setItem('chessBan', signed);
        document.cookie = 'chessBan=' + encodeURIComponent(signed) + '; max-age=' + 20 * 365 * 24 * 60 * 60 + '; path=/; SameSite=Lax';
    }
    function applyBan(next) {
        if (!next) return;
        ban = { until: Math.max(ban.until, next.until), strikes: Math.max(ban.strikes, next.strikes) };
        writeBan();
        showBan();
    }
    function punish() {
        if (ban.until > Date.now()) return;
        const strikes = ban.strikes + 1;
        applyBan({ until: Date.now() + ChessGuard.banTime(strikes), strikes });
        api('cheat', { id: myId() }).then(data => applyBan(data.ban)).catch(() => {});
    }
    function guard() {
        let broken = false;
        [localStorage.getItem('chessBan'), readCookie('chessBan')].forEach(stored => {
            if (stored === null) return;
            const value = ChessGuard.unsign(stored);
            if (value === null) { broken = true; return; }
            const [until, strikes] = value.split(':').map(Number);
            ban = { until: Math.max(ban.until, until), strikes: Math.max(ban.strikes, strikes) };
        });
        const elo = localStorage.getItem('chessElo');
        if (elo !== null && ChessGuard.unsign(elo) === null) {
            broken = true;
            localStorage.removeItem('chessElo');
        }
        if (broken) {
            writeBan(); // put the real values back first
            punish();
        }
        if (ban.until > Date.now()) showBan();
    }
    function showBan() {
        if (ban.until <= Date.now() || $('banned')) return;
        leave('');
        const overlay = document.createElement('div');
        overlay.id = 'banned';
        [['skull', '💀'], ['why', 'You cheated! (Violation no. ' + ban.strikes + ')'], ['until', 'Locked until ' + new Date(ban.until).toLocaleString('en-GB')]].forEach(([style, text]) => {
            const line = document.createElement('div');
            line.className = style;
            line.textContent = text;
            overlay.appendChild(line);
        });
        document.body.appendChild(overlay);
    }
    // ---------- the leader board ----------
    async function showLeaders() {
        chooseMode('leaders');
        const rows = $('rows');
        rows.textContent = '';
        $('noLeaders').textContent = 'Loading …';
        try {
            const data = await api('leaders', { id: myId() });
            if (data.you !== null) saveElo(data.you);
            applyBan(data.ban);
            rows.textContent = '';
            data.players.forEach((player, i) => {
                const row = document.createElement('tr');
                if (player.you) row.className = 'you';
                [['🥇', '🥈', '🥉'][i] || i + 1, player.you ? player.name + ' (you)' : player.name, player.elo, player.wins, player.games].forEach(text => {
                    const cell = document.createElement('td');
                    cell.textContent = text;
                    row.appendChild(cell);
                });
                rows.appendChild(row);
            });
            $('noLeaders').textContent = data.players.length ? '' : 'Nobody is on the list yet. Play an online game!';
        } catch (error) {
            $('noLeaders').textContent = message(error);
        }
    }

    // ---------- your name: the server says if it is free and nice ----------
    const myName = () => localStorage.getItem('chessName') || '';
    function keepName(name) {
        if (name) localStorage.setItem('chessName', name);
        else localStorage.removeItem('chessName');
        $('name').value = name;
        draw();
    }
    const nameMessage = (text, bad) => { $('nameMsg').textContent = text; $('nameMsg').className = bad ? 'bad' : ''; };
    // a name from before there were rules must pass them too
    async function checkName() {
        const stored = myName();
        $('name').value = stored;
        try {
            const data = await api('name', stored ? { id: myId(), name: stored } : { id: myId() });
            keepName(data.name);
        } catch (error) {
            if (error.status === 409) keepName('');
        }
    }

    // ---------- your page: name and a diagram of your Elo ----------
    let cameFrom = '';
    async function showMe(from) {
        cameFrom = from;
        chooseMode('me');
        $('name').value = myName();
        nameMessage('');
        $('chart').textContent = $('chartTip').textContent = '';
        $('chartNote').textContent = 'Loading …';
        try {
            const data = await api('games', { id: myId() });
            saveElo(data.elo);
            drawChart(data.games.slice().reverse(), data.elo);
        } catch (error) {
            $('chartNote').textContent = message(error);
        }
    }
    // games: oldest first; each one knows how much it changed the Elo, so we count back from today
    function drawChart(games, elo) {
        if (!games.length) {
            $('chartNote').textContent = `Your Elo is ${elo}. Play online against a person to see how it goes up and down.`;
            return;
        }
        const values = [elo - games.reduce((sum, game) => sum + game.change, 0)];
        games.forEach(game => values.push(values[values.length - 1] + game.change));
        $('chartNote').textContent = `Your Elo is ${elo}. ${games.length === 1 ? 'Your last online game.' : `Your last ${games.length} online games.`}`;

        const W = 400, H = 210, LEFT = 38, RIGHT = 40, TOP = 12, BOTTOM = 28;
        const low = Math.min(...values), high = Math.max(...values);
        const step = [10, 20, 50, 100, 200, 500, 1000].find(s => (high - low) / s <= 3) || 2000;
        const min = Math.max(0, Math.floor((low - 1) / step) * step), max = Math.ceil((high + 1) / step) * step;
        const x = i => LEFT + i * (W - LEFT - RIGHT) / (values.length - 1);
        const y = v => TOP + (max - v) * (H - TOP - BOTTOM) / (max - min);
        const add = (tag, attributes, text) => {
            const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
            Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
            if (text !== undefined) el.textContent = text;
            svg.appendChild(el);
            return el;
        };
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `Your Elo went from ${values[0]} to ${elo}. The lowest was ${low} and the highest ${high}.`);
        for (let v = min; v <= max; v += step) {
            add('line', { x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v), stroke: '#3a3733' });
            add('text', { x: LEFT - 6, y: y(v) + 4, 'text-anchor': 'end' }, v);
        }
        add('text', { x: LEFT, y: H - 8 }, 'older');
        add('text', { x: W - RIGHT, y: H - 8, 'text-anchor': 'end' }, 'newest game');
        add('polyline', { points: values.map((v, i) => x(i) + ',' + y(v)).join(' '), fill: 'none', stroke: '#629924', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
        const cross = add('line', { y1: TOP, y2: H - BOTTOM, stroke: '#a5a29d', visibility: 'hidden' });
        const dot = { r: 5, fill: '#629924', stroke: '#262421', 'stroke-width': 2 };
        add('circle', { ...dot, cx: x(values.length - 1), cy: y(elo) });
        add('text', { x: W - RIGHT + 9, y: y(elo) + 4, class: 'now' }, elo);
        const marker = add('circle', { ...dot, visibility: 'hidden' });

        // point at the diagram to see one game
        const point = event => {
            const box = svg.getBoundingClientRect();
            const at = (event.clientX - box.left) * W / box.width;
            const i = Math.max(0, Math.min(values.length - 1, Math.round((at - LEFT) / (x(1) - LEFT))));
            [['x1', x(i)], ['x2', x(i)]].forEach(([key, value]) => cross.setAttribute(key, value));
            marker.setAttribute('cx', x(i));
            marker.setAttribute('cy', y(values[i]));
            [cross, marker].forEach(el => el.setAttribute('visibility', 'visible'));
            const game = games[i - 1];
            $('chartTip').textContent = game
                ? `Elo ${values[i]} (${game.change >= 0 ? '+' : ''}${game.change}) · ${new Date(game.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} against ${game.opponent}`
                : `Elo ${values[0]} at the start`;
        };
        svg.addEventListener('pointermove', point);
        svg.addEventListener('pointerdown', point);
        $('chart').appendChild(svg);
    }

    // ---------- your games: online ones are kept on the server, bot games in this browser ----------
    const botGames = () => { try { return JSON.parse(localStorage.getItem('chessGames')) || []; } catch (error) { return []; } };
    function noteBotGame(data) {
        const result = !data.winner ? 'draw' : data.winner === data.color ? 'won' : 'lost';
        const game = { when: Date.now(), opponent: ChessBot.botFor(me.bot).name + ' (bot)', result, how: data.result };
        localStorage.setItem('chessGames', JSON.stringify([game, ...botGames()].slice(0, 100)));
    }
    const HOW = { checkmate: 'checkmate', agreed: 'agreed', resign: 'resigned', time: 'time', cheat: 'cheating', stalemate: 'stalemate', material: 'too few pieces', fifty: '50 moves', repetition: 'repetition' };
    async function showGames() {
        $('gameRows').textContent = '';
        $('gameCount').textContent = 'Loading …';
        let online = [];
        let problem = '';
        try {
            online = (await api('games', { id: myId() })).games;
        } catch (error) {
            problem = ' Online games are missing: ' + message(error);
        }
        const games = [...online, ...botGames()].sort((a, b) => b.when - a.when);
        $('gameRows').textContent = '';
        games.forEach(game => {
            const row = document.createElement('tr');
            const change = game.change === undefined ? '–' : (game.change > 0 ? '+' : '') + game.change;
            [new Date(game.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), game.opponent, { won: 'Won', lost: 'Lost', draw: 'Draw' }[game.result] + ' (' + HOW[game.how] + ')', change].forEach(text => {
                const cell = document.createElement('td');
                cell.textContent = text;
                row.appendChild(cell);
            });
            row.className = game.result;
            $('gameRows').appendChild(row);
        });
        const count = result => games.filter(game => game.result === result).length;
        $('gameCount').textContent = (games.length ? `Won ${count('won')} · Lost ${count('lost')} · Draw ${count('draw')}` : 'You have not finished a game yet.') + problem;
    }

    // ---------- puzzles (chess-puzzles.js): you are White ----------
    const KINDS = { daily: 'Daily puzzle', mate1: 'Mate in 1', mate2: 'Mate in 2', mate3: 'Mate in 3', queen: 'Win the queen' };
    const TASK = { mate1: 'You are White. Checkmate the black king in 1 move!', mate2: 'You are White. Checkmate the black king in 2 moves!', mate3: 'You are White. Checkmate the black king in 3 moves!', queen: 'You are White. Give check, then take the black queen!' };
    let puzzle = null;   // { kind, list, index, done } of the puzzle on the board
    let puzzleTimer = 0;
    const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
    const solvedToday = () => Number(localStorage.getItem('chessDaily')) === today();
    const places = () => { try { return JSON.parse(localStorage.getItem('chessPuzzleAt')) || {}; } catch (error) { return {}; } };
    function openPuzzle(kind) {
        leave('');
        const daily = kind === 'daily';
        const list = daily ? 'mate2' : kind;
        const count = ChessPuzzles.LISTS[list].length;
        const index = daily ? today() % count : (places()[kind] || 0) % count;
        puzzle = { kind, list, index, done: 0 };
        mode = 'puzzle';
        state = { ...ChessPuzzles.position(ChessPuzzles.LISTS[list][index]), color: 'w', names: { w: 'You', b: 'Black' }, elos: { w: 0, b: 0 }, result: '', history: [] };
        $('puzzleKind').value = kind;
        const note = daily ? (solvedToday() ? ' You already solved it today ✔' : '') : ` Puzzle ${index + 1} of ${count}.`;
        say(TASK[list] + note);
        draw();
    }
    const say = text => { $('puzzleText').textContent = text; };
    function puzzleMove(from, to, promo) {
        const move = { from, to, promo };
        const before = state;
        const good = ChessPuzzles.isGood(puzzle.list, before, move, puzzle.done);
        const after = { ...before, ...Chess.play(before, from, to, promo), result: 'wait' };
        state = after;
        selected = -1;
        targets = [];
        draw();
        const later = (ms, act) => { puzzleTimer = setTimeout(() => { if (state === after) act(); }, ms); };
        if (!good) {
            say('Not that one. Try again!');
            return later(900, () => { state = before; draw(); });
        }
        puzzle.done++;
        if (ChessPuzzles.solved(puzzle.list, after, puzzle.done)) {
            if (puzzle.kind === 'daily') localStorage.setItem('chessDaily', today());
            const solvedBefore = Number(localStorage.getItem('chessSolved:' + today())) || 0;
            localStorage.setItem('chessSolved:' + today(), solvedBefore + 1);
            return say(`Solved! 🎉 That is ${solvedBefore + 1} today. Press "Next puzzle" for more!`);
        }
        say('Good move! 👍');
        later(600, () => {
            const reply = ChessPuzzles.reply(puzzle.list, after, puzzle.done);
            state = { ...after, ...Chess.play(after, reply.from, reply.to, reply.promo), result: '' };
            say('Now finish it!');
            draw();
        });
    }
    Object.entries(KINDS).forEach(([value, text]) => $('puzzleKind').add(new Option(text, value)));
    $('modePuzzle').addEventListener('click', () => openPuzzle('daily'));
    $('puzzleKind').addEventListener('change', () => openPuzzle($('puzzleKind').value));
    $('again').addEventListener('click', () => openPuzzle(puzzle.kind));
    $('nextPuzzle').addEventListener('click', () => {
        // after the daily puzzle it goes on with as many "mate in 2" as you like
        if (puzzle.kind === 'daily') return openPuzzle('mate2');
        localStorage.setItem('chessPuzzleAt', JSON.stringify({ ...places(), [puzzle.kind]: puzzle.index + 1 }));
        openPuzzle(puzzle.kind);
    });
    $('hint').addEventListener('click', () => {
        if (!canMove()) return;
        const move = ChessPuzzles.hint(puzzle.list, state, puzzle.done);
        if (!move) return;
        selected = move.from;
        targets = [];
        say('Hint: move the marked piece.');
        draw();
    });

    // ---------- who is online ----------
    function showOnline() {
        const text = others === null ? '' : others === 0 ? 'No one is online right now.' : others === 1 ? '🟢 1 player is online' : `🟢 ${others} players are online`;
        document.querySelectorAll('.onlineCount').forEach(el => { el.textContent = text; });
        // on the first page it is a button of its own, which also says if the server can't be reached
        $('onlineButton').textContent = text || '⚪ Cannot see who is online (no connection)';
    }
    // how many were online, today and the days before (you are counted too)
    function showVisits(days) {
        $('visits').hidden = !days;
        if (!days) return;
        const players = n => (n === 1 ? '1 player' : `${n} players`);
        const line = d => `${players(d.count)}, at most ${d.most} at once`;
        const nameOf = d => (d.ago === 0 ? 'Today' : d.ago === 1 ? 'Yesterday'
            : new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }));
        $('visitsToday').textContent = `📅 Online today: ${line(days[0])}`;
        $('visitsList').replaceChildren(...days.map(d => {
            const li = document.createElement('li');
            li.textContent = `${nameOf(d)}: ${line(d)}`;
            return li;
        }));
    }
    async function imHere() {
        // a forgotten page in the background does not count, a running game does
        if (document.hidden && !me) return;
        const before = others;
        let days;
        try {
            ({ others, days } = await api('online', { id: myId() }));
        } catch (error) {
            others = null; // no server, for example on GitHub Pages
        }
        showOnline();
        showVisits(days);
        if (before !== others && state && state.open && !(state.names.w && state.names.b)) draw();
    }
    setInterval(imHere, 10000);
    $('onlineButton').addEventListener('click', () => { $('onlineButton').textContent = 'Checking who is online …'; setTimeout(imHere, 400); });
    document.addEventListener('visibilitychange', imHere);

    // ---------- a game you left: the menu offers the way back ----------
    async function showResume() {
        const button = $('resume');
        let game = {};
        try {
            game = await api('mine', { id: myId() });
        } catch (error) { /* no server */ }
        button.hidden = !game.code;
        button.dataset.code = game.code || '';
        button.textContent = game.opponent ? `▶ Go back to your game with ${game.opponent}` : '▶ Go back to your game';
    }
    $('resume').addEventListener('click', () => start('join', { code: $('resume').dataset.code }));

    // ---------- how the pieces move ----------
    const LESSONS = {
        k: ['King', 'The king moves one square in any direction. Special move, castling: the king goes two squares towards a rook and the rook jumps over it. Only if both never moved, nothing is in between and the king is not attacked on the way.'],
        q: ['Queen', 'The queen goes as far as she likes: straight or diagonally. She is the strongest piece.'],
        r: ['Rook', 'The rook goes as far as it likes in a straight line: up, down, left or right.'],
        b: ['Bishop', 'The bishop goes as far as it likes diagonally. It always stays on the same colour.'],
        n: ['Knight', 'The knight moves in an L: two squares one way, then one to the side. It is the only piece that can jump over others.'],
        p: ['Pawn', 'The pawn goes one square forward, from its start also two. It takes pieces diagonally. At the other end it becomes a queen, rook, bishop or knight. Special move, en passant: it may take a pawn that just went two squares past it.']
    };
    let lesson = null; // { type, board, at }
    function showLesson(type) {
        const board = Array(64).fill('');
        const at = type === 'p' ? 52 : 35;
        board[at] = type.toUpperCase();
        if (type === 'p') board[43] = board[45] = 'p'; // something to take
        lesson = { type, board, at };
        drawLesson();
    }
    function drawLesson() {
        const { type, board, at } = lesson;
        $('learnText').textContent = LESSONS[type][1];
        document.querySelectorAll('#learnPieces button').forEach(b => b.classList.toggle('on', b.dataset.type === type));
        const moves = Chess.pseudo({ board, turn: 'w', castle: '', ep: -1 }, at);
        const box = $('learnBoard');
        box.textContent = '';
        board.forEach((piece, sq) => {
            const cell = document.createElement('button');
            cell.type = 'button';
            cell.className = 'square';
            if ((Math.floor(sq / 8) + sq) % 2) cell.classList.add('dark');
            if (sq === at) cell.classList.add('selected');
            if (moves.some(m => m.to === sq)) cell.classList.add('target', ...(piece ? ['taken'] : []));
            cell.setAttribute('aria-label', 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8)));
            if (piece) cell.appendChild(pieceImage(Chess.colorOf(piece), piece.toLowerCase()));
            cell.addEventListener('click', () => {
                if (!moves.some(m => m.to === sq)) return;
                board[sq] = board[at];
                board[at] = '';
                lesson.at = sq;
                // a pawn at the end has nowhere to go: it starts again
                if (type === 'p' && sq < 8) return showLesson('p');
                drawLesson();
            });
            box.appendChild(cell);
        });
    }
    Object.entries(LESSONS).forEach(([type, [name]]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.type = type;
        button.textContent = name;
        button.addEventListener('click', () => showLesson(type));
        $('learnPieces').appendChild(button);
    });
    $('modeLearn').addEventListener('click', () => { chooseMode('learn'); showLesson('k'); });
    $('learnBack').addEventListener('click', () => chooseMode(''));

    // ---------- against the bot: everything happens in this tab ----------
    function startBot(elo, color, minutes = chosenMinutes()) {
        const player = myName() || 'Player';
        const other = color === 'w' ? 'b' : 'w';
        me = { bot: elo, minutes };
        history.replaceState(null, '', location.pathname);
        fail('');
        showBot({ ...Chess.start(), code: '', color, names: { [color]: player, [other]: ChessBot.botFor(elo).name }, history: [], elos: { [color]: myElo(), [other]: elo }, result: '', winner: '', rematch: '', clock: minutes ? { w: minutes * 60000, b: minutes * 60000 } : null });
    }

    // a bot takes a draw after some moves if it is not ahead
    function botDraw() {
        const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
        const lead = state.board.reduce((sum, p) => (p ? sum + value[p.toLowerCase()] * (Chess.colorOf(p) === state.color ? -1 : 1) : sum), 0);
        if (state.history.length >= 20 && lead <= 0) {
            return showBot({ ...state, clock: state.clock && { w: left('w'), b: left('b') }, result: 'agreed', winner: '' });
        }
        state.asked = true;
        remember();
        draw();
    }

    function showBot(data) {
        stopBot();
        shown = '';
        if (data.result && !data.noted) {
            data.noted = true; // only once, also after reloading the page
            noteBotGame(data);
        }
        update(data);
        if (data.result || data.turn === data.color) return;
        // a short pause, so you see your own move before the bot answers
        botTimer = setTimeout(() => {
            worker = new Worker('chess-worker.js');
            worker.onmessage = event => botMove(event.data.from, event.data.to);
            worker.onerror = () => fail('The bot could not think. Reload the page.');
            worker.postMessage({ game: state, elo: me.bot, maxTime: state.clock ? left(state.turn) / 30 : 0 });
        }, 400);
    }

    function botMove(from, to, promo) {
        if (botTimeUp()) return botFlag();
        const color = state.turn;
        const clock = state.clock && { ...state.clock, [color]: left(color) };
        const next = Chess.play(state, from, to, promo);
        const result = Chess.result(next);
        const history = [...(state.history || []), Chess.notation(state, from, to, promo)];
        showBot({ ...state, ...next, asked: false, clock, history, result, winner: result === 'checkmate' ? color : '' });
    }

    function enter(data) {
        me = { code: data.code, token: data.token, change: data.change };
        history.replaceState(null, '', '?game=' + data.code);
        mode = 'online';
        versus = data.open ? 'random' : 'friend';
        fail('');
        update(data);
        poll();
    }

    function leave(text) {
        // a stranger must not be left waiting: stop looking, or give up the running game
        if (me && !me.bot && state && state.open && !state.result) {
            api(state.names.w && state.names.b ? 'resign' : 'cancel', me).catch(() => {});
        }
        clearTimeout(timer);
        stopBot();
        clearTimeout(puzzleTimer);
        me = state = null;
        selected = -1;
        targets = [];
        shown = '';
        sessionStorage.removeItem('chess');
        history.replaceState(null, '', location.pathname);
        $('promo').hidden = true;
        fail(text);
        draw();
    }

    // Choose "Play online" or "Play with a bot" (or '' for the start screen)
    function chooseMode(next) {
        mode = next;
        fail('');
        draw();
    }

    async function poll() {
        clearTimeout(timer);
        if (!me) return;
        const mine = me;
        try {
            const data = await api('state', mine);
            if (me !== mine) return;
            if (!busy) update(data);
            fail('');
        } catch (error) {
            if (me !== mine) return;
            if (error.status === 404 || error.status === 403) return leave('This game does not exist any more.');
            fail(message(error));
        }
        clearTimeout(timer);
        timer = setTimeout(poll, 1000);
    }

    function update(data) {
        const next = JSON.stringify([data.board, data.turn, data.color, data.names, data.result, data.rematch, data.draw, data.asked]);
        if (data.clock) clockAt = performance.now();
        if (next === shown) {
            state.clock = data.clock;
            return;
        }
        shown = next;
        state = data;
        rate(data);
        remember();
        selected = -1;
        targets = [];
        $('promo').hidden = true;
        draw();
    }

    function draw() {
        $('start').hidden = !!mode;
        $('leaders').hidden = mode !== 'leaders';
        $('learn').hidden = mode !== 'learn';
        $('me').hidden = mode !== 'me';
        $('playingAs').textContent = myName() || 'Player';
        if (!mode) {
            showGames(); // the menu always shows your games
            showResume();
            showElo();
            // the server knows best, for example after a game that ended while you were away
            api('leaders', { id: myId() }).then(data => { if (data.you !== null) saveElo(data.you); }).catch(() => {});
        }
        $('game').hidden = mode !== 'bot' && mode !== 'online' && mode !== 'puzzle';
        const solving = mode === 'puzzle';
        if (!mode) $('modePuzzle').textContent = solvedToday() ? '🧩 Puzzles (today ✔)' : '🧩 Puzzles';
        const s = state || { ...Chess.start(), color: 'w', names: { w: '', b: '' }, elos: { w: 0, b: 0 }, result: '', history: [] };
        const bot = mode === 'bot';
        $('onlineTitle').textContent = versus === 'random' ? 'Play online' : 'Play with friend';
        $('random').hidden = versus !== 'random';
        $('friendBox').hidden = versus !== 'friend';
        const full = !!state && !!(s.names.w && s.names.b);
        const myTurn = full && !s.result && s.turn === s.color;

        $('botPanel').hidden = !bot || !!state;
        $('onlinePanel').hidden = bot || !!state || solving;
        $('gamePanel').hidden = !state || solving;
        $('puzzlePanel').hidden = !solving;
        $('puzzleText').hidden = !solving;
        $('top').hidden = solving;
        $('invite').hidden = !state || full || !!s.open;
        const friend = s.open ? 'Your opponent' : 'Your friend';
        $('code').textContent = s.code || '';
        $('leave').hidden = !state || solving;
        $('leave').textContent = bot ? 'Other opponent' : s.open && !full ? 'Stop looking' : 'Leave game';

        const board = $('board');
        board.textContent = '';
        const check = Chess.inCheck(s.board, s.turn) ? s.board.indexOf(s.turn === 'w' ? 'K' : 'k') : -1;
        const showMoves = myElo() <= 300; // above 300 Elo you have to know the moves yourself
        for (let i = 0; i < 64; i++) {
            const sq = s.color === 'w' ? i : 63 - i; // black sees the board from the other side
            const piece = s.board[sq];
            const cell = document.createElement('button');
            cell.type = 'button';
            cell.className = 'square';
            if ((Math.floor(sq / 8) + sq) % 2) cell.classList.add('dark');
            if (s.last && (s.last.from === sq || s.last.to === sq)) cell.classList.add('last');
            if (sq === selected) cell.classList.add('selected');
            if (drag && drag.ghost && drag.from === sq) cell.classList.add('dragging');
            cell.dataset.sq = sq;
            if (sq === check) cell.classList.add('check');
            const target = showMoves && targets.find(m => m.to === sq);
            if (target) cell.classList.add('target');
            if (target && (piece || target.enPassant)) cell.classList.add('taken');
            const name = 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8));
            cell.setAttribute('aria-label', piece ? `${name} ${Chess.colorOf(piece) === 'w' ? 'white' : 'black'} ${WORD[piece.toLowerCase()]}` : name);
            if (piece) cell.appendChild(pieceImage(Chess.colorOf(piece), piece.toLowerCase()));
            cell.addEventListener('click', () => click(sq));
            cell.addEventListener('pointerdown', event => press(event, sq));
            board.appendChild(cell);
        }

        const enemy = s.color === 'w' ? 'b' : 'w';
        [[$('top'), enemy], [$('bottom'), s.color]].forEach(([el, c]) => {
            const mine = c === s.color;
            let text = s.names[c] ? `${s.names[c]} (${s.elos[c]})` : mine ? (myName() || 'You') : bot ? 'Choose your opponent' : s.open || versus === 'random' ? 'Random player' : 'Your friend';
            if (mine && s.names[c]) text += ' – you';
            if (solving) text = s.names[c];
            el.textContent = '';
            if (bot && !mine && state) el.appendChild(face(me.bot));
            const label = document.createElement('span');
            label.textContent = text;
            el.appendChild(label);
            if (s.clock || (!state && chosenMinutes())) {
                const clock = document.createElement('span');
                clock.className = 'clock';
                clock.dataset.color = c;
                el.appendChild(clock);
            }
            el.classList.toggle('active', full && !s.result && s.turn === c);
        });

        showClocks();

        const winner = s.winner === s.color ? 'You win! 🎉' : 'You lose.';
        const ends = {
            checkmate: `Checkmate! ${winner}`,
            cheat: s.winner === s.color ? `${friend} cheated. You win! 🎉` : 'You cheated.',
            resign: s.winner === s.color ? `${friend} resigned. You win! 🎉` : 'You resigned.',
            time: s.winner === s.color ? 'Time is up. You win! 🎉' : s.winner ? 'Your time is up. You lose.' : 'Time is up: a draw.',
            agreed: 'You agreed on a draw.',
            stalemate: 'Stalemate: a draw.',
            material: 'Draw: not enough pieces to checkmate.',
            fifty: 'Draw: 50 moves without a capture or a pawn move.',
            repetition: 'Draw: the same position three times.'
        };
        const rating = bot || !me ? '' : `Your rating: ${myElo()} (${me.change >= 0 ? '+' : ''}${me.change || 0})`;
        $('status').textContent = s.result ? `${ends[s.result]} ${rating}`
            : !full ? (s.open ? `${others === 0 ? 'No one is online right now.' : 'Looking for a player …'} Keep this page open.` : 'Waiting for your friend to join.')
                : myTurn ? (check >= 0 ? 'Check! Your turn.' : 'Your turn.')
                    : check >= 0 ? 'Check!' : `${s.names[enemy]} is thinking …`;

        drawMoves(s.history || []);
        $('resign').hidden = !full || !!s.result;
        const offered = !!s.draw && s.draw !== s.color;
        $('drawBox').hidden = !offered || !!s.result;
        $('drawText').textContent = `${friend} offers a draw.`;
        const offer = $('draw');
        offer.hidden = !full || !!s.result || offered;
        offer.disabled = !!s.asked || s.draw === s.color;
        offer.textContent = s.draw === s.color ? 'Draw offered …' : !s.asked ? '🤝 Offer draw' : bot ? 'The bot says no' : 'No draw';
        const rematch = $('rematch');
        rematch.hidden = !s.result;
        rematch.disabled = s.rematch === s.color;
        rematch.textContent = s.rematch === s.color ? `Waiting for ${friend.toLowerCase()} …` : s.rematch ? `${friend} wants to play again – yes!` : 'Play again';
    }

    // the list of all moves: number, white, black
    function drawMoves(history) {
        const list = $('moves');
        list.textContent = '';
        for (let i = 0; i < history.length; i += 2) {
            const row = document.createElement('li');
            [history[i], history[i + 1] || ''].forEach((text, j) => {
                const cell = document.createElement('span');
                cell.textContent = text;
                if (i + j === history.length - 1) cell.className = 'newest';
                row.appendChild(cell);
            });
            list.appendChild(row);
        }
        $('noMoves').hidden = history.length > 0;
        list.scrollTop = list.scrollHeight;
    }

    const canMove = () => !!state && !busy && !state.result && state.turn === state.color && !!state.names.w && !!state.names.b;

    // ---------- dragging a piece with the mouse or a finger ----------
    function press(event, sq) {
        const piece = state && state.board[sq];
        if (event.button || drag || !canMove() || !piece || Chess.colorOf(piece) !== state.color) return;
        drag = { from: sq, id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null };
    }
    function move(event) {
        if (!drag || event.pointerId !== drag.id) return;
        if (!drag.ghost) {
            // a small wobble is still a click
            if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
            if (!canMove()) { drag = null; return; }
            const piece = state.board[drag.from];
            const board = $('board');
            drag.ghost = pieceImage(Chess.colorOf(piece), piece.toLowerCase());
            drag.ghost.className = 'ghost';
            drag.ghost.style.width = drag.ghost.style.height = board.clientWidth / 8 + 'px';
            document.body.appendChild(drag.ghost);
            board.setPointerCapture(drag.id); // the squares are redrawn, the board stays
            selected = drag.from;
            targets = Chess.movesFrom(state, drag.from);
            draw();
        }
        drag.ghost.style.left = event.clientX + 'px';
        drag.ghost.style.top = event.clientY + 'px';
    }
    function release(event) {
        if (!drag || event.pointerId !== drag.id) return;
        const { from, ghost } = drag;
        drag = null;
        if (!ghost) return; // it was a click
        ghost.remove();
        const under = event.type === 'pointerup' && document.elementFromPoint(event.clientX, event.clientY);
        const cell = under && under.closest('#board .square');
        const to = cell ? Number(cell.dataset.sq) : -1;
        const good = targets.some(m => m.to === to);
        if (!good && to !== from) { selected = -1; targets = []; }
        draw();
        if (good) click(to);
    }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', release);
    document.addEventListener('pointercancel', release);

    function click(sq) {
        const s = state;
        if (!canMove()) return;
        $('promo').hidden = true;
        const move = targets.find(m => m.to === sq);
        if (move) {
            if (move.promotes) return choose(move);
            return send(move);
        }
        const piece = s.board[sq];
        if (sq !== selected && piece && Chess.colorOf(piece) === s.color) {
            selected = sq;
            targets = Chess.movesFrom(s, sq);
        } else {
            selected = -1;
            targets = [];
        }
        draw();
    }

    function choose(move) {
        const box = $('promo');
        box.querySelectorAll('button').forEach(b => b.remove());
        ['q', 'r', 'b', 'n'].forEach(type => {
            const button = document.createElement('button');
            button.type = 'button';
            button.appendChild(pieceImage(state.color, type));
            button.setAttribute('aria-label', WORD[type]);
            button.addEventListener('click', () => { box.hidden = true; send(move, type); });
            box.appendChild(button);
        });
        box.hidden = false;
    }

    async function send(move, promo) {
        if (mode === 'puzzle') return puzzleMove(move.from, move.to, promo);
        if (me.bot) return botMove(move.from, move.to, promo);
        await act('move', { from: move.from, to: move.to, promo });
    }

    async function act(name, extra) {
        if (me.bot) {
            const enemy = state.color === 'w' ? 'b' : 'w';
            if (name === 'resign') showBot({ ...state, clock: state.clock && { w: left('w'), b: left('b') }, result: 'resign', winner: enemy });
            if (name === 'draw' && !state.result) botDraw();
            if (name === 'rematch') startBot(me.bot, enemy, me.minutes); // next game with the other colour
            return;
        }
        const mine = me;
        busy = true;
        try {
            const data = await api(name, { ...mine, ...extra });
            if (me === mine) { shown = ''; update(data); fail(''); }
        } catch (error) {
            fail(message(error));
        } finally {
            busy = false;
        }
    }

    let starting = false; // two quick clicks must not make two games
    async function start(name, body) {
        if (starting) return;
        starting = true;
        fail('');
        const from = mode;
        try {
            const data = await api(name, { ...body, id: myId() });
            if (mode === from) enter(data);
            // gone back to the menu before a player was found: stop looking
            else if (name === 'random') await api(data.names.w && data.names.b ? 'resign' : 'cancel', { code: data.code, token: data.token });
        } catch (error) {
            fail(message(error));
        } finally {
            starting = false;
        }
    }

    // On "localhost" a friend can't use the link, so the Wi-Fi address of this computer is shown
    let base = location.origin;
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
        fetch('/api/chess/info').then(r => r.json()).then(info => { if (info.addresses[0]) base = info.addresses[0]; }).catch(() => {});
    }
    const inviteLink = () => `${base}${location.pathname}?game=${me.code}`;
    const showLink = () => { if (me) $('link').textContent = inviteLink(); };
    setInterval(showLink, 500);

    ChessBot.BOTS.forEach(bot => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.bot = bot.elo;
        button.appendChild(face(bot.elo));
        [[bot.name, ''], [bot.elo, 'elo']].forEach(([text, style]) => {
            const part = document.createElement('span');
            part.textContent = text;
            part.className = style;
            button.appendChild(part);
        });
        button.addEventListener('click', () => startBot(bot.elo, 'w'));
        $('bots').appendChild(button);
    });
    document.querySelectorAll('select.minutes').forEach(select => {
        [[0, 'No timer'], [1, '1 minute'], [3, '3 minutes'], [5, '5 minutes'], [10, '10 minutes'], [20, '20 minutes'], [30, '30 minutes']].forEach(([value, text]) => select.add(new Option(text, value)));
        select.value = chosenMinutes();
        select.addEventListener('change', () => {
            localStorage.setItem('chessMinutes', select.value);
            document.querySelectorAll('select.minutes').forEach(other => { other.value = select.value; });
            draw();
        });
    });
    showElo();
    $('modeOnline').addEventListener('click', () => { versus = 'friend'; chooseMode('online'); });
    // "Online" looks for a player at once; "Find a player" is for trying again, maybe with another timer
    $('modeRandom').addEventListener('click', () => { versus = 'random'; chooseMode('online'); start('random', { minutes: chosenMinutes() }); });
    $('modeLeaders').addEventListener('click', showLeaders);
    $('leadersBack').addEventListener('click', () => chooseMode(''));
    $('modeBot').addEventListener('click', () => chooseMode('bot'));
    $('modeMe').addEventListener('click', () => showMe(''));
    $('changeName').addEventListener('click', () => showMe('online'));
    $('meBack').addEventListener('click', () => chooseMode(cameFrom));
    $('nameForm').addEventListener('submit', async event => {
        event.preventDefault();
        const wanted = $('name').value.trim();
        if (!wanted) return nameMessage('Type a name first.', true);
        try {
            const data = await api('name', { id: myId(), name: wanted });
            keepName(data.name);
            nameMessage('Saved ✔ You are now ' + data.name + '.');
        } catch (error) {
            nameMessage(message(error), true);
        }
    });
    $('random').addEventListener('click', () => start('random', { minutes: chosenMinutes() }));
    $('create').addEventListener('click', () => start('create', { minutes: chosenMinutes() }));
    $('join').addEventListener('click', () => {
        const code = $('joinCode').value.trim().toUpperCase();
        if (!code) return fail('Type the code from your friend.');
        start('join', { code });
    });
    $('copy').addEventListener('click', () => {
        // the clipboard only works on localhost or https; otherwise the link can be marked by hand
        if (!navigator.clipboard) return fail('Press on the link to mark it, then copy it.');
        navigator.clipboard.writeText(inviteLink()).then(() => { $('copy').textContent = 'Copied ✔'; });
    });
    $('resign').addEventListener('click', () => { if (confirm('Do you really want to resign?')) act('resign'); });
    $('draw').addEventListener('click', () => act('draw', { answer: 'offer' }));
    $('accept').addEventListener('click', () => act('draw', { answer: 'accept' }));
    $('decline').addEventListener('click', () => act('draw', { answer: 'decline' }));
    $('rematch').addEventListener('click', () => act('rematch'));
    const mayLeave = () => mode === 'puzzle' || !state || !!state.result || !(state.names.w && state.names.b) || confirm('Leave this game?');
    $('leave').addEventListener('click', () => { if (mayLeave()) leave(''); });
    $('menu').addEventListener('click', () => {
        if (!mayLeave()) return;
        mode = '';
        leave('');
    });

    const invited = new URLSearchParams(location.search).get('game');
    const saved = JSON.parse(sessionStorage.getItem('chess') || 'null');
    if (saved && saved.bot && saved.data.elos && !invited) {
        me = { bot: saved.bot, minutes: saved.minutes };
        mode = 'bot';
        showBot(saved.data);
    } else if (saved && !saved.bot && (!invited || invited === saved.code)) {
        api('state', saved).then(data => enter({ ...data, token: saved.token })).catch(() => leave(''));
    } else if (invited) {
        $('joinCode').value = invited;
        mode = 'online';
    }
    draw();

    localStorage.removeItem('chessRating'); // the old, unprotected rating
    checkName();
    imHere();
    guard();
    setInterval(guard, 2000);
    // a ban or a newer rating from the server
    api('leaders', { id: myId() }).then(data => { applyBan(data.ban); if (data.you !== null) saveElo(data.you); }).catch(() => {});
})();
