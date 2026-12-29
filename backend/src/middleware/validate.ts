import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));

      if (process.env.NODE_ENV !== 'test') {
        console.warn(
          `[Validation] ${req.method} ${req.originalUrl} failed:`,
          details.map((d) => `${d.field}: ${d.message}`).join('; ')
        );
      }

      res.status(400).json({
        error: details[0]?.message || 'Validation failed',
        details,
      });
      return;
    }
    req.body = result.data;
    next();
  };
}
