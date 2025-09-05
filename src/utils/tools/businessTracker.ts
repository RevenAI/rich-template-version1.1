
import config from '@/config/appConfig';

/**
 * Interface defining the business tracking functionality
 * @interface BusinessTracker
 * @property {function(string): void} trackBusinessUsage - Tracks business usage
 * @property {function(number=): string[]} getFrequentBusinesses - Gets frequent businesses
 * @property {function(): string[]} getRecentlyUsedBusinesses - Gets recently used businesses
 */
interface BusinessTracker {
  trackBusinessUsage: (businessId: string) => void;
  getFrequentBusinesses: (limit?: number) => string[];
  getRecentlyUsedBusinesses: () => string[];
}

// Track usage frequency
const businessUsage = new Map<string, number>();

// Track recently accessed businesses (using Set for automatic uniqueness)
const recentBusinesses = new Set<string>();


/**
 * Business tracking utility for monitoring and optimizing database connections.
 * Provides functionality to:
 * - Track business access patterns
 * - Identify frequently used businesses for connection pooling
 * - Monitor recent activity for connection management
 * 
 * @module businessTracker
 * @example
 * // Basic usage:
 * import { businessTracker } from '@/utils/helpers/businessTracker';
 * 
 * // Track a business access
 * businessTracker.trackBusinessUsage('business-123');
 * 
 * // Get top 5 most frequently accessed businesses
 * const topBusinesses = businessTracker.getFrequentBusinesses(5);
 * 
 * // Get all recently accessed businesses
 * const recent = businessTracker.getRecentlyUsedBusinesses();
 */
export const businessTracker: BusinessTracker = {
/**
 * Records a business access event for connection optimization.
 * Updates both frequency count and recent access tracking.
 * 
 * @function
 * @param {string} businessId - The business identifier to track
 * @example
 * // Track business access in middleware:
 * app.use((req, res, next) => {
 *   if (req.businessId) {
 *     businessTracker.trackBusinessUsage(req.businessId);
 *   }
 *   next();
 * });
 */
  trackBusinessUsage: (businessId: string): void => {
    // Normalize business ID
    const normalizedId = businessId.toLowerCase();

    // Update frequency count
    const count = businessUsage.get(normalizedId) || 0;
    businessUsage.set(normalizedId, count + 1);
    
    // Update recently used
    recentBusinesses.add(normalizedId);
    
    // Maintain size limit
    if (recentBusinesses.size > config.tracking.maxRecentBusinesses) {
      const [oldest] = recentBusinesses;
      recentBusinesses.delete(oldest);
    }
  },

  /**
   * Retrieves the most frequently accessed businesses.
   * Useful for optimizing connection pool allocation.
   * 
   * @function
   * @param {number} [limit=3] - Maximum number of businesses to return
   * @returns {string[]} Array of business IDs sorted by access frequency (descending)
   * @example
   * // Get top 3 most active businesses:
   * const activeBusinesses = businessTracker.getFrequentBusinesses();
   * 
   * // Get top 10 for connection pre-warming:
   * const top10 = businessTracker.getFrequentBusinesses(10);
   */
  getFrequentBusinesses: (limit: number = 3): string[] => {
    return Array.from(businessUsage.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([businessId]) => businessId);
  },

  /**
   * Retrieves recently accessed businesses in order of access.
   * Useful for maintaining active connections.
   * 
   * @function
   * @returns {string[]} Array of recently used business IDs (most recent last)
   * @example
   * // Maintain connections for recent businesses:
   * const recent = businessTracker.getRecentlyUsedBusinesses();
   * recent.forEach(id => maintainConnection(id));
   */
  getRecentlyUsedBusinesses: (): string[] => {
    // Convert Set to array to maintain insertion order
    return Array.from(recentBusinesses);
  }
};

export default businessTracker;