import { Injectable, Logger, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AiSecurityGuardService } from './ai-security.service.js';
import { AiLlmProviderService, QueryContext } from './ai-llm-provider.service.js';
import { ChatResponseDto } from './dto/chat-query.dto.js';

export interface UserSessionContext {
  id: string;
  email?: string | null;
  role: string;
  school_id?: string | null;
  schoolId?: string | null;
  duty_id?: string | null;
  dutyId?: string | null;
}

@Injectable()
export class AiChatService {
  private readonly logger = new Logger(AiChatService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly securityGuard: AiSecurityGuardService,
    private readonly llmProvider: AiLlmProviderService,
  ) {}

  async processQuery(query: string, user: UserSessionContext, history?: any[]): Promise<ChatResponseDto> {
    const startTime = Date.now();
    const normalizedRole = (user.role || '').toLowerCase();
    const isSuperAdmin = normalizedRole === 'super_admin';
    const tenantId = user.school_id || user.schoolId || undefined;
    const dutyId = user.duty_id || user.dutyId || undefined;

    // 1. Admin-Level Security Check:
    // Only administrative roles (Super Admin, School Admin, Principal) have access to AI business reporting
    const allowedRoles = ['super_admin', 'admin', 'principal'];
    if (!allowedRoles.includes(normalizedRole)) {
      throw new ForbiddenException(
        'Access Denied: AI Institutional Reporting is restricted to administrative personnel (Super Admin, School Admin, Principal).'
      );
    }

    // 2. Tenant Association Check:
    // Regular school admins/principals must have an active school_id.
    // Super Admins are platform-wide and not bound to a single school.
    if (!isSuperAdmin && !tenantId) {
      throw new UnauthorizedException(
        'Access Denied: No active school association found for this administrative account.'
      );
    }

    // 3. Rate Limiting Check (per school for tenants, per admin ID for Super Admin)
    const rateLimitKey = isSuperAdmin ? `super_admin_${user.id}` : tenantId!;
    this.securityGuard.checkRateLimit(rateLimitKey);

    // 4. Pre-LLM Security Guardrail (Keyword & Regex Sanitizer)
    const sanitization = this.securityGuard.sanitizeUserInput(query);
    if (!sanitization.isSafe) {
      return {
        success: false,
        answer: sanitization.reason || 'Security Warning: This request violates institutional data policies.',
        metadata: {
          tablesConsulted: [],
          responseTimeMs: Date.now() - startTime,
          provider: 'rule-engine',
        },
      };
    }

    // 5. Generate SQL Query via Gemini / Groq / Semantic Engine with conversation context
    const queryContext: QueryContext = { tenantId, isSuperAdmin, userRole: normalizedRole, dutyId, history };
    const sqlPlan = await this.llmProvider.generateSql(query, queryContext);

    if (!sqlPlan.isAnswerable || !sqlPlan.sqlQuery) {
      return {
        success: true,
        answer: sqlPlan.directAnswer || 'I am your institutional assistant. You can ask me questions about students, classes, fee vouchers, expenses, or staff payroll.',
        metadata: {
          tablesConsulted: sqlPlan.tablesUsed,
          responseTimeMs: Date.now() - startTime,
          provider: process.env.GEMINI_API_KEY ? 'gemini' : process.env.GROQ_API_KEY ? 'groq' : 'rule-engine',
        },
      };
    }

    // 6. Post-LLM SQL Validator & Scope Enforcement
    let securedSql: string;
    try {
      securedSql = this.securityGuard.validateAndEnforceTenant(sqlPlan.sqlQuery, tenantId, isSuperAdmin);
    } catch (secError: any) {
      this.logger.error(`SQL Validation blocked: ${secError.message}`);
      return {
        success: false,
        answer: `سیکیورٹی پالیسی: یہ سوال ڈیٹا بیس سیکیورٹی قوانین کی خلاف ورزی کرتا ہے۔ (${secError.message})`,
        metadata: {
          tablesConsulted: sqlPlan.tablesUsed,
          responseTimeMs: Date.now() - startTime,
          provider: 'rule-engine',
        },
      };
    }

    // 7. Execute Read-Only Database Query
    let queryResult: any[] = [];
    try {
      queryResult = await this.dataSource.query(securedSql);
    } catch (dbErr: any) {
      this.logger.error(`Database query failed: ${dbErr?.message || dbErr}`);
      return {
        success: false,
        answer: 'ڈیٹا بیس سے ریکارڈ تلاش کرنے میں عارضی دشواری پیش آئی ہے۔ براہ کرم سوال کو دوبارہ آسان الفاظ میں پوچھیں۔\n(Unable to evaluate database records for this phrasing.)',
        metadata: {
          tablesConsulted: sqlPlan.tablesUsed,
          responseTimeMs: Date.now() - startTime,
          provider: 'rule-engine',
        },
      };
    }

    // 8. Synthesize Natural Response
    const formattedAnswer = await this.llmProvider.formatResponse(query, queryResult);

    return {
      success: true,
      answer: formattedAnswer,
      sqlQuery: process.env.NODE_ENV === 'development' ? securedSql : undefined,
      dataPointsCount: queryResult.length,
      metadata: {
        tablesConsulted: sqlPlan.tablesUsed,
        responseTimeMs: Date.now() - startTime,
        provider: process.env.GEMINI_API_KEY ? 'gemini' : process.env.GROQ_API_KEY ? 'groq' : 'rule-engine',
      },
    };
  }

  async processQueryStream(
    query: string,
    user: UserSessionContext,
    onChunk: (chunk: string) => void,
    onDone: (metadata: any) => void,
    history?: any[],
  ): Promise<void> {
    const startTime = Date.now();
    const normalizedRole = (user.role || '').toLowerCase();
    const isSuperAdmin = normalizedRole === 'super_admin';
    const tenantId = user.school_id || user.schoolId || undefined;
    const dutyId = user.duty_id || user.dutyId || undefined;

    // 1. Role permission check
    const allowedRoles = ['super_admin', 'admin', 'principal'];
    if (!allowedRoles.includes(normalizedRole)) {
      onChunk('Access Denied: AI Institutional Reporting is restricted to administrative personnel (Super Admin, School Admin, Principal).');
      onDone({ tablesConsulted: [], responseTimeMs: Date.now() - startTime });
      return;
    }

    // 2. School tenant check
    if (!isSuperAdmin && !tenantId) {
      onChunk('Access Denied: No active school association found for this administrative account.');
      onDone({ tablesConsulted: [], responseTimeMs: Date.now() - startTime });
      return;
    }

    // 3. Rate limiting
    const rateLimitKey = isSuperAdmin ? `super_admin_${user.id}` : tenantId!;
    try {
      this.securityGuard.checkRateLimit(rateLimitKey);
    } catch (err: any) {
      onChunk(err.message || 'Rate limit exceeded. Please wait a moment before asking again.');
      onDone({ tablesConsulted: [], responseTimeMs: Date.now() - startTime });
      return;
    }

    // 4. Pre-LLM Guardrail
    const sanitization = this.securityGuard.sanitizeUserInput(query);
    if (!sanitization.isSafe) {
      onChunk(sanitization.reason || 'Security Warning: This request violates institutional data policies.');
      onDone({ tablesConsulted: [], responseTimeMs: Date.now() - startTime });
      return;
    }

    // 5. Generate SQL Query with conversation context
    const queryContext: QueryContext = { tenantId, isSuperAdmin, dutyId, history };
    const sqlPlan = await this.llmProvider.generateSql(query, queryContext);

    if (!sqlPlan.isAnswerable || !sqlPlan.sqlQuery) {
      const directAnswer = sqlPlan.directAnswer || 'I am your institutional assistant. You can ask me questions about students, classes, fee vouchers, expenses, or staff payroll.';
      onChunk(directAnswer);
      onDone({ tablesConsulted: sqlPlan.tablesUsed, responseTimeMs: Date.now() - startTime });
      return;
    }

    // 6. Post-LLM Validator
    let securedSql: string;
    try {
      securedSql = this.securityGuard.validateAndEnforceTenant(sqlPlan.sqlQuery, tenantId, isSuperAdmin);
    } catch (secError: any) {
      onChunk(`سیکیورٹی پالیسی: یہ سوال ڈیٹا بیس سیکیورٹی قوانین کی خلاف ورزی کرتا ہے۔ (${secError.message})`);
      onDone({ tablesConsulted: sqlPlan.tablesUsed, responseTimeMs: Date.now() - startTime });
      return;
    }

    // 7. Execute Database Query
    let queryResult: any[] = [];
    try {
      queryResult = await this.dataSource.query(securedSql);
    } catch {
      onChunk('ڈیٹا بیس سے ریکارڈ تلاش کرنے میں عارضی دشواری پیش آئی ہے۔ براہ کرم سوال کو دوبارہ آسان الفاظ میں پوچھیں۔');
      onDone({ tablesConsulted: sqlPlan.tablesUsed, responseTimeMs: Date.now() - startTime });
      return;
    }

    // 8. Stream Synthesized Response in Real-Time
    await this.llmProvider.formatResponseStream(query, queryResult, onChunk);

    onDone({
      tablesConsulted: sqlPlan.tablesUsed,
      responseTimeMs: Date.now() - startTime,
      sqlQuery: process.env.NODE_ENV === 'development' ? securedSql : undefined,
    });
  }
}
