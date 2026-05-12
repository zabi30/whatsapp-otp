# WhatsApp Bot with n8n Integration

## 🚀 Deployment to Railway

### Prerequisites
1. A Railway account
2. Git repository connected to Railway
3. WhatsApp account for authentication

### Step 1: Environment Variables
Set these environment variables in Railway:

```
NODE_ENV=production
PORT=3000
CLEAR_AUTH=true
```

### Step 2: Deploy
1. Push your code to the connected git repository
2. Railway will automatically build and deploy
3. Check the Railway logs for the QR code
4. Scan the QR code with WhatsApp on your phone
5. After successful authentication, set `CLEAR_AUTH=false` in Railway

### Step 3: Test
Send a POST request to test the webhook:

```bash
curl -X POST https://your-railway-app.railway.app/send-message \
  -H "Content-Type: application/json" \
  -d '{"to": "1234567890@s.whatsapp.net", "text": "Hello from Railway!"}'
```

## 🔧 Troubleshooting

### Error 401 (Connection Failure)
This error occurs when:
- Authentication session has expired
- Auth files are corrupted
- First time deployment without QR scan

**Solution:**
1. Set `CLEAR_AUTH=true` in Railway environment variables
2. Redeploy the application
3. Check Railway logs for the QR code
4. Scan the QR code with WhatsApp
5. Set `CLEAR_AUTH=false` after successful authentication

### Error: Port already in use
- Railway automatically assigns the PORT environment variable
- The app uses `process.env.PORT || 3001` to handle this

### Connection keeps dropping
- Check your WhatsApp account status
- Ensure the phone has internet connection
- Verify the auth files are not being deleted

## 📱 QR Code Authentication

When deploying for the first time or after clearing auth:
1. The app will generate a QR code in the logs
2. You'll also see a URL link to view the QR code: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=...`
3. Open this URL in your browser to see a scannable QR code
4. Scan with WhatsApp > Linked Devices > Link a Device

## 🔄 Auto-reconnection

The bot automatically handles:
- Connection drops
- Authentication failures (clears auth and regenerates QR)
- Network issues with retry logic

## 📨 n8n Integration

The bot sends all incoming messages to your n8n webhook:
```
POST https://zabi30.app.n8n.cloud/webhook/whatsapp-bot
```

And receives outgoing messages via:
```
POST https://your-railway-app.railway.app/send-message
```
