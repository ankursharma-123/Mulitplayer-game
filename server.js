const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const TICK_RATE = 60;
const TICK_INTERVAL = 1000 / TICK_RATE;
const COIN_SPAWN_INTERVAL = 3000;
const MAP_WIDTH = 800;
const MAP_HEIGHT = 600;
const PLAYER_SIZE = 30;
const COIN_SIZE = 20;
const PLAYER_SPEED = 200;
const COLLISION_DISTANCE = (PLAYER_SIZE + COIN_SIZE) / 2;
const SIMULATED_LATENCY = 200;

const gameState = {
  players: new Map(),
  coins: [],
  nextCoinId: 0,
  gameStarted: false,
  gameStartTime: 0
};

let lastCoinSpawn = Date.now();

const httpServer = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    fs.readFile(path.join(__dirname, 'client.html'), (err, data) => {
      if (err) {
        res.writeHead(500);
        res.end('Error loading client.html');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(data);
    });
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

const wss = new WebSocket.Server({ server: httpServer });

function simulateLatency(callback) {
  setTimeout(callback, SIMULATED_LATENCY);
}

function sendToClient(ws, message) {
  simulateLatency(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  });
}

function broadcast(message, excludeWs = null) {
  wss.clients.forEach(client => {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      sendToClient(client, message);
    }
  });
}

function spawnCoin() {
  const coin = {
    id: gameState.nextCoinId++,
    x: Math.random() * (MAP_WIDTH - COIN_SIZE * 2) + COIN_SIZE,
    y: Math.random() * (MAP_HEIGHT - COIN_SIZE * 2) + COIN_SIZE
  };
  gameState.coins.push(coin);
  
  broadcast({
    type: 'coinSpawned',
    coin: coin
  });
  
  console.log(`Coin spawned at (${coin.x.toFixed(0)}, ${coin.y.toFixed(0)})`);
}

function checkCoinCollisions(player) {
  for (let i = gameState.coins.length - 1; i >= 0; i--) {
    const coin = gameState.coins[i];
    const dx = player.x - coin.x;
    const dy = player.y - coin.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance < COLLISION_DISTANCE) {
      gameState.coins.splice(i, 1);
      player.score++;
      
      broadcast({
        type: 'coinCollected',
        coinId: coin.id,
        playerId: player.id,
        newScore: player.score
      });
      
      console.log(`Player ${player.id} collected coin ${coin.id}. Score: ${player.score}`);
    }
  }
}

function updatePlayer(player, dt) {
  if (!player.input) return;
  
  const speed = PLAYER_SPEED * dt;
  let dx = 0;
  let dy = 0;
  
  if (player.input.up) dy -= speed;
  if (player.input.down) dy += speed;
  if (player.input.left) dx -= speed;
  if (player.input.right) dx += speed;
  
  if (dx !== 0 || dy !== 0) {
    const length = Math.sqrt(dx * dx + dy * dy);
    dx = (dx / length) * speed;
    dy = (dy / length) * speed;
    
    player.x = Math.max(PLAYER_SIZE / 2, Math.min(MAP_WIDTH - PLAYER_SIZE / 2, player.x + dx));
    player.y = Math.max(PLAYER_SIZE / 2, Math.min(MAP_HEIGHT - PLAYER_SIZE / 2, player.y + dy));
    
    checkCoinCollisions(player);
  }
}

function gameLoop() {
  if (!gameState.gameStarted) return;
  
  const now = Date.now();
  const dt = TICK_INTERVAL / 1000;
  
  gameState.players.forEach(player => {
    updatePlayer(player, dt);
  });
  
  if (now - lastCoinSpawn > COIN_SPAWN_INTERVAL) {
    spawnCoin();
    lastCoinSpawn = now;
  }
  
  const stateUpdate = {
    type: 'stateUpdate',
    timestamp: now,
    players: Array.from(gameState.players.values()).map(p => ({
      id: p.id,
      x: p.x,
      y: p.y,
      score: p.score
    })),
    coins: gameState.coins
  };
  
  broadcast(stateUpdate);
}

function startGame() {
  if (gameState.gameStarted) return;
  
  console.log('\n=== GAME STARTING ===');
  gameState.gameStarted = true;
  gameState.gameStartTime = Date.now();
  
  for (let i = 0; i < 3; i++) {
    spawnCoin();
  }
  
  broadcast({
    type: 'gameStarted',
    mapWidth: MAP_WIDTH,
    mapHeight: MAP_HEIGHT
  });
  
  setInterval(gameLoop, TICK_INTERVAL);
}

wss.on('connection', (ws) => {
  const playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  const player = {
    id: playerId,
    ws: ws,
    x: Math.random() * (MAP_WIDTH - PLAYER_SIZE * 2) + PLAYER_SIZE,
    y: Math.random() * (MAP_HEIGHT - PLAYER_SIZE * 2) + PLAYER_SIZE,
    score: 0,
    input: { up: false, down: false, left: false, right: false }
  };
  
  gameState.players.set(playerId, player);
  
  console.log(`Player connected: ${playerId} (Total: ${gameState.players.size})`);
  
  sendToClient(ws, {
    type: 'connected',
    playerId: playerId,
    playerData: {
      id: player.id,
      x: player.x,
      y: player.y,
      score: player.score
    }
  });
  
  const otherPlayers = Array.from(gameState.players.values())
    .filter(p => p.id !== playerId)
    .map(p => ({ id: p.id, x: p.x, y: p.y, score: p.score }));
  
  if (otherPlayers.length > 0) {
    sendToClient(ws, {
      type: 'existingPlayers',
      players: otherPlayers
    });
  }
  
  broadcast({
    type: 'playerJoined',
    player: { id: player.id, x: player.x, y: player.y, score: player.score }
  }, ws);
  
  if (gameState.players.size >= 2 && !gameState.gameStarted) {
    setTimeout(() => startGame(), 2000);
  }
  
  ws.on('message', (message) => {
    simulateLatency(() => {
      try {
        const data = JSON.parse(message);
        
        if (data.type === 'input') {
          const player = gameState.players.get(playerId);
          if (player) {
            player.input = data.input;
          }
        }
      } catch (err) {
        console.error('Error parsing message:', err);
      }
    });
  });
  
  ws.on('close', () => {
    gameState.players.delete(playerId);
    console.log(`Player disconnected: ${playerId} (Remaining: ${gameState.players.size})`);
    
    broadcast({
      type: 'playerLeft',
      playerId: playerId
    });
  });
});

httpServer.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  Multiplayer Coin Collector - Game Server                 ║
║  Server running on http://localhost:${PORT}                   ║
║                                                            ║
║  Simulated Network Latency: ${SIMULATED_LATENCY}ms                         ║
║  Waiting for 2 players to connect...                      ║
╚════════════════════════════════════════════════════════════╝
`);
});
