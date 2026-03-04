const fs = require('fs');

// 1. Update server.js
let serverJs = fs.readFileSync('server.js', 'utf8');
// Expand snipers/grinders slice from 3 to 6
serverJs = serverJs.replace(/gameState\.snipers = clickHistory\.slice\(0, 3\);/, 'gameState.snipers = clickHistory.slice(0, 6);');
serverJs = serverJs.replace(/\.slice\(0, 3\);(\s+gameState\.grinders = uniqueGrinders;)/, '.slice(0, 6);$1');
fs.writeFileSync('server.js', serverJs);
console.log('Server logic updated: Winners increased to 6.');

// 2. Update app.js
let appJs = fs.readFileSync('public/app.js', 'utf8');

// Update UI logic: renderPedestals counts and arrays
appJs = appJs.replace(/const top3Snipers = snipers\.slice\(0, 3\);/, 'const top6Snipers = snipers.slice(0, 6);');
appJs = appJs.replace(/if \(top3Snipers\.length\) \{(\s+snipersList\.innerHTML = top3Snipers)/, 'if (top6Snipers.length) {$1');

appJs = appJs.replace(/const top3Grinders = Array\.from\(uniqueGrindersMap\.values\(\)\)\.slice\(0, 3\);/, 'const top6Grinders = Array.from(uniqueGrindersMap.values()).slice(0, 6);');
appJs = appJs.replace(/if \(top3Grinders\.length\) \{(\s+grindersList\.innerHTML = top3Grinders)/, 'if (top6Grinders.length) {$1');

// Update arrays for medals, etc.
appJs = appJs.replace(/const sShares = \[0\.30, 0\.15, 0\.05\];/, 'const sShares = [0.25, 0.12, 0.05, 0.04, 0.02, 0.02];');
appJs = appJs.replace(/const gShares = \[0\.20, 0\.12, 0\.08\];/, 'const gShares = [0.20, 0.10, 0.05, 0.02, 0.02, 0.01];');
appJs = appJs.replace(/const medals = \['??', '??', '??'\];/, 'const medals = ["??", "??", "??", "??", "??", "??"];');
appJs = appJs.replace(/const places = \[t\("rank_1st"\), t\("rank_2nd"\), t\("rank_3rd"\)\];/, 'const places = [t("rank_1st"), t("rank_2nd"), t("rank_3rd"), "4th", "5th", "6th"];');
appJs = appJs.replace(/const classes = \['gold', 'silver', 'bronze'\];/, 'const classes = ["gold", "silver", "bronze", "rank4", "rank5", "rank6"];');

// Update updateEarningsBanner shares
appJs = appJs.replace(/const sShares = \[0\.30, 0\.15, 0\.05, 0, 0, 0, 0, 0, 0, 0\];/, 'const sShares = [0.25, 0.12, 0.05, 0.04, 0.02, 0.02, 0, 0, 0, 0];');
appJs = appJs.replace(/const gShares = \[0\.20, 0\.12, 0\.08, 0, 0, 0, 0, 0, 0, 0\];/, 'const gShares = [0.20, 0.10, 0.05, 0.02, 0.02, 0.01, 0, 0, 0, 0];');

// Update Translations (Descriptions)
// English
appJs = appJs.replace('Last 3 players to click', 'Last 6 players to click');
appJs = appJs.replace('Top 3 most active players', 'Top 6 most active players');
appJs = appJs.replace('The 3 last clickers', 'The 6 last clickers');
appJs = appJs.replace('Limited to TOP-3 ONLY', 'Limited to TOP-6 ONLY');

// Ukrainian (approximate match since characters might be encoded)
appJs = appJs.replace('⠭? 3 ࠢ?', '⠭? 6 ࠢ?');
appJs = appJs.replace(' 3 ⨢?', ' 6 ⨢?');
appJs = appJs.replace('?쪨 -3', '?쪨 -6');

fs.writeFileSync('public/app.js', appJs);
console.log('UI updated: Winner lists expanded to 6.');

// 3. Update style.css
let css = fs.readFileSync('public/style.css', 'utf8');
const rankStyles = `
/* Additional Ranks Styling */
.pedestal-card.rank4, .pedestal-card.rank5, .pedestal-card.rank6 {
  opacity: 0.9;
  transform: scale(0.98);
}
.pedestal-card.rank4 { border-left: 2px solid #818cf8; }
.pedestal-card.rank5 { border-left: 2px solid #6366f1; }
.pedestal-card.rank6 { border-left: 2px solid #4f46e5; }
`;
if (!css.includes('.pedestal-card.rank4')) {
    css += rankStyles;
}
fs.writeFileSync('public/style.css', css);
console.log('CSS updated: Support for ranks 4-6 added.');
