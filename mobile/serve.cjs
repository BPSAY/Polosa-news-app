const http = require("http");
const fs = require("fs");
const path = require("path");
const DIST = path.join(__dirname, "dist");
const PORT = 3200;
const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".svg":"image/svg+xml", ".json":"application/json", ".woff2":"font/woff2", ".ttf":"font/ttf", ".ico":"image/x-icon" };
http.createServer((req,res)=>{
  let p = decodeURIComponent(req.url.split("?")[0]);
  let file = path.join(DIST, p);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const idx = path.join(DIST, "index.html");
    file = fs.existsSync(idx) ? idx : path.join(DIST, p + ".html");
  }
  if (!fs.existsSync(file)) { res.writeHead(404); res.end("nf"); return; }
  const ext = path.extname(file);
  res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, "127.0.0.1", ()=>console.log("mobile web on "+PORT));
