import { userRoles } from "@/lib/userRoles";
import { IBusinessOwner, ICustomer, IStaff } from "@/types/users/IUsers.type";
import { ObjectSchema } from "joi";


/* 
  //define a complete mapping type that connects roles, schemas, and model keys
export type UserRoleMapping = {
    [userRoles.BUSINESS_OWNER]: {
      schema: ObjectSchema<IBusinessOwner>;
      modelKey: 'BusinessOwner';
      interface: IBusinessOwner;
    };
    [userRoles.CUSTOMER]: {
      schema: ObjectSchema<ICustomer>;
      modelKey: 'Customer';
      interface: ICustomer;
    };
    [userRoles.STAFF]: {
      schema: ObjectSchema<IStaff>;
      modelKey: 'Staff';
      interface: IStaff;
    };
    [userRoles.ADMIN]: {
      schema: 'unknown';
      modelKey: never;
      interface: never;
    };
    [userRoles.MANAGER]: {
      schema: 'unknown';
      modelKey: never;
      interface: never;
    };
    [userRoles.USER]: {
      schema: 'unknown';
      modelKey: never;
      interface: never;
    };
  };
   */


  export interface IBaseUserRegistration {
    firstName: string;
    surname: string;
    middleName?: string;
    email: string;
    phone: string;
    password: string;
    address?: {
      street: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
    bio?: string;
    profilePicture?: string;
    timezone?: string;
    preferredLanguage?: string;
    notificationPreferences?: {
      email: boolean;
      sms: boolean;
      push: boolean;
    };
  }

  