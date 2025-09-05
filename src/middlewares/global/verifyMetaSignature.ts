import config from "@/config/appConfig";
import crypto from "crypto";
import { Request, Response, NextFunction } from "express";

function verifyMetaSignature(req: Request, res: Response, next: NextFunction) {
  const signature = req.headers["x-hub-signature-256"] as string;
  if (!signature) return res.sendStatus(401);

  const expectedHash =
    "sha256=" +
    crypto
      .createHmac("sha256", config.whatsapp.appSecret)
      .update(JSON.stringify(req.body))
      .digest("hex");

  if (signature !== expectedHash) {
    console.warn("❌ Invalid Meta signature");
    return res.sendStatus(403);
  }

  next();
}
