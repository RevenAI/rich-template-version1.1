# 📂 Project File Structure

Below is the auto-generated structure of the project structure:

```
├── .env
├── .env.example
├── .eslintignore
├── .eslintrc.json
├── .gitignore
├── audit-report.json
├── dev.ts
├── HTTP_REQUEST
│   ├── pi_cliq.postman_collection.json
│   └── README.md
├── jest.config.ts
├── nodemon.json
├── package-lock.json
├── package.json
├── package.json.test
├── README.md
├── scripts
│   ├── generateFileTree.js
│   ├── register-tsnode-esm.mjs
│   └── setupWebhook.ts
├── src
│   ├── app
│   │   └── app.ts
│   ├── config
│   │   ├── appConfig.ts
│   │   ├── cors
│   │   │   ├── allowedOrigins.ts
│   │   │   └── corsConfig.ts
│   │   ├── db
│   │   │   ├── connectDefaultDatabase.ts
│   │   │   ├── dbConnectManager.ts
│   │   │   └── dbEventHandlers.ts
│   │   ├── email
│   │   │   └── emailConfig.ts
│   │   ├── file
│   │   │   └── cloudinaryConfig.ts
│   │   ├── memory
│   │   │   ├── getRedisURL.ts
│   │   │   ├── memoryInitializer.ts
│   │   │   └── redisConfig.ts
│   │   ├── others
│   │   │   └── debuggingConfig.ts
│   │   ├── rate-limit
│   │   │   ├── rateLimit.constants.ts
│   │   │   ├── rateLimitConfig.ts
│   │   │   └── readme.md
│   │   ├── retry
│   │   │   ├── retryConfig.ts
│   │   │   └── validateConfig.ts
│   │   └── validateConfig.ts
│   ├── controllers
│   │   ├── authentication
│   │   │   ├── Authentication.controller.ts
│   │   │   ├── Fetchings.controller.ts
│   │   │   ├── Modifications.controller.ts
│   │   │   └── RegisterUser.controller.ts
│   │   ├── base
│   │   │   └── Base.controller.ts
│   │   ├── business
│   │   │   ├── FetchBusiness.controller.ts
│   │   │   ├── ModifyBusiness.controller.ts
│   │   │   ├── Permission.controller.ts
│   │   │   └── RegisterBusiness.controller.ts
│   │   ├── RBAC
│   │   │   ├── Role.controller.ts
│   │   │   └── UserPermission.controller.ts
│   │   ├── services
│   │   │   ├── email
│   │   │   │   └── welcome.controller.ts
│   │   │   ├── files
│   │   │   │   └── files.controller.ts
│   │   │   └── rate-limit
│   │   │       └── reset.controller.ts
│   │   ├── SYSTEM
│   │   │   ├── db
│   │   │   ├── debugging
│   │   │   │   └── FIRST.controller.ts
│   │   │   └── settings
│   │   │       ├── AppSettings.controller.ts
│   │   │       └── SystemSettings.controller.ts
│   │   ├── users
│   │   │   └── Users.controller.ts
│   │   ├── webhook
│   │   │   └── WebhookWhatsApp.controller.ts
│   │   └── whatsapp
│   │       ├── test
│   │       │   ├── WhatsAppTest.controller.ts
│   │       │   └── WhatsAppTestingBotChatSimulation.controller.ts
│   │       └── WhatsApp.controller.ts
│   ├── lib
│   │   ├── common.lib.ts
│   │   ├── constants.ts
│   │   ├── dummy.data.ts
│   │   └── userRoles.ts
│   ├── middlewares
│   │   ├── CASL
│   │   │   ├── ability.middleware.ts
│   │   │   ├── abilityErrorHandler.middleware.ts
│   │   │   └── readme.md
│   │   ├── context
│   │   │   ├── business.middleware.ts
│   │   │   └── validator.request.ts
│   │   ├── global
│   │   │   ├── catchBlockErrors.ts
│   │   │   ├── connectBusinessToDatabase.ts
│   │   │   ├── fileQuota.middleware.ts
│   │   │   ├── isAuthenticated.ts
│   │   │   ├── isSystemAdmin.ts
│   │   │   ├── paginateResponse.ts
│   │   │   ├── rateLimit.middleware.ts
│   │   │   ├── upload.middleware.ts
│   │   │   └── verifyMetaSignature.ts
│   │   ├── loggers
│   │   │   ├── errorLogger.ts
│   │   │   └── requestLogger.ts
│   │   └── server
│   │       └── gracefulShutdown.ts
│   ├── models
│   │   ├── BusinessModels.model.ts
│   │   ├── dbModels.ts
│   │   ├── getModels.ts
│   │   ├── index.ts
│   │   ├── InitialConnect.schema.ts
│   │   ├── RBAC
│   │   │   ├── caslModels.helper.ts
│   │   │   ├── Permission.schema.ts
│   │   │   ├── Role.schema.ts
│   │   │   └── UserPermission.schema.ts
│   │   ├── registerModels.ts
│   │   ├── Schema.module.ts
│   │   ├── services
│   │   │   ├── BaseUserFields.ts
│   │   │   ├── File.schema.ts
│   │   │   └── schemaOptions.ts
│   │   ├── SYSTEM-DB
│   │   │   ├── Admin.model.ts
│   │   │   ├── AppSettings.model.ts
│   │   │   ├── Business.model.ts
│   │   │   ├── ClientInfo.model.ts
│   │   │   ├── doc
│   │   │   │   └── metaDataSchemaGuide.md
│   │   │   ├── helpers
│   │   │   │   ├── getSystemModels.ts
│   │   │   │   └── settingsData.ts
│   │   │   ├── MetaDataSchema.model.ts
│   │   │   ├── README.md
│   │   │   └── RegPermit.model.ts
│   │   ├── SystemSettings.schema.ts
│   │   ├── users
│   │   │   ├── BusinessOwner.schema.ts
│   │   │   ├── Customer.schema.ts
│   │   │   ├── getUserModels.ts
│   │   │   ├── Staff.schema.ts
│   │   │   └── UserStatusHistory.schema.ts
│   │   ├── validators
│   │   │   ├── auth
│   │   │   │   ├── common.schema.ts
│   │   │   │   ├── login
│   │   │   │   │   └── login.schema.ts
│   │   │   │   ├── register.validator.ts
│   │   │   │   ├── registration
│   │   │   │   │   ├── admin.schema.ts
│   │   │   │   │   ├── base.reg.schema.ts
│   │   │   │   │   ├── businessOwner.schema.ts
│   │   │   │   │   ├── customer.schema.ts
│   │   │   │   │   └── staff.schema.ts
│   │   │   │   ├── registration.schema.ts
│   │   │   │   └── update
│   │   │   │       ├── admin.update.schema.ts
│   │   │   │       ├── base.update.schema.ts
│   │   │   │       ├── businessOwner.update.schema.ts
│   │   │   │       ├── customer.update.schema.ts
│   │   │   │       └── staff.update.schema.ts
│   │   │   ├── business
│   │   │   │   └── business.validator.ts
│   │   │   └── validator.helpers.ts
│   │   └── WhatsApp
│   │       ├── Conversation.schema.ts
│   │       ├── Message.schema.ts
│   │       └── WhatsApp.schema.ts
│   ├── routes
│   │   ├── authentication
│   │   │   ├── AdminAuth.route.ts
│   │   │   ├── Authentication.route.ts
│   │   │   ├── Fetching.routes.ts
│   │   │   ├── Modifications.route.ts
│   │   │   └── Register.route.ts
│   │   ├── business
│   │   │   ├── FetchBusiness.route.ts
│   │   │   ├── ModifyBusiness.route.ts
│   │   │   ├── Permission.route.ts
│   │   │   └── RegisterBusiness.route.ts
│   │   ├── RBAC
│   │   │   ├── Permission.Route.ts
│   │   │   └── Role.Route.ts
│   │   ├── services
│   │   │   ├── email
│   │   │   │   └── Welcome.route.ts
│   │   │   ├── files
│   │   │   │   └── files.route.ts
│   │   │   └── rate-limit
│   │   │       └── rate-limit.ts
│   │   ├── SYSTEM
│   │   │   ├── AppSettings.route.ts
│   │   │   ├── Debugging.route.ts
│   │   │   └── SystemSettings.route.ts
│   │   ├── users
│   │   │   └── User.route.ts
│   │   ├── webhook
│   │   │   └── Webhook.route.ts
│   │   └── whatsapp
│   │       ├── WhatsApp.route.ts
│   │       └── WhatsAppTest.route.ts
│   ├── server.ts
│   ├── services
│   │   ├── authentication
│   │   │   ├── authBase.service.ts
│   │   │   ├── fetching
│   │   │   │   └── fetching.service.ts
│   │   │   ├── login
│   │   │   │   └── authenticationServices.service.ts
│   │   │   ├── modifications
│   │   │   │   └── modifications.service.ts
│   │   │   ├── reg.resources.ts
│   │   │   └── registration
│   │   │       └── registration.service.ts
│   │   ├── CASL
│   │   │   ├── authCaslData.ts
│   │   │   ├── authorization.service.ts
│   │   │   ├── caslCache.resolver.ts
│   │   │   ├── custom
│   │   │   │   ├── permission.service.ts
│   │   │   │   ├── permissionProcessor.helpers.ts
│   │   │   │   ├── readme.md
│   │   │   │   └── restrictedAuthorization.ts
│   │   │   └── helpers
│   │   │       ├── caslCache.helper.ts
│   │   │       └── resetRoleInCacheMemory.helper.ts
│   │   ├── email
│   │   │   ├── index.ts
│   │   │   ├── readme.md
│   │   │   ├── resend.service.ts
│   │   │   ├── templates
│   │   │   │   ├── account-verification.pug
│   │   │   │   ├── admin-welcome.pug
│   │   │   │   ├── base-layout.pug
│   │   │   │   ├── permission-passkey.pug
│   │   │   │   ├── template.service.ts
│   │   │   │   ├── user-welcome.pug
│   │   │   │   └── welcome.pug
│   │   │   └── tools
│   │   │       ├── email.tools.ts
│   │   │       ├── path.service.ts
│   │   │       └── queue.service.ts
│   │   ├── global
│   │   │   └── authRequest.global.ts
│   │   ├── modules
│   │   │   └── virus.scanner.ts
│   │   ├── rate-limit
│   │   │   ├── rateLimit.reset.ts
│   │   │   ├── rateLimit.service.ts
│   │   │   └── readme.md
│   │   ├── retry
│   │   │   ├── retry-service.factory.ts
│   │   │   └── retry.service.ts
│   │   ├── uploads
│   │   │   ├── cloudinary.provider.ts
│   │   │   ├── file.quota.service.ts
│   │   │   └── files.helpers.ts
│   │   ├── webhook
│   │   │   └── webhook.service.ts
│   │   └── whatsapp
│   │       ├── whatsapp.services.ts
│   │       ├── whatsappMessageHandler.ts
│   │       └── whatsappTools.ts
│   ├── TEST
│   │   └── checkApp.test.ts
│   ├── types
│   │   ├── business
│   │   │   └── business.type.ts
│   │   ├── config
│   │   │   ├── AppConfig.ts
│   │   │   ├── EmailConfig.type.ts
│   │   │   └── files
│   │   │       ├── FileConfig.type.ts
│   │   │       ├── FileStorageInterface.type.ts
│   │   │       └── MulterFile.type.ts
│   │   ├── custom
│   │   │   └── models.ts
│   │   ├── express.d.ts
│   │   ├── global.d.ts
│   │   ├── schema
│   │   │   ├── metadata.types.ts
│   │   │   └── mongoose.ts
│   │   ├── settings
│   │   │   └── settings.type.ts
│   │   └── users
│   │       ├── IUsers.type.ts
│   │       └── user.type.ts
│   └── utils
│       ├── go.herper.ts
│       ├── helpers
│       │   ├── common.helper.ts
│       │   ├── eventsLogger.helper.ts
│       │   ├── file.helper.ts
│       │   ├── joi.helper.ts
│       │   ├── jwt.helper.ts
│       │   ├── logEnvBasedMsg.helper.ts
│       │   ├── mongoose.helper.ts
│       │   ├── others
│       │   │   └── userTools.helper.ts
│       │   ├── redactSensitive.helper.ts
│       │   ├── redis.helper.ts
│       │   ├── sanitizer.helper.ts
│       │   ├── simpleLogger.ts
│       │   ├── validateWithJoi.helper.ts
│       │   ├── validations.helper.ts
│       │   └── validators
│       │       └── validators.helper.ts
│       └── tools
│           ├── appError.ts
│           ├── businessTracker.ts
│           ├── getClientInfo.ts
│           ├── hasPermission.ts
│           ├── idConverter.ts
│           ├── parse.helper.ts
│           └── security.ts
├── tsconfig.json
├── tsup.config.ts
└── __tests__
    ├── casl
    │   ├── coreMethods.test.ts
    │   └── otherMethods.test.ts
    └── helpers
        └── userMock.ts
```

> Generated automatically by `scripts/generateFileTree.js`
