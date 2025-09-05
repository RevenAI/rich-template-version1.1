import jwt from 'jsonwebtoken';
import { logEnvBasedMsg } from '@/utils/helpers/logEnvBasedMsg.helper';
import config, { isDevMode } from '@/config/appConfig';
import { Types } from 'mongoose';
import { UserRole } from '@/types/users/IUsers.type';

/**
 * Token type constants for access and refresh tokens
 * @constant {Object} TOKEN_TYPES
 * @property {string} ACCESS - Access token type ('ACCESS')
 * @property {string} REFRESH - Refresh token type ('REFRESH')
 */
export const TOKEN_TYPES = {
  ACCESS: 'ACCESS',
  REFRESH: 'REFRESH',
} as const;

/**
 * Type representing available token types (ACCESS | REFRESH)
 * @typedef {'ACCESS' | 'REFRESH'} TokenType
 */
export type TokenType = keyof typeof TOKEN_TYPES;

export type TypeUserId = Types.ObjectId | string

/**
 * Interface for token configuration
 * @interface TokenConfig
 * @property {string} secret - JWT secret key
 * @property {number} expiresIn - Token expiration time in seconds
 * @property {string} audience - Token audience
 */
export interface TokenConfig {
  secret: string;
  expiresIn: number;
  audience: string;
}

/**
 * Interface for token payload
 * @interface TokenPayload
 * @property {string} userId - User ID
 * @property {string} role - User role
 * @property {number} iat - Issued at timestamp
 * @property {TokenType} [tokenType] - Optional token type
 */
export interface TokenPayload {
  userId: TypeUserId;
  role: UserRole;
  iat: number;
  tokenType?: TokenType;
}

/**
 * Interface for generated tokens
 * @interface GeneratedTokens
 * @property {string} [accessToken] - Optional access token
 * @property {string} [refreshToken] - Optional refresh token
 */
interface GeneratedTokens {
  accessToken?: string;
  refreshToken?: string;
}

// Token configuration based on environment
const isDev = isDevMode;

/**
 * Configuration object for different token types
 * @constant {Record<TokenType, TokenConfig>} TOKEN_CONFIG
 */
const TOKEN_CONFIG: Record<TokenType, TokenConfig> = {
  ACCESS: {
    secret: config.jwtToken.accessSecret!,
    expiresIn: isDev
      ? config.jwtToken.accessExpiresIn.dev
      : config.jwtToken.accessExpiresIn.prod,
    audience: 'app-user',
  },
  REFRESH: {
    secret: config.jwtToken.refreshSecret!,
    expiresIn: isDev
      ? config.jwtToken.refreshExpiresIn.dev
      : config.jwtToken.refreshExpiresIn.prod,
    audience: 'app-user',
  },
};

/**
 * Generates JWT access and/or refresh tokens for a user
 * @async
 * @function generateSecretTokens
 * @param {string} userId - The user's unique identifier
 * @param {string} role - The user's role
 * @param {boolean} [withAccess=true] - Whether to generate access token
 * @param {boolean} [withRefresh=true] - Whether to generate refresh token
 * @returns {Promise<GeneratedTokens>} Object containing generated tokens
 * @throws {Error} When required fields are missing or token secrets aren't configured
 * @example
 * const tokens = await generateSecretTokens('user123', 'admin');
 */
export const generateSecretTokens = async (
  userId: TypeUserId,
  role: UserRole,
  withAccess: boolean = true,
  withRefresh: boolean = true
): Promise<GeneratedTokens> => {
  // Validate required fields
  const missingFields: string[] = [];
  if (!userId) missingFields.push('userId');
  if (!role) missingFields.push('role');

  if (missingFields.length > 0) {
    throw new Error(
      logEnvBasedMsg(
        `Missing required fields: ${missingFields.join(', ')}`,
        'Authentication service error'
      )
    );
  }

  // Verify at least one token type is requested
  if (!withAccess && !withRefresh) {
    throw new Error(
      logEnvBasedMsg(
        'No token types specified for generation',
        'Authentication configuration error'
      )
    );
  }

  // Verify token secrets are configured
  const { ACCESS, REFRESH } = TOKEN_CONFIG;
  if (withAccess && !ACCESS.secret) {
    throw new Error(
      logEnvBasedMsg(
        'Access token secret not configured',
        'Authentication service unavailable'
      )
    );
  }

  if (withRefresh && !REFRESH.secret) {
    throw new Error(
      logEnvBasedMsg(
        'Refresh token secret not configured',
        'Authentication service unavailable'
      )
    );
  }

  // Generate tokens
  const payload: TokenPayload = {
    userId,
    role,
    iat: Math.floor(Date.now() / 1000),
  };

  const tokens: GeneratedTokens = {};

  if (withAccess) {
    tokens.accessToken = jwt.sign(
      { ...payload, tokenType: TOKEN_TYPES.ACCESS },
      ACCESS.secret,
      {
        expiresIn: ACCESS.expiresIn,
        audience: ACCESS.audience,
      }
    );
  }

  if (withRefresh) {
    tokens.refreshToken = jwt.sign(
      { ...payload, tokenType: TOKEN_TYPES.REFRESH },
      REFRESH.secret,
      {
        expiresIn: REFRESH.expiresIn,
        audience: REFRESH.audience,
      }
    );
  }

  return tokens;
};

/**
 * Verifies a JWT token and returns the decoded payload
 * @function verifySecretToken
 * @param {string} token - JWT token to verify
 * @param {TokenType} [tokenType=TOKEN_TYPES.ACCESS] - Type of token to verify
 * @returns {TokenPayload} Decoded token payload
 * @throws {Error} When token is invalid, expired, or verification fails
 * @example
 * const payload = verifySecretToken(token, TOKEN_TYPES.ACCESS);
 */
export const verifySecretToken = (
  token: string,
  tokenType: TokenType = TOKEN_TYPES.ACCESS
): TokenPayload => {
  if (!token) {
    throw new Error(
      logEnvBasedMsg(
        'Missing token',
        'Authentication validation failed'
      )
    );
  }

  const tokenConfig = TOKEN_CONFIG[tokenType];
  if (!tokenConfig) {
    throw new Error(
      logEnvBasedMsg(
        `Invalid token type: ${tokenType}`,
        'Authentication configuration error'
      )
    );
  }

  try {
    return jwt.verify(token, tokenConfig.secret, {
      audience: tokenConfig.audience,
    }) as TokenPayload;
  } catch (error: unknown) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    
    const errorMessages = {
      TokenExpiredError: logEnvBasedMsg(
        'Token expired',
        'Your session has expired. Please log in again.'
      ),
      JsonWebTokenError: logEnvBasedMsg(
        'Invalid token',
        'Authentication failed. Please log in again.'
      ),
      NotBeforeError: logEnvBasedMsg(
        'Token not active',
        'This token is not yet valid.'
      ),
    };

    const defaultMessage = logEnvBasedMsg(
      'Token verification failed',
      'Authentication service error'
    );

    throw new Error(errorMessages[errorName as keyof typeof errorMessages] || defaultMessage);
  }
};


