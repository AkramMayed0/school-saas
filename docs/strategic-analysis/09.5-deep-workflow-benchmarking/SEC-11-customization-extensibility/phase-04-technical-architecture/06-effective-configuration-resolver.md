# 06 — حاسبة الإعداد الفعال (`Effective Configuration Resolver`)

## 1. قواعد الحساب وسلوك `Fail-closed`

لا تُستخدم سلسلة وراثة خطية واحدة؛ بل تُحدد السلسلة حسب **`PolicyCategory`** و**`OverrideMode`**:
- **السياسات الأمنية و`CORE_INTEGRITY`:** تُقرأ من المصدر الموثوق (`Cache` مُبطَل فورياً أو `DB`)؛ **وعند غياب الإعداد أو فشل تحميله يكون السلوك `Fail-closed` (تطبيق القيد الأشد أو رفض العملية الأمنية)**.
- **التفضيلات الشخصية (`USER_PREF`):** تُقرأ من نطاق `USER` مباشرة مع السقوط إلى `defaultValue`.
- **السياسات التشغيلية (`OPERATIONAL`):** تُحل حسب الأولوية `Platform LOCKED > Governance/School > Sector/Entity/Group > Platform Default` مع احترام `Effective Date`.
- **الاستعداد المستقبلي لـ `Ministry / Education Office` (`UNK-41`):** يدعم الـ `Resolver` إدراج طبقة إشرافية بين `Platform` و`School` لاحقاً عبر `Scope Precedence Table` دون تفعيل أي صلاحيات وزارية الآن.

---

## 2. `Pseudocode` لآلية الحساب (`Resolution Algorithm`)

```typescript
function resolveConfig<T>(key: string, ctx: { schoolId: string; groupId?: string; userId?: string; atDate?: Date }): EffectiveConfig<T> {
  const def = configRegistry.getOrThrow(key);
  if (def.category === 'USER_PREF' && ctx.userId && def.allowedScopes.includes('USER')) {
    const userVal = store.findValue('USER', ctx.userId, key); // Verify user belongs to ctx.schoolId
    return { value: userVal !== undefined ? userVal : def.defaultValue, source: userVal !== undefined ? 'USER' : 'PLATFORM_DEFAULT' };
  }
  const platformVal = store.findEffectiveValue('PLATFORM', 'GLOBAL', key, ctx.atDate);
  const baseVal = platformVal !== undefined ? platformVal : def.defaultValue;
  if (def.overrideMode === 'LOCKED') {
    if (def.category === 'SECURITY' && baseVal === undefined) {
      throw new SecurityConfigUnavailableError(key); // Fail-closed
    }
    return { value: baseVal, source: 'PLATFORM_LOCKED' };
  }
  const schoolVal = def.allowedScopes.includes('SCHOOL') ? store.findEffectiveValue('SCHOOL', ctx.schoolId, key, ctx.atDate) : undefined;
  const groupVal = (ctx.groupId && def.allowedScopes.includes('GROUP') && store.verifyResourceBelongsToSchool('GROUP', ctx.groupId, ctx.schoolId))
    ? store.findEffectiveValue('GROUP', ctx.groupId, key, ctx.atDate) : undefined;
  const candidate = groupVal !== undefined ? groupVal : (schoolVal !== undefined ? schoolVal : baseVal);
  const source = groupVal !== undefined ? 'GROUP' : (schoolVal !== undefined ? 'SCHOOL' : 'PLATFORM_DEFAULT');
  // Never fall back to a weaker security value if validation fails
  return enforceBoundsOrRejectSecurity(def, candidate, baseVal, source);
}
```

---

## 3. أمثلة تطبيقية عبر القطاعات

| المثال | المفتاح (`CFG`) | السلوك عند الحل |
| :--- | :--- | :--- |
| **`Student Admission`** | `enrollmentConfig.defaultNewStudentStatus` | `SCHOOL` يتجاوز `PLATFORM` ضمن القيم المسموحة (`DEFAULT`) |
| **`Academic Scheduling`** | `CFG-04-13` (تعارض المعلم/القاعة) | قيود `Hard Core` مقفلة (`LOCKED`)؛ القواعد المرنة قابلة للتجاوز |
| **`Communication Permissions`** | `CFG-08-005` (منع طالب–طالب) | `SECURITY` مقفل/محدود؛ عند فشل القراءة يُطبق المنع (`Fail-closed`) |
| **`Teacher Working Hours`** | `CFG-08-010A` (ساعات المعلم) | نطاق `USER/GROUP` ضمن سياسة المدرسة (`CFG-08-010C`) |
| **`Attachment Limits`** | `CFG-08-011B` (حجم المرفق) | `BOUNDED` لا يسمح للمدرسة بتجاوز الحد الأقصى للمنصة |
| **`Personal Notifications`** | `CFG-08-010B` (`Quiet Hours`) | `LOCAL / USER_PREF` يخص المستخدم فقط |
