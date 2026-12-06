import 'dotenv/config';
import {
  AttendanceStatus,
  BusEventType,
  GroupType,
  InvoiceStatus,
  ModuleKey,
  PrismaClient,
  SchoolRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function getRecentSchoolDates(): Date[] {
  const now = new Date();
  const day = now.getDay();
  const diffToSat = (day + 1) % 7;
  const sat = new Date(now);
  sat.setDate(now.getDate() - diffToSat);
  sat.setHours(0, 0, 0, 0);

  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(sat);
    d.setDate(sat.getDate() + i);
    return d;
  });
}

async function main() {
  // 1. Clean existing school & user data in foreign-key order
  await prisma.feePayment.deleteMany();
  await prisma.feeInvoice.deleteMany();
  await prisma.busTripEvent.deleteMany();
  await prisma.busAssignment.deleteMany();
  await prisma.bus.deleteMany();
  await prisma.examGrade.deleteMany();
  await prisma.homeworkSubmission.deleteMany();
  await prisma.homework.deleteMany();
  await prisma.behaviorNote.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.directMessage.deleteMany();
  await prisma.conversationParticipant.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.teacherChatSettings.deleteMany();
  await prisma.postComment.deleteMany();
  await prisma.groupPost.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.teacherSubjectAssignment.deleteMany();
  await prisma.timetableSlot.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.parentStudentLink.deleteMany();
  await prisma.studentEnrollment.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.supervisorScope.deleteMany();
  await prisma.schoolMembershipRole.deleteMany();
  await prisma.schoolMembership.deleteMany();
  await prisma.classroom.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.academicYear.deleteMany();
  await prisma.schoolModule.deleteMany();
  await prisma.school.deleteMany();
  await prisma.user.deleteMany();

  // 2. Seed Module Catalog
  const modules: Array<{
    key: ModuleKey;
    nameAr: string;
    nameEn: string;
    description: string;
    monthlyPrice: number;
  }> = [
    {
      key: ModuleKey.GROUPS,
      nameAr: 'المجموعات',
      nameEn: 'Groups',
      description: 'مجموعات الفصول والأنشطة بنظام قنوات تيليجرام والتعليقات',
      monthlyPrice: 49,
    },
    {
      key: ModuleKey.COMMUNICATION,
      nameAr: 'التواصل والإشعارات',
      nameEn: 'Communication',
      description: 'محادثات خاصة فورية وساعات عمل المعلم وإشعارات الجوال',
      monthlyPrice: 49,
    },
    {
      key: ModuleKey.ATTENDANCE,
      nameAr: 'الحضور والسلوك',
      nameEn: 'Attendance & Behavior',
      description: 'التحضير اليومي ورصد السلوك وإشعار الغياب التلقائي',
      monthlyPrice: 39,
    },
    {
      key: ModuleKey.HOMEWORK,
      nameAr: 'الواجبات والدرجات',
      nameEn: 'Homework & Grades',
      description: 'الواجبات، التسليمات، الجداول، ورصد الدرجات',
      monthlyPrice: 39,
    },
    {
      key: ModuleKey.TRANSPORT,
      nameAr: 'النقل المدرسي',
      nameEn: 'Transport',
      description: 'إدارة الباصات وتنبيهات الصعود والنزول',
      monthlyPrice: 59,
    },
    {
      key: ModuleKey.FINANCE,
      nameAr: 'المالية والرسوم',
      nameEn: 'Finance & Fees',
      description: 'الفواتير، الأقساط، وتذكيرات الدفع',
      monthlyPrice: 69,
    },
  ];

  for (const mod of modules) {
    await prisma.moduleDefinition.upsert({
      where: { key: mod.key },
      update: mod,
      create: mod,
    });
  }

  // 3. Super Admin & Ministry of Education Officer
  const superAdminHash = await bcrypt.hash('admin123456', 10);
  await prisma.user.create({
    data: {
      username: 'superadmin',
      passwordHash: superAdminHash,
      fullName: 'مالك المنصة (Super Admin)',
      isSuperAdmin: true,
    },
  });

  const ministryHash = await bcrypt.hash('ministry123456', 10);
  await prisma.user.create({
    data: {
      username: 'ministry_officer',
      passwordHash: ministryHash,
      fullName: 'مفتش وزارة التربية والتعليم',
      isSuperAdmin: false,
      isMinistryAdmin: true,
      ministryTitle: 'وزارة التربية والتعليم',
      ministryPermissions: {
        canViewSchoolsStats: true,
        canSearchAllStudents: true,
        canViewAcademicRecords: true,
        canViewAttendance: true,
        canViewFinanceSummary: true,
        canExportReports: true,
      },
    },
  });

  // 4. Demo School: مدارس النور الأهلية (all 6 modules active)
  const school = await prisma.school.create({
    data: {
      name: 'مدارس النور الأهلية',
      code: 'NOOR',
      slug: 'noor-school',
    },
  });

  await prisma.schoolModule.createMany({
    data: Object.values(ModuleKey).map((moduleKey) => ({
      schoolId: school.id,
      moduleKey,
      isActive: true,
    })),
  });

  // 5. School Admin
  const adminHash = await bcrypt.hash('noor123456', 10);
  const schoolAdmin = await prisma.user.create({
    data: {
      username: 'noor_admin',
      passwordHash: adminHash,
      fullName: 'أ. عبدالله السبيعي (مدير المدرسة)',
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: schoolAdmin.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.SCHOOL_ADMIN }] },
    },
  });

  // 6. Staff (Teachers & Supervisor)
  const commonHash = await bcrypt.hash('123456', 10);

  const teacher1 = await prisma.user.create({
    data: {
      username: 'khaled_math',
      passwordHash: commonHash,
      fullName: 'أ. خالد العتيبي (معلم رياضيات)',
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: teacher1.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
    },
  });

  const teacher2 = await prisma.user.create({
    data: {
      username: 'sara_arabic',
      passwordHash: commonHash,
      fullName: 'أ. سارة القحطاني (معلمة لغتي)',
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: teacher2.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
    },
  });

  const teacher3 = await prisma.user.create({
    data: {
      username: 'omar_science',
      passwordHash: commonHash,
      fullName: 'أ. عمر الزهراني (معلم علوم)',
    },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: teacher3.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
    },
  });

  const supervisor = await prisma.user.create({
    data: {
      username: 'fahad_sup',
      passwordHash: commonHash,
      fullName: 'أ. فهد الدوسري (مشرف الصفوف الأولية)',
    },
  });

  // 7. Academic Year, Grades, Classrooms, Subjects & Full Weekly Timetable
  const year = await prisma.academicYear.create({
    data: { schoolId: school.id, name: '2026-2027', isCurrent: true },
  });

  const grade1 = await prisma.grade.create({
    data: { schoolId: school.id, name: 'الصف الأول الابتدائي', order: 1 },
  });
  const grade2 = await prisma.grade.create({
    data: { schoolId: school.id, name: 'الصف الثاني الابتدائي', order: 2 },
  });

  const class1A = await prisma.classroom.create({
    data: {
      schoolId: school.id,
      academicYearId: year.id,
      gradeId: grade1.id,
      name: '1-أ',
      homeroomTeacherId: teacher1.id,
      homeroomTeacherName: teacher1.fullName,
    },
  });
  const class1B = await prisma.classroom.create({
    data: {
      schoolId: school.id,
      academicYearId: year.id,
      gradeId: grade1.id,
      name: '1-ب',
      homeroomTeacherId: teacher3.id,
      homeroomTeacherName: teacher3.fullName,
    },
  });
  const class2A = await prisma.classroom.create({
    data: {
      schoolId: school.id,
      academicYearId: year.id,
      gradeId: grade2.id,
      name: '2-أ',
      homeroomTeacherId: teacher2.id,
      homeroomTeacherName: teacher2.fullName,
    },
  });

  await prisma.schoolMembership.create({
    data: {
      userId: supervisor.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.SUPERVISOR }] },
      supervisorScopes: { create: [{ gradeId: grade1.id }] },
    },
  });

  const [mathSub, arabicSub, scienceSub, islamicSub, englishSub, artSub] =
    await Promise.all([
      prisma.subject.create({ data: { schoolId: school.id, name: 'الرياضيات' } }),
      prisma.subject.create({ data: { schoolId: school.id, name: 'لغتي العربية' } }),
      prisma.subject.create({ data: { schoolId: school.id, name: 'العلوم' } }),
      prisma.subject.create({ data: { schoolId: school.id, name: 'التربية الإسلامية' } }),
      prisma.subject.create({ data: { schoolId: school.id, name: 'اللغة الإنجليزية' } }),
      prisma.subject.create({ data: { schoolId: school.id, name: 'التربية الفنية' } }),
    ]);

  const periodTimes = [
    { start: '07:30', end: '08:15' },
    { start: '08:20', end: '09:05' },
    { start: '09:25', end: '10:10' },
    { start: '10:15', end: '11:00' },
    { start: '11:05', end: '11:50' },
  ];

  const weeklyPlan = [
    // Day 0 (Saturday)
    [
      { sub: mathSub, t: teacher1 },
      { sub: arabicSub, t: teacher2 },
      { sub: scienceSub, t: teacher3 },
      { sub: islamicSub, t: teacher2 },
      { sub: englishSub, t: teacher1 },
    ],
    // Day 1 (Sunday)
    [
      { sub: arabicSub, t: teacher2 },
      { sub: mathSub, t: teacher1 },
      { sub: islamicSub, t: teacher2 },
      { sub: scienceSub, t: teacher3 },
      { sub: artSub, t: teacher3 },
    ],
    // Day 2 (Monday)
    [
      { sub: scienceSub, t: teacher3 },
      { sub: englishSub, t: teacher1 },
      { sub: mathSub, t: teacher1 },
      { sub: arabicSub, t: teacher2 },
      { sub: islamicSub, t: teacher2 },
    ],
    // Day 3 (Tuesday)
    [
      { sub: islamicSub, t: teacher2 },
      { sub: scienceSub, t: teacher3 },
      { sub: arabicSub, t: teacher2 },
      { sub: mathSub, t: teacher1 },
      { sub: englishSub, t: teacher1 },
    ],
    // Day 4 (Wednesday)
    [
      { sub: englishSub, t: teacher1 },
      { sub: mathSub, t: teacher1 },
      { sub: artSub, t: teacher3 },
      { sub: scienceSub, t: teacher3 },
      { sub: arabicSub, t: teacher2 },
    ],
  ];

  const classroomsForSchedule = [
    { cls: class1A, room: '101' },
    { cls: class1B, room: '102' },
    { cls: class2A, room: '201' },
  ];

  const timetableRows: Array<{
    schoolId: string;
    classroomId: string;
    subjectId: string;
    teacherUserId: string;
    teacherName: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    room: string;
  }> = [];

  for (const { cls, room } of classroomsForSchedule) {
    for (let dayOfWeek = 0; dayOfWeek < 5; dayOfWeek++) {
      const dayPlan = weeklyPlan[dayOfWeek];
      for (let p = 0; p < periodTimes.length; p++) {
        const slot = dayPlan[p];
        timetableRows.push({
          schoolId: school.id,
          classroomId: cls.id,
          subjectId: slot.sub.id,
          teacherUserId: slot.t.id,
          teacherName: slot.t.fullName,
          dayOfWeek,
          startTime: periodTimes[p].start,
          endTime: periodTimes[p].end,
          room,
        });
      }
    }
  }

  await prisma.timetableSlot.createMany({ data: timetableRows });

  await prisma.teacherSubjectAssignment.createMany({
    data: [
      { schoolId: school.id, teacherUserId: teacher1.id, classroomId: class1A.id, subjectId: mathSub.id },
      { schoolId: school.id, teacherUserId: teacher1.id, classroomId: class1B.id, subjectId: mathSub.id },
      { schoolId: school.id, teacherUserId: teacher2.id, classroomId: class1A.id, subjectId: arabicSub.id },
      { schoolId: school.id, teacherUserId: teacher2.id, classroomId: class2A.id, subjectId: arabicSub.id },
      { schoolId: school.id, teacherUserId: teacher3.id, classroomId: class1A.id, subjectId: scienceSub.id },
      { schoolId: school.id, teacherUserId: teacher3.id, classroomId: class1B.id, subjectId: scienceSub.id },
    ],
  });

  // 8. Students (6 students including siblings across classrooms) & Parents (3 parents)
  async function createStudent(opts: {
    username: string;
    fullName: string;
    academicCode: string;
    classroomId: string;
    district: string;
    address: string;
    guardianPhone: string;
    parentInviteCode: string;
  }) {
    const user = await prisma.user.create({
      data: { username: opts.username, passwordHash: commonHash, fullName: opts.fullName },
    });
    await prisma.schoolMembership.create({
      data: { userId: user.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.STUDENT }] } },
    });
    const profile = await prisma.studentProfile.create({
      data: {
        schoolId: school.id,
        userId: user.id,
        academicCode: opts.academicCode,
        classroomId: opts.classroomId,
        district: opts.district,
        address: opts.address,
        guardianPhone: opts.guardianPhone,
        parentInviteCode: opts.parentInviteCode,
      },
    });
    await prisma.studentEnrollment.create({
      data: {
        schoolId: school.id,
        studentProfileId: profile.id,
        academicYearId: year.id,
        classroomId: opts.classroomId,
      },
    });
    return { user, profile };
  }

  // Family 1 (abu_ahmed): 3 siblings (أحمد 1-أ، ريم 1-ب، فيصل 2-أ)
  const stu1 = await createStudent({
    username: 'noor_stu101',
    fullName: 'أحمد محمد علي',
    academicCode: 'STU-101',
    classroomId: class1A.id,
    district: 'حي الياسمين',
    address: 'شارع أنس بن مالك، مبنى 14',
    guardianPhone: '0501234567',
    parentInviteCode: 'PAR-1010',
  });
  const stu1Sib1 = await createStudent({
    username: 'noor_stu103',
    fullName: 'ريم محمد علي',
    academicCode: 'STU-103',
    classroomId: class1B.id,
    district: 'حي الياسمين',
    address: 'شارع أنس بن مالك، مبنى 14',
    guardianPhone: '0501234567',
    parentInviteCode: 'PAR-1030',
  });
  const stu1Sib2 = await createStudent({
    username: 'noor_stu202',
    fullName: 'فيصل محمد علي',
    academicCode: 'STU-202',
    classroomId: class2A.id,
    district: 'حي الياسمين',
    address: 'شارع أنس بن مالك، مبنى 14',
    guardianPhone: '0501234567',
    parentInviteCode: 'PAR-2020',
  });

  // Family 2 (abu_omar): 1 student (عمر 1-أ)
  const stu2 = await createStudent({
    username: 'noor_stu102',
    fullName: 'عمر خالد سعيد',
    academicCode: 'STU-102',
    classroomId: class1A.id,
    district: 'حي الياسمين',
    address: 'شارع الثمامة، فيلا 8',
    guardianPhone: '0507654321',
    parentInviteCode: 'PAR-1020',
  });

  // Family 3 (umm_sara): 2 siblings (سارة 2-أ، لينا 1-ب)
  const stu3 = await createStudent({
    username: 'noor_stu201',
    fullName: 'سارة عبدالله حسن',
    academicCode: 'STU-201',
    classroomId: class2A.id,
    district: 'حي النرجس',
    address: 'طريق أبي بكر الصديق، مبنى 22',
    guardianPhone: '0551122334',
    parentInviteCode: 'PAR-2010',
  });
  const stu3Sib = await createStudent({
    username: 'noor_stu104',
    fullName: 'لينا عبدالله حسن',
    academicCode: 'STU-104',
    classroomId: class1B.id,
    district: 'حي النرجس',
    address: 'طريق أبي بكر الصديق، مبنى 22',
    guardianPhone: '0551122334',
    parentInviteCode: 'PAR-1040',
  });

  const parent1User = await prisma.user.create({
    data: { username: 'abu_ahmed', passwordHash: commonHash, fullName: 'أبو أحمد (محمد علي)' },
  });
  await prisma.schoolMembership.create({
    data: { userId: parent1User.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.PARENT }] } },
  });
  await prisma.parentStudentLink.createMany({
    data: [
      { schoolId: school.id, parentUserId: parent1User.id, studentProfileId: stu1.profile.id, relation: 'الأب' },
      { schoolId: school.id, parentUserId: parent1User.id, studentProfileId: stu1Sib1.profile.id, relation: 'الأب' },
      { schoolId: school.id, parentUserId: parent1User.id, studentProfileId: stu1Sib2.profile.id, relation: 'الأب' },
    ],
  });

  const parent2User = await prisma.user.create({
    data: { username: 'umm_sara', passwordHash: commonHash, fullName: 'أم سارة (عبدالله حسن)' },
  });
  await prisma.schoolMembership.create({
    data: { userId: parent2User.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.PARENT }] } },
  });
  await prisma.parentStudentLink.createMany({
    data: [
      { schoolId: school.id, parentUserId: parent2User.id, studentProfileId: stu3.profile.id, relation: 'الأم' },
      { schoolId: school.id, parentUserId: parent2User.id, studentProfileId: stu3Sib.profile.id, relation: 'الأم' },
    ],
  });

  const parent3User = await prisma.user.create({
    data: { username: 'abu_omar', passwordHash: commonHash, fullName: 'أبو عمر (خالد سعيد)' },
  });
  await prisma.schoolMembership.create({
    data: { userId: parent3User.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.PARENT }] } },
  });
  await prisma.parentStudentLink.create({
    data: { schoolId: school.id, parentUserId: parent3User.id, studentProfileId: stu2.profile.id, relation: 'الأب' },
  });

  // 9. Groups, Posts & Comments
  const class1AGroup = await prisma.group.create({
    data: {
      schoolId: school.id,
      name: 'قناة فصل 1-أ — العام',
      description: 'القناة الرسمية لإعلانات ودروس فصل أول أ',
      type: GroupType.CLASS,
      classroomId: class1A.id,
      parentsVisible: true,
    },
  });

  await prisma.groupMember.createMany({
    data: [
      { groupId: class1AGroup.id, userId: schoolAdmin.id, canPost: true },
      { groupId: class1AGroup.id, userId: teacher1.id, canPost: true },
      { groupId: class1AGroup.id, userId: teacher2.id, canPost: true },
      { groupId: class1AGroup.id, userId: stu1.user.id, canPost: false },
      { groupId: class1AGroup.id, userId: stu2.user.id, canPost: false },
    ],
  });

  const post1 = await prisma.groupPost.create({
    data: {
      schoolId: school.id,
      groupId: class1AGroup.id,
      authorId: teacher1.id,
      content: 'أهلاً بأبطال فصل 1-أ! يرجى مراجعة الدرس الأول في كتاب الرياضيات استعداداً لحصة الغد.',
      allowComments: true,
      isPinned: true,
    },
  });

  await prisma.groupPost.create({
    data: {
      schoolId: school.id,
      groupId: class1AGroup.id,
      authorId: teacher2.id,
      content: 'تذكير: غداً حصة الإملاء الأسبوعية، يرجى إحضار دفتر النسخ.',
      allowComments: true,
    },
  });

  await prisma.postComment.createMany({
    data: [
      { postId: post1.id, authorId: stu1.user.id, content: 'حاضر يا أستاذ، تمت المراجعة!' },
      { postId: post1.id, authorId: stu2.user.id, content: 'شكراً أستاذ خالد، هل يوجد واجب في الدفتر؟' },
      { postId: post1.id, authorId: parent1User.id, content: 'بارك الله فيكم أستاذ خالد على المتابعة المستمرة.' },
    ],
  });

  const class1BGroup = await prisma.group.create({
    data: {
      schoolId: school.id,
      name: 'قناة فصل 1-ب — العام',
      description: 'القناة الرسمية لإعلانات ودروس فصل أول ب',
      type: GroupType.CLASS,
      classroomId: class1B.id,
      parentsVisible: true,
    },
  });

  await prisma.groupMember.createMany({
    data: [
      { groupId: class1BGroup.id, userId: schoolAdmin.id, canPost: true },
      { groupId: class1BGroup.id, userId: teacher3.id, canPost: true },
      { groupId: class1BGroup.id, userId: stu1Sib1.user.id, canPost: false },
      { groupId: class1BGroup.id, userId: stu3Sib.user.id, canPost: false },
    ],
  });

  await prisma.groupPost.create({
    data: {
      schoolId: school.id,
      groupId: class1BGroup.id,
      authorId: teacher3.id,
      content: 'تجربة العلوم غداً حول النباتات وأجزاء الزهرة في المعمل.',
      allowComments: true,
      isPinned: true,
    },
  });

  const class2AGroup = await prisma.group.create({
    data: {
      schoolId: school.id,
      name: 'قناة فصل 2-أ — العام',
      description: 'القناة الرسمية لإعلانات ودروس فصل ثاني أ',
      type: GroupType.CLASS,
      classroomId: class2A.id,
      parentsVisible: true,
    },
  });

  await prisma.groupMember.createMany({
    data: [
      { groupId: class2AGroup.id, userId: schoolAdmin.id, canPost: true },
      { groupId: class2AGroup.id, userId: teacher2.id, canPost: true },
      { groupId: class2AGroup.id, userId: stu1Sib2.user.id, canPost: false },
      { groupId: class2AGroup.id, userId: stu3.user.id, canPost: false },
    ],
  });

  await prisma.groupPost.create({
    data: {
      schoolId: school.id,
      groupId: class2AGroup.id,
      authorId: teacher2.id,
      content: 'مطلوب حفظ النشيد الوطني وإلقاؤه يوم الأربعاء بإذن الله.',
      allowComments: true,
      isPinned: true,
    },
  });

  const activityGroup = await prisma.group.create({
    data: {
      schoolId: school.id,
      name: 'نادي العلوم والإبداع',
      description: 'مجموعة الأنشطة العلمية والتجارب المدرسية',
      type: GroupType.ACTIVITY,
      parentsVisible: true,
    },
  });

  await prisma.groupMember.createMany({
    data: [
      { groupId: activityGroup.id, userId: schoolAdmin.id, canPost: true },
      { groupId: activityGroup.id, userId: teacher3.id, canPost: true },
      { groupId: activityGroup.id, userId: stu1.user.id, canPost: false },
      { groupId: activityGroup.id, userId: stu1Sib2.user.id, canPost: false },
      { groupId: activityGroup.id, userId: stu3.user.id, canPost: false },
    ],
  });

  await prisma.groupPost.create({
    data: {
      schoolId: school.id,
      groupId: activityGroup.id,
      authorId: schoolAdmin.id,
      content: 'تبدأ غداً مسابقة التجارب العلمية في ساحة المدرسة الساعة 10 صباحاً.',
      allowComments: true,
    },
  });

  // 10. Communication (Chat Settings, Multiple DM Conversations, Notifications)
  await prisma.teacherChatSettings.createMany({
    data: [
      {
        schoolId: school.id,
        teacherUserId: teacher1.id,
        workDays: [0, 1, 2, 3, 4],
        startTime: '07:30',
        endTime: '14:30',
        autoReplyMessage: 'أهلاً بكم، سأرد على استفساراتكم فور عودتي لساعات الدوام.',
      },
      {
        schoolId: school.id,
        teacherUserId: teacher2.id,
        workDays: [0, 1, 2, 3, 4],
        startTime: '08:00',
        endTime: '14:00',
      },
      {
        schoolId: school.id,
        teacherUserId: teacher3.id,
        workDays: [0, 1, 2, 3, 4],
        startTime: '07:30',
        endTime: '14:00',
      },
    ],
  });

  const conv1 = await prisma.conversation.create({
    data: {
      schoolId: school.id,
      participants: { create: [{ userId: parent1User.id }, { userId: teacher1.id }] },
    },
  });
  await prisma.directMessage.createMany({
    data: [
      { conversationId: conv1.id, senderId: parent1User.id, content: 'السلام عليكم أستاذ خالد، كيف مستوى أحمد في الرياضيات هذا الأسبوع؟' },
      { conversationId: conv1.id, senderId: teacher1.id, content: 'وعليكم السلام، أحمد متميز ومشارك بفاعلية في الحصة ما شاء الله.' },
      { conversationId: conv1.id, senderId: parent1User.id, content: 'الحمد لله، هل يحتاج مراجعة إضافية قبل اختبار الأسبوع القادم؟' },
      { conversationId: conv1.id, senderId: teacher1.id, content: 'فقط حل تمارين صفحة 18 وسأراجعها معه غداً في الحصة.' },
    ],
  });

  const conv2 = await prisma.conversation.create({
    data: {
      schoolId: school.id,
      participants: { create: [{ userId: parent1User.id }, { userId: teacher2.id }] },
    },
  });
  await prisma.directMessage.createMany({
    data: [
      { conversationId: conv2.id, senderId: parent1User.id, content: 'مرحباً أستاذة سارة، بخصوص فيصل في فصل 2-أ هل أحضر كتاب القراءة الجديد؟' },
      { conversationId: conv2.id, senderId: teacher2.id, content: 'نعم أحضره اليوم ولله الحمد، ومستواه في الإملاء ممتاز.' },
    ],
  });

  const conv3 = await prisma.conversation.create({
    data: {
      schoolId: school.id,
      participants: { create: [{ userId: stu1.user.id }, { userId: teacher1.id }] },
    },
  });
  await prisma.directMessage.createMany({
    data: [
      { conversationId: conv3.id, senderId: stu1.user.id, content: 'أستاذ خالد، لم أفهم المسألة رقم 5 في الواجب.' },
      { conversationId: conv3.id, senderId: teacher1.id, content: 'أهلاً يا أحمد، اجمع الآحاد أولاً ثم العشرات، وسأشرحها لك غداً في بداية الحصة.' },
    ],
  });

  const conv4 = await prisma.conversation.create({
    data: {
      schoolId: school.id,
      participants: { create: [{ userId: parent2User.id }, { userId: schoolAdmin.id }] },
    },
  });
  await prisma.directMessage.createMany({
    data: [
      { conversationId: conv4.id, senderId: parent2User.id, content: 'السلام عليكم، نرغب في تعديل نقطة التوقف الخاصة بسارة ولينا في الحافلة.' },
      { conversationId: conv4.id, senderId: schoolAdmin.id, content: 'وعليكم السلام، تم تحويل الطلب لمشرف النقل الأستاذ فهد وسيتم التحديث اليوم.' },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        schoolId: school.id,
        userId: parent1User.id,
        title: 'تم رصد درجة اختبار جديد لأحمد',
        body: 'حصل أحمد محمد علي على 19/20 في اختبار الرياضيات الشهري.',
        type: 'GRADE',
        isRead: false,
      },
      {
        schoolId: school.id,
        userId: parent1User.id,
        title: 'ملاحظة تميز لفيصل',
        body: 'تم منح فيصل محمد علي +4 نقاط سلوك في اللغة العربية.',
        type: 'BEHAVIOR',
        isRead: false,
      },
      {
        schoolId: school.id,
        userId: parent1User.id,
        title: 'صعود الحافلة المدرسية',
        body: 'تم تسجيل صعود أحمد وريم إلى الحافلة (مسار حي الياسمين).',
        type: 'BUS',
        isRead: true,
      },
      {
        schoolId: school.id,
        userId: stu1.user.id,
        title: 'واجب جديد في الرياضيات',
        body: 'تم إضافة واجب: حل تمارين الجمع والطرح ص 18.',
        type: 'HOMEWORK',
        isRead: false,
      },
      {
        schoolId: school.id,
        userId: parent2User.id,
        title: 'تذكير بفاتورة مستحقة',
        body: 'يرجى سداد القسط الأول المستحق للطالبة سارة عبدالله حسن.',
        type: 'FINANCE',
        isRead: false,
      },
    ],
  });

  // 11. Attendance & Behavior Notes (all 6 students)
  const weekDates = getRecentSchoolDates();
  await prisma.attendanceRecord.createMany({
    data: [
      { schoolId: school.id, studentProfileId: stu1.profile.id, classroomId: class1A.id, date: weekDates[0], status: AttendanceStatus.PRESENT, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, classroomId: class1A.id, date: weekDates[1], status: AttendanceStatus.PRESENT, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, classroomId: class1A.id, date: weekDates[2], status: AttendanceStatus.LATE, note: 'تأخر 10 دقائق', recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, classroomId: class1A.id, date: weekDates[3], status: AttendanceStatus.PRESENT, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1Sib1.profile.id, classroomId: class1B.id, date: weekDates[0], status: AttendanceStatus.PRESENT, recordedById: teacher3.id },
      { schoolId: school.id, studentProfileId: stu1Sib1.profile.id, classroomId: class1B.id, date: weekDates[1], status: AttendanceStatus.PRESENT, recordedById: teacher3.id },
      { schoolId: school.id, studentProfileId: stu1Sib1.profile.id, classroomId: class1B.id, date: weekDates[2], status: AttendanceStatus.EXCUSED, note: 'إذن ولي الأمر', recordedById: teacher3.id },
      { schoolId: school.id, studentProfileId: stu1Sib2.profile.id, classroomId: class2A.id, date: weekDates[0], status: AttendanceStatus.PRESENT, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu1Sib2.profile.id, classroomId: class2A.id, date: weekDates[1], status: AttendanceStatus.PRESENT, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu2.profile.id, classroomId: class1A.id, date: weekDates[0], status: AttendanceStatus.PRESENT, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu2.profile.id, classroomId: class1A.id, date: weekDates[1], status: AttendanceStatus.ABSENT, note: 'غياب بدون عذر', recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu3.profile.id, classroomId: class2A.id, date: weekDates[0], status: AttendanceStatus.EXCUSED, note: 'موعد طبي', recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu3Sib.profile.id, classroomId: class1B.id, date: weekDates[0], status: AttendanceStatus.PRESENT, recordedById: teacher3.id },
    ],
  });

  await prisma.behaviorNote.createMany({
    data: [
      { schoolId: school.id, studentProfileId: stu1.profile.id, points: 5, category: 'تميز ومشاركة', note: 'مشاركة فعالة ومساعدة زملائه في حل المسائل', recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, points: 3, category: 'انضباط', note: 'التزام تام بإحضار الأدوات المدرسية', recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu1Sib1.profile.id, points: 5, category: 'إبداع علمي', note: 'تقديم مشروع مميز في معمل العلوم', recordedById: teacher3.id },
      { schoolId: school.id, studentProfileId: stu1Sib2.profile.id, points: 4, category: 'قراءة وإملاء', note: 'حصل على الدرجة الكاملة في الإملاء الأسبوعي', recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu2.profile.id, points: -2, category: 'تنبيه', note: 'الحديث الجانبي أثناء شرح الدرس', recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu3.profile.id, points: 5, category: 'قيادة وتعاون', note: 'تنظيم طابور الصباح ومساعدة المعلمة', recordedById: teacher2.id },
    ],
  });

  // 12. Homework, Submissions & Exam Grades
  const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const hw1 = await prisma.homework.create({
    data: {
      schoolId: school.id,
      classroomId: class1A.id,
      teacherId: teacher1.id,
      title: 'تمارين الجمع والطرح (ص 18)',
      description: 'حل التمارين من رقم 1 إلى 6 في كراسة الرياضيات مع توضيح خطوات الحل.',
      dueDate: nextWeek,
    },
  });

  await prisma.homework.createMany({
    data: [
      {
        schoolId: school.id,
        classroomId: class1A.id,
        teacherId: teacher2.id,
        title: 'إملاء وقراءة الدرس الثاني',
        description: 'نسخ الفقرة الأولى من الدرس في الدفتر والتدرب على قراءتها.',
        dueDate: nextWeek,
      },
      {
        schoolId: school.id,
        classroomId: class1B.id,
        teacherId: teacher3.id,
        title: 'ورقة عمل أجزاء النبات',
        description: 'رسم أجزاء النبات وتسميتها على ورقة العمل.',
        dueDate: nextWeek,
      },
      {
        schoolId: school.id,
        classroomId: class2A.id,
        teacherId: teacher2.id,
        title: 'تلخيص قصة الدرس الثالث',
        description: 'كتابة ملخص من 5 أسطر مع استخراج 3 كلمات تحتوي على مد.',
        dueDate: nextWeek,
      },
    ],
  });

  await prisma.homeworkSubmission.create({
    data: {
      homeworkId: hw1.id,
      studentProfileId: stu1.profile.id,
      content: 'تم حل جميع التمارين من 1 إلى 6 ومراجعتها مع ولي الأمر.',
      grade: 10,
      feedback: 'عمل ممتاز ومرتب يا أحمد!',
    },
  });

  await prisma.examGrade.createMany({
    data: [
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الشهر الأول', score: 92, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الشهر الثاني', score: 88, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الشهر الثالث', score: 95, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'اختبار منتصف العام', score: 90, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الشهر الرابع', score: 94, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الشهر الخامس', score: 91, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الشهر السادس', score: 96, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'الرياضيات', term: 'الاختبار النهائي', score: 93, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'لغتي العربية', term: 'الشهر الأول', score: 86, maxScore: 100, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'لغتي العربية', term: 'الشهر الثاني', score: 90, maxScore: 100, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'لغتي العربية', term: 'اختبار منتصف العام', score: 89, maxScore: 100, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu1.profile.id, subjectName: 'العلوم', term: 'الشهر الأول', score: 95, maxScore: 100, recordedById: teacher3.id },
      { schoolId: school.id, studentProfileId: stu1Sib1.profile.id, subjectName: 'العلوم', term: 'الشهر الأول', score: 94, maxScore: 100, recordedById: teacher3.id },
      { schoolId: school.id, studentProfileId: stu1Sib1.profile.id, subjectName: 'الرياضيات', term: 'الشهر الأول', score: 85, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu1Sib2.profile.id, subjectName: 'لغتي العربية', term: 'الشهر الأول', score: 98, maxScore: 100, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu2.profile.id, subjectName: 'الرياضيات', term: 'الشهر الأول', score: 80, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu2.profile.id, subjectName: 'الرياضيات', term: 'الشهر الثاني', score: 84, maxScore: 100, recordedById: teacher1.id },
      { schoolId: school.id, studentProfileId: stu3.profile.id, subjectName: 'لغتي العربية', term: 'الشهر الأول', score: 96, maxScore: 100, recordedById: teacher2.id },
      { schoolId: school.id, studentProfileId: stu3Sib.profile.id, subjectName: 'العلوم', term: 'الشهر الأول', score: 91, maxScore: 100, recordedById: teacher3.id },
    ],
  });

  // 13. Transport (Buses, Assignments & Trip Events)
  const bus1 = await prisma.bus.create({
    data: {
      schoolId: school.id,
      plateNumber: 'أ ب ج 1042',
      routeName: 'مسار حي الياسمين والملقا',
      driverName: 'سعد الحربي',
      supervisorUserId: supervisor.id,
    },
  });

  const bus2 = await prisma.bus.create({
    data: {
      schoolId: school.id,
      plateNumber: 'د هـ و 2088',
      routeName: 'مسار حي النرجس والعارض',
      driverName: 'ناصر الشمري',
    },
  });

  await prisma.busAssignment.createMany({
    data: [
      { busId: bus1.id, studentProfileId: stu1.profile.id, stopName: 'بوابة الياسمين 2' },
      { busId: bus1.id, studentProfileId: stu1Sib1.profile.id, stopName: 'بوابة الياسمين 2' },
      { busId: bus1.id, studentProfileId: stu1Sib2.profile.id, stopName: 'بوابة الياسمين 2' },
      { busId: bus1.id, studentProfileId: stu2.profile.id, stopName: 'حديقة الثمامة' },
      { busId: bus2.id, studentProfileId: stu3.profile.id, stopName: 'دوار النرجس' },
      { busId: bus2.id, studentProfileId: stu3Sib.profile.id, stopName: 'دوار النرجس' },
    ],
  });

  const morning = new Date();
  morning.setHours(6, 45, 0, 0);
  const afternoon = new Date();
  afternoon.setHours(13, 30, 0, 0);

  await prisma.busTripEvent.createMany({
    data: [
      { busId: bus1.id, studentProfileId: stu1.profile.id, eventType: BusEventType.BOARDED, timestamp: morning },
      { busId: bus1.id, studentProfileId: stu1.profile.id, eventType: BusEventType.DROPPED_OFF, timestamp: afternoon },
      { busId: bus1.id, studentProfileId: stu1Sib1.profile.id, eventType: BusEventType.BOARDED, timestamp: morning },
      { busId: bus1.id, studentProfileId: stu1Sib2.profile.id, eventType: BusEventType.BOARDED, timestamp: morning },
      { busId: bus1.id, studentProfileId: stu2.profile.id, eventType: BusEventType.BOARDED, timestamp: morning },
      { busId: bus2.id, studentProfileId: stu3.profile.id, eventType: BusEventType.BOARDED, timestamp: morning },
      { busId: bus2.id, studentProfileId: stu3Sib.profile.id, eventType: BusEventType.BOARDED, timestamp: morning },
    ],
  });

  // 14. Finance (Invoices & Payments)
  const inv1 = await prisma.feeInvoice.create({
    data: {
      schoolId: school.id,
      studentProfileId: stu1.profile.id,
      title: 'الرسوم الدراسية — القسط الأول (أحمد)',
      amount: 4500,
      dueDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      status: InvoiceStatus.PAID,
    },
  });

  const inv2 = await prisma.feeInvoice.create({
    data: {
      schoolId: school.id,
      studentProfileId: stu1.profile.id,
      title: 'رسوم النقل المدرسي — الفصل الأول',
      amount: 1200,
      dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
      status: InvoiceStatus.PARTIAL,
    },
  });

  await prisma.feeInvoice.createMany({
    data: [
      {
        schoolId: school.id,
        studentProfileId: stu1Sib1.profile.id,
        title: 'الرسوم الدراسية — القسط الأول (ريم)',
        amount: 4500,
        dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        status: InvoiceStatus.PENDING,
      },
      {
        schoolId: school.id,
        studentProfileId: stu1Sib2.profile.id,
        title: 'الرسوم الدراسية — القسط الأول (فيصل)',
        amount: 4800,
        dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        status: InvoiceStatus.PAID,
      },
      {
        schoolId: school.id,
        studentProfileId: stu2.profile.id,
        title: 'الرسوم الدراسية — القسط الأول',
        amount: 4500,
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        status: InvoiceStatus.PENDING,
      },
      {
        schoolId: school.id,
        studentProfileId: stu3.profile.id,
        title: 'الرسوم الدراسية — القسط الأول',
        amount: 4500,
        dueDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        status: InvoiceStatus.OVERDUE,
      },
    ],
  });

  await prisma.feePayment.createMany({
    data: [
      { invoiceId: inv1.id, amount: 4500, method: 'BANK_TRANSFER', recordedById: schoolAdmin.id },
      { invoiceId: inv2.id, amount: 600, method: 'CASH', recordedById: schoolAdmin.id },
    ],
  });

  console.log('Full School SaaS demo data seeded successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
