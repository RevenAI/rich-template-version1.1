import dotenv from "dotenv";
dotenv.config();

/**
 * WhatsApp Webhook Auto-Setup with ngrok + Meta Graph API
 *
 * This script:
 * 1. Starts an ngrok tunnel for your local Node.js app
 * 2. Automatically updates your Meta (Facebook) webhook URL
 * 3. Works on the first run (no manual ngrok setup needed)
 *
 * @example Add to package.json scripts:
 *   "setup:webhook": "ts-node scripts/setupWebhook.ts"
 *
 * @example Then run:
 *   npm run setup:webhook
 *
 * Requires these environment variables:
 *   - WHATSAPP_PERMANENT_ACCESS_TOKEN
 * And these config values (from appConfig):
 *   - ngrok.token
 *   - whatsapp.appId
 *   - webhook.verifyToken
 *   - server.port
 */

import ngrok from "ngrok";

// Environment Variabbles
const PORT = process.env.PORT;
const APP_ID = process.env.META_APP_ID;
const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN;
const NGROK_AUTHTOKEN = process.env.NGROK_AUTHTOKEN;
const WEBHOOK_PATH = process.env.WEBHOOK_PATH || "/api/v1/webhook/whatsapp";
const GRAPH_API_VERSION = process.env.GRAPH_API_VERSION || "v19.0";
const META_APP_SECRET = process.env.META_APP_SECRET;

// Environment variables
const META_TOKEN = `${APP_ID}|${META_APP_SECRET}`;

interface MetaWebhookResponse {
  success?: boolean;
  error?: {
    message: string;
    type: string;
    code: number;
  };
}

/**
 * Validates all required configuration is present
 */
function validateConfig(): void {
  const required = {
    NGROK_AUTHTOKEN,
    META_TOKEN,
    APP_ID,
    VERIFY_TOKEN,
    PORT
  };

  for (const [key, value] of Object.entries(required)) {
    if (!value) {
      throw new Error(`Missing required configuration: ${key}`);
    }
  }
}

/**
 * Starts ngrok tunnel
 * - Ensures ngrok is authenticated
 * - Returns the generated public HTTPS URL
 */
async function startNgrok(): Promise<string> {
  console.log("🔌 Starting ngrok tunnel...");
  
  try {
    await ngrok.authtoken(NGROK_AUTHTOKEN as string);
    const url = await ngrok.connect({
      addr: PORT,
      proto: "http",
      onStatusChange: (status) => console.log(`ngrok status: ${status}`),
    });

    console.log(`✅ ngrok tunnel started: ${url}`);
    return url;
  } catch (err) {
    console.error("❌ ngrok failed to start");
    throw err;
  }
}

/**
 * Updates Meta Graph API webhook
 * - Registers ngrok URL as webhook callback
 * - Links to WhatsApp Business Account
 */
async function updateMetaWebhook(url: string): Promise<MetaWebhookResponse> {
  const webhookUrl = `${url}${WEBHOOK_PATH}`;
  console.log(`🔗 Updating Meta webhook to: ${webhookUrl}`);

  const endpoint = `https://graph.facebook.com/${GRAPH_API_VERSION}/${APP_ID}/subscriptions`;

  try {
    const headers = {
        Authorization: `Bearer ${META_TOKEN}`,
        "Content-Type": "application/json",
      };

      const body = {
        object: "whatsapp_business_account",
        callback_url: webhookUrl,
        fields: ["messages"],
        verify_token: VERIFY_TOKEN,
      };

      // Debugging
      console.log("[setWebhook Debugging]:", {
        authInHeader: headers.Authorization,
        webHookConfig: body,
      });

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Meta API responded with ${res.status}: ${errorText}`);
    }

    const result = await res.json() as MetaWebhookResponse;
    console.log("📩 Meta response:", result);
    return result;
  } catch (err) {
    console.error("❌ Failed to update Meta webhook");
    throw err;
  }
}

/**
 * Main orchestrator
 */
async function main() {
  console.log(`🚀 Starting webhook setup for port ${PORT}...`);
  
  try {
    validateConfig();
    const url = await startNgrok();
    const result = await updateMetaWebhook(url);
    
    if (result.error) {
      throw new Error(`Meta API Error: ${result.error.message}`);
    }
    
    console.log("✅ Webhook setup completed successfully");
  } catch (err) {
    console.error("❌ Setup failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log("\n🛑 Shutting down gracefully...");
  try {
    await ngrok.kill();
    console.log("ngrok tunnel stopped");
  } catch (err) {
    console.error("Failed to stop ngrok:", err);
  }
  process.exit();
});

// Run the script
main();