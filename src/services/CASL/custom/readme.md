### CASL Permission Processor Utility

This module is a comprehensive utility for validating, processing, caching, and resolving permissions within a CASL-based authorization system, specifically designed for multi-tenant applications using Redis and custom error/event handling.

---

## ✅ Features

* Validates the structure of permission definitions
* Supports dynamic `conditions` and `fields`
* Template string support (e.g., `${user.id}`) with optional runtime resolution
* Intelligent Redis caching for both raw and resolved permissions
* Centralized error handling with `AppError`
* Configurable via `schoolConfig.js`

---

## 🧱 Permission Format

A valid permission object should look like this:

```js
{
  subject: 'Student',
  actions: ['read', 'update'],
  conditions: {
    school: '${user.schoolId}',
    status: 'active'
  },
  fields: ['name', 'email', '${user.metaField}']
}
```

---

## 🔍 `validateAndProcessPermissions(permissions, options)`

### Arguments:

* `permissions` (Array): List of permission objects to validate.
* `options`:

  * `allowTemplates` (Boolean): Whether template variables are allowed. Default: `false`

### Returns:

* Array of processed permission objects

### Throws:

* `AppError` on validation failure

### Example Usage:

```js
const processed = await validateAndProcessPermissions([
  {
    subject: 'Student',
    actions: ['read'],
    conditions: { school: 'schoolId123' },
    fields: ['name', 'email']
  }
]);
```

---

## 🔁 Template Variable Support

This module supports runtime-resolvable template strings such as `${user.id}` in both:

* `conditions` objects
* `fields` arrays

Only allowed if `allowTemplates = true`.

---

## 🛠 Internal Helpers

### `_processConditions(conditions, allowTemplates)`

Recursively validates and optionally accepts template variables in condition objects.

### `_processFields(fields, allowTemplates)`

Validates fields as strings and optionally allows template strings.

---

## 🔄 `resolvePermissionTemplates(permission, context)`

### Arguments:

* `permission`: A permission object with `${}` templates
* `context`: Object used to resolve template paths (e.g., `{ user: { id: 'abc123' } }`)

### Returns:

* Permission object with all template strings resolved

### Example:

```js
const resolved = await resolvePermissionTemplates({
  subject: 'Student',
  actions: ['read'],
  conditions: { school: '${user.schoolId}' },
  fields: ['name', '${user.customField}']
}, {
  user: { schoolId: 'sch001', customField: 'grade' }
});

// resolved = {
//   subject: 'Student',
//   actions: ['read'],
//   conditions: { school: 'sch001' },
//   fields: ['name', 'grade']
// }
```

### Template Resolution Behavior:

* `${user.id}` → `context.user.id`
* `${role.name}` → `context.role.name`
* Fallbacks to `null` if value not found

---

## ❌ `clearPermissionCaches()`

Clears Redis keys related to both raw permission processing and resolved templates.

### Example:

```js
await clearPermissionCaches();
```

Logs to `permissionCache.log` or `redisErrors.log` accordingly.

---

## ⚙️ Redis Cache Keys

* `permissions:<stringified_permissions>:<allowTemplates>`
* `permissionTemplates:<stringified_permission>:<stringified_context>`

---

## 🧠 Event Logging

* Uses `eventsLoggerHelper()` for:

  * Permission cache hits and sets
  * Template resolution logging
  * Error diagnostics

Log files:

* `permissionCache.log`
* `permissionErrors.log`
* `redisErrors.log`

---

## 📦 Dependencies

* `AppError` from `utils/global/appError`
* `formatString` from `utils/Helpers/formatHelpers`
* `eventsLoggerHelper` for logging
* `Redis` for caching via `config/memory/redisConfig`
* Config from `config/schoolConfig`
* `subjects` from `services/CASL/authCaslData`

---

## 🧪 Real-World Test Case

```js
const permissions = [
  {
    subject: 'Class',
    actions: ['read', 'update'],
    conditions: {
      school: '${user.school}',
      teacherId: '${user.id}'
    },
    fields: ['name', 'subject']
  }
];

const processed = await validateAndProcessPermissions(permissions, { allowTemplates: true });

const resolved = await resolvePermissionTemplates(processed[0], {
  user: { id: 't001', school: 's001' }
});
```

---

## 💡 Best Practices

* Enable Redis only in production or heavy-load environments
* Always validate inputs before calling resolution functions
* Use consistent key patterns to simplify cache inspection
* Log failures in development to monitor permission logic evolution

---

## 🧩 Related Modules

* `authCaslData.js`: Contains `subjects.ALL` and domain-specific subject types
* `appError.js`: Standardized error handling
* `redisConfig.js`: Redis wrappers (`getFromRedis`, `setToRedis`, etc.)
* `schoolConfig.js`: Environment-aware configs for Redis and TTLs

---

## 📁 File Location

```
project-root/
├── services/
│   └── CASL/
│       └── utils/
│           └── permissionProcessor.js
├── config/
│   ├── memory/
│   │   └── redisConfig.js
│   └── schoolConfig.js
├── utils/
│   ├── global/
│   │   └── appError.js
│   └── Helpers/
│       ├── formatHelpers.js
│       └── eventsLoggerHelper.js
```

---
