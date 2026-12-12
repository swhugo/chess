const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const chess = require('./chess-server');

const PORT = process.env.PORT || 3001;
const ROOT = __dirname;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

function notFound(res) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>404 Not found</h1>');
}

// Only the files of the website: nothing outside the folder and nothing hidden
function serveFile(res, pathname) {
    const filePath = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
    const relative = path.relative(ROOT, filePath);
    const hidden = relative.split(path.sep).some(part => part.startsWith('.'));
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()];
    if (!type || hidden || path.isAbsolute(relative)) return notFound(res);
    fs.readFile(filePath, (error, content) => {
        if (error) return notFound(res);
        res.writeHead(200, { 'Content-Type': type });
        res.end(content);
    });
}

const server = http.createServer((req, res) => {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (error) {
        return notFound(res);
    }
    if (pathname.startsWith('/api/chess/')) return chess.handle(req, res, pathname, PORT);
    serveFile(res, pathname);
});

server.listen(PORT, () => {
    console.log(`Chess runs at http://localhost:${PORT}`);
    Object.values(os.networkInterfaces()).flat()
        .filter(address => address.family === 'IPv4' && !address.internal)
        .forEach(address => console.log(`For devices in the same Wi-Fi: http://${address.address}:${PORT}`));
});
