/**
 * Logger utility using Winston
 */

import winston from 'winston';
import path from 'path';
import fs from 'fs/promises';
import { config } from '../config/index.js';

const { combine, timestamp, printf, colorize, errors } = winston.format;

// Custom format
const customFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}]: ${stack || message}`;
});

// Create logger instance
export const logger = winston.createLogger({
  level: config.logging.level,
  format: combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    customFormat
  ),
  transports: [
    // Console transport
    new winston.transports.Console({
      format: combine(
        colorize(),
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        customFormat
      ),
    }),
  ],
});

// Initialize logger with file transport
export async function initLogger() {
  try {
    // Ensure logs directory exists
    const logsDir = path.dirname(config.logging.file);
    await fs.mkdir(logsDir, { recursive: true });

    // Add file transport
    logger.add(
      new winston.transports.File({
        filename: config.logging.file,
        maxsize: 5242880, // 5MB
        maxFiles: 5,
      })
    );

    // Error log file
    logger.add(
      new winston.transports.File({
        filename: path.join(logsDir, 'error.log'),
        level: 'error',
        maxsize: 5242880,
        maxFiles: 5,
      })
    );

    logger.info('Logger initialized');
  } catch (error) {
    console.error('Failed to initialize logger:', error);
  }
}

export default logger;
