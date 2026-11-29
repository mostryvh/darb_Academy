# أكاديمية درب القرآن (Darb Academy) — بيئة العمل المعزولة والجاهزة للتنفيذ

هذا المجلد يحتوي على كل ما تحتاجه لتشغيل بيئة تطوير معزولة بالكامل على **Garuda Linux** باستخدام **Docker Dev Container** والبدء فوراً في التنفيذ مع **Antigravity** (أو Cursor / VS Code).

## خطوات التشغيل السريع على Garuda Linux

### 1. تجهيز Docker مرة واحدة على جهازك
```bash
sudo pacman -Syu docker docker-compose
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```
*(اعمل تسجيل خروج ثم دخول مرة واحدة لتفعيل الصلاحية).*

### 2. فتح المشروع في البيئة المعزولة (Dev Container)
1. فك الضغط عن الملف وافتح مجلد `darb-academy` في الـ IDE (**Antigravity** / **VS Code**).
2. اضغط على الرسالة التي ستظهر: **Reopen in Container** (أو اضغط `Ctrl+Shift+P` واختر `Dev Containers: Reopen in Container`).
3. انتظر دقيقتين في أول مرة؛ سيقوم Docker تلقائياً ببناء حاوية معزولة فيها **Node.js 22** و**PostgreSQL 16** محمّل جواها الـ 11 جدولاً تلقائياً.

### 3. بدء البرمجة (خطوة بخطوة)
افتح ملف `docs/05_Build_Roadmap.md` وانسخ **أمر المرحلة 1** وأرسله للـ AI Agent داخل الـ IDE.
