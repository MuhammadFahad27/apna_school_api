import { Injectable, Logger } from '@nestjs/common';
import { ALLOWED_TABLES_METADATA } from './schema-metadata.js';

export interface GeneratedSqlPlan {
  isAnswerable: boolean;
  sqlQuery?: string;
  directAnswer?: string;
  tablesUsed: string[];
}

export interface QueryContext {
  tenantId?: string;
  isSuperAdmin: boolean;
  userRole?: string;
  dutyId?: string;
  history?: Array<{ role: string; content: string }>;
}

@Injectable()
export class AiLlmProviderService {
  private readonly logger = new Logger(AiLlmProviderService.name);

  /**
   * Calls Google Gemini or Groq API based on available environment variables
   */
  async generateSql(userQuery: string, context: QueryContext): Promise<GeneratedSqlPlan> {
    const geminiKey = process.env.GEMINI_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;

    const schemaSummary = Object.values(ALLOWED_TABLES_METADATA)
      .map(tbl => {
        const cols = tbl.columns
          .map(c => {
            const fk = c.foreignKeyTo ? `, FK -> ${c.foreignKeyTo}` : '';
            const enums = c.enumValues && c.enumValues.length > 0
              ? `, enumValues: [${c.enumValues.map(v => `'${v}'`).join(', ')}]`
              : '';
            const sensitive = c.sensitive ? ', [SENSITIVE PII/FINANCIAL]' : '';
            return `    * ${c.name} (${c.type}${fk}${enums}${sensitive}): ${c.description}`;
          })
          .join('\n');

        const rels = tbl.relations && tbl.relations.length > 0
          ? `\n  - Relations (Bidirectional Navigation):\n` + tbl.relations.map(r => `    * [${r.type}] -> ${r.table} (via ${r.via}): ${r.description}`).join('\n')
          : '';

        const rules = tbl.businessRules && tbl.businessRules.length > 0
          ? `\n  - Table Business Rules:\n` + tbl.businessRules.map(b => `    * ${b}`).join('\n')
          : '';

        const samples = tbl.sampleQuestions && tbl.sampleQuestions.length > 0
          ? `\n  - Sample Questions:\n` + tbl.sampleQuestions.map(s => `    * "${s}"`).join('\n')
          : '';

        const joins = tbl.commonJoinExamples && tbl.commonJoinExamples.length > 0
          ? `\n  - Canonical SQL Joins:\n` + tbl.commonJoinExamples.map(j => `    * ${j}`).join('\n')
          : '';

        return `TABLE: ${tbl.name} [Category: ${tbl.category}]
  - Description: ${tbl.description}
  - Purpose: ${tbl.purpose}
  - Columns:
${cols}${rels}${rules}${samples}${joins}`;
      })
      .join('\n\n');

    const sensitivityGuidance = context.isSuperAdmin
      ? `SENSITIVE DATA POLICY: User is Super Admin with global authorization. Sensitive fields (salary, contact details) may be accessed when explicitly queried.`
      : `SENSITIVE DATA POLICY:
- Columns marked [SENSITIVE PII/FINANCIAL] (e.g. base_salary, phone numbers, home address, net_salary) contain confidential personal or financial data.
- ONLY select or aggregate these columns if the user's prompt specifically and directly asks for them (e.g., "teacher ki salary kitni hai?", "show phone number").
- For general listings (e.g., "teachers ki list do", "active students dikhao"), OMIT sensitive columns like base_salary, address, or phone_number unless explicitly requested.`;

    const roleGuidance = context.isSuperAdmin
      ? `USER PRIVILEGE: PLATFORM SUPER ADMIN (Global Visibility).
- The user is the overall platform Super Admin with visibility across ALL schools.
- You can query across all schools or aggregate totals across institutions.
- Include sc.name AS school_name by joining schools sc ON sc.id = <table_alias>.school_id so reports clearly show which school the data belongs to.`
      : `USER PRIVILEGE: SCHOOL ADMINISTRATOR (School Tenant ID: "${context.tenantId}").
- The user ONLY has permission to view records belonging to their assigned school.
- MANDATORY TENANT SCOPING: You MUST filter every query with school_id = '${context.tenantId}'.
  * For tables with direct school_id (students, classes, fee_vouchers, teachers, staff, pay_runs, payslips, expenses, expense_categories, subjects):
    USE: WHERE <table_alias>.school_id = '${context.tenantId}'
  * For sections (linked via classes):
    USE: JOIN classes cl ON cl.id = sec.class_id WHERE cl.school_id = '${context.tenantId}'
  * For student_fees (linked via students):
    USE: JOIN students st ON st.id = sf.student_id WHERE st.school_id = '${context.tenantId}'`;

    const now = new Date();
    const currentDateStr = now.toISOString().split('T')[0];
    const currentMonthName = now.toLocaleString('en-US', { month: 'long' });
    const currentYear = now.getFullYear();

    const historyContext = context.history && context.history.length > 0
      ? `RECENT CONVERSATION HISTORY:
${context.history
  .slice(-6)
  .map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content.slice(0, 200)}`)
  .join('\n')}

CONVERSATIONAL CONTEXT HANDLING:
- If the user's message is a follow-up, clarification, meta-commentary (e.g. "mene kuch galat poocha?", "why did you say that?", "what do you mean?", "acha to phir?", "explain this", greetings), DO NOT reject with a generic canned error!
- In such conversational situations, set "isAnswerable": false and provide an empathetic, intelligent "directAnswer" in clear conversational tone explaining your reasoning, answering their follow-up, or asking what school data they would like to review next.`
      : '';

    const prompt = `You are an intelligent, lenient read-only SQL generator for Apna School Management System.
Database dialect: PostgreSQL.

TEMPORAL CONTEXT:
- Today's Date: ${currentDateStr} (${currentMonthName} ${currentYear}).
- When user asks "is mahine" / "this month", "pichle mahine" / "last month", "aaj" / "today", "is saal" / "this year", filter by ${currentYear} and month '${currentMonthName}' or EXTRACT(MONTH/YEAR FROM date_field).

ALLOWED SCHEMA:
${schemaSummary}

RELATIONSHIP & CANONICAL SQL JOIN RULES:
1. SCHOOL IDENTITY:
   - When querying entities with school_id (pay_runs, payslips, students, teachers, staff, expenses, classes, subjects), ALWAYS JOIN with "schools" table:
     JOIN schools sc ON sc.id = <table_alias>.school_id
     SELECT "sc.name AS school_name" so reports show real school names instead of raw UUIDs.

2. STUDENTS, CLASSES & SECTIONS:
   - students.class_id foreign keys to classes.id.
   - students.section_id foreign keys to sections.id (nullable).
   - sections.class_id foreign keys to classes.id.
   - NOTE: "sections" does NOT have a school_id column; it is linked to a school via classes.
   - CANONICAL QUERY FOR STUDENTS WITH CLASS & SECTION:
     SELECT st.student_id AS roll_number, st.full_name AS student_name, cl.name AS class_name, COALESCE(sec.name, 'No Section') AS section_name, st.gender, st.student_status
     FROM students st
     LEFT JOIN classes cl ON cl.id = st.class_id
     LEFT JOIN sections sec ON sec.id = st.section_id
     WHERE st.school_id = '<tenantId>' AND st.student_status = 'active'
     ORDER BY cl.name, sec.name, st.full_name
   - CANONICAL QUERY FOR STUDENT COUNTS BY CLASS & SECTION:
     SELECT cl.name AS class_name, COALESCE(sec.name, 'All Sections') AS section_name, COUNT(st.id) AS total_students
     FROM students st
     LEFT JOIN classes cl ON cl.id = st.class_id
     LEFT JOIN sections sec ON sec.id = st.section_id
     WHERE st.school_id = '<tenantId>' AND st.student_status = 'active'
     GROUP BY cl.name, sec.name
     ORDER BY cl.name, sec.name

3. FEES (VOUCHERS VS COLLECTIONS):
   - For generated monthly bills, fee slips, challans, or due dates: Query "fee_vouchers" (voucher_number, billing_month, billing_year, total_within_due, total_after_due, due_date).
   - For actual collected revenue, payments made, or fee status (paid/unpaid/partial): Query "student_fees" (joined with students st ON st.id = sf.student_id WHERE st.school_id = '<tenantId>').

4. PAYROLL & SALARIES:
   - For overall monthly payroll expenses, summary of salaries paid, or teacher counts: Query "pay_runs" (pay_run_number, payroll_month, payroll_year, total_amount, total_teachers, paid_count, unpaid_count).
   - For individual teacher salary breakdown: Query "payslips" joined with "teachers" (SELECT t.full_name, ps.base_salary, ps.bonus_amount, ps.deduction_amount, ps.net_salary, ps.payment_status FROM payslips ps JOIN teachers t ON t.id = ps.teacher_id).
   - ALWAYS use "net_salary" (or SUM(net_salary)) for true take-home earnings.

5. OPERATIONAL EXPENSES:
   - Query "expenses" joined with "expense_categories":
     SELECT ex.expense_number, ex.title, ec.name AS category_name, ex.amount, ex.expense_date, ex.payment_method
     FROM expenses ex
     LEFT JOIN expense_categories ec ON ec.id = ex.category_id
     WHERE ex.school_id = '<tenantId>'
     ORDER BY ex.expense_date DESC

6. FACULTY & STAFF:
   - For teachers and educators: Query "teachers" (employee_id, full_name, designation, qualification, base_salary, employment_status).
   - For non-teaching staff (accountants, clerks, security, cleaners): Query "staff" (staff_id, full_name, role_title, base_salary, employment_status).

${roleGuidance}

${sensitivityGuidance}

${historyContext}

USER QUERY: "${userQuery}"

LANGUAGE, CASUAL GREETINGS & INTENT ROUTING:
- The user may open with casual greetings or friendly small talk in Roman Urdu, Urdu, or English (e.g. "kese ho?", "kia hal hai?", "salam", "hi", "hello", "bhai suno", "kya chal raha hai?").
- When the user asks a casual greeting or small-talk question ("kese ho?", "hi"):
  * Set "isAnswerable": false.
  * Provide a warm, conversational, friendly "directAnswer" in the SAME language/tone (e.g., "Main theek hoon, shukriya! Main aapka Apna School AI Assistant hoon. Aaj aapko apne school ke kis record ke baare mein jaanna hai — jaise ke students, fee vouchers, daily expenses, ya teacher payroll?").
  * Always gently steer them back to school management operations!
- If the user asks a follow-up or clarification ("mene kuch galat poocha?", "kyun roka?"):
  * Set "isAnswerable": false and explain warmly in conversational tone.
- When the query is about actual school data (even with slang or typos like "expnse", "chalan", "kitne bache hen"):
  * Set "isAnswerable": true and generate clean SQL.
- ONLY reject completely unrelated out-of-scope topics (e.g., recipes, cricket match scores, movie gossip, political debates, hacking).

RULES:
1. ONLY return a JSON object with this exact shape:
   {
     "isAnswerable": true/false,
     "sqlQuery": "SELECT ...",
     "directAnswer": "Friendly conversational answer when isAnswerable is false",
     "tablesUsed": ["expenses", ...]
   }
2. The generated SQL MUST strictly be a SELECT statement.`;

    // 1. Try Gemini first if key exists
    if (geminiKey) {
      try {
        return await this.callGemini(prompt, userQuery, context);
      } catch (err: any) {
        this.logger.warn(`Gemini generation failed (${err.message}). Trying Groq backup...`);
        if (groqKey) {
          try {
            return await this.callGroq(prompt, userQuery, context);
          } catch (groqErr: any) {
            this.logger.warn(`Groq also failed (${groqErr.message}).`);
          }
        }
      }
    } else if (groqKey) {
      try {
        return await this.callGroq(prompt, userQuery, context);
      } catch (groqErr: any) {
        this.logger.warn(`Groq generation failed (${groqErr.message}).`);
      }
    }

    // 2. Intelligent Rule-Engine Fallback
    return this.ruleEngineFallback(userQuery, context);
  }

  private async callGemini(systemPrompt: string, userQuery: string, _context: QueryContext): Promise<GeneratedSqlPlan> {
    const apiKey = process.env.GEMINI_API_KEY;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\nUser: ${userQuery}` }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini HTTP Error ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return JSON.parse(rawText);
  }

  private async callGroq(systemPrompt: string, userQuery: string, context: QueryContext): Promise<GeneratedSqlPlan> {
    try {
      const apiKey = process.env.GROQ_API_KEY;
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userQuery },
          ],
          response_format: { type: 'json_object' },
        }),
      });

      if (!response.ok) {
        throw new Error(`Groq HTTP Error: ${response.statusText}`);
      }

      const data = await response.json();
      const rawText = data.choices?.[0]?.message?.content;
      return JSON.parse(rawText);
    } catch (err: any) {
      this.logger.warn(`Groq generation failed: ${err.message}. Falling back to Rule Engine.`);
      return this.ruleEngineFallback(userQuery, context);
    }
  }

  /**
   * Rule-Engine fallback for common institutional queries even before external LLM key is set
   */
  private ruleEngineFallback(query: string, context: QueryContext): GeneratedSqlPlan {
    const q = query.toLowerCase();
    const isSuperAdmin = context.isSuperAdmin;
    const tenantId = context.tenantId;

    // Casual Greetings & Small Talk Check:
    if (
      q.includes('kese ho') ||
      q.includes('kaise ho') ||
      q.includes('kya hal') ||
      q.includes('kia hal') ||
      q.includes('salam') ||
      q.includes('assalam') ||
      q.includes('hello') ||
      q.includes('hey') ||
      q.includes('hi ') ||
      q === 'hi' ||
      q.includes('kaise hain') ||
      q.includes('kese hain')
    ) {
      return {
        isAnswerable: false,
        directAnswer: 'Walaikum Assalam! Main theek hoon, shukriya! Main aapka Apna School AI Reporting Assistant hoon.\n\nAaj aapko apne school ke kis record ke baare mein jaanna hai? Aap mujh se pooch sakte hain:\n* **Students & Admissions** (Kitnay bache dakhil hain)\n* **Fee Vouchers** (Is maheenay kitni fees collect hui / pending chalan)\n* **Daily Expenses** (School ke rozmarra kharchay)\n* **Staff Payroll** (Teachers aur staff ki salaries)',
        tablesUsed: [],
      };
    }

    // Meta / Conversational Follow-up Check:
    if (
      q.includes('galat') ||
      q.includes('wrong') ||
      q.includes('kyun') ||
      q.includes('q roka') ||
      q.includes('q mana') ||
      q.includes('kuch galat') ||
      q.includes('samjhe nahi') ||
      q.includes('kya hua')
    ) {
      return {
        isAnswerable: false,
        directAnswer: 'Aapne bilkul galat nahi poocha! Pichla sawal data security rules ki wajah se direct database me execute nahi ho saka tha. Aap mujh se school ke students, fees, classes, expenses ya payroll ke baare mein koi bhi sawaal be-jijhak pooch sakte hain.',
        tablesUsed: [],
      };
    }
    // School Profile / Address / Contact Info handler
    if (
      q.includes('address') ||
      q.includes('pata') ||
      q.includes('پتہ') ||
      q.includes('location') ||
      q.includes('contact') ||
      q.includes('phone') ||
      q.includes('email') ||
      (q.includes('school') && (q.includes('profile') || q.includes('name') || q.includes('detail') || q.includes('info') || q.includes('about')))
    ) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT sc.id, sc.name, sc.code, sc.address, sc.phone, sc.email, sc.status, sc.plan FROM schools sc ORDER BY sc.name ASC LIMIT 25`
          : `SELECT sc.id, sc.name, sc.code, sc.address, sc.phone, sc.email, sc.status, sc.plan FROM schools sc WHERE sc.id = '${tenantId}'`,
        tablesUsed: ['schools'],
      };
    }

    if (isSuperAdmin && (q.includes('school') || q.includes('ادارے') || q.includes('اسکول'))) {
      return {
        isAnswerable: true,
        sqlQuery: `SELECT id, name, code, address, phone, email, status, plan FROM schools ORDER BY name ASC LIMIT 25`,
        tablesUsed: ['schools'],
      };
    }

    // Section / Class wise student breakdown
    if (
      (q.includes('section') || q.includes('class') || q.includes('کلاس') || q.includes('سیکشن')) &&
      (q.includes('student') || q.includes('bache') || q.includes('bachon') || q.includes('talib') || q.includes('طلبہ') || q.includes('list'))
    ) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT st.full_name AS student_name, st.student_id AS roll_number, cl.name AS class_name, sec.name AS section_name, sc.name AS school_name FROM students st LEFT JOIN classes cl ON cl.id = st.class_id LEFT JOIN sections sec ON sec.id = st.section_id LEFT JOIN schools sc ON sc.id = st.school_id WHERE st.student_status = 'active' ORDER BY sc.name, cl.name, sec.name, st.full_name LIMIT 50`
          : `SELECT st.full_name AS student_name, st.student_id AS roll_number, cl.name AS class_name, sec.name AS section_name, st.school_id FROM students st LEFT JOIN classes cl ON cl.id = st.class_id LEFT JOIN sections sec ON sec.id = st.section_id WHERE st.school_id = '${tenantId}' AND st.student_status = 'active' ORDER BY cl.name, sec.name, st.full_name LIMIT 50`,
        tablesUsed: ['students', 'classes', 'sections'],
      };
    }

    if (q.includes('student') || q.includes('talib') || q.includes('bachon') || q.includes('داخلے') || q.includes('طلبہ')) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT count(id) AS total_students, student_status FROM students GROUP BY student_status`
          : `SELECT count(id) AS total_students, student_status, school_id FROM students WHERE school_id = '${tenantId}' GROUP BY student_status, school_id`,
        tablesUsed: ['students'],
      };
    }

    if (q.includes('fee') || q.includes('voucher') || q.includes('chalan') || q.includes('فیس')) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT sf.status, count(sf.id) as fee_records, COALESCE(SUM(sf.due_amount), 0) as total_due, COALESCE(SUM(sf.paid_amount), 0) as total_paid FROM student_fees sf GROUP BY sf.status`
          : `SELECT sf.status, count(sf.id) as fee_records, COALESCE(SUM(sf.due_amount), 0) as total_due, COALESCE(SUM(sf.paid_amount), 0) as total_paid, s.school_id FROM student_fees sf JOIN students s ON sf.student_id = s.id WHERE s.school_id = '${tenantId}' GROUP BY sf.status, s.school_id`,
        tablesUsed: ['student_fees', 'students'],
      };
    }

    // Match expense keywords (including typos like 'expnse', 'expens', 'karcha', 'kharch')
    if (
      q.includes('expense') ||
      q.includes('expnse') ||
      q.includes('expens') ||
      q.includes('kharcha') ||
      q.includes('kharch') ||
      q.includes('bill') ||
      q.includes('اخراجات')
    ) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT ex.school_id, sc.name AS school_name, ex.title, ex.amount, ex.expense_date, ex.payment_method FROM expenses ex LEFT JOIN schools sc ON sc.id = ex.school_id ORDER BY ex.expense_date DESC LIMIT 15`
          : `SELECT ex.school_id, sc.name AS school_name, ex.title, ex.amount, ex.expense_date, ex.payment_method FROM expenses ex LEFT JOIN schools sc ON sc.id = ex.school_id WHERE ex.school_id = '${tenantId}' ORDER BY ex.expense_date DESC LIMIT 15`,
        tablesUsed: ['expenses', 'schools'],
      };
    }

    if (q.includes('teacher') || q.includes('ustad') || q.includes('اساتذہ')) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT count(id) as total_teachers, designation FROM teachers GROUP BY designation`
          : `SELECT count(id) as total_teachers, designation, school_id FROM teachers WHERE school_id = '${tenantId}' GROUP BY designation, school_id`,
        tablesUsed: ['teachers'],
      };
    }

    if (q.includes('payroll') || q.includes('payrun') || q.includes('pay run') || q.includes('تنخواہ')) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT pr.school_id, sc.name AS school_name, pr.payroll_month, pr.payroll_year, pr.total_teachers, pr.total_amount, pr.paid_count FROM pay_runs pr LEFT JOIN schools sc ON sc.id = pr.school_id ORDER BY pr.payroll_year DESC, pr.payroll_month DESC LIMIT 25`
          : `SELECT pr.school_id, sc.name AS school_name, pr.payroll_month, pr.payroll_year, pr.total_teachers, pr.total_amount, pr.paid_count FROM pay_runs pr LEFT JOIN schools sc ON sc.id = pr.school_id WHERE pr.school_id = '${tenantId}' ORDER BY pr.payroll_year DESC, pr.payroll_month DESC LIMIT 25`,
        tablesUsed: ['pay_runs', 'schools'],
      };
    }

    if (q.includes('staff') || q.includes('administrative') || q.includes('عملہ')) {
      return {
        isAnswerable: true,
        sqlQuery: isSuperAdmin
          ? `SELECT count(st.id) as total_staff, st.role_title, sc.name AS school_name FROM staff st LEFT JOIN schools sc ON sc.id = st.school_id GROUP BY st.role_title, sc.name`
          : `SELECT count(st.id) as total_staff, st.role_title, st.school_id, sc.name AS school_name FROM staff st LEFT JOIN schools sc ON sc.id = st.school_id WHERE st.school_id = '${tenantId}' GROUP BY st.role_title, st.school_id, sc.name`,
        tablesUsed: ['staff', 'schools'],
      };
    }

    return {
      isAnswerable: false,
      directAnswer: 'معذرت، یہ سوال دستیاب تعلیمی اور مالیاتی ریکارڈ سے مطابقت نہیں رکھتا۔ آپ طلبہ، فیس چالان، اخراجات یا پے رول کے متعلق معلوم کر سکتے ہیں۔\n(I can only answer questions related to institutional records: students, fees, expenses, or staff.)',
      tablesUsed: [],
    };
  }

  /**
   * Synthesizes raw database records into clear Urdu and English responses
   */
  async formatResponse(userQuery: string, dataRows: any[]): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY;

    if (dataRows.length === 0) {
      return 'ڈیٹا بیس میں اس سوال کے لیے کوئی ریکارڈ نہیں ملا۔ (No matching records found in database.)';
    }

    // Direct clean summary if no LLM key yet or when Gemini hits rate-limits (429)
    const buildStructuredFallback = () => {
      // 0. If school profile / address record
      if (dataRows.some(r => 'address' in r && ('name' in r || 'school_name' in r))) {
        const lines: string[] = ['### School Profile & Campus Information', ''];
        for (const r of dataRows) {
          lines.push(`* **School Name:** ${r.name || r.school_name || 'Apna School'}`);
          if (r.address) lines.push(`* **Campus Address:** ${r.address}`);
          if (r.phone) lines.push(`* **Phone / Contact:** ${r.phone}`);
          if (r.email) lines.push(`* **Email Address:** ${r.email}`);
          if (r.code) lines.push(`* **School Code:** ${r.code}`);
          if (r.plan) lines.push(`* **Subscription Tier:** ${String(r.plan).toUpperCase()}`);
          lines.push('');
        }
        return lines.join('\n').trim();
      }

      // 1. If students with classes & sections breakdown
      if (dataRows.some(r => 'section_name' in r || 'class_name' in r)) {
        const grouped: Record<string, Record<string, string[]>> = {};
        for (const row of dataRows) {
          const cls = row.class_name || 'Unassigned Class';
          const sec = row.section_name || 'Unassigned Section';
          const student = `${row.student_name || 'Student'} (${row.roll_number || 'N/A'})`;
          if (!grouped[cls]) grouped[cls] = {};
          if (!grouped[cls][sec]) grouped[cls][sec] = [];
          grouped[cls][sec].push(student);
        }

        const lines: string[] = ['### Class & Section Wise Student Roster', ''];
        for (const [cls, sections] of Object.entries(grouped)) {
          lines.push(`* **Class: ${cls}**`);
          for (const [sec, students] of Object.entries(sections)) {
            lines.push(`  * **Section: ${sec}** (${students.length} student(s)):`);
            for (const st of students) {
              lines.push(`    * ${st}`);
            }
          }
        }
        return lines.join('\n');
      }

      // 2. If students status summary
      if (dataRows.some(r => 'total_students' in r || 'student_status' in r)) {
        const total = dataRows.reduce((acc, r) => acc + (parseInt(r.total_students, 10) || 0), 0);
        const breakdown = dataRows
          .filter(r => r.student_status)
          .map(r => `* **${r.student_status.toUpperCase()}:** ${r.total_students} student(s)`)
          .join('\n');
        return `### Institutional Student Enrollment Summary\n\n* **Total Enrolled Students:** ${total}\n\n**Status Breakdown:**\n${breakdown || '* **Active:** ' + total}`;
      }

      // 2. If pay_runs summary
      if (dataRows.some(r => 'payroll_month' in r && 'total_amount' in r)) {
        const items = dataRows
          .map(r => `* **${r.payroll_month} ${r.payroll_year || ''}** (${r.school_name || 'Assigned School'}):\n  * Total Disbursed: PKR ${Number(r.total_amount).toLocaleString()}\n  * Teachers Paid: ${r.total_teachers}`)
          .join('\n');
        return `### Institutional Payroll Summary\n\n${items}`;
      }

      // 3. If expenses summary
      if (dataRows.some(r => 'expense_date' in r || 'amount' in r)) {
        const totalExpense = dataRows.reduce((acc, r) => acc + (parseFloat(r.amount) || 0), 0);
        const items = dataRows
          .slice(0, 10)
          .map(r => `* **${r.title || 'Expense'}** - PKR ${Number(r.amount).toLocaleString()} (${r.expense_date || 'Recent'})`)
          .join('\n');
        return `### Institutional Expense Ledger\n\n* **Total Expense Incurred:** PKR ${totalExpense.toLocaleString()}\n\n**Recent Entries:**\n${items}`;
      }

      // 4. Default clean markdown table/list generator
      const summaryItems = dataRows
        .slice(0, 10)
        .map(r => Object.entries(r)
          .filter(([k]) => k !== 'school_id' && k !== 'id')
          .map(([k, v]) => `* **${k.replace(/_/g, ' ').toUpperCase()}:** ${v}`)
          .join('\n'))
        .join('\n\n');
      return `### Institutional Executive Report\n\n${summaryItems}`;
    };

    if (!apiKey) {
      return buildStructuredFallback();
    }

    // If API key is present, format naturally with LLM
    try {
      const prompt = `Convert these SQL database records into a clean, executive, well-structured institutional report for the school principal/management in clear English.
User asked: "${userQuery}"
Records: ${JSON.stringify(dataRows.slice(0, 25))}

FORMATTING GUIDELINES:
- Output MUST be in clean, professional English (no Urdu translation needed).
- Start with a prominent markdown heading (e.g. ### Institutional Executive Report).
- If multiple schools, group them under bold sub-headings or prominent bullet sections.
- Use clear bullet points and nested indentation for classes, sections, and counts:
  * **School Name**
    * **Grade / Class Name**
      * Section: ... (Count: ...)
- Use bold labels for key metrics (e.g. * **Total Students:** 10, * **Total Revenue:** PKR 50,000).
- Keep spacing generous between sections for effortless scanning.`;

      if (process.env.GEMINI_API_KEY) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          });
          if (res.ok) {
            const data = await res.json();
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text && text.trim()) return text;
          }
        } catch (geminiErr: any) {
          this.logger.warn(`formatResponse Gemini failed (${geminiErr.message}). Trying Groq backup...`);
        }
      }

      // Groq Failover for non-streaming response formatting
      if (process.env.GROQ_API_KEY) {
        try {
          const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
            },
            body: JSON.stringify({
              model: 'llama-3.3-70b-versatile',
              messages: [
                { role: 'system', content: 'You are an institutional school reporting assistant. Output clean markdown.' },
                { role: 'user', content: prompt },
              ],
            }),
          });
          if (groqRes.ok) {
            const groqData = await groqRes.json();
            const groqText = groqData.choices?.[0]?.message?.content;
            if (groqText && groqText.trim()) return groqText;
          }
        } catch (groqErr: any) {
          this.logger.warn(`formatResponse Groq failed: ${groqErr.message}`);
        }
      }
    } catch {
      return buildStructuredFallback();
    }

    return buildStructuredFallback();
  }

  /**
   * Streams synthesized response in real-time using Gemini SSE, Groq, or chunked fallback
   */
  async formatResponseStream(
    userQuery: string,
    dataRows: any[],
    onChunk: (chunk: string) => void,
  ): Promise<string> {
    const geminiKey = process.env.GEMINI_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;

    if (dataRows.length === 0) {
      const msg = 'ڈیٹا بیس میں اس سوال کے لیے کوئی ریکارڈ نہیں ملا۔ (No matching records found in database.)';
      onChunk(msg);
      return msg;
    }

    const prompt = `Convert these SQL database records into a clean, executive, well-structured institutional report for the school principal/management in clear English.
User asked: "${userQuery}"
Records: ${JSON.stringify(dataRows.slice(0, 25))}

FORMATTING GUIDELINES:
- Output MUST be in clean, professional English (no Urdu translation needed).
- Start with a prominent markdown heading (e.g. ### Institutional Executive Report).
- If multiple schools, group them under bold sub-headings or prominent bullet sections.
- Use clear bullet points and nested indentation for classes, sections, and counts:
  * **School Name**
    * **Grade / Class Name**
      * Section: ... (Count: ...)
- Use bold labels for key metrics (e.g. * **Total Students:** 10, * **Total Revenue:** PKR 50,000).
- Keep spacing generous between sections for effortless scanning.`;

    // 1. Try Gemini streaming first
    if (geminiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${geminiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
            },
          }),
        });

        if (res.ok && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let fullText = '';
          let buffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (trimmed.startsWith('data:')) {
                const jsonStr = trimmed.replace(/^data:\s*/, '');
                try {
                  const parsed = JSON.parse(jsonStr);
                  const candidateText = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
                  if (candidateText) {
                    fullText += candidateText;
                    onChunk(candidateText);
                  }
                } catch {
                  // ignore non-json SSE lines
                }
              }
            }
          }

          if (fullText.trim()) {
            return fullText;
          }
        }
      } catch (err: any) {
        this.logger.warn(`Gemini streaming error (${err.message}). Trying Groq backup...`);
      }
    }

    // 2. Groq Failover if Gemini fails or is rate-limited
    if (groqKey) {
      try {
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: 'You are an institutional school reporting assistant. Output clean markdown.' },
              { role: 'user', content: prompt },
            ],
            stream: true,
          }),
        });

        if (groqRes.ok && groqRes.body) {
          const reader = groqRes.body.getReader();
          const decoder = new TextDecoder();
          let fullText = '';
          let buffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (trimmed.startsWith('data:') && !trimmed.includes('[DONE]')) {
                try {
                  const parsed = JSON.parse(trimmed.replace(/^data:\s*/, ''));
                  const delta = parsed.choices?.[0]?.delta?.content;
                  if (delta) {
                    fullText += delta;
                    onChunk(delta);
                  }
                } catch {}
              }
            }
          }

          if (fullText.trim()) {
            return fullText;
          }
        }
      } catch (groqErr: any) {
        this.logger.warn(`Groq streaming error (${groqErr.message}).`);
      }
    }

    // 3. Fallback: chunk-stream deterministic structured response
    const fallbackText = await this.formatResponse(userQuery, dataRows);
    const words = fallbackText.split(' ');
    for (const word of words) {
      onChunk(word + ' ');
      await new Promise((r) => setTimeout(r, 20));
    }
    return fallbackText;
  }
}
