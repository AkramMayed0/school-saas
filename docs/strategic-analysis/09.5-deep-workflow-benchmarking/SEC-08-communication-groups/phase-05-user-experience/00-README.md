# SEC-08: التواصل والمجموعات — المرحلة الخامسة: تصميم تجربة المستخدم والتفاعل (`UX & Interaction Design`)

> **نطاق المرحلة:** تحليل تجربة المستخدم الحالية في `Admin Web` و`Expo Mobile`، تصميم هيكل المعلومات (`IA`)، تجربة المحادثات والمجموعات والمواضيع والقنوات والوسائط والعمل دون اتصال والإشعارات والأمان، ومركز تخصيص التواصل، وتوحيد إرشادات التصميم البصري (`#204D3B` والألوان المحايدة الدافئة) مع `Wireframes` منخفضة الدقة وخطة اختبار قابلية الاستخدام — **دون تعديل الكود أو الواجهات، ودون بدء `High-Fidelity Design`، ودون اعتماد بديل نهائي، ومع استبعاد `Bots / Mini Apps` (`DEC-08-008` Accepted)**.

---

## خريطة الوثائق (18 وثيقة)

| # | الملف | الموضوع الرئيسي |
| :--- | :--- | :--- |
| 00 | [00-README.md](./00-README.md) | الفهرس العام، نطاق المرحلة، والروابط المرجعية |
| 01 | [01-current-ux-audit.md](./01-current-ux-audit.md) | تدقيق تجربة المستخدم الحالية في `Admin Web` و`Expo Mobile` بأدلة الكود |
| 02 | [02-users-personas-jobs.md](./02-users-personas-jobs.md) | تحليل الأدوار التسعة (الأهداف، المهام، نقاط الاحتكاك، الوصول السريع) |
| 03 | [03-information-architecture.md](./03-information-architecture.md) | مقارنة نماذج `IA` الثلاثة (`A` / `B` / `C`) + `Sitemap` & `Navigation Map` |
| 04 | [04-navigation-chat-list.md](./04-navigation-chat-list.md) | تصميم قائمة المحادثات الموحدة وتعدد المدارس |
| 05 | [05-conversation-experience.md](./05-conversation-experience.md) | تجربة شاشة المحادثة، حالات الرسالة، والـ RTL/LTR المختلط |
| 06 | [06-groups-topics-experience.md](./06-groups-topics-experience.md) | تجربة المجموعات والمواضيع (`Topics`) والفرق البصري عن الخاص |
| 07 | [07-channels-announcements-experience.md](./07-channels-announcements-experience.md) | تجربة القنوات والتعاميم ومؤشرات الإقرار الرسمي |
| 08 | [08-media-attachments-experience.md](./08-media-attachments-experience.md) | تجربة الصور وPDF والصوتيات والرفع المتقطع ومعرض الملفات |
| 09 | [09-offline-sync-experience.md](./09-offline-sync-experience.md) | حالات الانقطاع العشر (`Offline / Pending / Failed / Revoked`) |
| 10 | [10-notifications-experience.md](./10-notifications-experience.md) | مركز الإشعارات، `Push`، `Quiet Hours`، و`Deep Linking` |
| 11 | [11-safety-privacy-experience.md](./11-safety-privacy-experience.md) | تدفقات الإبلاغ والحظر وسحب الصلاحية وتبديل المدرسة/الدور |
| 12 | [12-customization-center-ux.md](./12-customization-center-ux.md) | واجهة مركز تخصيص التواصل (`Locked / Default / Bounded / Local`) |
| 13 | [13-design-system-guidelines.md](./13-design-system-guidelines.md) | إرشادات الهوية البصرية الحالية (`#204D3B`، `IBM Plex Sans Arabic`، `RTL`) |
| 14 | [14-design-alternatives.md](./14-design-alternatives.md) | مقارنة بدائل التصميم الثلاثة (`A` / `B` / `C`) |
| 15 | [15-wireframes-user-flows.md](./15-wireframes-user-flows.md) | `Wireframes` منخفضة الدقة (جوال + سطح مكتب) ومخططات `Mermaid` |
| 16 | [16-usability-test-plan.md](./16-usability-test-plan.md) | خطة اختبار قابلية الاستخدام (9 سيناريوهات دون اختراع نتائج) |
| 17 | [17-ux-decisions-recommendations.md](./17-ux-decisions-recommendations.md) | سجل قرارات الـ UX (`DEC-08-UX-XXX`) والتوصية الأولية |

---

## المراجع السابقة

- [المرحلة الأولى: تحليل النظام الحالي](../phase-01-current-system/00-README.md)
- [المرحلة الثالثة: متطلبات المنتج](../phase-03-product-requirements/00-README.md)
- [المرحلة الرابعة: المعمارية التقنية](../phase-04-technical-architecture/00-README.md)
