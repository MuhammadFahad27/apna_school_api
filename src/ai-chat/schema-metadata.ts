export interface TableColumnMetadata {
  name: string;
  type: string;
  description: string;
  foreignKeyTo?: string; // e.g. "schools.id", "classes.id"
  enumValues?: string[]; // e.g. ['active', 'inactive', 'suspended']
  sensitive?: boolean;   // e.g. base_salary, phone_number, address, cnic_number (PII / restricted)
}

export interface TableRelation {
  type: 'belongsTo' | 'hasMany' | 'hasOne';
  table: string;
  via: string;
  description: string;
}

export interface TableMetadata {
  name: string;
  category: 'students' | 'academics' | 'fees' | 'expenses' | 'payroll' | 'general';
  description: string;
  purpose: string;
  columns: TableColumnMetadata[];
  primaryKey: string;
  tenantKey?: string; // Direct school_id column, or undefined if linked via another table
  tenantLinkPath?: string; // e.g. "sections.class_id -> classes.id (classes.school_id)"
  relations?: TableRelation[];
  businessRules?: string[];
  sampleQuestions?: string[];
  commonJoinExamples?: string[];
}

export const ALLOWED_TABLES_METADATA: Record<string, TableMetadata> = {
  schools: {
    name: 'schools',
    category: 'general',
    description: 'Registered educational institutions / school campuses on the Apna School platform.',
    purpose: 'Root multi-tenant entity. Contains official school name, campus address, contact phone, email, website, and subscription tier. When generating reports, ALWAYS JOIN with schools to display sc.name AS school_name rather than showing raw UUIDs.',
    primaryKey: 'id',
    tenantKey: 'id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - School unique identifier (UUID)' },
      { name: 'name', type: 'varchar', description: 'Official registered school name (e.g. Apna School Campus 1)' },
      { name: 'code', type: 'varchar', description: 'Unique school short code (e.g. SCH_001, BHS-002)' },
      { name: 'slug', type: 'varchar', description: 'URL-friendly slug identifier' },
      { name: 'address', type: 'text', description: 'Physical street/campus location and address of the school' },
      { name: 'phone', type: 'varchar', description: 'Official school telephone / contact number' },
      { name: 'email', type: 'varchar', description: 'Official school inquiry email address' },
      { name: 'website', type: 'varchar', description: 'Official school website URL' },
      { name: 'status', type: 'varchar', description: 'Operational status: active, suspended, trial', enumValues: ['active', 'suspended', 'trial'] },
      { name: 'plan', type: 'varchar', description: 'Platform subscription plan: starter, standard, premium', enumValues: ['starter', 'standard', 'premium'] },
      { name: 'max_students', type: 'int', description: 'Maximum allowed student capacity quota' },
      { name: 'max_teachers', type: 'int', description: 'Maximum allowed teacher capacity quota' },
    ],
    relations: [
      { type: 'hasMany', table: 'classes', via: 'school_id', description: 'School offers multiple academic grade levels' },
      { type: 'hasMany', table: 'students', via: 'school_id', description: 'School enrolls multiple students' },
      { type: 'hasMany', table: 'teachers', via: 'school_id', description: 'School employs academic faculty' },
      { type: 'hasMany', table: 'staff', via: 'school_id', description: 'School employs non-teaching operational staff' },
      { type: 'hasMany', table: 'pay_runs', via: 'school_id', description: 'School executes monthly payroll runs' },
      { type: 'hasMany', table: 'fee_vouchers', via: 'school_id', description: 'School issues monthly student fee vouchers' },
      { type: 'hasMany', table: 'expenses', via: 'school_id', description: 'School incurs operational expenses' },
      { type: 'hasMany', table: 'expense_categories', via: 'school_id', description: 'School defines budget expense categories' },
      { type: 'hasMany', table: 'subjects', via: 'school_id', description: 'School offers curriculum subjects' },
    ],
    businessRules: [
      'Each school is an isolated tenant; queries for non-superadmin must scope by school_id = tenantId or sc.id = tenantId.',
      '"Active school" means status = \'active\'.',
      'When displaying school records, show official name (sc.name) and code (sc.code) rather than id UUID.',
    ],
    sampleQuestions: [
      'What is my school name and address?',
      'School contact number aur email kya hai?',
      'Konsa subscription plan active hai?',
    ],
    commonJoinExamples: [
      'JOIN schools sc ON sc.id = <table_alias>.school_id (SELECT sc.name AS school_name, sc.address AS school_address)',
      'SELECT sc.name, sc.address, sc.phone, sc.email FROM schools sc WHERE sc.id = :tenantId',
    ],
  },

  classes: {
    name: 'classes',
    category: 'academics',
    description: 'Academic grade levels offered by the school (e.g., Grade 1, Grade 5, Class 10, Matric).',
    purpose: 'Defines the academic grade hierarchy for students, subjects, and fee voucher groupings. Belongs directly to a school via school_id.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Class unique identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'name', type: 'varchar', description: 'Class name (e.g., Class 1, Grade 5, Class 10)' },
      { name: 'code', type: 'varchar', description: 'Class short code (e.g., CLS_01, G5)' },
      { name: 'description', type: 'text', description: 'Optional description of grade level' },
      { name: 'display_order', type: 'integer', description: 'Numeric ordering for sorting classes from junior to senior' },
      { name: 'status', type: 'varchar', description: 'Status: active, inactive', enumValues: ['active', 'inactive'] },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Class belongs to a specific school' },
      { type: 'hasMany', table: 'sections', via: 'class_id', description: 'A class contains one or more sections (e.g. 5-A, 5-B)' },
      { type: 'hasMany', table: 'students', via: 'class_id', description: 'Students enrolled in this class' },
      { type: 'hasMany', table: 'fee_vouchers', via: 'class_id', description: 'Fee vouchers issued for students of this class' },
    ],
    businessRules: [
      'Classes are sorted by display_order ASC for natural academic progression.',
      '"Active classes" means status = \'active\'.',
      'Students are linked to class directly via students.class_id = classes.id.',
    ],
    sampleQuestions: [
      'School me kitni classes hain?',
      'List all active classes with their display order',
      'Class 10 me kitne bache hain?',
    ],
    commonJoinExamples: [
      'JOIN classes cl ON cl.id = st.class_id (to get student class name)',
    ],
  },

  sections: {
    name: 'sections',
    category: 'academics',
    description: 'Sub-divisions of academic classes (e.g. Section A, Section B, 5-Alpha, Rose).',
    purpose: 'Divides students of a class into physical classroom groups. NOTE: sections does NOT have a direct school_id column; it is linked to the school via classes.school_id through class_id.',
    primaryKey: 'id',
    tenantKey: undefined,
    tenantLinkPath: 'sections.class_id -> classes.id -> classes.school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Section unique identifier' },
      { name: 'class_id', type: 'uuid', description: 'Foreign Key -> classes.id (the parent class this section belongs to)', foreignKeyTo: 'classes.id' },
      { name: 'name', type: 'varchar', description: 'Section name (e.g., A, B, Green, Rose, Alpha)' },
      { name: 'room_number', type: 'varchar', description: 'Physical classroom or hall number' },
      { name: 'capacity', type: 'integer', description: 'Maximum student seating capacity (default: 40)' },
      { name: 'status', type: 'varchar', description: 'Status: active, inactive', enumValues: ['active', 'inactive'] },
    ],
    relations: [
      { type: 'belongsTo', table: 'classes', via: 'class_id', description: 'Each section belongs to exactly one parent class' },
      { type: 'hasMany', table: 'students', via: 'section_id', description: 'Students assigned to this section' },
    ],
    businessRules: [
      'CRITICAL: sections table does NOT contain school_id. To scope sections by school, you MUST join with classes: JOIN classes cl ON cl.id = sec.class_id WHERE cl.school_id = :tenantId',
      'A student may not have a section assigned yet (students.section_id CAN be NULL). Always use LEFT JOIN sections sec ON sec.id = st.section_id.',
    ],
    sampleQuestions: [
      'Class 5 ke kitne sections hain?',
      'Which section has the most students?',
      'Show students grouped by section',
    ],
    commonJoinExamples: [
      'LEFT JOIN sections sec ON sec.id = st.section_id (to get student section name)',
      'JOIN classes cl ON cl.id = sec.class_id WHERE cl.school_id = :tenantId (to filter sections by school)',
    ],
  },

  subjects: {
    name: 'subjects',
    category: 'academics',
    description: 'Academic subjects and courses taught in the school (e.g. Mathematics, English, Science, Urdu, Islamic Studies).',
    purpose: 'Represents the curriculum subjects offered. Belongs directly to a school via school_id.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Subject unique identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'subject_id', type: 'varchar', description: 'Subject system code (e.g. SUB_001, SUB_MATH)' },
      { name: 'name', type: 'varchar', description: 'Full subject title (e.g. General Mathematics, English Literature, Computer Science)' },
      { name: 'code', type: 'varchar', description: 'Short subject code (e.g. MATH, ENG, SCI, URDU)' },
      { name: 'description', type: 'text', description: 'Course syllabus or subject overview' },
      { name: 'status', type: 'varchar', description: 'Status: active, inactive', enumValues: ['active', 'inactive'] },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Subject belongs to a school' },
    ],
    businessRules: [
      '"Active subjects" means status = \'active\'.',
      'Filter subjects by school_id = :tenantId.',
    ],
    sampleQuestions: [
      'School me kon kon se subjects parhaye jatay hain?',
      'List all active courses with their codes',
    ],
  },

  students: {
    name: 'students',
    category: 'students',
    description: 'Enrolled students attending the school, including academic, personal, and fee details.',
    purpose: 'Core student registry. Connects to classes (grade level), sections (classroom), and schools (tenant). Contains student full name, roll number, admission number, status, and contracted monthly tuition fee.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Student unique identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'class_id', type: 'uuid', description: 'Foreign Key -> classes.id (enrolled class/grade)', foreignKeyTo: 'classes.id' },
      { name: 'section_id', type: 'uuid', description: 'Foreign Key -> sections.id (assigned section, can be NULL)', foreignKeyTo: 'sections.id' },
      { name: 'student_id', type: 'varchar', description: 'Student roll number / badge code (e.g. STD_001, STD_ALH_05)' },
      { name: 'admission_number', type: 'varchar', description: 'Official admission / registration number (e.g. ADM_2026_01)' },
      { name: 'first_name', type: 'varchar', description: 'Student first name' },
      { name: 'last_name', type: 'varchar', description: 'Student surname / last name' },
      { name: 'full_name', type: 'varchar', description: 'Full student name (e.g. Ali Ahmed, Fatima Khan)' },
      { name: 'gender', type: 'varchar', description: 'male, female, other', enumValues: ['male', 'female', 'other'] },
      { name: 'date_of_birth', type: 'date', description: 'Student date of birth', sensitive: true },
      { name: 'father_name', type: 'varchar', description: 'Father / Guardian full name' },
      { name: 'father_contact_number', type: 'varchar', description: 'Father contact phone number', sensitive: true },
      { name: 'mother_name', type: 'varchar', description: 'Mother full name' },
      { name: 'emergency_contact_number', type: 'varchar', description: 'Emergency emergency phone number', sensitive: true },
      { name: 'academic_session', type: 'varchar', description: 'Session year (e.g. 2026-2027)' },
      { name: 'student_status', type: 'varchar', description: 'Enrollment status: active, inactive, transferred, graduated, suspended', enumValues: ['active', 'inactive', 'transferred', 'graduated', 'suspended'] },
      { name: 'monthly_fee', type: 'numeric', description: 'Agreed monthly tuition fee in PKR', sensitive: true },
      { name: 'city', type: 'varchar', description: 'Residential city (e.g. Karachi, Lahore)' },
      { name: 'complete_address', type: 'text', description: 'Complete physical street / home address of the student', sensitive: true },
      { name: 'blood_group', type: 'varchar', description: 'Student blood group (e.g. A+, B+, O+)' },
      { name: 'admission_date', type: 'date', description: 'Date student was admitted to the school' },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Student belongs to a school tenant' },
      { type: 'belongsTo', table: 'classes', via: 'class_id', description: 'Each student belongs to one grade/class' },
      { type: 'belongsTo', table: 'sections', via: 'section_id', description: 'Each student is assigned to one section (or null)' },
      { type: 'hasMany', table: 'fee_vouchers', via: 'student_id', description: 'Monthly fee vouchers issued to student' },
      { type: 'hasMany', table: 'student_fees', via: 'student_id', description: 'Fee payment receipts of student' },
    ],
    businessRules: [
      '"Total students" or "kitne bache hain" without qualification means student_status = \'active\'.',
      'Always use LEFT JOIN for sections because section_id can be NULL for newly admitted students.',
      'Display st.student_id AS roll_number alongside st.full_name for student identification.',
      'Address, father phone, and date of birth are sensitive PII; only include if user specifically requests contact/personal info.',
    ],
    sampleQuestions: [
      'Total active students kitne hain?',
      '5 students kis kis sections me hain list kro',
      'Class 9 me kitne boys aur kitni girls hain?',
      'Ali Ahmed ka roll number aur class kya hai?',
    ],
    commonJoinExamples: [
      'FROM students st LEFT JOIN classes cl ON cl.id = st.class_id LEFT JOIN sections sec ON sec.id = st.section_id',
    ],
  },

  fee_vouchers: {
    name: 'fee_vouchers',
    category: 'fees',
    description: 'Official 3-copy monthly student fee vouchers (challans) generated by the school.',
    purpose: 'Tracks issued monthly bills, including tuition fee, late fees, prior arrears, due dates, and payable amounts before/after due date.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Unique voucher identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'voucher_number', type: 'varchar', description: 'Voucher tracking / challan number (e.g. VCH_2026_001)' },
      { name: 'student_id', type: 'uuid', description: 'Foreign Key -> students.id', foreignKeyTo: 'students.id' },
      { name: 'class_id', type: 'uuid', description: 'Foreign Key -> classes.id', foreignKeyTo: 'classes.id' },
      { name: 'section_id', type: 'uuid', description: 'Foreign Key -> sections.id', foreignKeyTo: 'sections.id' },
      { name: 'billing_month', type: 'varchar', description: 'Billing month name (e.g. January, October, November)' },
      { name: 'billing_year', type: 'int', description: 'Billing calendar year (e.g. 2026)' },
      { name: 'issue_date', type: 'varchar', description: 'Date voucher was created/issued' },
      { name: 'due_date', type: 'varchar', description: 'Last date to pay without late fee surcharge' },
      { name: 'tuition_fee', type: 'numeric', description: 'Base monthly tuition fee amount in PKR', sensitive: true },
      { name: 'late_fee', type: 'numeric', description: 'Fine applied if paid after due date in PKR', sensitive: true },
      { name: 'arrears', type: 'numeric', description: 'Unpaid dues from previous months in PKR', sensitive: true },
      { name: 'total_within_due', type: 'numeric', description: 'Total payable on or before due date in PKR', sensitive: true },
      { name: 'total_after_due', type: 'numeric', description: 'Total payable after due date (including late fee) in PKR', sensitive: true },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Voucher belongs to a school' },
      { type: 'belongsTo', table: 'students', via: 'student_id', description: 'Voucher is issued to a student' },
      { type: 'belongsTo', table: 'classes', via: 'class_id', description: 'Voucher issued for student enrolled class' },
      { type: 'belongsTo', table: 'sections', via: 'section_id', description: 'Voucher issued for student section' },
    ],
    businessRules: [
      'Use fee_vouchers when user asks for issued challans, fee bills, vouchers generated, or due dates.',
      'total_within_due is the amount payable on or before due_date; total_after_due includes late_fee surcharge.',
      'To get student name for voucher: JOIN students st ON st.id = fv.student_id.',
    ],
    sampleQuestions: [
      'Is mahine ke kitne fee vouchers generate huay?',
      'November 2026 me total payable fee voucher amount kitna tha?',
      'Ali Ahmed ka fee challan number aur due date kya hai?',
    ],
    commonJoinExamples: [
      'JOIN students st ON st.id = fv.student_id LEFT JOIN classes cl ON cl.id = fv.class_id',
    ],
  },

  student_fees: {
    name: 'student_fees',
    category: 'fees',
    description: 'Actual fee collection payments and receipts ledger (paid, unpaid, partial).',
    purpose: 'Use this table when user asks for actual fee collections, paid vs unpaid students, revenue recovered, or payment dates. Linked to students via student_id.',
    primaryKey: 'id',
    tenantKey: undefined,
    tenantLinkPath: 'student_fees.student_id -> students.id -> students.school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Fee collection record identifier' },
      { name: 'student_id', type: 'uuid', description: 'Foreign Key -> students.id', foreignKeyTo: 'students.id' },
      { name: 'month', type: 'varchar', description: 'Month for which fee was collected (e.g. November)' },
      { name: 'year', type: 'int', description: 'Year for which fee was collected (e.g. 2026)' },
      { name: 'due_amount', type: 'numeric', description: 'Total payable fee amount in PKR', sensitive: true },
      { name: 'paid_amount', type: 'numeric', description: 'Amount actually cleared / paid by student in PKR', sensitive: true },
      { name: 'status', type: 'varchar', description: 'Collection status: paid, unpaid, partial', enumValues: ['paid', 'unpaid', 'partial'] },
      { name: 'payment_date', type: 'date', description: 'Date when payment was made' },
      { name: 'receipt_number', type: 'varchar', description: 'Official receipt voucher number' },
    ],
    relations: [
      { type: 'belongsTo', table: 'students', via: 'student_id', description: 'Payment record belongs to a student' },
    ],
    businessRules: [
      'CRITICAL: student_fees table links to school through students. You MUST join with students: JOIN students st ON st.id = sf.student_id WHERE st.school_id = :tenantId',
      '"Collected fees" or "received fees" means SUM(paid_amount) or status = \'paid\'.',
      '"Pending fees" or "defaulters" means status = \'unpaid\' or status = \'partial\'.',
    ],
    sampleQuestions: [
      'Is maheenay kitni fees collect hui?',
      'Kitne bachon ki fees unpaid hai?',
      'Total fee collection by month',
    ],
    commonJoinExamples: [
      'FROM student_fees sf JOIN students st ON st.id = sf.student_id WHERE st.school_id = :tenantId',
    ],
  },

  teachers: {
    name: 'teachers',
    category: 'payroll',
    description: 'Teaching faculty members, educators, and subject instructors.',
    purpose: 'Stores teacher master data, qualifications, designations, contact details, address, and contracted base salaries. Belongs to school via school_id.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Teacher identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'employee_id', type: 'varchar', description: 'Employee code (e.g. EMP_TCH_01)' },
      { name: 'full_name', type: 'varchar', description: 'Teacher full name (e.g. Sir Asif, Ms. Sana)' },
      { name: 'gender', type: 'varchar', description: 'Gender: male, female, other', enumValues: ['male', 'female', 'other'] },
      { name: 'phone_number', type: 'varchar', description: 'Teacher contact telephone / mobile number', sensitive: true },
      { name: 'email', type: 'varchar', description: 'Teacher email address', sensitive: true },
      { name: 'address', type: 'text', description: 'Residential street address of the teacher', sensitive: true },
      { name: 'designation', type: 'varchar', description: 'Role / Designation (e.g. Senior Math Teacher, Head of Science)', enumValues: ['principal', 'vice_principal', 'senior_teacher', 'junior_teacher', 'subject_teacher', 'class_teacher', 'assistant_teacher'] },
      { name: 'qualification', type: 'varchar', description: 'Degrees / Education (e.g. M.Sc Mathematics, B.Ed)' },
      { name: 'specialization', type: 'varchar', description: 'Subject domain / specialization (e.g. Physics, Chemistry)' },
      { name: 'experience_years', type: 'numeric', description: 'Total years of teaching experience' },
      { name: 'base_salary', type: 'numeric', description: 'Contracted monthly base salary in PKR', sensitive: true },
      { name: 'employment_type', type: 'varchar', description: 'Employment type: full_time, part_time, contract', enumValues: ['full_time', 'part_time', 'contract'] },
      { name: 'employment_status', type: 'varchar', description: 'Status: active, resigned, terminated', enumValues: ['active', 'resigned', 'terminated'] },
      { name: 'joining_date', type: 'date', description: 'Date the educator joined the school' },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Teacher is employed by a school' },
      { type: 'hasMany', table: 'payslips', via: 'teacher_id', description: 'Individual salary payslips generated for this teacher' },
    ],
    businessRules: [
      '"Current teachers" or "active teachers" means employment_status = \'active\'.',
      'base_salary is the contracted monthly amount; for actual monthly net take-home salary disbursed, query payslips.net_salary.',
      'Teacher salaries and phone numbers are sensitive PII.',
    ],
    sampleQuestions: [
      'School me total kitne active teachers hain?',
      'Mathematics ke teachers kaun kaun hain?',
      'Teachers ki designation wise count batao',
    ],
    commonJoinExamples: [
      'JOIN teachers t ON t.id = ps.teacher_id',
    ],
  },

  staff: {
    name: 'staff',
    category: 'payroll',
    description: 'Non-teaching administrative and operational staff (accountants, clerks, lab assistants, security).',
    purpose: 'Stores non-teaching school employees, job roles, contact details, home address, and salaries. Belongs to school via school_id.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Staff identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'staff_id', type: 'varchar', description: 'Staff code (e.g. STF_001)' },
      { name: 'full_name', type: 'varchar', description: 'Full staff name' },
      { name: 'gender', type: 'varchar', description: 'Gender: male, female, other', enumValues: ['male', 'female', 'other'] },
      { name: 'phone_number', type: 'varchar', description: 'Staff contact phone number', sensitive: true },
      { name: 'home_address', type: 'text', description: 'Home residential address of staff member', sensitive: true },
      { name: 'role_title', type: 'varchar', description: 'Role / Title (e.g. Accountant, Lab Incharge, Guard, Peon)' },
      { name: 'base_salary', type: 'numeric', description: 'Contracted monthly salary in PKR', sensitive: true },
      { name: 'employment_status', type: 'varchar', description: 'Status: active, inactive, resigned, terminated', enumValues: ['active', 'inactive', 'resigned', 'terminated'] },
      { name: 'employment_type', type: 'varchar', description: 'Type: full_time, part_time, contract, daily_wages', enumValues: ['full_time', 'part_time', 'contract', 'daily_wages'] },
      { name: 'joining_date', type: 'date', description: 'Date staff member joined the institution' },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Staff member is employed by a school' },
    ],
    businessRules: [
      '"Non-teaching staff" or "support staff" refers to staff table (accountants, clerks, security, peons).',
      '"Active staff" means employment_status = \'active\'.',
    ],
    sampleQuestions: [
      'Total non-teaching staff kitna hai?',
      'List all administrative staff members with their role titles',
    ],
  },

  pay_runs: {
    name: 'pay_runs',
    category: 'payroll',
    description: 'High-level monthly payroll disbursement batches executed per school.',
    purpose: 'Aggregated monthly payroll totals: total disbursed amount, teacher counts, and month/year. When the user asks for total payroll or monthly salaries paid, query this table.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Pay run unique identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'pay_run_number', type: 'varchar', description: 'Pay run reference code (e.g. PR_2026_11)' },
      { name: 'payroll_month', type: 'varchar', description: 'Payroll month name (e.g. November, October)' },
      { name: 'payroll_year', type: 'int', description: 'Payroll calendar year (e.g. 2026)' },
      { name: 'total_teachers', type: 'int', description: 'Total faculty count included in this pay run' },
      { name: 'total_amount', type: 'numeric', description: 'Total salary disbursed across all teachers in PKR', sensitive: true },
      { name: 'paid_count', type: 'int', description: 'Count of teachers who received payment' },
      { name: 'unpaid_count', type: 'int', description: 'Count of pending unpaid teacher salaries' },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Pay run executed by a school' },
      { type: 'hasMany', table: 'payslips', via: 'pay_run_id', description: 'Individual teacher payslips in this payroll batch' },
    ],
    businessRules: [
      'Use pay_runs when user asks for overall monthly payroll, total salary disbursed, or salary expenses for a month.',
      'total_amount represents total funds paid out in that batch run.',
    ],
    sampleQuestions: [
      'Is mahine total kitni salaries di gayi hain?',
      'November 2026 ka total payroll amount kitna tha?',
      'List all pay runs with their monthly disbursement totals',
    ],
  },

  payslips: {
    name: 'payslips',
    category: 'payroll',
    description: 'Detailed individual teacher payslips broken down by base salary, bonuses, deductions, and net pay.',
    purpose: 'Individual breakdown per teacher for a specific pay run. Use net_salary (base + bonus - deductions) for true payable earnings.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Payslip unique identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'pay_run_id', type: 'uuid', description: 'Foreign Key -> pay_runs.id', foreignKeyTo: 'pay_runs.id' },
      { name: 'teacher_id', type: 'uuid', description: 'Foreign Key -> teachers.id', foreignKeyTo: 'teachers.id' },
      { name: 'payroll_month', type: 'varchar', description: 'Salary month' },
      { name: 'payroll_year', type: 'int', description: 'Salary year' },
      { name: 'base_salary', type: 'numeric', description: 'Basic salary component in PKR', sensitive: true },
      { name: 'bonus_amount', type: 'numeric', description: 'Bonus additions in PKR', sensitive: true },
      { name: 'deduction_amount', type: 'numeric', description: 'Deductions (tax, leave fines) in PKR', sensitive: true },
      { name: 'net_salary', type: 'numeric', description: 'Final actual payable salary in PKR (base + bonus - deductions)', sensitive: true },
      { name: 'payment_status', type: 'varchar', description: 'Status: paid, unpaid, void', enumValues: ['paid', 'unpaid', 'void'] },
      { name: 'payment_date', type: 'timestamp', description: 'Timestamp when salary was disbursed' },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Payslip belongs to school' },
      { type: 'belongsTo', table: 'pay_runs', via: 'pay_run_id', description: 'Payslip belongs to a pay run batch' },
      { type: 'belongsTo', table: 'teachers', via: 'teacher_id', description: 'Payslip belongs to an individual teacher' },
    ],
    businessRules: [
      'ALWAYS use net_salary for actual take-home earnings: net_salary = base_salary + bonus_amount - deduction_amount.',
      'To get teacher name on payslip: JOIN teachers t ON t.id = ps.teacher_id.',
    ],
    sampleQuestions: [
      'Sir Asif ki last month ki salary kitni thi?',
      'Show individual teacher salary breakdown for November',
    ],
    commonJoinExamples: [
      'JOIN teachers t ON t.id = ps.teacher_id (to get teacher name and designation)',
    ],
  },

  expense_categories: {
    name: 'expense_categories',
    category: 'expenses',
    description: 'Expense heads / budget categories (e.g. Utilities, Maintenance, Rent, Stationery, Events).',
    purpose: 'Classification categories for daily operational costs. Belongs to school via school_id.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Category identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'name', type: 'varchar', description: 'Category title (e.g. Electricity & Bills, Lab Equipment, Refreshments)' },
      { name: 'description', type: 'text', description: 'Description of expenses categorized under this head' },
      { name: 'status', type: 'varchar', description: 'Status: active, inactive', enumValues: ['active', 'inactive'] },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Category belongs to school' },
      { type: 'hasMany', table: 'expenses', via: 'category_id', description: 'Expenses filed under this category' },
    ],
    businessRules: [
      'Join with expenses on ex.category_id = ec.id to show human-readable expense categories.',
    ],
    sampleQuestions: [
      'School me kharche ki kon kon si categories hain?',
      'Utilities category me total kitna kharcha hua?',
    ],
  },

  expenses: {
    name: 'expenses',
    category: 'expenses',
    description: 'Daily operational school expenditures, bills, maintenance charges, and vendor invoices.',
    purpose: 'Tracks every expense item paid by the school with amount, vendor, date, and payment method.',
    primaryKey: 'id',
    tenantKey: 'school_id',
    columns: [
      { name: 'id', type: 'uuid', description: 'Primary Key - Expense identifier' },
      { name: 'school_id', type: 'uuid', description: 'Tenant Foreign Key -> schools.id', foreignKeyTo: 'schools.id' },
      { name: 'expense_number', type: 'varchar', description: 'Expense tracking code (e.g. EXP_2026_001)' },
      { name: 'title', type: 'varchar', description: 'Expense description (e.g. K-Electric Bill, Photostate Paper, AC Repair)' },
      { name: 'amount', type: 'numeric', description: 'Expense cost amount in PKR', sensitive: true },
      { name: 'expense_date', type: 'date', description: 'Date the expense was incurred' },
      { name: 'payment_method', type: 'varchar', description: 'Payment mode: cash, bank_transfer, cheque, online', enumValues: ['cash', 'bank_transfer', 'cheque', 'online'] },
      { name: 'vendor_name', type: 'varchar', description: 'Vendor, store, or technician paid' },
      { name: 'category_id', type: 'uuid', description: 'Foreign Key -> expense_categories.id', foreignKeyTo: 'expense_categories.id' },
    ],
    relations: [
      { type: 'belongsTo', table: 'schools', via: 'school_id', description: 'Expense incurred by school' },
      { type: 'belongsTo', table: 'expense_categories', via: 'category_id', description: 'Expense classified under a category head' },
    ],
    businessRules: [
      '"Total expenses" or "kharchay" means SUM(amount).',
      'Always order recent expenses by expense_date DESC.',
      'LEFT JOIN with expense_categories ec ON ec.id = ex.category_id to display category name.',
    ],
    sampleQuestions: [
      'Is mahine total kharcha kitna hua?',
      'Last 5 expenses dikha do',
      'Bijli ke bills par kitna kharch aya?',
    ],
    commonJoinExamples: [
      'LEFT JOIN expense_categories ec ON ec.id = ex.category_id (to get category title)',
    ],
  },
};
