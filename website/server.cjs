/**
 * Development server with hot-reload for website
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = 3000;
const WEBSITE_DIR = __dirname;
const ROOT_DIR = path.join(__dirname, '..');

// MIME types
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);

  let filePath = path.join(ROOT_DIR, req.url === '/' ? 'website/index.html' : req.url);

  // Security: prevent directory traversal
  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // Handle directory requests
  if (fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  const extname = String(path.extname(filePath)).toLowerCase();
  const contentType = mimeTypes[extname] || 'application/octet-stream';

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/html' });
        res.end('<h1>404 - File Not Found</h1>', 'utf-8');
      } else {
        res.writeHead(500);
        res.end(`Server Error: ${error.code}`, 'utf-8');
      }
    } else {
      // Inject hot-reload script for HTML files
      if (contentType === 'text/html') {
        content = content.toString();
        
        // Inject hot-reload script before closing </body>
        const hotReloadScript = `
          <script>
            (function() {
              const ws = new WebSocket('ws://localhost:${PORT + 1}');
              ws.onmessage = function(event) {
                if (event.data === 'reload') {
                  window.location.reload();
                }
              };
              ws.onerror = function() {
                console.log('Hot reload WebSocket disconnected');
              };
            })();
          </script>
        `;
        
        content = content.replace('</body>', hotReloadScript + '</body>');
        content = Buffer.from(content);
      }
      
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

server.listen(PORT, () => {
  console.log(`\n✅ Development server running at http://localhost:${PORT}`);
  console.log(`📁 Serving files from: ${ROOT_DIR}`);
  console.log(`\n💡 Open http://localhost:${PORT}/website/index.html in your browser\n`);
});

// WebSocket server for hot-reload
const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: PORT + 1 });

wss.on('connection', (ws) => {
  console.log('Hot-reload WebSocket client connected');
  
  ws.on('close', () => {
    console.log('Hot-reload WebSocket client disconnected');
  });
});

// Watch for file changes
const chokidar = require('chokidar');

const watcher = chokidar.watch([
  path.join(ROOT_DIR, 'src'),
  path.join(ROOT_DIR, 'website')
], {
  ignored: /node_modules/,
  persistent: true
});

watcher.on('change', (filePath) => {
  console.log(`\n🔄 File changed: ${filePath}`);
  console.log('   Broadcasting reload...');
  
  // Broadcast reload to all connected clients
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send('reload');
    }
  });
});

watcher.on('error', (error) => {
  console.error('File watcher error:', error);
});

console.log('👀 Watching for file changes...\n');

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\n🛑 Shutting down server...');
  watcher.close();
  wss.close();
  server.close(() => {
    console.log('✅ Server stopped');
    process.exit(0);
  });
});
