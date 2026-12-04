import 'dotenv/config';
import { GroupType, ModuleKey, PrismaClient, SchoolRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // 1. Clean existing school & user data for a fresh, readable test state
  await prisma.postComment.deleteMany();
  await prisma.groupPost.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.parentStudentLink.deleteMany();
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

  // 3. Super Admin
  const superAdminHash = await bcrypt.hash('admin123456', 10);
  await prisma.user.create({
    data: {
      username: 'superadmin',
      passwordHash: superAdminHash,
      fullName: 'مالك المنصة (Super Admin)',
      isSuperAdmin: true,
    },
  });

  // 4. Demo School: مدارس النور الأهلية
  const school = await prisma.school.create({
    data: {
      name: 'مدارس النور الأهلية',
      code: 'NOOR',
      slug: 'noor-school',
    },
  });

  await prisma.schoolModule.createMany({
    data: [ModuleKey.GROUPS, ModuleKey.COMMUNICATION].map((moduleKey) => ({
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

  // 6. Academic Year, Grades, Classrooms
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
    data: { schoolId: school.id, academicYearId: year.id, gradeId: grade1.id, name: '1-أ' },
  });
  await prisma.classroom.create({
    data: { schoolId: school.id, academicYearId: year.id, gradeId: grade1.id, name: '1-ب' },
  });
  const class2A = await prisma.classroom.create({
    data: { schoolId: school.id, academicYearId: year.id, gradeId: grade2.id, name: '2-أ' },
  });

  // 7. Staff (Teachers & Supervisor)
  const commonHash = await bcrypt.hash('123456', 10);

  const teacher1 = await prisma.user.create({
    data: { username: 'khaled_math', passwordHash: commonHash, fullName: 'أ. خالد العتيبي (معلم رياضيات)' },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: teacher1.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
    },
  });

  const teacher2 = await prisma.user.create({
    data: { username: 'sara_arabic', passwordHash: commonHash, fullName: 'أ. سارة القحطاني (معلمة لغتي)' },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: teacher2.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.TEACHER }] },
    },
  });

  const supervisor = await prisma.user.create({
    data: { username: 'fahad_sup', passwordHash: commonHash, fullName: 'أ. فهد الدوسري (مشرف الصفوف الأولية)' },
  });
  await prisma.schoolMembership.create({
    data: {
      userId: supervisor.id,
      schoolId: school.id,
      roles: { create: [{ role: SchoolRole.SUPERVISOR }] },
      supervisorScopes: { create: [{ gradeId: grade1.id }] },
    },
  });

  // 8. Students with readable usernames & parent invite codes
  const stu1User = await prisma.user.create({
    data: { username: 'noor_stu101', passwordHash: commonHash, fullName: 'أحمد محمد علي' },
  });
  await prisma.schoolMembership.create({
    data: { userId: stu1User.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.STUDENT }] } },
  });
  await prisma.studentProfile.create({
    data: {
      schoolId: school.id,
      userId: stu1User.id,
      academicCode: 'STU-101',
      classroomId: class1A.id,
      parentInviteCode: 'PAR-1010',
    },
  });

  const stu2User = await prisma.user.create({
    data: { username: 'noor_stu102', passwordHash: commonHash, fullName: 'عمر خالد سعيد' },
  });
  await prisma.schoolMembership.create({
    data: { userId: stu2User.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.STUDENT }] } },
  });
  await prisma.studentProfile.create({
    data: {
      schoolId: school.id,
      userId: stu2User.id,
      academicCode: 'STU-102',
      classroomId: class1A.id,
      parentInviteCode: 'PAR-1020',
    },
  });

  const stu3User = await prisma.user.create({
    data: { username: 'noor_stu201', passwordHash: commonHash, fullName: 'سارة عبدالله حسن' },
  });
  await prisma.schoolMembership.create({
    data: { userId: stu3User.id, schoolId: school.id, roles: { create: [{ role: SchoolRole.STUDENT }] } },
  });
  await prisma.studentProfile.create({
    data: {
      schoolId: school.id,
      userId: stu3User.id,
      academicCode: 'STU-201',
      classroomId: class2A.id,
      parentInviteCode: 'PAR-2010',
    },
  });

  // 9. Groups, Posts & Comments
  const classGroup = await prisma.group.create({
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
      { groupId: classGroup.id, userId: schoolAdmin.id, canPost: true },
      { groupId: classGroup.id, userId: teacher1.id, canPost: true },
      { groupId: classGroup.id, userId: stu1User.id, canPost: false },
      { groupId: classGroup.id, userId: stu2User.id, canPost: false },
    ],
  });

  const post1 = await prisma.groupPost.create({
    data: {
      schoolId: school.id,
      groupId: classGroup.id,
      authorId: teacher1.id,
      content: 'أهلاً بأبطال فصل 1-أ! يرجى مراجعة الدرس الأول في كتاب الرياضيات استعداداً لحصة الغد.',
      allowComments: true,
      isPinned: true,
    },
  });

  await prisma.postComment.createMany({
    data: [
      { postId: post1.id, authorId: stu1User.id, content: 'حاضر يا أستاذ، تمت المراجعة!' },
      { postId: post1.id, authorId: stu2User.id, content: 'شكراً أستاذ خالد، هل يوجد واجب في الدفتر؟' },
    ],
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
      { groupId: activityGroup.id, userId: teacher2.id, canPost: true },
      { groupId: activityGroup.id, userId: stu1User.id, canPost: false },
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

  console.log('Clean Arabic demo data seeded successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
