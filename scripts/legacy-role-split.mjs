// Split reviewed classic declarations and role-owned window API blocks. Shared data and route wrappers stay in source order.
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
const assignedGroups={
 resident:[
  ['window.nargisHomeFeed=async function(forceRefresh=false){','// The React discovery cards request',['nargisHomeFeed'],[],[]],
  ["window.nargisOpenDirectory=(q='',cat='')=>videoOpenDirectory(q,cat);",'window.nargisRoleHomeFeed=async function(role){',['nargisOpenDirectory','nargisSaveFavorite','nargisFavoriteBusinessIds'],[],[]],
  ['window.nargisCachedVisibleSectionIds=()=>{','window.nargisDirectorySelection=()=>',['nargisCachedVisibleSectionIds','nargisVisibleSectionIds'],[],[]],
  ['window.nargisDirectorySelection=()=>',"window.nargisOffersFeed=async function({q='',cat='',page=0}={}){",['nargisDirectorySelection','nargisDirectoryUpdate','nargisDirectoryFilters','nargisDirectorySpecialties','nargisCancelDirectoryPage','nargisDirectoryPage'],['directoryPageRequestEpoch'],[]],
  ["window.nargisOffersFeed=async function({q='',cat='',page=0}={}){",'window.nargisResidentStoreData=async function(id,itemPage=0,offerPage=0){',['nargisOffersFeed','nargisOfferCategories'],[],[]],
  ['window.nargisResidentStoreData=async function(id,itemPage=0,offerPage=0){','const businessSocialHosts={',['nargisResidentStoreData','nargisStoreLoyalty','nargisJoinStoreLoyalty','nargisRecordStoreInteraction'],[],[]],
  ['window.nargisRecordSearchInterest=async function(topics,area,session){','window.nargisMerchantSearchInterest=async function(id){',['nargisRecordSearchInterest'],[],[]],
  ['window.nargisRecordSmartAd=async function(id,placement,event,session){','window.nargisGrowthRead=async function(admin=false){',['nargisRecordSmartAd'],[],[]],
  ['window.nargisListingData=async function(kind,id){','window.nargisAdsRead=async function(admin=false){',['nargisListingData'],[],[]]
 ],
 control:[
  ['window.nargisGrowthQuote=async function(id,body){','window.nargisGrowthAccept=async function(id,price){',['nargisGrowthQuote'],[],[]],
  ['window.nargisGrowthPackage=async function(id,body){','window.nargisGrowthCreative=async function(id){',['nargisGrowthPackage'],[],[]],
  ['window.nargisGrowthCreative=async function(id){','window.nargisBroadcastRead=async function(){',['nargisGrowthCreative'],[],[]],
  ['window.nargisAdminSectionsFeed=async function(){','window.nargisCachedVisibleSectionIds=',['nargisAdminSectionsFeed','nargisSetSectionVisibility'],[],[]],
  ['window.nargisBroadcastRead=async function(){','window.nargisSmartInbox=async function(user,unread=false){',['nargisBroadcastRead','nargisNoticeTargets','nargisBroadcast'],[],[]],
  ['window.nargisAdminTasksV51=async function(user){','// Smart Ads V1:',['nargisAdminTasksV51'],[],[]],
  ['window.nargisAdTargets=async function(kind){','window.nargisUnreadV51=async function(){',['nargisAdTargets','nargisAdSave','nargisAdDelete'],[],[]],
  ['window.nargisSmartAdCreative=async function(id){','async function smartAdAdminAllowed(){',['nargisSmartAdCreative'],[],[]],
  ["window.nargisAdminReadCacheGet=key=>nargisAdminReadCacheV1.get(nargisAdminReadKeyV1(key))?.value||null;","window.addEventListener('nargis-auth-changed',nargisAdminReadCacheClearV1);",['nargisAdminReadCacheGet'],[],[]],
  ['window.nargisSmartAdAdminRead=async function(){','window.nargisSmartAdSave=async function(id,campaign,creative,booking){',['nargisSmartAdAdminRead'],[],[]],
  ['window.nargisSmartAdSave=async function(id,campaign,creative,booking){','window.nargisSmartAdPause=async function(id){',['nargisSmartAdSave'],[],[]],
  ['window.nargisSmartAdPause=async function(id){','window.nargisRecordSmartAd=async function(id,placement,event,session){',['nargisSmartAdPause'],[],[]],
  ['window.nargisConvertAdRequest=async function(id,topics){','window.nargisTrialPolicy=async function(body){',['nargisConvertAdRequest'],[],[]],
  ['window.nargisTrialPolicy=async function(body){','window.nargisRecordSearchInterest=async function(topics,area,session){',['nargisTrialPolicy'],[],[]],
  ['window.nargisNoticePermissionSet=async function(id,enabled){','window.nargisNoticeImageUrl=path=>api.noticeImageUrl(path);',['nargisNoticePermissionSet','nargisNoticeUpload'],[],[]]
 ],
 business:[
  ['window.nargisGrowthRequest=async function(body){','window.nargisGrowthQuote=async function(id,body){',['nargisGrowthRequest'],[],[]],
  ['window.nargisGrowthAccept=async function(id,price){','window.nargisGrowthPackage=async function(id,body){',['nargisGrowthAccept'],[],[]],
  ['const businessSocialHosts={','// Smart navigation and bounded advertising;',['nargisBusinessFormData','nargisSaveBusiness','nargisSoftDeleteBusiness','nargisRestoreBusiness','nargisBusinessManageFeed','nargisBusinessItemFormData','nargisSaveBusinessItem'],['businessSocialHosts'],['normalizeBusinessSocialLinks']],
  ['window.nargisMerchantDemand=async function(id){','window.nargisConvertAdRequest=async function(id,topics){',['nargisMerchantDemand'],[],[]],
  ['window.nargisMerchantSearchInterest=async function(id){','window.nargisNoticePermissionSet=async function(id,enabled){',['nargisMerchantSearchInterest'],[],[]]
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
 for(const [role,specs] of Object.entries(assignedGroups))for(const [start,end,expectedExports,expectedConsts,expectedFunctions] of specs){
  const i=source.indexOf(start),j=source.indexOf(end,i+start.length);
  if(i<0||j<=i||source.indexOf(start,i+1)!==-1)throw Error('Legacy assignment split marker drift: '+start);
  const code=source.slice(i,j);
  const actualExports=[...code.matchAll(/^[ \t]*window\.(nargis\w+)\s*=/gm)].map(m=>m[1]);
  const actualConsts=[...code.matchAll(/^(?:const|let|var)\s+(\w+)\s*=/gm)].map(m=>m[1]);
  const actualFunctions=[...code.matchAll(/^(?:async\s+)?function\s+(\w+)\s*\(/gm)].map(m=>m[1]);
  if(actualExports.join(',')!==expectedExports.join(',')||actualConsts.join(',')!==expectedConsts.join(',')||actualFunctions.join(',')!==expectedFunctions.join(',')||/^route\s*=|^window\.(?!nargis)/m.test(code))throw Error('Unsafe role API extraction '+start);
  ranges.push({role,i,j,code,names:expectedExports});
 }
 ranges.sort((a,b)=>a.i-b.i);
 for(let i=1;i<ranges.length;i++)if(ranges[i].i<ranges[i-1].j)throw Error('Overlapping legacy extraction');
 const out={resident:"'use strict';\n",control:"'use strict';\n",business:"'use strict';\n",roleSplitBytes:0};
 let common=source;
 for(const r of ranges){out[r.role]+=r.code+'\n;\n';}
 for(const r of ranges.slice().reverse())common=common.slice(0,r.i)+common.slice(r.j);
 // React-owned renderers were removed from source; reject accidental reintroduction.
 for(const name of ["videoHome","videoDirectory","videoOfferData","videoOfferPhoto","videoOfferPrices","videoOffers","videoReturnScroll","videoMoveNotice","videoEditorial","videoCardDecor","videoEmpty","videoFilterOpen","videoChipList","videoMaintenance","videoIntro"])if(new RegExp('(?:async )?function '+name+'\\(').test(common))throw Error('Retired renderer restored '+name);
 out.roleSplitBytes=ranges.reduce((total,range)=>total+Buffer.byteLength(range.code),0);
 out.common=common;
 return out;
}
