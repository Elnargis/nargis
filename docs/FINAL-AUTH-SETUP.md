# Nargis — final authentication configuration

The three official Pages origins use the isolated backend project `tvjghotcgsdzafnkeudn`. Do not modify the old backend or replace existing redirect entries.

## Required hosted Auth configuration

1. In [URL Configuration](https://supabase.com/dashboard/project/tvjghotcgsdzafnkeudn/auth/url-configuration), preserve existing redirect URLs and add these exact HTTPS roots:
   - https://elnargis.pages.dev/
   - https://nargis-business.pages.dev/
   - https://nargis-admin.pages.dev/
   The resident root is the natural default Site URL; keep role-local redirect_to values.
2. Keep email confirmation enabled. The default Supabase mail service is restricted to project-team addresses and is not intended for production. Configure an owner-controlled, no-additional-cost SMTP sender with sufficient limits in [SMTP Settings](https://supabase.com/dashboard/project/tvjghotcgsdzafnkeudn/auth/smtp). Never put SMTP credentials in GitHub, browser JavaScript, or screenshots. The connected Resend account had no verified sending domain when checked. Do not create a paid service.
3. In [Email Templates](https://supabase.com/dashboard/project/tvjghotcgsdzafnkeudn/auth/templates) set the Arabic confirmation and recovery subjects/bodies below. Keep the official ConfirmationURL variable exactly as shown.
4. The intended administrator must register and confirm the invited email address, sign in at https://nargis-admin.pages.dev/#account, and explicitly activate the existing owner invitation. Never assign administrator access based on an unverified address or guessed identity.
5. Verify two real external email accounts, confirmation delivery and callback, sign-in, profile save, recovery delivery and password reset, administrator authorization, merchant publish/review and resident rating. Confirm reasons are accessible only to the business owner and administrators.

## Confirm signup

Subject: أكد بريدك الإلكتروني — النرجس

```html
<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:1px solid #eee;border-radius:20px;text-align:right;color:#21182c">
  <h2 style="color:#7900d5">أهلًا بيك في النرجس</h2>
  <p>اضغط على الزر لتأكيد بريدك الإلكتروني، ثم سجّل الدخول واستكمل بياناتك.</p>
  <p><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7900d5;color:white;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:bold">تأكيد البريد الإلكتروني</a></p>
  <p style="color:#625c69;font-size:13px">لو لم تطلب إنشاء حساب، تجاهل الرسالة.</p>
</div>
```

## Reset password

Subject: استعادة كلمة المرور — النرجس

```html
<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:24px;border:1px solid #eee;border-radius:20px;text-align:right;color:#21182c">
  <h2 style="color:#7900d5">استعادة كلمة المرور</h2>
  <p>استلمنا طلبًا لتغيير كلمة مرور حسابك في النرجس. استخدم الزر لاختيار كلمة مرور جديدة.</p>
  <p><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#7900d5;color:white;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:bold">تغيير كلمة المرور</a></p>
  <p style="color:#625c69;font-size:13px">إذا لم تطلب الاستعادة، تجاهل الرسالة ولا تشارك الرابط مع أي شخص.</p>
</div>
```

Reference: https://supabase.com/docs/guides/auth/auth-smtp and https://supabase.com/docs/guides/auth/redirect-urls

This file is a prepared configuration handoff, not evidence that hosted settings have been applied.
