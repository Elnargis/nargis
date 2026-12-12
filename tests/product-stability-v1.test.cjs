const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('src/resident-routes.jsx','utf8');
const directory=fs.readFileSync('src/resident-directory-workspace.jsx','utf8');
const store=fs.readFileSync('src/resident-store-workspace.jsx','utf8');
test('directory resets pagination when region or demo mode changes',()=>{
  assert.match(directory,/const changed=\(\)=>\{setPage\(0\);window\.nargisDirectoryUpdate\?\.\(\{page:0\}\);setRefresh/);
  assert.match(directory,/const changed=\(\)=>\{setPage\(0\);window\.nargisDirectoryUpdate\?\.\(\{page:0\}\);setAreaVersion/);
});
test('directory explicitly retries identical searches and caps pagination to backend limit',()=>{
  assert.match(directory,/onSubmit=\{e=>\{e\.preventDefault\(\);setPage\(0\);window\.nargisDirectoryUpdate\?\.\(\{q,cat,sort,page:0\}\);setRefresh/);
  assert.match(directory,/result\.hasMore&&page<100/);
  assert.doesNotMatch(directory,/setPage\(x=>\{/);
});
test('store state is scoped to the route so previous activity cannot flash on a new route',()=>{
  assert.match(source,/routeHash\.startsWith\('#store\/'\)&&<LazyRoute/);
  assert.match(source,/import\('\.\/resident-store-workspace\.jsx'\)/);
  assert.match(store,/function ResidentStore/);
});
