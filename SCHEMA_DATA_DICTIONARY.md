# 📚 Apna School Management System — Complete Database Schema & Data Dictionary

> **Scope:** Multi-Tenant PostgreSQL Relational Database Schema  
> **Source of Truth:** TypeORM Entity Definitions (`src/**/entities/*.entity.ts`)  
> **Tenant Key:** `school_id` (UUID foreign key linking to `schools.id`)

---

## 🏛️ Entity Relationship Diagram (ERD Overview)

```mermaid
erDiagram
    schools ||--o{ classes : "has"
    schools ||--o{ subjects : "offers"
    schools ||--o{ students : "enrolls"
    schools ||--o{ teachers : "employs"
    schools ||--o{ staff : "employs"
    schools ||--o{ pay_runs : "disburses"
    schools ||--o{ fee_vouchers : "issues"
    schools ||--o{ expenses : "incurs"
    schools ||--o{ expense_categories : "defines"
    classes ||--o{ sections : "subdivides into"
    classes ||--o{ students : "enrolled in"
    sections ||--o{ students : "assigned to"
    students ||--o{ student_fees : "pays"
    students ||--o{ fee_vouchers : "receives"
    teachers ||--o{ payslips : "receives"
    pay_runs ||--o{ payslips : "contains"
    expense_categories ||--o{ expenses : "categorizes"
```

---

## 📑 Complete Table Catalog & Field Dictionary

### 1. `schools` (Root Multi-Tenant Entity)
* **Table Name:** `schools`
* **Category:** General / Multi-Tenancy
* **Purpose:** Core campus registry. Every school has a unique `id`. All other operational data belongs to a school via `school_id`.
* **Primary Key:** `id` (UUID)

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique school identifier |
| `name` | `varchar(255)` | No | Official registered campus title (e.g. "Beacon Heights Grammar School") |
| `code` | `varchar(100)` | No | Unique short code / campus identifier (e.g. "BHS-001", "ALH-02") |
| `slug` | `varchar(150)` | No | URL-friendly unique slug identifier |
| `address` | `text` | Yes | Physical street / campus address and location |
| `phone` | `varchar(50)` | Yes | Official school telephone or mobile contact |
| `email` | `varchar(150)` | Yes | Official inquiry email address |
| `website` | `varchar(255)` | Yes | School official web portal URL |
| `logo_url` | `text` | Yes | Storage URL for uploaded school logo |
| `theme_color` | `varchar(30)` | No | Branding hex color code (default: `#0c3a2b`) |
| `status` | `enum` | No | Operational status: `'active'`, `'suspended'`, `'trial'` |
| `plan` | `enum` | No | Subscription tier: `'starter'`, `'standard'`, `'premium'` |
| `max_students` | `integer` | No | Maximum student enrollment quota allowed |
| `max_teachers` | `integer` | No | Maximum teacher headcount quota allowed |
| `created_at` | `timestamptz` | No | Timestamp of institutional registration |

---

### 2. `classes` (Academic Grade Levels)
* **Table Name:** `classes`
* **Category:** Academics
* **Purpose:** Defines grade levels (Class 1, Grade 5, Class 10). Directly scoped to a school.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique class identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `name` | `varchar(100)` | No | Class title (e.g. "Grade 1", "Class 5", "Matric") |
| `code` | `varchar(20)` | No | Grade code (e.g. "G1", "CLS_05") |
| `description` | `text` | Yes | Academic curriculum notes |
| `display_order`| `integer` | No | Numeric order for sorting classes junior to senior |
| `status` | `enum` | No | Class status: `'active'`, `'inactive'` |

---

### 3. `sections` (Classroom Subdivisions)
* **Table Name:** `sections`
* **Category:** Academics
* **Purpose:** Divides students of a class into physical classroom groups (Section A, Section B, 5-Alpha).
* **Primary Key:** `id` (UUID)
* **Tenant Link:** Links to school indirectly through `classes.school_id` via `sections.class_id = classes.id`.

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique section identifier |
| `class_id` | `uuid` | No | Foreign Key -> `classes.id` (Parent class) |
| `name` | `varchar(50)` | No | Section name (e.g. "A", "B", "Rose", "Alpha") |
| `room_number` | `varchar(50)` | Yes | Physical classroom / hall number |
| `capacity` | `integer` | No | Maximum student seating capacity (default: 40) |
| `status` | `enum` | No | Status: `'active'`, `'inactive'` |

---

### 4. `subjects` (Curriculum Courses)
* **Table Name:** `subjects`
* **Category:** Academics
* **Purpose:** Academic courses taught in the school (e.g. Mathematics, Science, Urdu, English).
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique subject identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `subject_id` | `varchar(30)` | No | System subject code (e.g. "SUB_001", "MATH_01") |
| `name` | `varchar(100)` | No | Full subject title (e.g. "General Mathematics") |
| `code` | `varchar(30)` | No | Short code (e.g. "MATH", "ENG", "SCI", "URDU") |
| `description` | `text` | Yes | Subject syllabus overview |
| `status` | `enum` | No | Status: `'active'`, `'inactive'` |

---

### 5. `students` (Student Master Registry)
* **Table Name:** `students`
* **Category:** Students
* **Purpose:** Comprehensive student enrollment database, including academic assignment, parent contacts, address, and fees.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique student identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `class_id` | `uuid` | No | Foreign Key -> `classes.id` (Enrolled grade level) |
| `section_id` | `uuid` | Yes | Foreign Key -> `sections.id` (Assigned classroom section) |
| `student_id` | `varchar(30)` | No | Roll number / student ID code (e.g. "STD_001") |
| `admission_number`| `varchar(50)`| No | Official admission number (e.g. "ADM_2026_001") |
| `first_name` | `varchar(50)` | No | Student first name |
| `last_name` | `varchar(50)` | No | Student last name |
| `full_name` | `varchar(100)`| No | Full composite name |
| `gender` | `enum` | No | Gender: `'male'`, `'female'`, `'other'` |
| `date_of_birth`| `date` | No | Date of birth |
| `father_name` | `varchar(100)`| No | Father / Guardian full name |
| `father_contact_number` | `varchar(30)` | No | Primary parent contact phone |
| `emergency_contact_number`| `varchar(30)` | No | Emergency phone number |
| `academic_session` | `varchar(30)` | No | Academic session (e.g. "2026-2027") |
| `student_status` | `enum` | No | Status: `'active'`, `'inactive'`, `'transferred'`, `'graduated'`, `'suspended'` |
| `monthly_fee` | `decimal(10,2)`| No | Contracted monthly tuition fee in PKR |
| `city` | `varchar(50)` | No | Residential city (default: "Karachi") |
| `complete_address` | `text` | Yes | Complete physical home/street address |
| `admission_date` | `date` | No | Date student was enrolled |

---

### 6. `teachers` (Academic Faculty)
* **Table Name:** `teachers`
* **Category:** Faculty & Payroll
* **Purpose:** Academic teaching faculty registry with qualifications, designations, contact info, and base salaries.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique teacher identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `employee_id` | `varchar(50)` | No | Unique employee code (e.g. "EMP_TCH_01") |
| `full_name` | `varchar(100)`| No | Full educator name (e.g. "Sir Asif", "Ms. Sana") |
| `gender` | `enum` | No | Gender: `'male'`, `'female'`, `'other'` |
| `phone_number`| `varchar(30)` | No | Teacher mobile / telephone contact |
| `email` | `varchar(150)`| Yes | Teacher email address |
| `address` | `text` | Yes | Home street address of the teacher |
| `designation` | `enum` | No | Role: `'principal'`, `'vice_principal'`, `'senior_teacher'`, `'junior_teacher'`, `'subject_teacher'`, `'class_teacher'`, `'assistant_teacher'` |
| `qualification`| `varchar(150)`| No | Highest degree (e.g. "M.Sc Mathematics", "B.Ed") |
| `specialization`| `varchar(150)`| Yes | Core subject domain (e.g. "Physics", "English") |
| `experience_years` | `numeric(4,1)`| Yes | Years of teaching experience |
| `employment_type` | `enum` | No | Type: `'full_time'`, `'part_time'`, `'contract'` |
| `employment_status` | `enum` | No | Status: `'active'`, `'resigned'`, `'terminated'` |
| `base_salary` | `numeric(10,2)`| No | Contracted monthly base salary in PKR |
| `joining_date` | `date` | Yes | Date joined the institution |

---

### 7. `staff` (Non-Teaching Staff)
* **Table Name:** `staff`
* **Category:** Payroll & Operations
* **Purpose:** School operational and administrative personnel (Accountants, Clerks, Lab Technicians, Security Guards).
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique staff identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `staff_id` | `varchar(50)` | No | Staff code (e.g. "STF_001") |
| `full_name` | `varchar(100)`| No | Full staff member name |
| `phone_number`| `varchar(50)` | No | Contact phone number |
| `role_title` | `varchar(100)`| No | Job title (e.g. "Accountant", "Lab Incharge", "Security Guard") |
| `employment_status` | `enum` | No | Status: `'active'`, `'inactive'`, `'resigned'`, `'terminated'` |
| `employment_type` | `enum` | No | Type: `'full_time'`, `'part_time'`, `'contract'`, `'daily_wages'` |
| `base_salary` | `numeric(10,2)`| No | Monthly contracted salary in PKR |
| `home_address`| `text` | Yes | Home street address |
| `joining_date`| `date` | Yes | Date joined institution |

---

### 8. `fee_vouchers` (Issued Student Fee Challans)
* **Table Name:** `fee_vouchers`
* **Category:** Fees & Revenue
* **Purpose:** Generated 3-copy monthly student fee bills with breakdown of tuition, late fees, arrears, and due dates.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key unique voucher identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `voucher_number` | `varchar(50)` | No | Tracking challan code (e.g. "VCH_2026_001") |
| `student_id` | `uuid` | No | Foreign Key -> `students.id` |
| `class_id` | `uuid` | Yes | Foreign Key -> `classes.id` |
| `section_id` | `uuid` | Yes | Foreign Key -> `sections.id` |
| `billing_month` | `varchar(20)` | No | Month billed (e.g. "November", "October") |
| `billing_year` | `integer` | No | Calendar year (e.g. 2026) |
| `issue_date` | `varchar(20)` | No | Date voucher was generated |
| `due_date` | `varchar(20)` | No | Deadline date before late surcharge |
| `tuition_fee` | `decimal(10,2)`| No | Monthly base tuition fee in PKR |
| `late_fee` | `decimal(10,2)`| No | Late payment fine in PKR |
| `arrears` | `decimal(10,2)`| No | Prior unpaid dues in PKR |
| `total_within_due` | `decimal(10,2)`| No | Total payable on or before due date in PKR |
| `total_after_due` | `decimal(10,2)`| No | Total payable after due date in PKR |

---

### 9. `student_fees` (Fee Collection & Receipts Ledger)
* **Table Name:** `student_fees`
* **Category:** Fees & Revenue
* **Purpose:** Ledger of actual collected payments, cleared dues, and receipts.
* **Primary Key:** `id` (UUID)
* **Tenant Link:** Links to school via `student_fees.student_id = students.id` (`students.school_id`).

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key fee payment record identifier |
| `student_id` | `uuid` | No | Foreign Key -> `students.id` |
| `month` | `varchar` | No | Billing month (e.g. "November") |
| `year` | `integer` | No | Billing calendar year (e.g. 2026) |
| `due_amount` | `numeric` | No | Total payable fee in PKR |
| `paid_amount`| `numeric` | No | Amount actually cleared / received in PKR |
| `status` | `varchar` | No | Status: `'paid'`, `'unpaid'`, `'partial'` |
| `payment_date`| `date` | Yes | Date the fee was paid |
| `receipt_number` | `varchar`| Yes | Official receipt code |

---

### 10. `pay_runs` (Monthly Payroll Batches)
* **Table Name:** `pay_runs`
* **Category:** Payroll
* **Purpose:** High-level monthly salary disbursement summaries per school campus.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key pay run identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `pay_run_number` | `varchar(30)` | No | Batch code (e.g. "PR_0001", "PR_2026_11") |
| `payroll_month` | `varchar(20)` | No | Payroll month (e.g. "November") |
| `payroll_year` | `integer` | No | Payroll year (e.g. 2026) |
| `total_teachers` | `integer` | No | Faculty count included in this pay run |
| `total_amount` | `decimal(12,2)`| No | Total salary disbursed in PKR |
| `paid_count` | `integer` | No | Number of teachers paid |
| `unpaid_count` | `integer` | No | Number of pending unpaid teacher salaries |

---

### 11. `payslips` (Individual Salary Breakdown)
* **Table Name:** `payslips`
* **Category:** Payroll
* **Purpose:** Individual salary slip per teacher for a specific pay run with net pay calculation.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key payslip identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `pay_run_id` | `uuid` | No | Foreign Key -> `pay_runs.id` |
| `teacher_id` | `uuid` | No | Foreign Key -> `teachers.id` |
| `payroll_month` | `varchar(20)` | No | Salary month |
| `payroll_year` | `integer` | No | Salary year |
| `base_salary` | `decimal(10,2)`| No | Base salary component in PKR |
| `bonus_amount` | `decimal(10,2)`| No | Bonuses / allowances added in PKR |
| `deduction_amount` | `decimal(10,2)`| No | Deductions (tax, fines, leaves) in PKR |
| `net_salary` | `decimal(10,2)`| No | **Actual payable take-home:** `base + bonus - deductions` |
| `payment_status` | `enum` | No | Status: `'paid'`, `'unpaid'`, `'void'` |
| `payment_date` | `timestamp` | Yes | Timestamp salary was disbursed |

---

### 12. `expenses` (Operational Expenditures)
* **Table Name:** `expenses`
* **Category:** Expenses
* **Purpose:** Daily school expenditures, bills (K-Electric, Sui Gas), maintenance, stationery, and vendor payments.
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key expense identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `expense_number` | `varchar` | No | Tracking code (e.g. "EXP_0001") |
| `title` | `varchar` | No | Expense item description (e.g. "Generator Fuel", "AC Servicing") |
| `amount` | `numeric` | No | Expense cost amount in PKR |
| `expense_date` | `date` | No | Date expense was incurred |
| `payment_method` | `varchar` | No | Mode: `'cash'`, `'bank_transfer'`, `'cheque'`, `'online'` |
| `vendor_name` | `varchar` | Yes | Vendor / shop / technician paid |
| `category_id` | `uuid` | Yes | Foreign Key -> `expense_categories.id` |

---

### 13. `expense_categories` (Expense Budget Heads)
* **Table Name:** `expense_categories`
* **Category:** Expenses
* **Purpose:** Categories for daily operational expenses (e.g. Utilities, Stationery, Maintenance, Refreshments).
* **Primary Key:** `id` (UUID)
* **Tenant Key:** `school_id` -> `schools.id`

| Column Name | PostgreSQL Type | Nullable | Description & Domain Rules |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary Key category identifier |
| `school_id` | `uuid` | Yes | Foreign Key -> `schools.id` |
| `name` | `varchar` | No | Category title (e.g. "Electricity & Utilities", "Stationery") |
| `description` | `text` | Yes | Overview of what falls under this category |
| `status` | `varchar` | No | Status: `'active'`, `'inactive'` |

---

## 💡 Canonical Join Cheatsheet for AI & Developers

### 1. Student Roster with Class, Section & School:
```sql
SELECT 
    st.student_id AS roll_number,
    st.full_name AS student_name,
    cl.name AS class_name,
    COALESCE(sec.name, 'No Section') AS section_name,
    st.monthly_fee,
    sc.name AS school_name
FROM students st
JOIN schools sc ON sc.id = st.school_id
LEFT JOIN classes cl ON cl.id = st.class_id
LEFT JOIN sections sec ON sec.id = st.section_id
WHERE st.school_id = :tenantId AND st.student_status = 'active'
ORDER BY cl.name, sec.name, st.full_name;
```

### 2. School Profile & Contact:
```sql
SELECT sc.name, sc.address, sc.phone, sc.email, sc.code, sc.plan, sc.max_students, sc.max_teachers
FROM schools sc
WHERE sc.id = :tenantId;
```

### 3. Monthly Fee Collection Status:
```sql
SELECT 
    sf.month,
    sf.year,
    sf.status,
    COUNT(sf.id) AS student_count,
    SUM(sf.paid_amount) AS total_collected,
    SUM(sf.due_amount) AS total_due
FROM student_fees sf
JOIN students st ON st.id = sf.student_id
WHERE st.school_id = :tenantId
GROUP BY sf.month, sf.year, sf.status;
```

### 4. Monthly Payroll Summary:
```sql
SELECT 
    pr.pay_run_number,
    pr.payroll_month,
    pr.payroll_year,
    pr.total_teachers,
    pr.total_amount,
    pr.paid_count,
    pr.unpaid_count
FROM pay_runs pr
WHERE pr.school_id = :tenantId
ORDER BY pr.payroll_year DESC, pr.payroll_month DESC;
```

### 5. Daily Expenses with Categories:
```sql
SELECT 
    ex.expense_number,
    ex.title,
    ec.name AS category_name,
    ex.amount,
    ex.expense_date,
    ex.payment_method
FROM expenses ex
LEFT JOIN expense_categories ec ON ec.id = ex.category_id
WHERE ex.school_id = :tenantId
ORDER BY ex.expense_date DESC;
```
