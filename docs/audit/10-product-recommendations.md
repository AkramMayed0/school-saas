# 10 — Strategic Product Recommendations

These recommendations go beyond bug fixes to identify high-value capabilities that will differentiate `school-saas`, reduce daily operational overhead for schools, and make the platform commercially competitive.

---

### REC-01 — Unified Notification & Push Delivery Pipeline (Expo Push / FCM + WhatsApp/SMS Hook)
- **Problem Solved:** Currently, `bus.trip_event` emits into a void, group announcements generate zero notifications, and `DeviceToken` records are never used—so parents only learn about absences, bus boarding, or urgent announcements if they happen to keep the app open.
- **Who Benefits:** Parents, School Admins, Bus Supervisors, Teachers.
- **Why Needed Now:** Real-time alerts (child arrived safely on bus, marked absent at 08:15, urgent weather closure, payment due) are the #1 reason parents install and keep a school app.
- **Realistic Use Case:** At 07:10 the bus supervisor taps `صعود` for `أحمد`; `TransportService` triggers an event, creating an in-app notification and sending an Expo/FCM push notification (`"صعد أحمد إلى الحافلة — مسار الشمال الساعة 07:10"`) to his parents' phones within seconds.
- **Expected Business Value:** High daily parent engagement and clear differentiation against generic WhatsApp school groups.
- **Complexity:** Medium | **Dependencies:** `SEC-01`, `GAP-01`, `GAP-02`, `GAP-03`. | **Priority:** **P0 / Essential**

---

### REC-02 — Parent Absence Excuse & Early Dismissal Request Workflow
- **Problem Solved:** Schools currently have no structured way for parents to submit absence excuses or medical notes; `EXCUSED` can only be entered manually by staff after receiving informal calls or WhatsApp messages.
- **Who Benefits:** Parents, Vice Principals, Attendance Supervisors, Teachers.
- **Why Needed Now:** Eliminates manual phone/WhatsApp triage every morning and establishes an auditable approval record.
- **Realistic Use Case:** A parent opens `ملفي` on mobile, submits an excuse request for tomorrow with a short reason/doctor note attachment; the Vice Principal reviews pending requests in `AttendancePanel` and clicks `اعتماد` (Approve), which automatically updates `AttendanceRecord` to `EXCUSED`.
- **Expected Business Value:** Saves 30–60 minutes of daily front-office admin work per school.
- **Complexity:** Medium | **Dependencies:** File attachment storage (`S3`/`R2` presigned URLs), `DOM-02`. | **Priority:** **P1 / Essential**

---

### REC-03 — Document & Media Attachments (S3/R2 Presigned Uploads)
- **Problem Solved:** `GroupPost.attachments`, `DirectMessage.attachments`, `Homework.attachments`, and `HomeworkSubmission.attachments` exist in `schema.prisma` (`369, 444, 542, 558`) but have zero upload/download implementation. Teachers cannot attach PDF worksheets, and younger students cannot photograph handwritten homework.
- **Who Benefits:** Teachers, Students, Parents, Admins.
- **Why Needed Now:** Plain-text-only homework and channels are unusable for math, science, Arabic handwriting, or official school circulars.
- **Realistic Use Case:** A Grade 1 math teacher attaches a PDF worksheet to homework; a parent takes a photo of their child's completed notebook page on mobile and submits it; the teacher previews and grades it in `HomeworkPanel`.
- **Expected Business Value:** Unlocks genuine K-12 LMS usage for elementary and middle school classes.
- **Complexity:** Medium–High | **Dependencies:** Object storage (`S3` / Cloudflare `R2`), MIME/size validation. | **Priority:** **P1 / Essential**

---

### REC-04 — Production-Grade Tuition Billing: Fee Plans, Discounts, Automated Reminders & Online Payment Gateway Hook
- **Problem Solved:** Today, accountants manually create invoices one by one or per classroom, cannot apply sibling/staff discounts or installment plans, cannot void/refund mistaken entries, and have to chase overdue parents manually.
- **Who Benefits:** School Finance Officers, School Owners, Parents.
- **Why Needed Now:** Finance (`$69/mo`) is the highest-priced SaaS module in `seed.ts`; private schools expect automated installment schedules, sibling discounts, overdue reminders, and payment links (e.g., Moyasar/HyperPay/Stripe).
- **Realistic Use Case:** On enrollment, the school assigns "Annual Tuition Plan (3 Installments)" with a 10% sibling discount; 3 days before each due date, parents receive an automatic reminder notification and can pay via card/Apple Pay/Mada with an instant receipt.
- **Expected Business Value:** Directly drives higher `FINANCE` module subscription conversions and faster school fee collection.
- **Complexity:** High | **Dependencies:** `DOM-03` ledger hardening, `REC-01` notifications. | **Priority:** **P2 / Improvement**

---

### REC-05 — Configurable School Calendar, Holidays & Multi-Period Attendance
- **Problem Solved:** Hardcoded Sat–Wed days conflict with Sun–Thu / Mon–Fri schools, and daily-only attendance hides period skips and school holidays.
- **Who Benefits:** School Admins, Teachers, Students, Parents.
- **Why Needed Now:** Required before onboarding schools across different regions (Saudi Arabia Sun–Thu vs. international Mon–Fri).
- **Realistic Use Case:** Admin configures `Sun–Thu` working days and marks Eid holiday dates in School Settings; Attendance automatically skips holidays from "repeated absence" smart alerts and adapts weekly matrices across web and mobile.
- **Expected Business Value:** Removes regional deployment blocker (`DOM-01`).
- **Complexity:** Medium | **Dependencies:** `DOM-01` school settings schema. | **Priority:** **P1 / Essential**

---

### REC-06 — Dedicated Teacher & Bus Supervisor Mobile Companion Views
- **Problem Solved:** In `apps/app`, Teachers only see `القنوات`, `المحادثات`, and `الإشعارات` (`App.tsx:331-365`)—they cannot take quick classroom attendance, check their daily timetable, or (for Bus Supervisors) tap boarding/drop-off inside the bus using their phone!
- **Who Benefits:** Teachers, Bus Supervisors.
- **Why Needed Now:** Bus supervisors operate *on the bus*, not behind a desktop browser (`TransportPanel`), and teachers frequently take roll call on tablets/phones in hallways or yards.
- **Realistic Use Case:** A Bus Supervisor opens the mobile app on route, selects `مسار الشمال`, and taps `صعود` / `نزول` next to each student's name with offline-tolerant queuing; a Teacher opens "حصة اليوم" to mark morning attendance in 15 seconds.
- **Expected Business Value:** Makes the `TRANSPORT` and `ATTENDANCE` modules practically usable in real field conditions.
- **Complexity:** Medium | **Dependencies:** `MOD-TRN-03`, `MOD-TRN-04`. | **Priority:** **P1 / Essential**

---

### REC-07 — SaaS Tenant Analytics & Automated Billing Management for Super Admin
- **Problem Solved:** Platform owner on `/super-admin` currently has no visibility into tenant health, active monthly recurring revenue (MRR), expiring trials (`expiresAt`), or ability to suspend a delinquent school.
- **Who Benefits:** Platform Owner (`Super Admin`).
- **Why Needed Now:** Essential to operate `school-saas` commercially as a multi-tenant SaaS business.
- **Realistic Use Case:** Super Admin sets a 30-day trial `expiresAt` on `ATTENDANCE` and `FINANCE` for a new school, monitors active daily users per tenant, and suspends an expired account cleanly from `/super-admin`.
- **Expected Business Value:** Enables commercial subscription governance and churn/adoption tracking.
- **Complexity:** Medium | **Dependencies:** `DOM-06`. | **Priority:** **P2 / Improvement**
