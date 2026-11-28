import { Injectable, BadRequestException } from '@nestjs/common';

@Injectable()
export class AiSecurityGuardService {
  private readonly FORBIDDEN_WORDS = [
    'password', 'password_hash', 'secret', 'jwt_secret', 'token', 'refresh_token',
    'drop', 'delete', 'truncate', 'alter', 'insert', 'update', 'grant', 'revoke',
    'users', 'user', 'credentials', 'migrations', 'information_schema', 'pg_',
    'database_uri', 'database_url', 'env', 'process.env', 'exec', 'execute'
  ];

  /**
   * Pre-LLM Input Sanitizer: Rejects malicious/sensitive queries before calling any AI
   */
  sanitizeUserInput(query: string): { isSafe: boolean; reason?: string } {
    const normalized = query.toLowerCase();

    for (const word of this.FORBIDDEN_WORDS) {
      const regex = new RegExp(`\\b${word}\\b`, 'i');
      if (regex.test(normalized)) {
        return {
          isSafe: false,
          reason: `Security Policy Violation: Access to sensitive system entities or credentials ('${word}') is strictly blocked.`,
        };
      }
    }

    return { isSafe: true };
  }

  /**
   * Post-LLM SQL Validator: Inspects the generated SQL query before database execution
   * Enforces tenant isolation for regular school admins while granting platform-wide scope to Super Admin
   */
  validateAndEnforceTenant(sqlQuery: string, tenantId?: string, isSuperAdmin = false): string {
    // Strip markdown code fences if LLM wrapped it in ```sql ... ```
    let cleanSql = sqlQuery.trim();
    if (cleanSql.startsWith('```')) {
      cleanSql = cleanSql.replace(/^```[a-zA-Z]*\n?/, '').replace(/\n?```$/, '').trim();
    }
    cleanSql = cleanSql.replace(/;+$/, '').trim();
    const upper = cleanSql.toUpperCase();

    // 1. Must be a SELECT or WITH (CTE) query
    if (!upper.startsWith('SELECT') && !upper.startsWith('WITH')) {
      throw new BadRequestException('Security Policy: Generated query must strictly be a SELECT operation.');
    }

    // 2. Reject hazardous write/destructive clauses using strict word boundaries
    const forbiddenPatterns = [
      /\bINSERT\s+INTO\b/i,
      /\bUPDATE\s+/i,
      /\bDELETE\s+FROM\b/i,
      /\bDROP\s+/i,
      /\bALTER\s+/i,
      /\bTRUNCATE\s+/i,
      /\bEXEC\s+/i,
      /\bEXECUTE\s+/i,
    ];
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(cleanSql)) {
        throw new BadRequestException(`Security Policy: Destructive query detected matching '${pattern.source}'.`);
      }
    }

    // 3. Reject access to unauthorized system or user credential tables
    const disallowedTables = ['users', 'user', 'admins', 'migrations', 'password_resets'];
    for (const tbl of disallowedTables) {
      const tblRegex = new RegExp(`\\b${tbl}\\b`, 'i');
      if (tblRegex.test(cleanSql)) {
        throw new BadRequestException(`Security Policy: Access to private entity table '${tbl}' is strictly prohibited.`);
      }
    }

    // 4. Scope Enforcement:
    // If Super Admin: grant global visibility without restrictive school_id filtering
    if (isSuperAdmin) {
      return `SELECT * FROM (${cleanSql}) AS ai_result LIMIT 100`;
    }

    // If Regular School Admin / Principal: strictly enforce tenant isolation
    if (!tenantId) {
      throw new BadRequestException('Security Policy: School tenant ID is required for non-superadmin queries.');
    }

    // If the query already explicitly scopes by the verified tenantId (as required by prompt),
    // wrap with safe limit without demanding school_id in outer projection (which breaks COUNT, SUM aggregates)
    if (cleanSql.includes(`'${tenantId}'`)) {
      return `SELECT * FROM (${cleanSql}) AS ai_result LIMIT 50`;
    }

    // Otherwise, enforce tenant filter on the outer projection
    const securedSql = `SELECT * FROM (${cleanSql}) AS ai_result WHERE ai_result.school_id = '${tenantId}' LIMIT 50`;
    return securedSql;
  }

  /**
   * Simple In-Memory Rate Limiting for Free Tier Protection
   */
  private readonly requestTimestamps = new Map<string, number[]>();
  private readonly MAX_REQUESTS_PER_MINUTE = 15;

  checkRateLimit(identifier: string): void {
    const now = Date.now();
    const timestamps = this.requestTimestamps.get(identifier) || [];
    const recent = timestamps.filter(t => now - t < 60000);

    if (recent.length >= this.MAX_REQUESTS_PER_MINUTE) {
      throw new BadRequestException('Rate limit exceeded: Maximum 15 AI queries per minute. Please wait a moment.');
    }

    recent.push(now);
    this.requestTimestamps.set(identifier, recent);
  }
}
