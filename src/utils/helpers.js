/**
 * Helper utilities
 */

import { v4 as uuidv4 } from 'uuid';

/**
 * Delay execution for specified milliseconds
 */
export function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Random delay between min and max milliseconds
 */
export function randomDelay(min, max) {
  const ms = Math.floor(Math.random() * (max - min + 1) + min);
  return delay(ms);
}

/**
 * Generate unique ID
 */
export function generateId() {
  return uuidv4();
}

/**
 * Format date for display
 */
export function formatDate(date) {
  return new Date(date).toISOString();
}

/**
 * Parse LinkedIn URN to extract ID
 */
export function parseUrn(urn) {
  if (!urn) return null;
  const parts = urn.split(':');
  return parts[parts.length - 1];
}

/**
 * Build LinkedIn URN
 */
export function buildUrn(type, id) {
  return `urn:li:${type}:${id}`;
}

/**
 * Sanitize text for API requests
 */
export function sanitizeText(text) {
  if (!text) return '';
  return text
    .replace(/[<>]/g, '')
    .trim()
    .substring(0, 3000);
}

/**
 * Extract public identifier from LinkedIn URL
 */
export function extractPublicIdentifier(url) {
  if (!url) return null;
  const match = url.match(/linkedin\.com\/in\/([^\/\?]+)/);
  return match ? match[1] : url;
}

/**
 * Extract company ID from LinkedIn URL
 */
export function extractCompanyId(url) {
  if (!url) return null;
  const match = url.match(/linkedin\.com\/company\/([^\/\?]+)/);
  return match ? match[1] : url;
}

/**
 * Chunk array into smaller arrays
 */
export function chunkArray(array, size) {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Retry async operation with exponential backoff
 */
export async function retryWithBackoff(fn, maxRetries = 3, baseDelay = 1000) {
  let lastError;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (i < maxRetries - 1) {
        const delayMs = baseDelay * Math.pow(2, i);
        await delay(delayMs);
      }
    }
  }
  
  throw lastError;
}

/**
 * Validate email format
 */
export function isValidEmail(email) {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
}

/**
 * Truncate string with ellipsis
 */
export function truncate(str, maxLength) {
  if (!str || str.length <= maxLength) return str;
  return str.substring(0, maxLength - 3) + '...';
}

/**
 * Deep merge objects
 */
export function deepMerge(target, source) {
  const result = { ...target };
  
  for (const key of Object.keys(source)) {
    if (source[key] instanceof Object && key in target) {
      result[key] = deepMerge(target[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  
  return result;
}

/**
 * Calculate time ago string
 */
export function timeAgo(date) {
  const seconds = Math.floor((new Date() - new Date(date)) / 1000);
  
  const intervals = [
    { label: 'year', seconds: 31536000 },
    { label: 'month', seconds: 2592000 },
    { label: 'week', seconds: 604800 },
    { label: 'day', seconds: 86400 },
    { label: 'hour', seconds: 3600 },
    { label: 'minute', seconds: 60 },
  ];
  
  for (const interval of intervals) {
    const count = Math.floor(seconds / interval.seconds);
    if (count >= 1) {
      return `${count} ${interval.label}${count > 1 ? 's' : ''} ago`;
    }
  }
  
  return 'just now';
}

/**
 * Generate random string
 */
export function randomString(length = 10) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Sleep with human-like randomness
 */
export async function humanDelay(baseMs = 1000) {
  const variance = baseMs * 0.5;
  const ms = baseMs + (Math.random() * variance * 2 - variance);
  await delay(Math.floor(ms));
}

/**
 * Safe JSON parse
 */
export function safeJsonParse(str, defaultValue = null) {
  try {
    return JSON.parse(str);
  } catch {
    return defaultValue;
  }
}

/**
 * Flatten nested object
 */
export function flattenObject(obj, prefix = '') {
  const result = {};
  
  for (const [key, value] of Object.entries(obj)) {
    const newKey = prefix ? `${prefix}.${key}` : key;
    
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenObject(value, newKey));
    } else {
      result[newKey] = value;
    }
  }
  
  return result;
}
