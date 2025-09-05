import mongoose, { Schema, model, Document, Types } from 'mongoose';

interface IClientInfo extends Document {
  business?: {
    id: Types.ObjectId;
    name: string;
  },
  user?: {
    id: Types.ObjectId;
    email: string;
  }
  ip: string;
  ipType: 'IPv4' | 'IPv6';
  userAgent: string;
  device: {
    type: string;
    vendor?: string;
    model?: string;
  };
  browser: {
    name?: string;
    version?: string;
    major?: string;
  };
  os: {
    name?: string;
    version?: string;
  };
  geo: {
    city?: string;
    region?: string;
    country?: string;
    loc?: string;
    timezone?: string;
    isp?: string;
    isLocal?: boolean;
    error?: string;
  };
  timestamp: Date;
}

const ClientInfoSchema = new Schema<IClientInfo>({
  business: { 
    id: { type: mongoose.Schema.Types.ObjectId },
    name: { type: String }
  },
  user: { 
    id: { type: mongoose.Schema.Types.ObjectId },
    email: { type: String }
  },  
  ip: { type: String, required: true },
  ipType: { type: String, enum: ['IPv4', 'IPv6'], required: true },
  userAgent: { type: String, required: true },
  device: {
    type: { type: String, default: 'desktop' },
    vendor: String,
    model: String
  },
  browser: {
    name: String,
    version: String,
    major: String
  },
  os: {
    name: String,
    version: String
  },
  geo: {
    city: String,
    region: String,
    country: String,
    loc: String,
    timezone: String,
    isp: String,
    isLocal: Boolean,
    error: String
  },
  timestamp: { type: Date, default: Date.now }
}, {
  timestamps: false,
  versionKey: false
});

// Basic single-field indexes (1 = ascending, -1 = descending)
ClientInfoSchema.index({ ip: 1 });
ClientInfoSchema.index({ ipType: 1 });
ClientInfoSchema.index({ userAgent: 1 });
ClientInfoSchema.index({ 'device.type': 1 });
ClientInfoSchema.index({ 'device.vendor': 1 });
ClientInfoSchema.index({ 'device.model': 1 });
ClientInfoSchema.index({ 'browser.name': 1 });
ClientInfoSchema.index({ 'browser.version': 1 });
ClientInfoSchema.index({ 'browser.major': 1 });
ClientInfoSchema.index({ 'os.name': 1 });
ClientInfoSchema.index({ 'os.version': 1 });
ClientInfoSchema.index({ 'geo.city': 1 });
ClientInfoSchema.index({ 'geo.region': 1 });
ClientInfoSchema.index({ 'geo.country': 1 });
ClientInfoSchema.index({ 'geo.loc': 1 });
ClientInfoSchema.index({ 'geo.timezone': 1 });
ClientInfoSchema.index({ 'geo.isp': 1 });
ClientInfoSchema.index({ 'geo.isLocal': 1 });
ClientInfoSchema.index({ 'geo.error': 1 });
ClientInfoSchema.index({ timestamp: -1 }); // Most recent first

const ClientInfo = model<IClientInfo>('ClientInfo', ClientInfoSchema);
export default ClientInfo;