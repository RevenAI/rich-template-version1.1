import { MongoAbility } from "@casl/ability";
import { ModelNames } from '@/models/dbModels';
import { ModelName } from "@/types/business/business.type";

//action that can be performed on resources/subjects
const actions = Object.freeze({
    MANAGE: 'manage',
    READ: 'read',
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LOGIN: 'login',
    PRINT: 'print',
    APPROVE: 'approve',
    VERIFY_EMAIL: 'verifyEmail',
    RESET_PASSWORD: 'resetPassword',
  } as const);
  
//resources/subjetcs for authorization
const subjects = Object.freeze({
  ...ModelNames,
   ALL: 'all',
} as const);

//======================================================================
// Type definitions
//======================================================================

  // Type definitions
  type Actions = typeof actions[keyof typeof actions];
  type Subjects = typeof subjects[keyof typeof subjects];
  
  //the app ability type definition
  // Export types for external use
  type SystemAbility = MongoAbility<[Actions, Subjects]>;

  //type utilities for action and model
  export function isModelName(value: string): value is ModelName {
    return Object.values(ModelNames).includes(value as ModelName);
  }
  
  export function isSubject(value: string): value is Subjects {
    return Object.values(subjects).includes(value as Subjects);
  }

  export {
    actions,
    subjects,
  };
  
  export type {
    Actions,
    Subjects,
    SystemAbility
  };