import { applyDecorators } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';

/** Every error response has this shape. Validation errors list one message per invalid field. */
export const errorSchema = z
  .object({
    statusCode: z.number().int().meta({ example: 400 }),
    message: z.union([z.string(), z.array(z.string())]).meta({ example: ['email: Invalid email address'] }),
    error: z.string().optional().meta({ description: 'HTTP reason, or a machine code such as `kyc_required`' }),
    errorCode: z.string().optional().meta({ description: 'Set on 401s, e.g. `missing_credentials`' }),
  })
  .meta({ id: 'Error' });

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 502 | 503;
type Errors = Partial<Record<ErrorStatus, string>>;

const errorResponses = (errors: Errors) =>
  Object.entries(errors).map(([status, description]) =>
    ApiResponse({ status: Number(status), description, standardSchema: errorSchema }),
  );

/**
 * One decorator per route: what it does, what it returns on success, and why it can fail.
 * Access errors (401/403) come from `ApiAccess` on the controller.
 */
export function ApiDoc(options: {
  summary: string;
  description?: string;
  /** Success status; must match the route (POST defaults to 201 in Nest). */
  status?: 200 | 201 | 202 | 204;
  /** Success body. Omit for empty responses. */
  response?: z.ZodType;
  errors?: Errors;
}) {
  const { summary, description, status = 200, response, errors = {} } = options;
  return applyDecorators(
    ApiOperation({ summary, description }),
    ApiResponse({ status, description: status === 204 ? 'No content' : 'Success', standardSchema: response }),
    ...errorResponses(errors),
  );
}

const ACCESS = {
  signedIn: {},
  customer: { 403: 'Not a customer account, or the email is not verified yet (`email_unverified`)' },
  verified: {
    403: 'Not a customer, email not verified (`email_unverified`), or identity not verified yet (`kyc_required`)',
  },
  admin: { 403: 'Admins only' },
} satisfies Record<string, Errors>;

/** Who may call the routes: needs the `__Host-sid` session cookie from sign-in, plus the given role checks. */
export function ApiAccess(level: keyof typeof ACCESS) {
  return applyDecorators(
    ApiCookieAuth(),
    ...errorResponses({ 401: 'Not signed in, or the session expired', ...ACCESS[level] }),
  );
}
