/**
 * @description this validator ensures added variable is provided value before app runs
 * Add essential config variables that you must run to the validator
 */
import { safeParseInt } from "@/utils/tools/parse.helper";

type ConfigValidator = {
    key: string;
    condition: (cfg: any) => boolean;
    message: string;
  };
  
  /**
   * Flexible configuration validator that checks multiple conditions
   * and reports exactly which ones failed.
   */
  function validateConfig(cfg: any): void {
    const validators: ConfigValidator[] = [
      // ===== JWT =====
      {
        key: 'jwt.accessSecret',
        condition: (c) => !!c.jwtToken?.accessSecret,
        message: 'JWT access secret is required'
      },
      {
        key: 'jwt.refreshSecret', 
        condition: (c) => !!c.jwtToken?.refreshSecret,
        message: 'JWT refresh secret is required'
      },
      
        // ===== Redis =====
      {
        key: 'redis.host', 
        condition: (c) => !!c.redis?.host,
        message: 'Redis host is required'
      },
      {
        key: 'redis.port', 
        condition: (c) => !!c.redis?.port,
        message: 'Redis port is required'
      },

        // ===== Database =====
      {
        key: 'db.uri',
        condition: (c) => !!c.connection?.systemDbURI || !!c.connection?.devSystemDbURI,
        message: 'Either systemDbURI or devSystemDbURI is required'
      },
      {
        key: 'db.driverConfig',
        condition: (c) => !!c.connection?.systemDbURIDriverConfig || !!c.connection?.devSystemDbURIDriverConfig,
        message: 'Either systemDbURIDriverConfig or devSystemDbURIDriverConfig is required'
      },  

      // ===== Webhook =====
    {
      key: 'webhook.verifyToken',
      condition: (c) => !!c.webhook?.verifyToken,
      message: 'Webhook verify token is required',
    },

    //always provide webhook url for both dev and prod
    //the system programatically decides the one to use
    //based on NODE_ENV - see ORIGINAL_WEBHOOK_URL in appConfig.ts file
    {
      key: 'webhook.url_dev',
      condition: (c) => !!c.webhook?.url_dev,
      message: 'Webhook URL for Development is required',
    },
    {
      key: 'webhook.url_prod',
      condition: (c) => !!c.webhook?.url_prod,
      message: 'Webhook URL for production is required',
    },

    // ===== WhatsApp =====
    {
      key: 'whatsapp.appId',
      condition: (c) => !!c.whatsapp?.appId,
      message: 'WhatsApp App ID is required',
    },
    {
      key: 'whatsapp.appSecret',
      condition: (c) => !!c.whatsapp?.appSecret,
      message: 'WhatsApp App Secret is required',
    },
   
      // ===== ngrok for localhost public url =====
    {
      key: 'ngrok.token',
      condition: (c) => !!c.ngrok?.token,
      message: 'NGrok token is required',
    },

      // Add more validators here as needed
    ];
  
    const errors = validators
      .filter((validator) => !validator.condition(cfg))
      .map((v) => `${v.key}: ${v.message}`);
  
    if (errors.length > 0) {
      throw new Error(
        `Configuration validation failed:\n${errors.map(e => `• ${e}`).join('\n')}`
      );
    }
  }

/**
 * Validates and converts environment variable strings to boolean values.
 * 
 * @param {string | boolean | undefined} value - The value to validate and convert
 * @returns {boolean | undefined} The converted boolean value or undefined if input is falsy
 * @throws {Error} If the input is neither a string nor a boolean
 * 
 * @example
 * // Returns true
 * validateBoolean('true');
 * 
 * @example
 * // Returns false
 * validateBoolean(false);
 * 
 * @example
 * // Returns undefined
 * validateBoolean(undefined);
 * 
 * @example
 * // Throws Error
 * validateBoolean(123);
 */
function validateBoolean(value: string | boolean | undefined): boolean | undefined {
    // Return undefined for falsy values (undefined, null, '', etc.)
    if (!value) return undefined;
  
    // Type guard check
    if (typeof value !== 'string' && typeof value !== 'boolean') {
      throw new Error('Value must be of type string or boolean');
    }
  
    // If already boolean, return as-is
    if (typeof value === 'boolean') return value;
  
    // Convert string values
    switch (value.toLowerCase().trim()) {
      case 'true':
        return true;
      case 'false':
        return false;
      default:
        return undefined;
    }
  }


  function toSeconds(envVar: string | undefined, fallback: number) {
    return safeParseInt(envVar, fallback); // returns seconds
  }
  
  function toMilliseconds(seconds: number) {
    return seconds * 1000;
  }

export {
    validateConfig,
    validateBoolean,
    toSeconds,
    toMilliseconds,
}