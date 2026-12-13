// The chess server on this computer: the leader board and who was online are files, running games
// are kept in memory.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLobby } = require('./chess-lobby');

const FILE = process.env.CHESS_SCORES || path.join(__dirname, 'chess-scores.json');
const VISITS_FILE = process.env.CHESS_VISITS || path.join(__dirname, 'chess-visits.json');

function load(file) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        // no file yet is fine; a broken one must not be overwritten
        if (error.code !== 'ENOENT') throw error;
        return {};
    }
}
function save(file, data) {
    try {
        fs.writeFileSync(file, JSON.stringify(data));
    } catch (error) {
        console.error(`Could not save ${path.basename(file)}:`, error.message);
    }
}
const players = load(FILE);
const visits = load(VISITS_FILE);
const action = createLobby({
    players,
    rooms: new Map(),
    visits,
    savePlayer: () => save(FILE, players),
    saveRoom: () => {},
    dropRoom: () => {},
    saveDay: () => save(VISITS_FILE, visits),
    dropDay: () => {} // saved together with the new day
});

const send = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
};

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
