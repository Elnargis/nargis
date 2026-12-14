'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const migration=read('supabase/migrations/20261214120000_nargis_taxonomy_v2.sql');
const backupMigration=read('supabase/migrations/20261214121000_nargis_property_archive_and_area_names_v1.sql');
const removalMigration=read('supabase/migrations/20261214122000_nargis_remove_property_section_v1.sql');
const taxonomy=read('public/taxonomy-v2.js');
const app=read('app.js');
const glyphs=app.slice(app.indexOf('const categoryGlyphs='),app.indexOf('const tileIcon='));
const bridge=read('reference-ui.js');
const form=read('src/business-workspace.jsx');
const home=read('src/business-home-workspace.jsx');
const admin=read('src/admin-unclassified-businesses.jsx');
const routes=read('src/control-routes.jsx')+read('src/control-home-workspace.jsx');
const main=read('src/main.jsx');
const resident=read('src/resident-catalog-shared.jsx');

test('approved primary taxonomy sections are registered and business-enabled',()=>{
  for(const [id,label] of [['food','مطاعم وأكل'],['grocery','سوبر ماركت وأغذية'],['health','صحة'],['beauty','تجميل'],['services','صنايعية'],['home_services','خدمات منزلية وعامة'],['car_services','سيارات'],['education','تعليم'],['games','رياضة وترفيه'],['shops','محلات'],['delivery','توصيل ونقل'],['homebiz','مشروعات منزلية وشغل يدوي']]){
    assert.ok(taxonomy.includes("id:'"+id+"'")&&taxonomy.includes("name:'"+label+"'"),id);
    assert.ok(migration.includes("'"+id+"','"+label+"'"),id);
    assert.ok(glyphs.includes(id+':'),id+' icon');
  }
});

test('specialty selection is mandatory and derives the primary category',()=>{
  assert.ok(form.includes('allowEmpty={false}'));
  assert.ok(form.includes('category_id:selected?.category_id'));
  assert.ok(form.includes("if(!form.subcategory_id)"));
  assert.ok(bridge.includes('اختيار التخصص إجباري قبل حفظ النشاط'));
  assert.ok(bridge.includes('category_id:primaryCategoryId'));
  assert.ok(migration.includes("subcategory_id is not null"));
  assert.ok(migration.includes("where s.id=subcategory_id and s.category_id=category_id and s.enabled"));
});

test('directory extras are specialty-related and limited to two',()=>{
  assert.ok(form.includes('specialtyDirectoryMap.filter'));
  assert.ok(form.includes('current.length>=2?current'));
  assert.ok(form.includes('toggleExtraSection'));
  assert.ok(bridge.includes('business_subcategory_directory_sections'));
  assert.ok(migration.includes('cardinality(p_section_ids)>3'));
  assert.ok(migration.includes('unrelated directory selection'));
  assert.ok(migration.includes('sync_business_directory_taxonomy'));
  assert.ok(migration.includes('businesses_primary_directory_section'));
  assert.ok(migration.includes('active session required'));
  assert.ok(migration.includes('nargis_active_session_guard on public.business_subcategory_directory_sections'));
});

test('legacy unclassified businesses retain their current primary category and are not guessed',()=>{
  assert.ok(migration.includes('set category_id=s.category_id'));
  assert.ok(migration.includes('where s.id=b.subcategory_id and b.category_id is distinct from s.category_id'));
  assert.ok(home.includes('businesses.some(b=>!b.subcategoryId)'));
  assert.ok(home.includes('نشاطك يظل ظاهرًا في قسمه الحالي'));
  assert.ok(bridge.includes("subcategory_id:'is.null'"));
  assert.ok(admin.includes('أنشطة بلا تخصص'));
  assert.ok(routes.includes('#admin-unclassified'));
  assert.ok(main.includes("hash==='#admin-unclassified'"));
});

test('shared taxonomy is copied into the deploy artifact before the legacy runtime',()=>{
  const vite=read('vite.config.js');
  assert.ok(vite.includes("copyFileSync(path.join(root,'public/taxonomy-v2.js'),path.join(out,'taxonomy-v2.js'))"));
  assert.ok(read('index.html').includes('./taxonomy-v2.js'));
  assert.ok(read('business.html').includes('./taxonomy-v2.js'));
  assert.ok(read('control.html').includes('./taxonomy-v2.js'));
});

test('property is archived and removed from the active taxonomy',()=>{
  assert.ok(removalMigration.includes("where category_id='property'"));
  assert.ok(removalMigration.includes("delete from public.app_sections where id='property'"));
  assert.ok(removalMigration.includes("delete from public.categories where id='property'"));
  assert.ok(removalMigration.includes("refusing deletion"));
  assert.ok(taxonomy.includes("homebiz")&&!taxonomy.includes("id:'property'"));
  assert.ok(!resident.includes("['property'"));
  assert.ok(!app.includes("['property'"));
  assert.ok(!bridge.includes("['property'"));
  assert.ok(!bridge.includes("'property'"));
});

test('known duplicate specialties are merged before taxonomy re-homing',()=>{
  assert.ok(migration.includes("old.name='مخبوزات'"));
  assert.ok(migration.includes("old.name='حضانة أطفال'"));
  assert.ok(migration.includes("old.name='صيانة سيارات'"));
});

test('resident directory categories use the same new category IDs',()=>{
  for(const id of ['food','grocery','health','beauty','services','home_services','car_services','education','games','shops','delivery','homebiz']){
    assert.ok(taxonomy.includes("id:'"+id+"'"),id);
  }
});


test('business directory extras use two-column toggle tags and exclude the primary section',()=>{
  assert.ok(form.includes('business-directory-tags'));
  assert.ok(form.includes('business-directory-tag'));
  assert.ok(form.includes('selectedExtraIds'));
  assert.ok(form.includes("filter(id=>id!==form.category_id)"));
  assert.ok(form.includes('محدد {selectedExtraIds.length} من 2'));
  const extraBlock=form.slice(form.indexOf('business-directory-sections'),form.indexOf('<div className="business-form-row"><label className="field">المنطقة'));
  assert.ok(!extraBlock.includes('type="checkbox"'));
});

test('area labels are consistent and IDs remain stable',()=>{
  assert.ok(form.includes('النرجس 1 · 645 عمارة'));
  assert.ok(form.includes('النرجس 2 · 309 عمارة'));
  assert.ok(bridge.includes('النرجس 1 · 645 عمارة'));
  assert.ok(bridge.includes('النرجس 2 · 309 عمارة'));
  assert.ok(backupMigration.includes("where id='n1'"));
  assert.ok(backupMigration.includes("where id='n2'"));
});

test('unclassified admin feed is admin-checked and lists only missing specialties',()=>{
  assert.ok(bridge.includes('nargisAdminUnclassifiedBusinessesFeed'));
  assert.ok(bridge.includes("api.rest('admin_members'"));
  assert.ok(bridge.includes("subcategory_id:'is.null'"));
  assert.ok(admin.includes('nargisAdminUnclassifiedBusinessesFeed'));
});
