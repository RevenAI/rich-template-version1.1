//import { Document, Model, Types, QueryWithHelpers } from 'mongoose';

import { Document, Model, Types } from 'mongoose';

declare module 'mongoose' {
  interface Query<ResultType, DocType extends Document, THelpers = {}> {
    byBusiness: (businessId: Types.ObjectId) => Query<ResultType, DocType, THelpers>;
  }
}

export interface IGeoLocation {
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  isp?: string;
  asn?: string;
  isLocal?: boolean;
}

export interface IDevice {
  type?: 'desktop' | 'mobile' | 'tablet' | 'smarttv' | 'wearable' | 'console' | 'embedded' | 'unknown';
  vendor?: string;
  model?: string;
  isBot?: boolean;
  isTouchCapable?: boolean;
}

export interface IBrowser {
  name?: string;
  version?: string;
  major?: string;
  engine?: string;
  engineVersion?: string;
}

export interface IOperatingSystem {
  name?: string;
  version?: string;
  platform?: string;
}

export interface INetwork {
  ip?: string;
  ipType: 'IPv4' | 'IPv6';
  proxy?: boolean;
  vpn?: boolean;
  tor?: boolean;
  carrier?: string;
}

export interface IClientInfo {
  ip?: string;
  ipType: 'IPv4' | 'IPv6';
  proxy?: boolean;
  vpn?: boolean;
  device: IDevice;
  browser: IBrowser;
  os: IOperatingSystem;
  geo: IGeoLocation;
  userAgent: string;
}

export interface IMetaData extends Document {
  _id: Types.ObjectId;
  __v?: number;
  business: Types.ObjectId;
  initiatedBy: Types.ObjectId;
  metadataRefModel: 'User' | 'System';
  network: INetwork;
  device: IDevice;
  browser: IBrowser;
  os: IOperatingSystem;
  geo: IGeoLocation;
  userAgent: string;
  isSuspicious: boolean;
  riskScore: number;
  createdAt: Date;
  updatedAt: Date;
  location?: string;
  isSameRegion(countryCode: string): boolean;
}

export interface IMetaDataModel extends Model<IMetaData> {
  fromClientInfo(
    clientInfo: IClientInfo,
    initiatedBy: Types.ObjectId,
    businessId: Types.ObjectId,
    refModel?: 'User' | 'System'
  ): IMetaData;
}