// Recommendations never invent prices or promise sales.
export function recommendPackage(goal,packages,budget){
 const order=goal==='awareness'?['reach','plus','target']:goal==='contacts'||goal==='product'?['target','plus','reach']:['plus','target','reach'];
 const enabled=(packages||[]).filter(p=>p.enabled);
 const limit=Number(budget);const affordable=Number.isFinite(limit)&&limit>0?enabled.filter(p=>p.price==null||Number(p.price)<=limit):enabled;
 return order.map(id=>affordable.find(p=>p.id===id)).find(Boolean)||null;
}
