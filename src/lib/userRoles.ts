

export const userRoles = {
    USER: 'user',
    ADMIN: 'admin',
    BUSINESS_OWNER: 'business_owner',
    MANAGER: 'manager',
    CUSTOMER: 'customer',
    STAFF: 'staff',
  } as const;
  
//  export type UserRole = (typeof userRoles)[keyof typeof userRoles]; 
  
  export const userRolesValues = Object.values(userRoles); //as UserRole[];
  
//export type UserRole = keyof typeof userRoles | (typeof userRoles)[keyof typeof userRoles];