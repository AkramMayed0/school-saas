# 09 — معمارية إشعارات الدفع (`Push Notification Architecture`)

> **تاريخ مراجعة الأسعار والمصادر:** `2026-12-13`  
> **المصادر الرسمية:** [Expo Push Notifications](https://docs.expo.dev/push-notifications/overview/) | [Firebase Cloud Messaging](https://firebase.google.com/pricing) | [Apple Push Notification Service](https://developer.apple.com/notifications/)

---

## 1. مقارنة خدمات الـ Push

| الخدمة | التكلفة الموثقة | الدور والقيود |
| :--- | :--- | :--- |
| **`Expo Push Service`** | **مجانية** (حد تقني ~600 إشعار/ثانية للمشروع؛ خطط EAS مدفوعة فقط للبناء السحابي) | الأسهل للتكامل السريع مع تطبيق `Expo` الحالي؛ تتطلب `Apple Developer` (`$99/سنة`) للـ iOS |
| **`FCM` (Google)** | **مجانية بالكامل** (بلا رسوم للرسائل) | المعيار الأصلي لأجهزة أندرويد؛ لا تضيف وسيطاً إضافياً |
| **`APNs` (Apple)** | **مجانية** (مع اشتراك Apple Developer `$99/سنة`) | المعيار الأصلي لأجهزة iOS |

---

## 2. مسار الإشعار الموثوق وعزل المدارس والأحداث

```mermaid
flowchart LR
    EV["مصدر الحدث:\nرسالة / student.absent / PLEDGE_DUE / bus.trip_event"] --> Q["Durable Queue\n(BullMQ / Redis Streams)"]
    Q --> PW["Push Worker:\n1. فحص Quiet Hours وتفضيلات الكتم\n2. Deduplication\n3. إخفاء النص إذا Privacy=High"]
    PW --> EX["Expo Push / FCM / APNs"]
    PW --> RC["متابعة Push Receipts\nوحذف Invalid Tokens"]
```

**شرح المخطط:**  
يفصل هذا المسار بين **نجاح تسليم الطلب لمزود الـ Push (`Expo/FCM/APNs`)** وبين **وصوله الفعلي للجهاز** (الذي يخضع لقيود البطارية والشبكة في الهاتف) وبين **قراءة المستخدم للرسالة**. كما يحمل الإشعار `schoolId` و`Deep Link` للانتقال المباشر للمحادثة أو الطالب المعني داخل المدرسة الصحيحة.
