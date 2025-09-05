// scripts/register-tsnode-esm.mjs
import { register } from "node:module";
import { pathToFileURL } from "node:url";

// Register ts-node’s ESM loader relative to the project root (.) 
register("ts-node/esm", pathToFileURL("./")); 

//"setup:webhook": "node --import ts-node/esm scripts/setupWebhook.ts"
//node --import 'data:text/javascript,import { register } from "node:module"; import { pathToFileURL } from "node:url"; register("ts-node/esm", pathToFileURL("./"));' scripts/setupWebhook.ts
