// Split only whole, reviewed classic function declarations. All shared data and route wrappers stay in source order.
const groups={
 control:[
 ['async function audit06(','const route05=route;',['audit06']],
 ['function moderationSpec(','function wireResend11(',['moderationSpec','moderate07','admin07']],
 ['async function exactReview15(','const accountBefore15=account;',['exactReview15','adminAccounts15','accountHistory15']],
 ['async function taxonomy13(','async function specialty13(',['taxonomy13']]
 ],
 business:[
 ['async function verify15(','async function exactReview15(',['verify15']],
 ['async function catalogTools13(','// Allow only internal, well-formed protected routes as post-login destinations.',['catalogTools13']],
 ['async function merchantInbox12(','async function activity12(',['merchantInbox12']],
 ['async function memberSearch16(','// One source of truth for nav selection across existing route layers.',['memberSearch16']]
 ]
};
export function splitLegacy(source){
 const ranges=[];
 for(const [role,specs] of Object.entries(groups))for(const [start,end,names] of specs){
  const i=source.indexOf(start),j=source.indexOf(end,i+start.length);
  if(i<0||j<=i||source.indexOf(start,i+1)!==-1)throw Error('Legacy split marker drift: '+start);
  const code=source.slice(i,j);
  const actual=[...code.matchAll(/^(?:async )?function (\w+)\(/gm)].map(m=>m[1]);
  if(actual.join(',')!==names.join(',')||/^(?:const|let|var|window\.|route=)/m.test(code))throw Error('Unsafe legacy extraction '+start);
  ranges.push({role,i,j,code,names});
 }
 ranges.sort((a,b)=>a.i-b.i);
 for(let i=1;i<ranges.length;i++)if(ranges[i].i<ranges[i-1].j)throw Error('Overlapping legacy extraction');
 const out={control:"'use strict';\n",business:"'use strict';\n",retiredBytes:0};
 let common=source;
 for(const r of ranges){out[r.role]+=r.code+'\n;\n';}
 for(const r of ranges.slice().reverse())common=common.slice(0,r.i)+common.slice(r.j);
 // React-owned renderers were removed from source; reject accidental reintroduction.
 for(const name of ["videoHome","videoDirectory","videoOfferData","videoOfferPhoto","videoOfferPrices","videoOffers","videoReturnScroll","videoMoveNotice","videoEditorial","videoCardDecor","videoEmpty","videoFilterOpen","videoChipList","videoMaintenance","videoIntro"])if(new RegExp('(?:async )?function '+name+'\\(').test(common))throw Error('Retired renderer restored '+name);
 out.common=common;
 return out;
}
