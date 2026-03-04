const fs = require('fs');
const path = require('path');

const appJsPath = path.join('public', 'app.js');
let appJs = fs.readFileSync(appJsPath, 'utf8');

// 1. Consolidate initUI and entry points
// Remove redundant global calls
appJs = appJs.replace(/\ninitUI\(\);/g, '');
appJs = appJs.replace(/\nupdateChatUI\(\);/g, '');

// Ensure setupChatListeners is robust
const setupChatListenersCode = `
function setupChatListeners() {
    console.log("Setting up chat listeners...");
    const toggleBtn = document.getElementById("chatToggleBtn");
    if (toggleBtn) {
        toggleBtn.onclick = (e) => {
            console.log("Chat toggle clicked");
            toggleChat();
        };
    } else {
        console.warn("chatToggleBtn not found");
    }

    const closeBtn = document.getElementById("closeChatBtn");
    if (closeBtn) closeBtn.onclick = toggleChat;

    const sendBtn = document.getElementById("sendChatBtn");
    if (sendBtn) sendBtn.onclick = sendChatMessage;

    const inputArea = document.getElementById("chatInput");
    if (inputArea) {
        inputArea.onkeypress = (e) => {
            if (e.key === "Enter") sendChatMessage();
        };
    }

    socket.off("chat:message");
    socket.on("chat:message", (data) => {
        appendChatBubble(data);
    });
}
`;

// Replace current setupChatListeners if it exists
if (appJs.includes('function setupChatListeners()')) {
    appJs = appJs.replace(/function setupChatListeners\(\) \{[\s\S]+?\}/, setupChatListenersCode.trim());
}

// 2. Ensure initUI is correct and CALLED ONLY ONCE at the very end
// Find the existing initUI definition
// Make sure it calls setupChatListeners
appJs = appJs.replace(/function initUI\(\) \{([\s\S]+?)\}/, (match, body) => {
    let newBody = body;
    if (!newBody.includes('setupChatListeners()')) {
        newBody = newBody.trim() + '\n    setupChatListeners();\n    updateChatUI();';
    }
    return 'function initUI() {' + newBody + '\n}';
});

// Remove the DOMContentLoaded listener that calls initUI twice
appJs = appJs.replace(/document.addEventListener\("DOMContentLoaded", \(\) => \{[\s\S]+?initUI\(\);[\s\S]+?\}\);/m, '');

// Append a single clean entry point at the end
appJs = appJs.trim() + '\n\n// Final boot sequence\ndocument.addEventListener("DOMContentLoaded", () => {\n    initUI();\n});';

// 3. Fix the "hits" vs "clicks" in Grinders description (User mentioned earlier)
appJs = appJs.replace('Top 10 most active players', 'Top 3 most active players');
appJs = appJs.replace('10 last clickers', '3 last clickers');
appJs = appJs.replace('10 найактивніших', '3 найактивніших');

fs.writeFileSync(appJsPath, appJs, 'utf8');
console.log('Cleaned up app.js entry points and robustified chat listeners.');
