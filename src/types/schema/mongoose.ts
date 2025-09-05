import { ModelNames } from "@/models/dbModels";
import { Model, Types } from "mongoose";


export type mongooseObjectId = Types.ObjectId;
export type mongooseModel<T> = Model<T>;

//type for strongly users specific typed models
const userModelNames = {
    BusinessOwner: ModelNames.BUSINESS_OWNER,
    Customer: ModelNames.CUSTOMER,
    Staff: ModelNames.STAFF,
    User: ModelNames.USER
} as const;

export type UserModelNames = keyof typeof userModelNames;

//type for strongly typed models
export type ModelName = typeof ModelNames[keyof typeof ModelNames];