const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const fs = require("fs");
const https = require("https");

/* ── Config ───────────────────────────────────────────── */
const PORT = process.env.PORT || 3000;
const TIMER_DURATION = 86400000; // 24h in ms
const DATA_FILE = path.join(__dirname, "gameData.json");
const BACKUP_FILE = path.join(__dirname, "data_backup.json");
const VERSION_FILE = path.join(__dirname, "version.json");

/* ── Timer Durations ── */
const TIMER_24H = 86400000;
const TIMER_12H = 43200000;
const TIMER_1H = 3600000;
const TIMER_5M = 300000;
const TIMER_60S = 60000;

function getTimerDuration(clicks) {
  if (clicks < 30000) return TIMER_24H;
  if (clicks < 35000) return TIMER_12H;
  if (clicks < 42000) return TIMER_1H;
  if (clicks < 48000) return TIMER_5M;
  return TIMER_60S;
}

/* ── Version ─────────────────────────────────────────── */
let appVersion = { version: "1.2.5", build: 36, lastUpdate: "2026-02-21" };
try {
  appVersion = JSON.parse(fs.readFileSync(VERSION_FILE, "utf8"));
  console.log(`📋 Version: v${appVersion.version}-b${appVersion.build} (${appVersion.lastUpdate})`);
} catch (e) {
  console.warn("⚠️  Could not read version.json — using defaults.");
}

/* ── App & Server ────────────────────────────────────── */
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});

/* ── Static files ─────────────────────────────────────── */
app.use(express.static(path.join(__dirname, "public")));

let onlineCount = 0;

/* ── Game State (defaults) ── */
let gameState = {
  pot: 0,
  price: 0.00001, // Will be overridden by $0.03 calc on start
  deadline: Date.now() + TIMER_DURATION,
  snipers: [],
  grinders: [],
  totalClicks: 0,
  lastWallet: null,
  leaderMessage: { text: "Focus. Click. Win.", wallet: null },
  ended: false,
  ethPrice: 2500, // Default fallback
};

let clickCounts = {};    // { wallet: clickCount }
let clickHistory = [];   // ordered list of wallets (most recent first)
let nicknames = {};      // { wallet: nickname }
let chatHistory = [];    // last 50 chat messages

/* ── Rate Limiting & Auth Logic ── */
const walletRateLimits = new Map();
const ipRateLimits = new Map();
let chatChargesMap = {}; // { wallet: numeric charge logic }

/* ── Moderation ── */
const urlRegex = /(https?:\/\/[^\s]+)|(www\.[^\s]+)|([a-z0-9-]+\.(com|org|net|io|gov|edu|uk|ua|ru|me|biz|info|website|app|xyz))/gi;
// Note: This is a basic blacklist. In production, consider a professional moderation API.
const badWords = [
  "хуй", "пізда", "єбать", "сука", "курва", "блять", "пизда", "ебать", "блядь", // UKR/RU
  "fuck", "shit", "bitch", "cunt", "asshole", "dick", "pussy" // EN
];

function isOffensive(text) {
  const content = String(text).toLowerCase();
  if (urlRegex.test(content)) return true;
  return badWords.some(word => content.includes(word));
}

/* ═══════════════════════════════════════════════════════
   PERSISTENCE
   ═══════════════════════════════════════════════════════ */

/**
 * Save current game state + click data + nicknames to disk.
 * Also writes a backup copy so a corrupted main file can be recovered.
 */
let isSaving = false;
let pendingSave = false;

function saveData() {
  if (isSaving) {
    pendingSave = true;
    return;
  }
  isSaving = true;

  try {
    const payload = {
      gameState,
      clickCounts,
      clickHistory,
      nicknames,
      chatHistory,
    };
    const json = JSON.stringify(payload, null, 2);

    // FIXED: Write backup and main asynchronously to not freeze Node event loop
    fs.writeFile(DATA_FILE, json, "utf8", (err) => {
      if (err) console.error("⚠️  saveData() main failed:", err.message);

      fs.writeFile(BACKUP_FILE, json, "utf8", (backupErr) => {
        if (backupErr) console.warn("⚠️  saveData() backup failed:", backupErr.message);

        isSaving = false;
        if (pendingSave) {
          pendingSave = false;
          saveData();
        }
      });
    });
  } catch (err) {
    console.error("⚠️  saveData() prep failed:", err.message);
    isSaving = false;
  }
}

/**
 * Parse JSON from a file path. Returns null on any failure.
 */
function tryParse(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

/**
 * Load persisted game state from disk on startup.
 * If the main file is corrupt/missing, automatically falls back to the backup.
 * If the deadline has already passed, marks the game as ended.
 */
function loadData() {
  let data = null;
  let source = "main";

  if (fs.existsSync(DATA_FILE)) {
    data = tryParse(DATA_FILE);
    if (!data) {
      console.warn("⚠️  Main save file corrupt — trying backup...");
    }
  }

  if (!data && fs.existsSync(BACKUP_FILE)) {
    data = tryParse(BACKUP_FILE);
    source = "backup";
    if (data) console.warn("✅  Recovered from backup file.");
  }

  if (!data) {
    console.log("📂 No valid save file found — starting fresh.");
    return;
  }

  const { gameState: saved, clickCounts: cc, clickHistory: ch, nicknames: nicks } = data;

  // Restore mutable state
  gameState = { ...gameState, ...saved };
  clickCounts = cc || {};
  clickHistory = ch || [];
  nicknames = nicks || {};
  chatHistory = data.chatHistory || [];

  // If the deadline already passed while the server was offline, end the game
  if (!gameState.ended && Date.now() >= gameState.deadline) {
    gameState.ended = true;
    console.log("🏁 Game ended while server was offline — marking as ended.");
  }

  console.log(
    `✅ Loaded save (${source}): pot=${gameState.pot.toFixed(4)} ETH | ` +
    `clicks=${gameState.totalClicks} | ended=${gameState.ended}`
  );
}

// rate limit cleanup
setInterval(() => {
  const now = Date.now();
  for (const [wallet, time] of walletRateLimits.entries()) {
    if (now - time > 60000) walletRateLimits.delete(wallet);
  }
  for (const [ip, time] of ipRateLimits.entries()) {
    if (now - time > 60000) ipRateLimits.delete(ip);
  }
}, 600000); // Every 10 min

/* ── Socket.io ────────────────────────────────────────── */
io.on("connection", (socket) => {
  console.log(`⚡ Client connected: ${socket.id}`);

  // Send current state + version + nicknames to new client
  onlineCount++;
  io.emit("game:online-count", onlineCount);
  socket.emit("game:sync", { ...gameState, appVersion, nicknames, chatHistory });

  socket.on("game:set-nickname", (data) => {
    const { wallet, nickname } = data;
    if (wallet && nickname) {
      // Hardened sanitization: Strip all HTML tags and control chars
      const cleanNick = nickname.replace(/<[^>]*>?/gm, "").trim().slice(0, 20);
      const ua = String(wallet).toLowerCase().trim();

      // Basic validation: must look like a wallet
      if (!ua.startsWith("0x") || ua.length < 10) return;

      // UNIQUE NICKNAME CHECK
      const existingWallet = Object.keys(nicknames).find(w => nicknames[w].toLowerCase() === cleanNick.toLowerCase());
      if (existingWallet && existingWallet !== ua) {
        socket.emit("nickname:error", { message: "Nickname already taken!" });
        return;
      }

      nicknames[ua] = cleanNick;
      saveData();
      io.emit("game:nicknames", nicknames);
    }
  });

  socket.on("game:set-message", (data) => {
    const { wallet, message } = data;
    const ua = wallet?.toLowerCase().trim();
    const leader = gameState.grinders[0]?.wallet?.toLowerCase().trim();

    if (ua && leader && ua === leader && message) {
      // Hardened sanitization
      const cleanMsg = message.replace(/<[^>]*>?/gm, "").trim().slice(0, 60);
      gameState.leaderMessage = {
        text: cleanMsg,
        wallet: ua
      };
      console.log(`📣 Shoutout updated by ${ua}: ${gameState.leaderMessage.text}`);
      saveData();
      io.emit("game:update", { ...gameState, appVersion, nicknames, serverTime: Date.now() });
    }
  });


  socket.on("click", (data) => {
    // FIXED: Prevent late incoming clicks from bypassing the deadline
    if (gameState.ended || Date.now() >= gameState.deadline) return;

    const { wallet } = data;
    if (!wallet) return;

    const now = Date.now();
    const userWallet = String(wallet).toLowerCase().trim();

    // FIXED: Use socket.handshake.address directly to prevent IP spoofing 
    // unless you are 100% behind a trusted reverse proxy like Cloudflare/Nginx.
    const userIP = socket.handshake.address;

    // Payload validation
    if (!userWallet.startsWith("0x") || userWallet.length < 10) {
      console.warn(`🚫 Invalid wallet from ${userIP}: ${userWallet}`);
      return;
    }

    // Check Wallet Limit (30s)
    if (walletRateLimits.has(userWallet) && (now - walletRateLimits.get(userWallet) < 30000)) {
      socket.emit("click:error", { message: "Slow down! 30s cooldown." });
      return;
    }

    // Check IP Limit (30s)
    if (ipRateLimits.has(userIP) && (now - ipRateLimits.get(userIP) < 30000)) {
      socket.emit("click:error", { message: "IP Cooldown! 30s limit per device." });
      return;
    }

    // update limits
    walletRateLimits.set(userWallet, now);
    ipRateLimits.set(userIP, now);

    console.log(`🖱️  Click from ${userWallet} [IP: ${userIP}]`);

    // Update nickname if provided in click event
    if (data?.nickname) {
      const cleanNick = data.nickname.replace(/<[^>]*>?/gm, "").trim().slice(0, 20);
      const existingWallet = Object.keys(nicknames).find(w => nicknames[w].toLowerCase() === cleanNick.toLowerCase());
      if (!existingWallet || existingWallet === userWallet) {
        nicknames[userWallet] = cleanNick;
      }
    }

    // 1. Update financial state
    gameState.totalClicks++;
    gameState.pot = parseFloat((gameState.pot + (gameState.price * 0.9)).toFixed(8)); // +90% to pot
    gameState.price = parseFloat((gameState.price * 1.0002).toFixed(10)); // +0.02% per click
    gameState.deadline = Date.now() + getTimerDuration(gameState.totalClicks);
    gameState.lastWallet = wallet;

    // 2. Track clicks & leaderboards
    clickCounts[wallet] = (clickCounts[wallet] || 0) + 1;
    // Removed: filter() so a wallet can occupy multiple sniper positions
    clickHistory.unshift(wallet);
    if (clickHistory.length > 100) clickHistory.length = 100;

    // 3. Build TOP-3 lists
    gameState.snipers = clickHistory.slice(0, 3);

    // Aggregating unique wallets for Grinders list
    const uniqueGrinders = Object.entries(clickCounts)
      .map(([w, c]) => ({ wallet: w, clicks: c }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 3);

    gameState.grinders = uniqueGrinders;

    // Add chat charge
    chatChargesMap[userWallet] = (chatChargesMap[userWallet] || 0) + 1;

    // 4. Persist & broadcast
    saveData();
    io.emit("game:update", { ...gameState, appVersion, nicknames, serverTime: Date.now() });
  });

  // PREMIUM TROLLBOX (CHAT)
  socket.on("chat:message", (data) => {
    // Basic sanitization
    const text = String(data.text || "").trim().slice(0, 100);
    if (!text) return;

    // Server-Side Verification for Chat Charges!
    const ua = String(data.wallet || "").toLowerCase().trim();
    if (!chatChargesMap[ua] || chatChargesMap[ua] <= 0) {
      socket.emit("chat:error", { message: "No charges left! Click button to earn chat charges." });
      return;
    }

    if (isOffensive(text)) {
      console.warn(`🚫 Moderated message from ${data.wallet}: ${text}`);
      socket.emit("chat:error", { message: "Links or offensive language not allowed!" });
      return;
    }

    chatChargesMap[ua]--;

    const payload = {
      wallet: data.wallet,
      text: text,
      timestamp: Date.now()
    };

    console.log(`💬 Chat from ${data.wallet}: ${text}`);
    chatHistory.push(payload);
    if (chatHistory.length > 50) chatHistory = chatHistory.slice(-50);
    saveData();
    io.emit("chat:message", payload);
  });

  socket.on("disconnect", () => {
    onlineCount = Math.max(0, onlineCount - 1);
    io.emit("game:online-count", onlineCount);
    console.log(`💤 Client disconnected: ${socket.id}`);
  });
});

/* ── Game Loop (End Check) ── */
setInterval(() => {
  if (!gameState.ended && Date.now() >= gameState.deadline) {
    gameState.ended = true;
    console.log("🏁 Game Ended!");
    saveData(); // Persist the ended state
    io.emit("game:ended", { ...gameState, appVersion, serverTime: Date.now() });
  }
}, 1000);

/* ── Start ────────────────────────────────────────────── */
loadData(); // Restore persisted state BEFORE accepting connections

/* ── ETH Price Fetcher (V1.2.4) ── */
function updateEthPrice() {
  const url = "https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT";
  https.get(url, (res) => {
    let data = "";
    res.on("data", (chunk) => data += chunk);
    res.on("end", () => {
      try {
        const json = JSON.parse(data);
        if (json.price) {
          gameState.ethPrice = parseFloat(json.price);
          console.log(`💰 ETH Price Updated: $${gameState.ethPrice}`);

          // Dynamic Start: If game is fresh (0 clicks), set price to match $0.03 USD
          if (gameState.totalClicks === 0 && gameState.ethPrice > 0) {
            gameState.price = parseFloat((0.03 / gameState.ethPrice).toFixed(10));
            console.log(`🏷️  Initial Price set to: ${gameState.price} ETH (~$0.03)`);
          }
        }
      } catch (e) {
        console.error("❌ Error parsing ETH price:", e.message);
      }
    });
  }).on("error", (err) => {
    console.error("❌ Error fetching ETH price:", err.message);
  });
}

// Update price every 60 seconds
updateEthPrice();
setInterval(updateEthPrice, 60000);

server.listen(PORT, () => {
  console.log(`\n🚀 FOMO BUTTON server running on http://localhost:${PORT}\n`);
});
