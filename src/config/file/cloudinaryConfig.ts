import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper'; 
import { AppError } from '@/utils/tools/appError';
import config from '@/config/appConfig';

const uploadConfigOptions = {
  cloudName: config.uploads.cloudName,
  apiKey: config.uploads.apiKey,  
  apiSecret: config.uploads.apiSecret,
  secure: config.uploads.secure,
};

// Validate required values
const missingKeys = Object.entries(uploadConfigOptions)
  .filter(([_, value]) => !value)
  .map(([key]) => key);

if (missingKeys.length > 0) {
  throw AppError.ServiceUnavailable(
    logEnvBasedMsg(
      `Missing required config values for file upload: ${missingKeys.join(', ')}`,
      'File upload is temporarily unavailable. Please try again soon.'
    )
  );
}

export default uploadConfigOptions
