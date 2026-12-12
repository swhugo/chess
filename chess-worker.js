// The bot thinks here, so the page stays usable while it is thinking.
importScripts('chess-rules.js', 'chess-bot.js');
onmessage = event => postMessage(ChessBot.best(event.data.game, event.data.elo, event.data.maxTime));
