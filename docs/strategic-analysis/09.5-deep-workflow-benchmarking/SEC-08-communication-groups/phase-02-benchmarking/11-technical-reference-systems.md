# 11 — دراسة المراجع التقنية والمعمارية المفتوحة

> **تاريخ مراجعة المصادر:** `2026-12-13`  
> **المصادر الرسمية:** [Matrix Specification](https://spec.matrix.org/latest/) | [Mattermost Docs](https://docs.mattermost.com/) | [Rocket.Chat Docs](https://docs.rocket.chat/)

---

## 1. مقارنة المراجع التقنية الثلاثة (استفادة معمارية فقط دون اعتماد)

| المعيار | `Matrix / Element` | `Mattermost` | `Rocket.Chat` |
| :--- | :--- | :--- | :--- |
| **المكدس التقني الموثق** | بروتوكول مفتوح (JSON over REST)، خوادم `Synapse` (Python) أو `Dendrite` (Go) | خادم `Go` + قاعدة بيانات `PostgreSQL/MySQL` | `Node.js` + `MongoDB` (يدعم Monolith أو Microservices) |
| **نموذج الغرف والمزامنة** | كل محادثة/مجموعة هي `Room` موحد بحدث `State` + API `/sync` عبر `since` token | `Teams -> Channels` (عامة/خاصة/مباشرة) + WebSockets + REST | `Rooms` (Channels / Groups / DMs / Discussions) + Threads |
| **الاتحاد (`Federation`)** | مدمج كجوهر للبروتوكول لتبادل الغرف بين خوادم مستقلة | يعتمد على جسر (`AppService Bridge`) للربط مع Matrix | اتحاد Matrix مدمج داخل النواة |
| **التشفير (`E2EE`)** | `Olm / Megolm` (اختياري لكل غرفة) | لا يعتمد E2EE (يركز على الامتثال المؤسسي والـ Audit) | دعم E2EE اختياري للغرف الخاصة |
| **الدروس المعمارية لنظامنا** | 1. فكرة **نموذج الغرفة الموحدة**.<br>2. فكرة **مؤشر المزامنة `/sync` (`since`)** لتعويض الرسائل بعد الانقطاع. | 1. نموذج `Channels + Threads` داخل `PostgreSQL/MySQL`.<br>2. التوسع الأفقي عبر نشر أحداث WebSocket خارج الذاكرة المحلية. | 1. تداخل `Node.js` مع بنية قريبة من NestJS.<br>2. فصل `Discussions` (خيط مستقل) عن الرسائل العادية. |

---

## 2. حدود الاستنتاج المعماري

- **ليس مطلوباً تبني `Matrix Federation` الآن:** المدارس في `school-saas` تعمل ضمن منصة SaaS موحدة (`schoolId`)؛ وتكاليف تعقيد Federation و`Olm/Megolm` لا تبررها الحاجة الحالية ما لم يتقرر مستقبلاً ربط خوادم مستقلة للوزارة والمحافظات.
- **لا يُعتمد أي بروتوكول أو محرك بث (`Redis`, `Matrix`, `MTProto`) في هذه المرحلة**؛ تُرفع المقارنة فقط كمدخل لمرحلة التصميم المعماري (Phase 03).
