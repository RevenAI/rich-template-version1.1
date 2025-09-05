import { logInDevMode, LogType } from "@/utils/helpers/common.helper";
import { AppError } from "@/utils/tools/appError";

const lg = {
    app: true,
    authorization: {
        isAuthenticated: true
    },
    log_in_controller: {
        admin: true,
        manager: true,
        customer: true,
        staff: true,
        role_and_permission: true,
        user: true,
        base: true
    },

    log_in_model: {
        business_model: false,
        register_model: false,
    },
    log_in_middleware: {
        catchBlockErrors: true
    },
    log_in_helper: {
        eventsLoggerHelper: true,
        redis: true
    },
    email: {
        resendServices: true
    },
    log_in_services: true,
    log_in_casl_services: {
        CaslAuthorizationService: false,
        CaslCacheHelper: true,
        attachAbility: false,
    },
    
}

/**
 * @description {function} custom tool for dev debugging.
 * @returns {string|object} message with full log path and timestamp
 */
const __debug = (message: string | object): LogType => {
   if (!message) throw AppError.BadRequest('Log message required.')
    return logInDevMode(message);
};

export {
  lg,
  __debug,
}