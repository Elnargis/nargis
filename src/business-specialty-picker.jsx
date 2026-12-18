import React, { useEffect, useRef, useState } from 'react';

export default function SpecialtyPicker({Icon,items,value,onChange,disabled=false,required=false,label='التخصص',placeholder='كل التخصصات',emptyLabel='كل التخصصات'}) {
  const dialog=useRef(null),trigger=useRef(null);
  const [open,setOpen]=useState(false),[group,setGroup]=useState(''),[query,setQuery]=useState('');
  const groups=[...new Set(items.map(x=>x.group||'التخصصات'))];
  const selected=items.find(x=>x.id===value);
  const normalized=x=>String(x||'').normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').toLowerCase().trim();
  const matches=items.filter(x=>(!group||group===(x.group||'التخصصات'))&&(!query||normalized(x.name).includes(normalized(query))));
  const close=()=>{setOpen(false);trigger.current?.focus();};
  useEffect(()=>{const d=dialog.current;if(!d)return;if(open&&!d.open)d.showModal();else if(!open&&d.open)d.close();},[open]);
  const choose=id=>{onChange(id);close();};
  return <div className="directory-specialty ux-specialty"><span className="ux-specialty-label">{label}</span><button ref={trigger} type="button" className="ux-specialty-trigger" aria-label="اختيار تخصص النشاط" aria-haspopup="dialog" aria-expanded={open} aria-required={required||undefined} disabled={disabled} onClick={()=>{setQuery('');setGroup(selected?.group||'');setOpen(true)}}><span><Icon name="search" size={19}/>{selected?.name||placeholder}</span><span aria-hidden="true">⌄</span></button>
    <dialog ref={dialog} className="ux-specialty-sheet" aria-label="اختيار التخصص" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      <div className="ux-specialty-body"><div className="ux-specialty-head"><div><h2>بتدور على إيه؟</h2><p>اختار قسم أو ابحث عن تخصص</p></div><button type="button" className="ux-sheet-close" aria-label="إغلاق" onClick={close}>×</button></div>
      <label className="ux-specialty-search"><Icon name="search" size={20}/><input type="search" aria-label="بحث التخصصات" placeholder="مثلاً صيدلية، جيم، حضانة" maxLength={80} value={query} onChange={e=>{setQuery(e.target.value);setGroup('')}}/></label>
      {!required?<button type="button" className="ux-specialty-all" onClick={()=>choose('')}>{emptyLabel}<span>←</span></button>:null}
      {!group&&!query&&groups.length>1?<div className="ux-specialty-groups">{groups.map(g=><button type="button" key={g} onClick={()=>setGroup(g)}><span>{g}</span><span aria-hidden="true">‹</span></button>)}</div>:<><div className="ux-specialty-results-head">{group?<button type="button" onClick={()=>setGroup('')}>‹ الأقسام</button>:<span>نتائج البحث</span>}</div><div className="ux-specialty-options">{matches.map(x=><button type="button" key={x.id} aria-pressed={x.id===value} onClick={()=>choose(x.id)}><span>{x.name}{!group&&groups.length>1?<small>{x.group}</small>:null}</span><span aria-hidden="true">{x.id===value?'✓':'‹'}</span></button>)}{!matches.length&&<p role="status">مفيش تخصص مطابق، جرّب كلمة تانية.</p>}</div></>}
      </div>
    </dialog></div>;
}
