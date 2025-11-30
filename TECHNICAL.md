# Multiplayer Coin Collector - Technical Documentation

## System Architecture

### Overview
This is a client-server multiplayer game demonstrating:
- Server-authoritative game state
- Client-side entity interpolation
- Network latency simulation (200ms)
- WebSocket-based real-time communication

### Components

#### 1. Game Server (`server.js`)
**Responsibilities:**
- Maintain authoritative game state
- Process client inputs
- Update player positions
- Detect collisions
- Manage coin spawning
- Broadcast state updates

**Key Parameters:**
```javascript
TICK_RATE = 60 Hz           // Server update frequency
COIN_SPAWN_INTERVAL = 3s    // New coin every 3 seconds
MAP_WIDTH = 800px           // Game world dimensions
MAP_HEIGHT = 600px
PLAYER_SPEED = 200 px/s     // Movement speed
SIMULATED_LATENCY = 200ms   // Network delay
```

**Game Loop (60 Hz):**
1. Process queued player inputs
2. Update player positions (server-side physics)
3. Check coin collisions
4. Spawn new coins (every 3s)
5. Broadcast state to all clients

**Network Latency Implementation:**
```javascript
function simulateLatency(callback) {
  setTimeout(callback, 200); // Delay all messages by 200ms
}
```

#### 2. Game Client (`client.html`)
**Responsibilities:**
- Capture player input
- Send input to server
- Receive state updates
- Interpolate entity positions
- Render game state

**Interpolation System:**

The client implements **entity interpolation** to smooth out delayed network updates:

```
Current Time: T = 1000ms
Render Time: T - 100ms = 900ms  (render in the past)

Snapshot Buffer:
[800ms: pos(10,20)] ← from
[950ms: pos(15,25)] ← to
[1050ms: pos(20,30)] (future)

Interpolate between 800ms and 950ms snapshots
to render smooth position at 900ms
```

**Interpolation Algorithm:**
```javascript
class InterpolatedEntity {
  interpolate(currentTime) {
    const renderTime = currentTime - INTERPOLATION_DELAY; // 100ms delay
    
    // Find two snapshots that bracket renderTime
    while (buffer[1].timestamp <= renderTime) {
      buffer.shift(); // Remove old snapshots
    }
    
    // Linear interpolation between two snapshots
    const from = buffer[0];
    const to = buffer[1];
    const progress = (renderTime - from.timestamp) / (to.timestamp - from.timestamp);
    
    this.x = lerp(from.x, to.x, progress);
    this.y = lerp(from.y, to.y, progress);
  }
}
```

**Why Interpolation Works:**
- Server sends updates at 60 Hz (every ~16ms)
- Updates arrive with 200ms delay
- Client buffers recent snapshots
- Renders 100ms in the past
- Always has 2+ snapshots to interpolate between
- Result: Smooth movement despite latency

## Network Protocol

### Message Types

#### Client → Server

**1. Input Message**
```json
{
  "type": "input",
  "input": {
    "up": false,
    "down": false,
    "left": true,
    "right": false
  }
}
```
Sent every frame when input changes.

#### Server → Client

**1. Connection Confirmation**
```json
{
  "type": "connected",
  "playerId": "player_12345_abc",
  "playerData": {
    "id": "player_12345_abc",
    "x": 400,
    "y": 300,
    "score": 0
  }
}
```

**2. State Update (60 Hz)**
```json
{
  "type": "stateUpdate",
  "timestamp": 1638360000000,
  "players": [
    {"id": "player1", "x": 100, "y": 200, "score": 3},
    {"id": "player2", "x": 300, "y": 400, "score": 5}
  ],
  "coins": [
    {"id": 0, "x": 250, "y": 150},
    {"id": 1, "x": 600, "y": 450}
  ]
}
```

**3. Coin Collection Event**
```json
{
  "type": "coinCollected",
  "coinId": 5,
  "playerId": "player1",
  "newScore": 4
}
```

**4. Game Started**
```json
{
  "type": "gameStarted",
  "mapWidth": 800,
  "mapHeight": 600
}
```

## Security Model

### Server Authority
All critical game logic runs on the server:

✅ **Position Validation**
```javascript
// Server clamps positions to map bounds
player.x = Math.max(15, Math.min(785, player.x + dx));
player.y = Math.max(15, Math.min(585, player.y + dy));
```

✅ **Collision Detection**
```javascript
// Server checks distance between player and coin
const distance = Math.sqrt(dx*dx + dy*dy);
if (distance < COLLISION_DISTANCE) {
  // Server removes coin and updates score
  player.score++;
}
```

✅ **Score Management**
- Clients display scores but cannot modify them
- Only server can increment scores
- Score updates broadcast from server

### Attack Resistance

**Scenario: Client modifies local score**
- Client can change displayed number
- Server still maintains true score
- All other clients see server's score
- When server updates, client score resets

**Scenario: Client sends fake position**
- Clients only send input (key presses)
- Server computes position from input
- Client cannot teleport or move faster

**Scenario: Client claims coin collection**
- Not possible - clients cannot send "collected coin" messages
- Server detects collisions based on server-side positions

## Performance Characteristics

### Network Traffic

**Client → Server:**
- ~60 messages/sec (input updates)
- ~50 bytes per message
- **~3 KB/sec per client**

**Server → Client:**
- 60 messages/sec (state updates)
- ~200 bytes per message (2 players, 3-5 coins)
- **~12 KB/sec per client**

**Total bandwidth: ~15 KB/sec per client**

### Latency Analysis

| Event | Time | Cumulative |
|-------|------|------------|
| Player presses key | T+0ms | 0ms |
| Client sends input | T+0ms | 0ms |
| Network delay | T+200ms | 200ms |
| Server processes | T+200ms | 200ms |
| Server broadcasts | T+200ms | 200ms |
| Network delay | T+400ms | 400ms |
| Client interpolates | T+400ms | 400ms |
| **Total round-trip** | | **~400ms** |

### CPU Usage
- Server: < 5% (single core, 60 Hz loop)
- Client: < 10% (rendering + interpolation)

## Testing & Validation

### Functional Tests
- [ ] 2 players can connect
- [ ] Game starts automatically
- [ ] Players move independently
- [ ] Coins spawn every 3 seconds
- [ ] Collision detection works
- [ ] Scores update correctly
- [ ] Player disconnect handled

### Quality Tests
- [ ] Movement is smooth (no stuttering)
- [ ] ~400ms input lag present
- [ ] Multiple clients see same state
- [ ] No position desync between clients

### Security Tests
- [ ] Client cannot spoof score
- [ ] Client cannot teleport
- [ ] Client cannot collect coins remotely
- [ ] Server validates all actions

## Extending the System

### Adding Client-Side Prediction
To reduce perceived latency:
```javascript
// Predict local player movement immediately
if (isLocalPlayer) {
  predictPosition(input);
}
// When server update arrives, reconcile
reconcilePosition(serverPosition);
```

### Adding Dead Reckoning
For smoother interpolation with packet loss:
```javascript
// Extrapolate position when packets delayed
if (noRecentUpdate) {
  extrapolatePosition(lastVelocity);
}
```

### Scaling to More Players
- Current: 2 players, ~200 bytes/update
- 10 players: ~800 bytes/update
- Consider delta compression for >10 players

## References

### Network Interpolation
- Valve Source Engine networking
- Gaffer On Games - "Networked Physics"
- Gabriel Gambetta - "Fast-Paced Multiplayer"

### Server Authority
- Glenn Fiedler - "Client-Server Architecture"
- Riot Games - "League of Legends Networking"

---

**Implementation Date:** November 2024  
**Test:** KRAFTON Associate Game Developer  
**Focus:** State Synchronization & Network Resilience
