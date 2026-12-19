'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const backend = fs.readFileSync('backend.js', 'utf8');
const adminRoutes = fs.readFileSync('n18.js', 'utf8');
const controlHome = fs.readFileSync('src/control-home-workspace.jsx', 'utf8');
const mfaGate = fs.readFileSync('src/admin-mfa-gate.jsx', 'utf8');
const main = fs.readFileSync('src/main.jsx', 'utf8');
const adminLegacy = fs.readFileSync('n05.js', 'utf8');

test('admin TOTP endpoints always use the current authenticated session', () => {
  assert.match(backend, /async function mfaRequest\(path,options=\{\}\)[\s\S]*?identity!==identityEpoch[\s\S]*?token!==session\?\.access_token/);
  assert.match(backend, /async function mfaEnroll\(\)[\s\S]*?factor_type:'totp'/);
  assert.match(backend, /async function mfaChallenge\(factorId\)[\s\S]*?\/challenge/);
  assert.match(backend, /async function mfaVerify\(factorId,challengeId,code\)[\s\S]*?\/verify/);
  assert.match(backend, /epoch!==sessionEpoch\|\|identity!==identityEpoch\|\|token!==session\?\.access_token/);
  assert.match(backend, /if\(!accept\(result\)\)throw Error/);
  assert.match(backend, /async function mfaAdminState\(\)[\s\S]*?admin_members[\s\S]*?factor_type==='totp'&&f\.status==='verified'/);
  assert.match(backend, /const stable=\(\)=>epoch===sessionEpoch&&identity===identityEpoch&&token===session\?\.access_token[\s\S]*?if\(!stable\(\)\)throw Error/);
  assert.match(backend, /mfaFactors,mfaAdminState,mfaEnroll,mfaChallenge,mfaVerify,mfaRemovePending/);
  assert.match(backend, /window\.nargisAdminMfaState=\(\)=>api\.mfaAdminState\(\)/);
  assert.match(backend, /nargis-auth-session-updated/);
  assert.match(backend, /if\(!Array\.isArray\(membership\)\)throw Error[\s\S]*?if\(!Array\.isArray\(payload\?\.all\)&&!Array\.isArray\(payload\?\.totp\)\)throw Error/);
});

test('only an unverified TOTP factor can be removed from the enrollment screen', () => {
  assert.match(backend, /factor\.status!=='unverified'\)throw Error/);
  assert.match(backend, /method:'DELETE',token/);
  assert.match(adminRoutes, /admin_members[\s\S]*?أمان حساب الإدارة/);
  assert.match(adminRoutes, /pending=\s*factors\(\)\.find/);
  assert.doesNotMatch(adminRoutes, /pending=factors\(\)\.find\(f=>f\?\.factor_type==='totp'&&f\.status!=='verified'\)/);
});

test('admin MFA enrollment is explicit, six-digit, and does not enforce AAL2 prematurely', () => {
  assert.match(adminRoutes, /إعداد المصادقة الثنائية/);
  assert.match(adminRoutes, /تم إنشاء التسجيل\. امسح رمز QR ثم أعد محاولة التحقق/);
  assert.match(adminRoutes, /pattern="\[0-9\]\{6\}"/);
  assert.match(adminRoutes, /رمز التحقق المكوّن من 6 أرقام/);
  assert.match(adminRoutes, /لم يتم فرض مستوى AAL2 على قاعدة البيانات بعد/);
  assert.match(adminRoutes, /لن نفرض AAL2 على قاعدة البيانات قبل اكتمال تسجيل جميع المسؤولين/);
  assert.doesNotMatch(adminRoutes, /localStorage\.(?:setItem|getItem).*secret/i);
  assert.doesNotMatch(adminRoutes, /console\.(?:log|info|warn).*secret/i);
});

test('the control home exposes the MFA enrollment route', () => {
  assert.match(controlHome, /#admin-security/);
  assert.match(adminRoutes, /'admin-security':adminSecurity18/);
});

test('verified admin TOTP is challenged before React and legacy control routes load', () => {
  assert.match(main, /<AdminMfaGate active=\{role==='control'\} ready=\{legacyReady\} routeHash=\{routeHash\}>/);
  assert.match(mfaGate, /result\.aal==='aal2'/);
  assert.match(mfaGate, /typeof result\.isAdmin!=='boolean'[\s\S]*?Array\.isArray\(result\.verified\)/);
  assert.match(mfaGate, /result\.verified\.some\(f=>typeof f\?\.id!=='string'/);
  assert.match(backend, /verifiedFactors\.some\(f=>!validMfaFactorId\(f\?\.id\)\)\)throw Error/);
  assert.match(mfaGate, /verified\.length===0/);
  assert.match(mfaGate, /checkedFor!==gateKey\|\|state==='checking'/);
  assert.match(mfaGate, /if\(!active\|\|exempt\)return children/);
  assert.match(mfaGate, /if\(!ready\|\|checkedFor!==gateKey\|\|state==='checking'\)/);
  assert.match(mfaGate, /active&&!exempt&&\(!ready\|\|state!=='allow'/);
  assert.match(mfaGate, /sequence!==checkSequence\.current/);
  assert.match(mfaGate, /nargis-auth-session-updated/);
  assert.match(mfaGate, /if\(state==='allow'\)return children/);
  assert.match(mfaGate, /window\.nargisAdminMfaChallenge\(selected\)/);
  assert.match(mfaGate, /window\.nargisAdminMfaVerify\(selected,challenge\.id,code\)/);
  assert.match(mfaGate, /window\.dispatchEvent\(new Event\('hashchange'\)\)/);
  assert.match(mfaGate, /legacyMain\.style\.visibility=hidden\?'hidden':''/);
  assert.match(mfaGate, /routeHash==='#admin-security'/);
  assert.match(mfaGate, /account\|recover\|reset-password\|auth-return/);
  assert.match(mfaGate, /لم نفتح صفحات الإدارة لأن حالة المصادقة الثنائية لم تُفحص بنجاح/);
  assert.match(mfaGate, /لا توجد إعادة ضبط ذاتية من هذه الشاشة/);
  assert.match(adminLegacy, /async function needAdmin\(v\)[\s\S]*?api\.mfaAdminState\(\)[\s\S]*?mfa\.aal!=='aal2'[\s\S]*?return null/);
});
