
// Matches DD/MM/YYYY or DD-MM-YYYY
export const DOB_REGEX = /^([0-2][0-9]|3[0-1])[\/-](0[1-9]|1[0-2])[\/-]\d{4}$/;

// Standard phone regex that handles international formats

//export const PHONE_REGEX = /^\+[1-9]\d{1,14}$/; // E.164 format - this ensure + must be included

export const PHONE_REGEX = /^\+?[1-9]\d{1,14}$/; //Matches E.164 numbers, optionally starting with '+' Examples: +14155552671, 14155552671


export const validatePhoneNumber = (value: string) => {
  return PHONE_REGEX.test(value);
};

// Enhanced getMessage helper
export const getMessage = (field: string, type: string, constraints?: Record<string, any>) => {
  const messages: Record<string, string> = {
    'string.base': `${field} must be a string`,
    'string.empty': `${field} cannot be empty`,
    'string.min': `${field} must be at least ${constraints?.min} characters`,
    'string.max': `${field} cannot exceed ${constraints?.max} characters`,
    'string.length': `${field} must be exactly ${constraints?.length} characters`,
    'string.pattern.base': `${field} format is invalid`,
    'string.hex': `${field} must be a valid hexadecimal value`,
    'string.phone.invalid': `Please provide a valid international phone number (e.g., +2344567890 or 2344567890)`,
    'number.base': `${field} must be a number`,
    'number.integer': `${field} must be a whole number`,
    'number.min': `${field} must be at least ${constraints?.min}`,
    'number.max': `${field} cannot exceed ${constraints?.max}`,
    'number.positive': `${field} must be a positive number`,
    'date.base': `${field} must be a valid date`,
    'date.min': `${field} cannot be before ${constraints?.limit}`,
    'any.required': `${field} is required`,
    'any.only': `${field} must be one of: ${constraints?.valid?.join(', ')}`,
    'array.base': `${field} must be an array`,
    'array.min': `At least one ${field} is required`,
    'object.base': `${field} must be an object`
  };
  
  return messages[type] || `${field} validation failed`;
};