
import baileys from '@whiskeysockets/baileys';
const { makeWASocket, DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } = baileys;

import fetch from 'node-fetch'; // install with: npm install node-fetch@2
import P from 'pino';
import fs from 'fs';
import qrcode from 'qrcode-terminal';
import http from 'http'; // Add at the top if not already

let sock; // Declare sock globally
let isConnecting = false; // Prevent multiple connection attempts

// Environment check
const isProduction = process.env.NODE_ENV === 'production';
const authDir = process.env.AUTH_DIR || 'auth_info_baileys';

console.log(`🌍 Environment: ${isProduction ? 'Production' : 'Development'}`);
console.log(`📁 Auth directory: ${authDir}`);

// Keep auth data by default; only clear when explicitly requested.
if (process.env.CLEAR_AUTH === 'true') {
  if (fs.existsSync(authDir)) {
    fs.rmSync(authDir, { recursive: true, force: true });
    console.log('🧹 Cleared old authentication data');
  }
} else {
  console.log('📋 Keeping existing auth data if available');
}

async function startSock() {
  if (isConnecting) {
    console.log('⏳ Already attempting to connect, skipping...');
    return;
  }
  
  isConnecting = true;
  console.log('🔄 Starting WhatsApp connection...');
  
  try {
  const { version } = await fetchLatestBaileysVersion();
  const { state, saveCreds } = await useMultiFileAuthState(authDir);

   sock = makeWASocket({
    version,
    auth: state,
    logger: P({ level: 'silent' })
  });

  // 🔄 Handle connection updates
  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.log('📱 Scan this QR code with your WhatsApp:');
      qrcode.generate(qr, { small: true });
      console.log('📱 QR Code URL: https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(qr));
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      
      console.log('connection closed due to ', lastDisconnect?.error, ', reconnecting ', shouldReconnect);
      
      // Handle specific error codes
      if (statusCode === 401) {
        console.log('❌ Authentication failed (401) - auth data will be kept; re-scan only if you explicitly clear it');
        console.log('🔄 Restarting connection in 3 seconds...');
        setTimeout(() => startSock(), 3000);
      } else if (shouldReconnect) {
        console.log('🔄 Reconnecting in 5 seconds...');
        setTimeout(() => startSock(), 5000);
      } else {
        console.log('🛑 Not reconnecting - logged out');
      }
    } else if (connection === 'open') {
      console.log('✅ Connected to WhatsApp');
    }
  });


 
// listen for new messages
sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return; // ignore own messages

    const sender = msg.key.remoteJid;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text;
    if (sender.endsWith('@g.us')) return;
    console.log(`📩 New message from ${sender}: ${text}`);

    // Send to n8n webhook
    try {
        await fetch('https://zabi30.app.n8n.cloud/webhook/whatsapp-bot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sender,
                text,
                raw: msg
            })
        });
        console.log('✅ Sent to n8n webhook');
    } catch (err) {
        console.error('❌ Failed to send to n8n webhook:', err.message);
    }
});


  // 🔐 Save credentials on update
  sock.ev.on('creds.update', saveCreds);

  } catch (error) {
    console.error('❌ Error starting WhatsApp connection:', error);
  } finally {
    isConnecting = false;
  }
}

startSock();

// Handle process termination gracefully
process.on('SIGINT', () => {
  console.log('🛑 Received SIGINT, closing connections...');
  if (sock) {
    sock.end();
  }
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('🛑 Received SIGTERM, closing connections...');
  if (sock) {
    sock.end();
  }
  process.exit(0);
});


// --- HTTP server to receive messages from n8n ---
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/send-message') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const data = JSON.parse(body);
          const { to, text } = data;
          console.log(data);
          if (!to || !text) {
            res.writeHead(400);
            return res.end('Missing "to" or "text"');
          }
          await sock.sendMessage(to, { text });
          res.writeHead(200);
          res.end('Message sent');
        } catch (err) {
          res.writeHead(500);
          res.end('Error: ' + err.message);
        }
      });
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  server.listen(process.env.PORT || 3001, () => {
    console.log(`🚀 WhatsApp bot HTTP server listening on port ${process.env.PORT || 3001}`);
  });



