const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'gameData.json');
const BACKUP_FILE = path.join(__dirname, 'data_backup.json');

const freshState = {
    gameState: {
        pot: 0,
        price: 0.00001,
        deadline: Date.now() + 86400000,
        snipers: [],
        grinders: [],
        totalClicks: 0,
        lastWallet: null,
        leaderMessage: { text: "Focus. Click. Win.", wallet: null },
        ended: false,
        ethPrice: 2500
    },
    clickCounts: {},
    clickHistory: [],
    nicknames: {},
    chatHistory: []
};

try {
    const json = JSON.stringify(freshState, null, 2);
    fs.writeFileSync(DATA_FILE, json, 'utf8');
    fs.writeFileSync(BACKUP_FILE, json, 'utf8');
    console.log('✅ Game data reset successfully!');
} catch (err) {
    console.error('❌ Failed to reset game data:', err.message);
    process.exit(1);
}
