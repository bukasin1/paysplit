import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');
const QUIET = new Set(['/health', '/ready']);

/**
 * One structured line per request (JSON in production): method, path, status, duration and a
 * request ID, which is echoed back as `x-request-id` so a user's report can be matched to the log.
 */
export function requestLog(req: Request, res: Response, next: NextFunction) {
  const started = process.hrtime.bigint();
  const requestId = req.get('x-request-id') ?? randomUUID();
  res.setHeader('x-request-id', requestId);
  res.on('finish', () => {
    if (QUIET.has(req.path)) return;
    const entry = {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms: Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10,
      requestId,
      userId: (req as Request & { user?: { id: string } }).user?.id,
    };
    if (res.statusCode >= 500) logger.error(entry);
    else if (res.statusCode >= 400) logger.warn(entry);
    else logger.log(entry);
  });
  next();
}
