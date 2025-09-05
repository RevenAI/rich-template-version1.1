
# 🚀 Rich-Template (v1.1)

Rich-Template is a backend Node.js template designed to accelerate development of modern web applications. Built with **Node.js**, **Express**, and **MongoDB**, it offers a rich set of features including authentication, role-based access control, file uploads, email support, and more.

> ⚠️ **Note:**
> - This is the **v1.1 release** of Rich-Template.  
> - This is **not a licensed project**; usage is granted by the author.  
> - This is a **template**, not a full application—ideal for bootstrapping your own projects.  
> - The template demonstrates scheduling and booking concepts but can be adapted for other domains (e.g., school management systems).  

---

## 🆕 What’s New in v1.1

Compared to **v1.0.0**, this version introduces:  

- 🔌 **Webhook Support** – for external integrations  
- 💬 **WhatsApp API Integration** – messaging capabilities out of the box  
- 📂 **Auto File Tree Generation** – generate project structure docs with:
  ```bash
  npm run tree
````

which creates a `tree.md` file for up-to-date project architecture

---

## ✨ Features

* ✅ TypeScript support for enhanced development experience
* ✅ Object-Oriented controller and service methods
* 🔐 JWT-based user authentication
* 🛡️ Role-based access control using CASL.js
* 🌐 RESTful API design
* 🚀 Caching with REDIS for improved performance
* 🗃️ MongoDB integration via Mongoose
* ⚙️ Environment variable management with `dotenv`
* 🚨 Custom error handling extending native `Error` class
* 📋 Simple logging (customizable; consider Winston)
* 🧱 Rate limiting with `express-rate-limit`
* 🧠 Security best practices via Helmet
* 🔁 Retry logic for failed requests using Cockatiel
* 🌍 CORS support
* ✅ Double input validation with Joi and Mongoose schema
* 📧 Email support via Resend
* 🗂️ File storage (default: Cloudinary; flexible to use AWS S3 or others)
* 📤 File upload with Multer
* 🛡️ Anti-virus scanning for uploads using ClamAV
* 📊 Pagination for large datasets
* 👥 Complete User API with CRUD and role management
* 🔌 Webhook support *(new in v1.1)*
* 💬 WhatsApp API integration *(new in v1.1)*
* 🧠 100+ reusable methods/functions for DRY development
* 📚 Clear documentation and inline comments for all utilities
* 📂 Auto-generated file tree documentation *(new in v1.1)*

---

## 📦 Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/RevenAI/rich-template.git
   ```

2. **Navigate to the project directory**

   ```bash
   cd rich-template-v1.1.0
   ```

3. **Install dependencies**

   ```bash
   npm install
   ```

4. **Set up environment variables**

   * Create a `.env` file in the root directory.
   * Use `.env.example` as a reference.

5. **Start the development server**

   ```bash
   npm run dev
   ```

6. **Access the app**

   * Visit `http://localhost:3000` in your browser.

7. **For production**

   ```bash
   npm run build
   npm start
   ```

---

# Table of Contents

1. **Core Development Features**

   * ✅ TypeScript Support
   * ✅ Object-Oriented Controllers & Services
   * 🌐 RESTful API Design
   * ⚙️ Environment Variable Management (`dotenv`)
   * 📚 Documentation & Inline Comments

2. **Authentication & Authorization**

   * 🔐 JWT-based Authentication
   * 🛡️ Role-Based Access Control (CASL.js)

3. **Database & Data Management**

   * 🗃️ MongoDB Integration (Mongoose)
   * ✅ Double Input Validation (Joi + Mongoose)
   * 📊 Pagination for Large Datasets

4. **Caching & Performance**

   * 🚀 Redis Caching
   * 🧱 Rate Limiting (`express-rate-limit`)
   * 🔁 Retry Logic with Cockatiel

5. **Security**

   * 🧠 Security Best Practices (Helmet)
   * 🌍 CORS Support
   * 🚨 Custom Error Handling (Extended `Error` Class)
   * 🛡️ File Upload Virus Scanning (ClamAV)

6. **File & Media Handling**

   * 📂 File Storage (Cloudinary by default; AWS S3 supported)
   * 📤 File Uploads (Multer)

7. **Logging & Monitoring**

   * 📋 Simple & Customizable Logging (Winston-ready)
   * 🧠 100+ Reusable Utility Methods/Functions

8. **Communication & Notifications**

   * 📧 Email Support (Resend)
   * 🔌 Webhook Support *(v1.1)*
   * 💬 WhatsApp API Integration *(v1.1)*

9. **User Management**

   * 👥 Complete User API (CRUD + Role Management)

10. **Developer Tools**

* 📂 Auto File Tree Generator *(v1.1)*

---

## 🏗️ App Architecture

Rich-Template follows a modular structure for scalability and maintainability.

To view the full **project file structure**, check out:

* 📂 [`tree.md`](./tree.md) — pre-generated in the repo
* Or regenerate it yourself by running:

  ```bash
  npm run tree
  ```

### Key Directories

---

## 📜 Version History

* **v1.1**

  * Added **Webhook Support**
  * Added **WhatsApp API Integration**
  * Added **Auto File Tree Generation**
* **v1.0**

  * Initial release with core backend features (authentication, role-based access, file uploads, email, Redis caching, etc.)

```

## 🧩 Application Setup Flow

The system is designed to give admins and business owners full control over user and role management.

### Setup Steps

1. **Assign permissions** to a user via their email.
2. **Register a business** with required details.
3. **Configure app settings** to suit your needs.
4. **Create business owners**.
5. **Business owners create and manage users**.

> 📝 Notes:
> - Permissions and roles are assigned during permission creation.
> - Roles are auto-assigned during user registration.
> - All operations are available via prebuilt APIs—no need to build your own user management system.
> - Refer to the `docs` directory or Postman collection for API usage.

---

## 🤝 Contributing

We welcome contributions! If you find bugs or have ideas for improvements:

- Open an issue
- Submit a pull request
- Follow the contribution guidelines and code of conduct

---

## 📜 License

This project is **not licensed**. Usage is granted by the author [@RevenAI](https://github.com/RevenAI). You may use and modify it freely if granted access.

---

## 📬 Contact

- GitHub: [https://github.com/RevenAI](https://github.com/RevenAI)
- Email: [abbbyraven@gmail.com](mailto:abbbyraven@gmail.com)

---
=====================================================================================================
# This Templates Contains about 100+ reusable methods/functions that can be used in your projects to avoid writing the same code again and again.
=====================================================================================================

- Below is a list of some of the reusable methods/functions based on their categorise:

# Casl - Authorization
This section provides an overview of the `CaslAuthorizationService`, which is a key component of the Rich-Template backend. It handles user permissions and access control using the CASL (Code Access Security Language) library.

## CaslAuthorizationService

`CaslAuthorizationService` is a centralized service for handling **authorization** in a multi-tenant application using [CASL](https://casl.js.org/) (a popular Node.js authorization library).

It integrates **CASL abilities** with:

* **Business context** awareness
* **Role-based and user-specific permissions**
* **Caching (memory + Redis)** for performance
* **Dynamic conditions and field validation** against Mongoose models

This class is responsible for creating and managing user abilities, validating and updating permissions, checking access, filtering data, and maintaining consistent caches.

---

## 🔑 Core Responsibilities

1. **Create user abilities** (`MongoAbility`) with CASL, based on role + user permissions.
2. **Support admin role** with automatic full access.
3. **Optimize performance** with memory and Redis caching for abilities, roles, user permissions, and schema paths.
4. **Validate conditions and fields** in permissions against business Mongoose models.
5. **Provide helpers** for checking permissions (`can`), filtering data (`filterData`), and updating permissions.
6. **Handle cache invalidation** when roles or permissions change.
7. **Provide robust error handling and logging**.

---

## 📂 Constructor

```ts
constructor(req: Request)
```

* Initializes the service with the current Express `req` object.
* Extracts **business context** and sets up Redis key prefixes.
* Optionally logs debug info if enabled.

---

## 📚 Public Methods

### Logging

* **`_log(message, level?, error?, authLogPath?)`**
  Internal logger that writes to event logs and console (in dev mode).

---

### Ability Creation

* **`createAbilityForUser(user: AuthUser): Promise<MongoAbility>`**
  Creates a CASL ability for a user.

  * Admins automatically get `manage all`.
  * Non-admins use memory → Redis → DB to build rules.
  * Abilities are cached for performance.

---

### Permission Rules

* **`can(user, action, subject, field?): Promise<boolean>`**
  Checks if a user can perform an action on a subject (optionally a field).

* **`filterData(user, subjectName, data)`**
  Filters data (single or array) based on user’s `read` permissions.

---

### Permission Updates

* **`updateRolePermissions(roleName, permissions)`**
  Updates a role’s permissions, clears related caches, and validates input.

* **`updateUserPermissions(userId, updates)`**
  Updates a user’s permissions (and optionally inversion flag).
  Clears ability/user caches afterward.

---

### Cache Management

* **`clearSchemaCache(subject)`**
  Clears cached schema paths for a subject.

* **`_clearRoleCaches(roleName)`** *(private)*
  Clears Redis + memory caches related to a specific role.

* **`_clearUserCache(userId)`**
  Clears Redis + memory caches related to a specific user.

---

## 🔒 Private Methods (Internal Helpers)

### Models & Data

* **`_getPermModels()`**
  Loads Mongoose models (`Role`, `UserPermission`) for the current business.

* **`_getUserRules(user)`**
  Builds full rules by merging role and user-specific permissions.

* **`_getCachedRoles(roleNames, businessId, businessObjId, RoleModel)`**
  Fetches roles from Redis cache or DB.

* **`_getCachedUserPermissions(userId, businessId, businessObjId, UserPermissionModel)`**
  Fetches user-specific permissions from Redis cache or DB.

---

### Rule Processing

* **`_processRolePermissions(roles)`**
  Converts role-based permissions into CASL rules.

* **`_processUserPermissions(userPermission)`**
  Converts user-specific permissions into CASL rules.

* **`_convertToCaslRule(perm, inverted?)`**
  Converts a raw permission object into a CASL rule with:

  * Actions
  * Subject
  * Conditions (resolved via `permissionProcessor`)
  * Fields

* **`_sanitizeConditions(conditions)`**
  Ensures conditions don’t contain forbidden Mongo operators and are not overly complex.

* **`_validateFields(subject, fields)`**
  Ensures fields exist in the subject’s schema, using cached schema paths.

* **`_validateFieldPath(field, schemaPaths)`**
  Helper to check nested paths in schema.

* **`_validatePermissions(permissions)`**
  Validates format of permissions array.

---

### Caching Helpers

* **`_getCachedRules(cacheKey)`**
  Retrieves ability rules from Redis cache.

* **`_cacheRules(cacheKey, rules)`**
  Serializes and stores ability rules in Redis cache.

---

## ⚡ Example Usage

```ts
import CaslAuthorizationService from '@/services/CASL/CaslAuthorizationService';

const authService = new CaslAuthorizationService(req);

// Create ability
const ability = await authService.createAbilityForUser(req.user);

// Check permission
if (await authService.can(req.user, 'update', 'Order')) {
  // user can update orders
}

// Filter data
const orders = await Order.find();
const visibleOrders = await authService.filterData(req.user, 'Order', orders);

// Update role permissions
await authService.updateRolePermissions('manager', [
  { subject: 'Order', actions: ['read', 'update'] }
]);

// Update user permissions
await authService.updateUserPermissions(userId, {
  permissions: [{ subject: 'Invoice', actions: ['read'] }],
  inverted: false
});
```

---

## 📝 Notes

* **Caching strategy:**

  * Memory cache for very fast lookups
  * Redis for cross-instance caching
* **Admin shortcut:** Admin users bypass caching and DB lookups.
* **Error handling:** Uses `AppError` for consistent API error responses.
* **Dynamic rules:** Conditions and fields can be resolved dynamically with templates.


=====================================================================================================
Email Services
=====================================================================================================

# ResendEmailService

`ResendEmailService` is an implementation of the `IEmailService` interface that integrates with the [Resend](https://resend.com) email API.

It provides a structured way to send transactional and test emails with proper error handling, debugging, and support for **production vs test mode restrictions**.

---

## 🔑 Core Responsibilities

1. **Send emails** via Resend with support for:

   * To, CC, BCC
   * HTML + Text bodies
   * Reply-To headers
   * Attachments

2. **Test mode restrictions**

   * In non-production environments, only emails sent to the **registered Resend account** are allowed.

3. **Debugging & Logging**

   * Logs Resend responses and errors when debugging is enabled.

4. **Error handling**

   * Uses `AppError` to throw standardized errors for invalid recipients, configuration issues, or failed deliveries.

---

## 📂 Constructor

```ts
constructor()
```

* Ensures `emailConfig.resendApiKey` is set.
* Initializes the Resend client with the API key.
* Sets `isTestMode` depending on environment (`!isProdMode`).

If the API key is missing, throws:

```ts
AppError.BadRequest('Resend API key is not configured')
```

---

## 📚 Public Methods

### **`sendEmail(options: EmailOptions): Promise<void>`**

Sends an email using Resend API.

**Flow:**

1. **Test Mode Checks**

   * If `isTestMode`, only allows sending emails to the **registered Resend account (`resendEmail`)**.
   * Blocks other recipients, logging debug info if enabled.

2. **Build Request**

   * Determines `from` address using `getFromAddress`.
   * Normalizes recipients with `normalizeRecipients`.

3. **Send Email**

   * Calls `this.resend.emails.send()`.
   * Supports subject, HTML, text, replyTo, cc, bcc, attachments.

4. **Response Handling**

   * If Resend API returns an error, throws:

     ```ts
     AppError.ServiceUnavailable(response.error.message)
     ```

5. **Error Logging**

   * On failure, logs error details (message, recipient, stack trace if available).
   * Throws standardized error:

     ```ts
     AppError.ServiceUnavailable(`Email delivery failed: ${errorMessage}`)
     ```

---

## 📚 Private Methods

### **`getFromAddress(options: EmailOptions): string`**

* In **test mode**, always uses:

  ```
  onboarding@resend.dev
  ```
* In **production mode**:

  * Uses `options.from` if provided, with optional `options.fromName`.
  * Defaults to `emailConfig.defaultFrom` and `emailConfig.defaultFromName`.

---

### **`normalizeRecipients(recipient: string | string[]): string[]`**

* Ensures recipients are always returned as an array.
* Example:

  * `"test@example.com"` → `["test@example.com"]`
  * `["a@example.com", "b@example.com"]` → unchanged

---

## ⚡ Example Usage

```ts
import { ResendEmailService } from '@/services/ResendEmailService';

const emailService = new ResendEmailService();

await emailService.sendEmail({
  to: 'user@example.com',
  subject: 'Welcome!',
  html: '<h1>Hello!</h1><p>Thanks for joining us.</p>',
  text: 'Hello! Thanks for joining us.',
  from: 'noreply@myapp.com',
  fromName: 'MyApp',
  replyTo: 'support@myapp.com'
});
```

---

## 📝 Notes

* **Production vs Test Mode**

  * In **test mode**, emails are only allowed to the registered Resend account.
  * In **production**, any recipient is allowed.

* **Error Handling**

  * All errors are wrapped in `AppError.ServiceUnavailable`.
  * If no recipients are provided, throws `AppError.BadRequest`.

* **Debugging**

  * Controlled by `lg.email.resendServices`.
  * Logs request/response metadata and error details when enabled.

# Email Queue Service
The **Email Queue Service** is a wrapper around [Bull](https://github.com/OptimalBits/bull), providing a Redis-backed job queue for **asynchronous email delivery**.

It ensures reliable delivery through retry attempts, exponential backoff, and structured logging.

---

## 🔑 Core Responsibilities

1. **Queue Management**

   * Enqueues outbound email jobs.
   * Supports optional delayed execution.

2. **Job Processing**

   * Uses the configured email service (`getEmailService`) to send emails.
   * Retries failed jobs with exponential backoff.

3. **Event Handling**

   * Logs successful and failed deliveries.
   * Provides retry metadata for debugging.

4. **Graceful Shutdown**

   * Closes queue and worker connections safely on app termination.

---

## 📂 Job Structure

```ts
interface EmailJobData {
  options: EmailOptions; // Email configuration (to, subject, html, text, etc.)
  attempts?: number;     // Optional retry count
}
```

Default values:

* `DEFAULT_RETRY_ATTEMPTS = 3`
* `DEFAULT_BACKOFF_DELAY = 1000 ms` (exponential)

---

## 📚 Queue Configuration

```ts
const emailQueue = new Queue<EmailJobData>('email', redisUrl || 'redis://localhost:6379');
```

* Queue name: `"email"`
* Backed by Redis (`getRedisUrl()` or fallback `localhost:6379`).
* Jobs automatically retry with exponential backoff.

---

## 📚 Processors & Listeners

### **Processor**

```ts
emailQueue.process(async (job) => {
  const emailService = getEmailService();
  await emailService.sendEmail(job.data.options);
});
```

* Executes the job by sending the email with the active service.
* Logs errors and rethrows to trigger retries.

---

### **Event: completed**

```ts
emailQueue.on('completed', (job) => { ... });
```

* Logs success with recipient and job ID.

---

### **Event: failed**

```ts
emailQueue.on('failed', (job, err) => { ... });
```

* Logs failure details (recipient, error, attempts made, job ID).

---

## 📚 Public API — `emailQueueService`

### **`addEmailJob(options: EmailOptions, delay?: number): void`**

Adds an email job to the queue.

* **Parameters**

  * `options`: Email configuration (`to`, `subject`, `html`, `text`, etc.)
  * `delay`: Optional delay in milliseconds before job execution.

* **Retry & Backoff**

  * Retries: `3` attempts (default).
  * Backoff: Exponential (starting at `1s`).

* **Example**

```ts
emailQueueService.addEmailJob({
  to: 'user@example.com',
  subject: 'Welcome!',
  html: '<p>Hello!</p>',
  text: 'Hello!'
});
```

---

### **`close(): Promise<void>`**

Gracefully closes the queue and worker connections.

Should be called during app shutdown (e.g., in `onExit` hook).

```ts
await emailQueueService.close();
```

---

## 📝 Notes

* **Persistence**

  * Jobs survive process restarts thanks to Redis storage.

* **Failure Handling**

  * Failed jobs are retained (`removeOnFail: false`) for inspection.
  * Successful jobs are removed (`removeOnComplete: true`).

* **Logging**

  * Uses `simpleLogger` for structured logs.
  * Logs job ID and recipient for traceability.

# EmailTools
The **EmailTools** class provides a comprehensive abstraction for email handling:

* **Template rendering**
* **Queue management (Bull + Redis)**
* **Cache management** for templates
* **Resilient error handling** with `AppError`

It ensures emails are processed asynchronously, with retry and backoff, while allowing flexible customization.

---

## 🔑 Core Responsibilities

1. **Email Sending**

   * Single entrypoint (`sendMail`) with support for templates, attachments, and custom subjects.
   * Emails are always enqueued via `emailQueueService` for asynchronous delivery.

2. **Template Management**

   * Renders templates with provided data.
   * Supports clearing the cache globally or per template.

3. **Smart Cache Handling**

   * Automatically clears templates under scenarios like deployment, memory pressure, or template errors.

4. **Error Handling**

   * Throws `AppError` when email operations fail.

---

## 📚 API Reference

### **`sendMail(options: SendMailOptions): Promise<void>`**

Sends an email asynchronously.

* **Parameters**
  `SendMailOptions`:

  ```ts
  interface SendMailOptions {
    to: string | string[];
    subject?: string;
    templateName?: string;        // Defaults to "welcome"
    templateData?: Record<string, unknown>;
    from?: string;
    fromName?: string;
    replyTo?: string;
    cc?: string | string[];
    bcc?: string | string[];
    attachments?: Array<{
      filename: string;
      content: Buffer | string;
      contentType?: string;
    }>;
  }
  ```

* **Defaults**

  * `templateName = "welcome"`
  * `subject = "Welcome to Our Platform!"` (or `"Notification from Our Platform"` if not welcome)

* **Example**

```ts
const emailTools = new EmailTools();

// Minimal usage
await emailTools.sendMail({ to: 'user@example.com' });

// With custom template
await emailTools.sendMail({
  to: 'user@example.com',
  templateName: 'password-reset',
  templateData: { name: 'John', resetLink: '...' }
});
```

---

### **`clearTemplateCache(): void`**

Clears the **entire template cache**.

* Useful after deployments or when templates are globally updated.

---

### **`clearSingleTemplate(templateName: string): void`**

Clears **one specific template** from the cache.

* Useful during development when updating a single file.

---

### **`smartClearCache(reason: 'deployment' | 'memory' | 'error'): boolean`**

Automatically clears template cache based on a condition.

* **Scenarios**

  * `"deployment"` → Always clear
  * `"memory"` → Clears only if cache is too large (`> 50 templates`)
  * `"error"` → Clears after rendering error

* **Returns**
  `true` if cache was cleared, `false` otherwise.

* **Example**

```ts
emailTools.smartClearCache('memory');
```

---

### **Private Method: `isCacheTooLarge(): boolean`**

Internal helper to check if the cache size exceeds threshold.

---

## 📚 Integration Flow

1. **App Code Calls → `EmailTools.sendMail`**
2. **Template Rendered → `emailTemplateService`**
3. **Job Enqueued → `emailQueueService`**
4. **Worker Processes Job → Sends email**
5. **Logs Success/Failure → `simpleLogger`**

---

## 📝 Notes

* Emails are **never sent synchronously** — they are always pushed into the queue.
* Default `welcome` template ensures you can send minimal emails without specifying subject/template.
* Cache control is **opt-in**; developers can clear proactively or let `smartClearCache` handle it.
* Extensible design: future methods like bulk send, delivery status tracking, etc. can be added.

=====================================================================================================

# RetryService

A robust retry utility built on top of [cockatiel](https://github.com/connor4312/cockatiel) for handling **fault-tolerant operations** with features like:

* Exponential backoff
* Jitter (randomized delays)
* Timeouts
* Retryable vs non-retryable errors
* Structured logging for observability

---

## 📦 Features

* Automatic retries with configurable **attempts** and **delay strategy**
* Support for **custom retry policies**
* Differentiates between **retryable** and **non-retryable** errors
* Detailed **error and debug logging** to file + console
* Timeout enforcement to prevent hanging operations

---

## ⚙️ Configuration

The service accepts an `ExtendedRetryConfig` object:

| Property       | Type   | Description                                              |
| -------------- | ------ | -------------------------------------------------------- |
| `maxAttempts`  | number | Maximum number of retry attempts (1–10)                  |
| `baseDelayMs`  | number | Initial delay between retries in ms (min: 100)           |
| `maxDelayMs`   | number | Maximum retry delay in ms (1000–30000)                   |
| `jitterFactor` | number | Randomization factor for delay intervals (0–1)           |
| `timeoutMs`    | number | Global timeout for all retries in ms (1000–30000)        |
| `logFile`      | string | Path to the log file where retry operations are recorded |

---

## 🚀 Usage

### 1. Initialize the service

```ts
import { RetryService } from '@/services/retry/retry.service';

const retryService = new RetryService({
  maxAttempts: 3,
  baseDelayMs: 200,
  maxDelayMs: 5000,
  jitterFactor: 0.3,
  timeoutMs: 8000,
  logFile: '/logs/retry.log'
});
```

---

### 2. Execute with retry

```ts
const result = await retryService.executeWithRetry(
  async () => {
    // Any async operation
    return await fetchData();
  },
  { operation: 'fetch-data', tenant: 'user-123' }
);
```

---

### 3. Handle non-retryable errors

Errors that match patterns such as

* `"Invalid credentials"`
* `"Validation failed"`
* `"Permission denied"`

…will **not** be retried. Instead, they throw immediately as `NonRetryableError`.

---

### 4. Create a custom retry policy

```ts
const customPolicy = retryService.createCustomPolicy({
  maxAttempts: 5,
  timeoutMs: 15000
});

await retryService.executeWithRetry(
  async () => await externalApiCall(),
  { operation: 'custom-policy-example' },
  customPolicy
);
```

---

## 📝 Error Handling

* **Retryable errors** → retried until max attempts or timeout reached
* **Non-retryable errors** → thrown immediately (`BadRequest`)
* **After all retries fail** → service throws `ServiceUnavailable` error

---

## 📊 Logging

* Logs all retry attempts and failures to:

  * **Console** (debug + error messages)
  * **Configured log file** (structured `LogMessage`)

---

## ✅ Example Logs

```json
{
  "timestamp": "2025-08-17T10:00:00Z",
  "level": "error",
  "service": "retry-service",
  "message": "Operation failed after all attempts",
  "context": { "operation": "fetch-data", "tenant": "user-123" },
  "error": "Timeout reached",
  "isRetryable": true,
  "finalAttempt": true
}
```

---

## 🔒 Non-Retryable Error Class

```ts
class NonRetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableError';
  }
}
```

Used internally to short-circuit retry attempts.

---

## 📂 File Location

`/services/retry/retry.service.ts`


=====================================================================================================

Explore the application to discover additional classes and their available methods, designed to streamline and accelerate development.


=====================================================================================================