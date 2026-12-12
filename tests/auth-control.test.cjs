const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const migration=fs.readFileSync('supabase/migrations/20261211123855_nargis_auth_ban_session_revocation_v1.sql','utf8');
const retry=fs.readFileSync('supabase/migrations/20261211123941_nargis_auth_sync_retry_v1.sql','utf8');
const audit=fs.readFileSync('supabase/migrations/20261211124314_nargis_auth_audit_union_shape_fix.sql','utf8');
const edge=fs.readFileSync('supabase/functions/nargis-superadmin-auth-control/index.ts','utf8');
const ui=fs.readFileSync('n18.js','utf8');

test('authenticated data access requires an active account and a live session row',()=>{
 assert.match(migration,/auth_sync_pending or c\.deleted_at is not null/);
 assert.match(migration,/auth\.sessions s/);
 assert.match(migration,/s\.id=p_session and s\.user_id=p_user/);
 assert.match(migration,/nullif\(auth\.jwt\(\)->>''session_id'',''''\)::uuid/);
 assert.match(migration,/create policy nargis_active_session_guard .*as restrictive for all to authenticated/s);
 assert.match(migration,/storage\.objects/);
});

test('server-only session revocation deletes session rows and cascades refresh tokens',()=>{
 assert.match(migration,/delete from auth\.sessions where user_id=p_user/);
 assert.match(migration,/auth\.role\(\).*service_role/s);
 assert.match(migration,/grant execute on function public\.revoke_account_sessions_v1\(uuid\) to service_role/);
});

test('Auth control is fail-closed, preserves unrelated bans and can retry safely',()=>{
 assert.match(migration,/auth_ban_previous_until/);
 assert.match(migration,/auth_sync_pending=true/);
 assert.match(migration,/v5_is_super_admin\(\)/);
 assert.match(retry,/p_action='sync'/);
 assert.match(retry,/not c\.auth_sync_pending/);
 assert.match(retry,/admin_auth_control_audit/);
 assert.match(audit,/nargis_private\.admin_auth_control_audit/);
 assert.match(audit,/account_auth_suspend/);
 assert.match(audit,/sessions_revoked/);
});

test('Edge Function verifies the caller, applies Auth ban and revokes sessions server-side',()=>{
 assert.match(edge,/caller\.auth\.getUser/);
 assert.match(edge,/begin_account_auth_control_v1/);
 assert.match(edge,/admin\.auth\.admin\.updateUserById/);
 assert.match(edge,/admin\.rpc\("revoke_account_sessions_v1"/);
 assert.match(edge,/complete_account_auth_sync_v1/);
 assert.match(edge,/SUPABASE_SECRET_KEYS/);
 assert.doesNotMatch(edge,/service_role.{0,20}sb_secret_|sb_secret_/i);
 const ban=edge.indexOf('if (restricted) {');
 const revoke=edge.indexOf('admin.rpc("revoke_account_sessions_v1"');
 const unban=edge.indexOf('if (!restricted) {');
 assert.ok(ban>=0 && revoke>ban && unban>revoke,'ban first, revoke sessions, then unban only after revocation');
});

test('admin UI routes all account lock/unlock/archive/restore through Edge Function',()=>{
 assert.match(ui,/admin_accounts_control_v2/);
 assert.match(ui,/api\.functions\.invoke\('nargis-superadmin-auth-control'/);
 assert.match(ui,/action:suspended\?'suspend':'unsuspend'/);
 assert.match(ui,/action:form\.dataset\.deleted==='true'\?'archive':'restore'/);
 assert.match(ui,/action:'sync'/);
 assert.match(ui,/auth_sync_pending/);
 assert.doesNotMatch(ui,/api\.rpc\('set_account_control_v2'/);
 assert.doesNotMatch(ui,/api\.rpc\('set_account_deleted_v1'/);
});
