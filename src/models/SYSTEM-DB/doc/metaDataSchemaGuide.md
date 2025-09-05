# MetaDataSchema: The Complete Guide

## Table of Contents
1. [Introduction](#introduction)
2. [Core Concepts](#core-concepts)
3. [Implementation Guide](#implementation-guide)
4. [Usage Patterns](#usage-patterns)
5. [Advanced Scenarios](#advanced-scenarios)
6. [Performance Considerations](#performance-considerations)
7. [Security Best Practices](#security-best-practices)
8. [Troubleshooting](#troubleshooting)
9. [Frequently Asked Questions](#frequently-asked-questions)

## Introduction

MetaDataSchema is a powerful, reusable Mongoose schema designed to standardize metadata tracking across your MongoDB collections. It serves as a comprehensive solution for capturing contextual information about actions and events in your application.

### Why Use MetaDataSchema?
- **Standardization**: Ensures consistent metadata structure across your database
- **Auditability**: Provides complete visibility into who did what and when
- **Contextual Insights**: Captures rich environmental data (device, location, etc.)
- **Flexibility**: Works with any Mongoose model and adapts to various use cases

## Core Concepts

### Schema Anatomy

The MetaDataSchema consists of several key components:

1. **Actor Identification**
   - `initiatedBy`: ObjectId reference to the user/entity performing the action
   - `metadataRefModel`: Specifies which collection the reference belongs to

2. **Environmental Context**
   - `network`: IP address and network details
   - `device`: Hardware and client device information
   - `geo`: Geographical location data
   - `browser`: Client browser characteristics

3. **Temporal Data**
   - `timestamp`: When the action occurred (auto-generated)

### Reference System

The schema implements a dynamic reference system through:
```javascript
initiatedBy: { 
  type: mongoose.Schema.Types.ObjectId,
  refPath: 'metadataRefModel' 
},
metadataRefModel: { 
  type: String, 
  enum: ['User', 'Admin', 'System'], 
  default: 'User' 
}
```

This allows the same metadata field to reference different collections as needed.

## Implementation Guide

### Installation and Setup

1. Create the schema file:
```javascript
// schemas/MetaDataSchema.js
const mongoose = require('mongoose');
const { isIP } = require('validator');

const GeoLocationSchema = new mongoose.Schema({
  city: String,
  region: String,
  country: String,
  countryCode: String,
  latitude: Number,
  longitude: Number,
  timezone: String,
  isp: String
}, { _id: false });

const DeviceSchema = new mongoose.Schema({
  type: { type: String, enum: ['desktop', 'mobile', 'tablet', 'other'] },
  vendor: String,
  model: String,
  isBot: Boolean
}, { _id: false });

const BrowserSchema = new mongoose.Schema({
  name: String,
  version: String,
  engine: String
}, { _id: false });

const MetaDataSchema = new mongoose.Schema({
  initiatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'metadataRefModel',
    required: true
  },
  metadataRefModel: {
    type: String,
    required: true,
    enum: ['User', 'Admin', 'System'],
    default: 'User'
  },
  network: {
    ip: { type: String, validate: v => isIP(v) || v === 'localhost' },
    ipType: { type: String, enum: ['IPv4', 'IPv6'] },
    isp: String
  },
  device: DeviceSchema,
  browser: BrowserSchema,
  geo: GeoLocationSchema,
  timestamp: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, { _id: false });

MetaDataSchema.statics.fromClientInfo = function(clientInfo, initiatedBy, refModel = 'User') {
  return {
    initiatedBy,
    metadataRefModel: refModel,
    network: {
      ip: clientInfo.ip,
      ipType: clientInfo.ipType,
      isp: clientInfo.geo?.isp
    },
    device: {
      type: clientInfo.device.type,
      vendor: clientInfo.device.vendor,
      model: clientInfo.device.model,
      isBot: clientInfo.device.isBot
    },
    browser: {
      name: clientInfo.browser.name,
      version: clientInfo.browser.version,
      engine: clientInfo.browser.engine
    },
    geo: {
      city: clientInfo.geo.city,
      region: clientInfo.geo.region,
      country: clientInfo.geo.country,
      countryCode: clientInfo.geo.countryCode,
      latitude: clientInfo.geo.latitude,
      longitude: clientInfo.geo.longitude,
      timezone: clientInfo.geo.timezone,
      isp: clientInfo.geo.isp
    }
  };
};

module.exports = MetaDataSchema;
```

### Integration with Models

To use MetaDataSchema in your models:

```javascript
const mongoose = require('mongoose');
const MetaDataSchema = require('./schemas/MetaDataSchema');

const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  // Single metadata field for creation info
  creationMetadata: MetaDataSchema,
  // Array for tracking login history
  loginHistory: [MetaDataSchema],
  // Single field for last update
  lastUpdated: MetaDataSchema
});

module.exports = mongoose.model('User', UserSchema);
```

## Usage Patterns

### Basic Usage

```javascript
const newUser = new User({
  email: 'user@example.com',
  password: 'hashedPassword',
  creationMetadata: MetaDataSchema.fromClientInfo(clientInfo, admin._id, 'Admin')
});
```

### Tracking User Logins

```javascript
async function trackLogin(userId, clientInfo) {
  const user = await User.findById(userId);
  user.loginHistory.push(
    MetaDataSchema.fromClientInfo(clientInfo, userId, 'User')
  );
  await user.save();
}
```

### Audit Logging

```javascript
const AuditLogSchema = new mongoose.Schema({
  action: String,
  target: String,
  metadata: MetaDataSchema
});

const AuditLog = mongoose.model('AuditLog', AuditLogSchema);

// Record an audit event
const auditEntry = new AuditLog({
  action: 'password_reset',
  target: user._id,
  metadata: MetaDataSchema.fromClientInfo(clientInfo, admin._id, 'Admin')
});
```

## Advanced Scenarios

### Multi-Tenant Tracking

```javascript
const TenantActionSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant' },
  action: String,
  metadata: MetaDataSchema,
  resource: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'resourceModel'
  },
  resourceModel: String
});
```

### Versioned Documents

```javascript
const DocumentHistorySchema = new mongoose.Schema({
  documentId: mongoose.Schema.Types.ObjectId,
  version: Number,
  data: mongoose.Schema.Types.Mixed,
  changeMetadata: MetaDataSchema
});
```

## Performance Considerations

### Indexing Strategies

```javascript
// Index frequently queried metadata fields
UserSchema.index({ 'creationMetadata.timestamp': 1 });
UserSchema.index({ 'loginHistory.network.ip': 1 });
AuditLogSchema.index({ 'metadata.timestamp': -1 });
```

### Storage Optimization

For high-volume metadata:
1. Consider capped collections for audit logs
2. Implement archival strategies for old metadata
3. Use projection to exclude metadata when not needed

```javascript
// Query without loading full metadata
User.find({}).select('-loginHistory');
```

## Security Best Practices

### Sensitive Data Handling

```javascript
// Anonymize IP addresses in metadata after retention period
function anonymizeMetadata(metadata) {
  if (metadata.network) {
    const ip = metadata.network.ip;
    metadata.network.ip = ip ? ip.split('.').slice(0, 2).join('.') + '.x.x' : null;
  }
  return metadata;
}
```

### Access Control

```javascript
// Middleware to restrict metadata access
function restrictMetadataAccess(req, res, next) {
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Access to metadata restricted' });
  }
  next();
}
```

## Troubleshooting

### Common Issues

1. **Reference Errors**:
   - Ensure referenced models exist in Mongoose
   - Verify `refModel` matches the model name exactly

2. **Validation Errors**:
   - Check IP address formatting
   - Verify all required fields in clientInfo

3. **Performance Problems**:
   - Add appropriate indexes
   - Consider limiting array sizes

## Frequently Asked Questions

### Q: Can I use MetaDataSchema with existing data?
A: Yes, you can migrate existing metadata by mapping it to the new schema format.

### Q: How do I handle nested metadata?
A: MetaDataSchema supports nesting - you can include it within other subdocuments.

### Q: What's the impact on query performance?
A: Properly indexed metadata has minimal impact. Avoid unindexed queries on metadata fields.

### Q: Can I extend the schema?
A: Absolutely. Add custom fields as needed while maintaining the core structure.

```markdown
# Quick Reference

## Basic Usage
```javascript
// Create metadata
const metadata = MetaDataSchema.fromClientInfo(clientInfo, userId, 'User');

// Add to document
doc.metadata = metadata;
await doc.save();
```

## Common Methods
- `MetaDataSchema.fromClientInfo()` - Create metadata from request
- `doc.metadata` - Access metadata on documents
- `.populate('metadata.initiatedBy')` - Resolve references

## Best Practices
- Use for audit trails, activity tracking, and change logging
- Index frequently queried metadata fields
- Implement retention policies for old metadata
```