import mongoose, { Schema, Model, Types } from 'mongoose';
import validator from 'validator';
import {
  IGeoLocation,
  IDevice,
  IBrowser,
  IOperatingSystem,
  INetwork,
  IClientInfo,
  IMetaData,
  IMetaDataModel
} from '@/types/schema/metadata.types';

// ======================
// SUB-SCHEMAS
// ======================
const GeoLocationSchema = new Schema<IGeoLocation>({ 
  city: String,
  region: String,
  country: String,
  countryCode: String,
  postalCode: String,
  latitude: Number,
  longitude: Number,
  timezone: String,
  isp: String,
  asn: String,
  isLocal: {
    type: Boolean,
    default: false
  }
}, { _id: false });

const DeviceSchema = new Schema<IDevice>({
  type: {
    type: String,
    enum: ['desktop', 'mobile', 'tablet', 'smarttv', 'wearable', 'console', 'embedded', 'unknown'],
    default: 'desktop'
  },
  vendor: String,
  model: String,
  isBot: Boolean,
  isTouchCapable: Boolean
}, { _id: false });

const BrowserSchema = new Schema<IBrowser>({
  name: String,
  version: String,
  major: String,
  engine: String,
  engineVersion: String
}, { _id: false });

const OperatingSystemSchema = new Schema<IOperatingSystem>({
  name: String,
  version: String,
  platform: String
}, { _id: false });

const NetworkSchema = new Schema<INetwork>({
  ip: {
    type: String,
    validate: {
      validator: (v: string) => validator.isIP(v),
      message: (props: { value: string }) => `${props.value} is not a valid IP address!`
    }
  },
  ipType: {
    type: String,
    enum: ['IPv4', 'IPv6'],
    required: true
  },
  proxy: Boolean,
  vpn: Boolean,
  tor: Boolean,
  carrier: String
}, { _id: false });
// ======================
// CORE METADATA SCHEMA
// ======================
const MetaDataSchema = new Schema<IMetaData, IMetaDataModel>({
  business: {
    type: Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
   // index: true
  },
  initiatedBy: {
    type: Schema.Types.ObjectId,
    refPath: 'metadataRefModel',
    required: true
  },
  metadataRefModel: {
    type: String,
    required: true,
    enum: ['User', 'System'],
    default: 'User'
  },
  network: NetworkSchema,
  device: DeviceSchema,
  browser: BrowserSchema,
  os: OperatingSystemSchema,
  geo: GeoLocationSchema,
  userAgent: String,
  isSuspicious: { 
    type: Boolean, 
    default: false 
  },
  riskScore: { 
    type: Number, 
    min: 0, 
    max: 100, 
    default: 0 
  },
  createdAt: { 
    type: Date, 
    default: Date.now, 
    immutable: true 
  },
  updatedAt: { 
    type: Date, 
    default: Date.now 
  }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// ======================
// STATIC METHODS
// ======================
MetaDataSchema.statics.fromClientInfo = function(
  clientInfo: IClientInfo,
  initiatedBy: Types.ObjectId,
  businessId: Types.ObjectId,
  refModel: 'User' | 'System' = 'User'
): IMetaData {
  if (!businessId) throw new Error('Business context required');
  
  const metaData = new MetaDataModel({
    business: businessId,
    initiatedBy,
    metadataRefModel: refModel,
    network: {
      ip: clientInfo.ip,
      ipType: clientInfo.ipType,
      proxy: clientInfo.proxy || false,
      vpn: clientInfo.vpn || false,
      tor: false,
      carrier: ''
    },
    device: {
      type: clientInfo.device.type || 'desktop',
      vendor: clientInfo.device.vendor,
      model: clientInfo.device.model,
      isBot: clientInfo.device.isBot || false,
      isTouchCapable: false
    },
    browser: {
      name: clientInfo.browser.name,
      version: clientInfo.browser.version,
      major: clientInfo.browser.major,
      engine: '',
      engineVersion: ''
    },
    os: {
      name: clientInfo.os.name,
      version: clientInfo.os.version,
      platform: ''
    },
    geo: clientInfo.geo || {},
    userAgent: clientInfo.userAgent,
    isSuspicious: false,
    riskScore: 0
  });

  return metaData;
};

// ======================
// QUERY HELPERS
// ======================

//this query version uses type of any
//and it is replaced with version below it
//that version is verbose but ensure type safety
//(MetaDataSchema.query as any).byBusiness = function(
//  this: mongoose.Query<any, IMetaData>,
//  businessId: Types.ObjectId
//) {
//  return this.find({ business: businessId });
//};

type MetaDataQuery = mongoose.Query<any, IMetaData> & {
  byBusiness(businessId: Types.ObjectId): mongoose.Query<any, IMetaData>;
};

(MetaDataSchema.query as MetaDataQuery).byBusiness = function(
  this: mongoose.Query<any, IMetaData>,
  businessId: Types.ObjectId
) {
  return this.find({ business: businessId });
};

// ======================
// MIDDLEWARE
// ======================
MetaDataSchema.pre('save', async function(this: IMetaData, next) {
  const [businessDoc, actorDoc] = await Promise.all([
    mongoose.model('Business').exists({ _id: this.business }),
    mongoose.model(this.metadataRefModel).exists({ 
      _id: this.initiatedBy,
      business: this.business 
    })
  ]);

  if (!businessDoc || !actorDoc) {
    throw new Error('Cross-business reference prohibited');
  }
  next();
});

// ======================
// INDEXES
// ======================
MetaDataSchema.index({ business: 1, createdAt: -1 });
MetaDataSchema.index({ business: 1, initiatedBy: 1 });
MetaDataSchema.index({ business: 1, 'network.ip': 1 });

// ======================
// VIRTUAL PROPERTIES
// ======================
MetaDataSchema.virtual('location').get(function(this: IMetaData) {
  if (!this.geo) return '';
  const parts = [];
  if (this.geo.city) parts.push(this.geo.city);
  if (this.geo.country) parts.push(this.geo.country);
  return parts.join(', ');
});

// ======================
// INSTANCE METHODS
// ======================
MetaDataSchema.methods.isSameRegion = function(
  this: IMetaData, 
  countryCode: string
): boolean {
  return !!this.geo?.countryCode && 
         this.geo.countryCode === countryCode;
};

// ======================
// MODEL EXPORT
// ======================
export const MetaDataModel = mongoose.model<IMetaData, IMetaDataModel>(
  'MetaData', 
  MetaDataSchema
);