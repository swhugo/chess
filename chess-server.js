// The chess server on this computer: the leader board is a file, running games are kept in memory.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLobby } = require('./chess-lobby');

const FILE = process.env.CHESS_SCORES || path.join(__dirname, 'chess-scores.json');
let players = {};
try {
    players = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch (error) {
    // no file yet is fine; a broken one must not be overwritten
    if (error.code !== 'ENOENT') throw error;
}
const action = createLobby({
    players,
    rooms: new Map(),
    savePlayer: () => {
        try {
            fs.writeFileSync(FILE, JSON.stringify(players));
        } catch (error) {
            console.error('Could not save the leader board:', error.message);
        }
    },
    saveRoom: () => {},
    dropRoom: () => {}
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
