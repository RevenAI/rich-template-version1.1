//import { Request } from "express";
//import { Connection, Types } from "mongoose";

import { ModelNames } from "@/models/dbModels";

//business context
export interface BusinessContext {
  id: string;
  source?: string;
  connectionTime?: number;
  health?: {
    readyState: number;
    dbName: string;
    timestamp: Date;
  };
  security?: {
    validated: boolean;
    isolationVerified: boolean;
  };
  initialized?: boolean;
}

//request structure
//export interface BusinessRequest extends Request {
//    businessContext?: BusinessContext;
//    businessDb?: Connection;
//    user?: {
//        _id: Types.ObjectId;
//        role: string;
//        isActive: boolean;
//        email?: string;
//        isSuspended?: boolean;
//        isBlocked?: boolean;
//      };
//    }

//response payload
export interface ResponsePayload {
    statusCode: number;
    status: string;
    message: string;
    data?: any;
    meta?: any;
    error?: string;
    stack?: string;
  }
  
export type ModelName = typeof ModelNames[keyof typeof ModelNames];