# Quick Start Guide

## Run the Game in 3 Steps:

### Step 1: Install
```bash
npm install
```

### Step 2: Start Server
```bash
npm start
```
Server will start on http://localhost:3000

### Step 3: Open Two Browser Windows
- **Window 1**: http://localhost:3000
- **Window 2**: http://localhost:3000

**Place windows side-by-side to see both players!**

## Controls
- **Arrow Keys** or **WASD** to move
- Collect coins ($) to score points

## What to Observe

### ✅ Smooth Movement (Interpolation Working)
Even with 200ms latency, players move smoothly without stuttering. This is achieved through:
- Client-side entity interpolation
- Snapshot buffering
- Time-delayed rendering

### ✅ Server Authority (Security Working)
- Server validates all movements
- Server detects coin collisions
- Clients can only send input, not positions or scores
- Try opening dev console and manually changing score - it won't work!

### ✅ Network Latency (200ms Simulation)
- Notice ~400ms delay from pressing key to seeing result
- Movement feels slightly "laggy" but stays smooth
- Other player's movement updates with delay

## For Video Recording

1. Start server: `npm start`
2. Open browser windows side-by-side
3. Show both screens simultaneously
4. Move players around to demonstrate smooth interpolation
5. Collect coins to show score updates
6. Point out the 200ms latency indicator on screen

## Testing Checklist

- [ ] Both clients connect successfully
- [ ] Game starts automatically with 2 players
- [ ] Players can move using keyboard
- [ ] Coins spawn every 3 seconds
- [ ] Collecting coins increases score
- [ ] Movement is smooth (no stuttering)
- [ ] Both clients see same game state
- [ ] ~400ms input lag is noticeable but playable

## Architecture Highlights

**Server (server.js)**
- 60 tick/sec game loop
- Authoritative collision detection
- 200ms send delay on all messages
- 200ms receive delay on all inputs

**Client (client.html)**
- WebSocket connection
- Input-only communication
- Interpolation with 100ms render delay
- No client-side prediction

## Common Issues

**"Cannot find module 'ws'"**
→ Run `npm install`

**"EADDRINUSE: port already in use"**
→ Change PORT in server.js line 5

**Players not moving smoothly**
→ This is the point of the test! We use interpolation to smooth out the 200ms delays

**Only one player shows up**
→ Open a second browser window/tab to http://localhost:3000

---

**Ready for submission! 🚀**
