# Chess

Play online with friends or against bots, with timer, Elo, leaderboard and daily puzzles.

## Start

    npm start

Then open http://localhost:3001. Friends in the same Wi-Fi use the address the server prints.

On GitHub Pages only the bots and puzzles work: online games need the server.

## On the internet (Cloudflare)

Online games, leaderboard and Elo work for everybody, and nothing is forgotten.

1. Sign up at https://dash.cloudflare.com (free plan).
2. Workers & Pages, Create, import this repository from GitHub. The project name is `chess`, the deploy command `npx wrangler deploy`.
3. The game is then at the workers.dev address that is shown. Every push to GitHub updates it.

`worker.js` and `wrangler.jsonc` are for Cloudflare; `server.js` and `chess-server.js` for your own computer.
Both use the same games (`chess-lobby.js`). To try the Cloudflare version at home: `npx wrangler dev`.

The chess pieces are by Colin M.L. Burnett (CC BY-SA 3.0), see [pieces/LICENSE.txt](pieces/LICENSE.txt).
