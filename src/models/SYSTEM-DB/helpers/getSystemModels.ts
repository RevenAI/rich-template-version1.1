import Business from '@/models/SYSTEM-DB/Business.model';
import ClientInfo from '@/models/SYSTEM-DB/ClientInfo.model';
import RegPermit from '@/models/SYSTEM-DB/RegPermit.model';
import AppSettings from '@/models/SYSTEM-DB/AppSettings.model';
import Admin from '@/models/SYSTEM-DB/Admin.model';

// Define all model types here
export interface SystemModels {
  Admin: typeof Admin,
  Business: typeof Business;
  ClientInfo: typeof ClientInfo;
  RegPermit: typeof RegPermit;
  AppSettings: typeof AppSettings;
  
  //Business: Model<typeof Business>;
  //ClientInfo: Model<typeof ClientInfo>;
  //RegPermit: Model<typeof RegPermit>;

  // Add other models as needed
}

// Model registry
const modelRegistry: SystemModels = {
  Admin,
  Business,
  ClientInfo,
  RegPermit,
  AppSettings
  // Add other models as needed
};

/**
 * Get one or more system models with type safety
 * 
 * @example
 * import { getSystemModels } from '@/utils/system.models';
 * 
 * const { Business } = getSystemModels(['Business']);
 * 
 * //Use normally
 * const businesses = await Business.find({ isActive: true });
 */
export function getSystemModels<T extends keyof SystemModels>(
  modelNames: T
): SystemModels[T];
export function getSystemModels<T extends keyof SystemModels>(
  modelNames: T[]
): Pick<SystemModels, T>;
export function getSystemModels<T extends keyof SystemModels>(
  modelNames: T | T[]
) {
  if (Array.isArray(modelNames)) {
    return modelNames.reduce((acc, name) => {
      acc[name] = modelRegistry[name];
      return acc;
    }, {} as Pick<SystemModels, T>);
  }
  return modelRegistry[modelNames];
}

//Type helpers
export type ModelType<T extends keyof SystemModels> = SystemModels[T];