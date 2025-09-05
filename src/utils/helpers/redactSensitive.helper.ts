import { isDevMode } from "@/config/appConfig";

interface RedactOptions {
  additionalFields?: string[];
  forceRedact?: boolean;
}

type RedactableInput = string | object | any[] | Buffer | null | undefined;

/**
 * Redacts sensitive information from strings and objects while preserving data in development mode
 * 
 * @param input - The input to sanitize (string, object, array, Buffer, etc.)
 * @param options - Configuration options
 * @param options.additionalFields - Additional fields to redact
 * @param options.forceRedact - Force redaction even in development mode
 * @returns Sanitized output with sensitive information redacted
 * 
 * @example // Basic usage
 * redactSensitive({ password: 'secret123', email: 'test@example.com' });
 * 
 * @example // With additional fields
 * redactSensitive({ customSecret: 'value' }, { additionalFields: ['customSecret'] });
 * 
 * @example // Force redaction in dev mode
 * redactSensitive('password=secret', { forceRedact: true });
 */
export const redactSensitive = (
  input: RedactableInput,
  options: RedactOptions = {}
): RedactableInput => {
  const {
    additionalFields = [],
    forceRedact = false
  } = options;

  // Skip redaction in development mode unless forced
  if (isDevMode && !forceRedact) {
    return input;
  }

  const sensitiveFields = [
    'password',
    'token',
    'apikey',
    'authorization',
    'creditcard',
    'cvv',
    'ssn',
    'secret',
    'privatekey',
    'credentials',
    ...additionalFields.map(f => f.toLowerCase())
  ];

  const redactionString = '[REDACTED]';

  // Handle null/undefined
  if (input == null) {
    return input;
  }

  // Handle strings
  if (typeof input === 'string') {
    return redactString(input, sensitiveFields, redactionString);
  }

  // Handle buffers
  if (input instanceof Buffer) {
    return redactionString;
  }

  // Handle objects and arrays
  if (typeof input === 'object') {
    return redactObject(input, sensitiveFields, redactionString, options);
  }

  // Return all other types unchanged
  return input;
};

// Helper function to redact sensitive strings
const redactString = (
  str: string,
  sensitiveFields: string[],
  redactionString: string
): string => {
  const lowerInput = str.toLowerCase();
  const shouldRedact = sensitiveFields.some(field => 
    lowerInput.includes(field) || 
    lowerInput.includes(field.replace(/\s/g, ''))
  );
  
  return shouldRedact ? redactionString : str;
};

// Helper function to redact objects and arrays
const redactObject = (
    obj: Record<string, any> | any[],
    sensitiveFields: string[],
    redactionString: string,
    options: RedactOptions
  ): Record<string, any> | any[] => {
    if (Array.isArray(obj)) {
      return obj.map(item => redactSensitive(item, options));
    }
  
    const output: Record<string, any> = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const lowerKey = key.toLowerCase();
        if (sensitiveFields.some(field => lowerKey.includes(field))) {
          output[key] = redactionString;
        } else {
          output[key] = redactSensitive(obj[key], options);
        }
      }
    }
    return output;
  };