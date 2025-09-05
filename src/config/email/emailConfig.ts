import { EmailConfig } from "@/types/config/EmailConfig.type";
import config from "@/config/appConfig";
  
  export const emailConfig: EmailConfig = {
    templateDir: config.email.templateDir,
    templateExt: config.email.templateExt,
    resendApiKey: config.email.resendApiKey,
    defaultFrom: config.email.defaultFrom,
    defaultFromName: config.email.defaultFromName,
    templateCache: config.email.templateCache,
  };

