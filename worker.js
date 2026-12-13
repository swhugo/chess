// The chess server on Cloudflare. The pages are handed out by Cloudflare itself; only /api/ comes here.
// One "Lobby" (a Durable Object) holds all games and saves them, so nothing is forgotten.
import { DurableObject } from 'cloudflare:workers';
import lobby from './chess-lobby.js';

const send = (status, data) => new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

export default {
    fetch(request, env) {
        if (!new URL(request.url).pathname.startsWith('/api/chess/')) return env.ASSETS.fetch(request);
        return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(request);
    }
};

export class Lobby extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        // load everything once before the first request is answered
        ctx.blockConcurrencyWhile(async () => {
            const players = {};
            (await ctx.storage.list({ prefix: 'player:' })).forEach((value, key) => { players[key.slice(7)] = value; });
            const rooms = new Map();
            (await ctx.storage.list({ prefix: 'room:' })).forEach((room, key) => { rooms.set(key.slice(5), room); });
            const visits = {};
            (await ctx.storage.list({ prefix: 'day:' })).forEach((day, key) => { visits[key.slice(4)] = day; });
            this.action = lobby.createLobby({
                players,
                rooms,
                visits,
                savePlayer: id => { ctx.storage.put('player:' + id, players[id]); },
                saveRoom: room => { ctx.storage.put('room:' + room.code, room); },
                dropRoom: code => { ctx.storage.delete('room:' + code); },
                saveDay: day => { ctx.storage.put('day:' + day, visits[day]); },
                dropDay: day => { ctx.storage.delete('day:' + day); }
            });
        });
    }

    async fetch(request) {
        const name = new URL(request.url).pathname.slice('/api/chess/'.length);
        // there are no Wi-Fi addresses here, the link in the browser is the one for friends
        if (request.method === 'GET' && name === 'info') return send(200, { addresses: [] });
        if (request.method !== 'POST' || !String(request.headers.get('Content-Type')).startsWith('application/json')) return send(405, { error: 'Not allowed.' });
        const text = await request.text();
        if (text.length > 1000) return send(413, { error: 'Bad request.' });
        let body;
        try { body = JSON.parse(text) || {}; } catch (error) { return send(400, { error: 'Bad request.' }); }
        const [status, data] = this.action(name, body, request.headers.get('CF-Connecting-IP') || '');
        return send(status, data);
    }
}
