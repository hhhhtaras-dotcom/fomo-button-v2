const puppeteer = require('puppeteer');

(async () => {
    const browser = await puppeteer.launch({ headless: "new" });
    const page = await browser.newPage();

    page.on('console', msg => {
        console.log(`[BROWSER CONSOLE] ${msg.type().toUpperCase()}: ${msg.text()}`);
    });

    page.on('pageerror', err => {
        console.error(`[BROWSER PAGE_ERROR] ${err.toString()}`);
    });

    try {
        await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });
        console.log("Page loaded.");

        // Let it site for 2 seconds to catch delayed logs
        await new Promise(r => setTimeout(r, 2000));

        // try to click connect button
        console.log("Clicking connect button...");
        await page.click('#connectWalletBtn').catch(() => console.log('Could not find or click connectWalletBtn'));

        await new Promise(r => setTimeout(r, 1000));

    } catch (e) {
        console.error("Script error:", e);
    } finally {
        await browser.close();
    }
})();
