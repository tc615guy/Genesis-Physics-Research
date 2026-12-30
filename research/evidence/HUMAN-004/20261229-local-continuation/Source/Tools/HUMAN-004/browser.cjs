const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

async function main() {
    const output = process.argv[2];
    fs.mkdirSync(output);
    const browser = await chromium.launch({
        channel: "chrome",
        args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    });
    const errors = [];
    try {
        const page = await browser.newPage({viewport: {width: 1000, height: 820}});
        page.on("pageerror", error => errors.push(error.message));
        page.on("console", message => {
            if (message.type() === "error" && !message.text().includes("favicon")) errors.push(message.text());
        });
        for (const key of ["on", "off"]) {
            await page.goto("http://127.0.0.1:8085/?deformation="+key);
            await page.waitForFunction(mode => !!window.human004?.[mode], key, {timeout: 180000});
            const measured = await page.evaluate(mode => window.human004[mode], key);
            fs.writeFileSync(path.join(output, key + ".json"), measured, {flag: "wx"});
            if (key === "on") await page.screenshot({path: path.join(output, "lab.png")});
        }
        fs.writeFileSync(path.join(output, "browser.json"), JSON.stringify({version:browser.version(),errors},null,2));
        if (errors.length) throw new Error(errors.join("\n"));
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
