const fs = require("fs");
const path = require("path");

const jsPath = path.join(__dirname, "..", "dist", "ui.js");
const cssPath = path.join(__dirname, "..", "dist", "ui.css");
const outPath = path.join(__dirname, "..", "dist", "ui.html");

const js = fs.readFileSync(jsPath, "utf-8");
const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf-8") : "";

const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>${js}</script>
</body>
</html>`;

fs.writeFileSync(outPath, html);
console.log("Built dist/ui.html");
