/* Shared catalog and questionnaire: used by the page (browser) and by server.js.
   Replace T / COLORS with the store's real stock; add `img` URLs per wig when photos exist. */
export const LOOKS={young:"צעיר ורענן",serious:"רציני ומכובד",sporty:"ספורטיבי ונוח",elegant:"אלגנטי ומרשים"};
export const COLORS=[
  {n:"שחור",h:"#1d1714",u:"neutral",fam:"dark"},
  {n:"חום כהה מאוד",h:"#2a1c15",u:"neutral",fam:"dark"},
  {n:"חום כהה",h:"#3a2518",u:"neutral",fam:"dark"},
  {n:"שוקולד",h:"#4b2a1a",u:"warm",fam:"brown"},
  {n:"ערמוני",h:"#6a3d22",u:"warm",fam:"brown"},
  {n:"חום אפרפר",h:"#5b4b42",u:"cool",fam:"brown"},
  {n:"חום בינוני",h:"#7a5236",u:"neutral",fam:"brown"},
  {n:"דבש",h:"#9c6f3e",u:"warm",fam:"light"},
  {n:"בלונד כהה",h:"#a88a62",u:"neutral",fam:"light"},
  {n:"בלונד אפר",h:"#c2a57a",u:"cool",fam:"light"}
];
export const TEX=["חלק","גלי","מתולתל"];
const CAP_PRICE={"סילק טופ":0,"לייס טופ":400,"לייס פרונט":700};
const HAIR_PRICE={"אירופאי":0,"ברזילאי":-300,"וירג׳ין":600};
/* id, name, length cm, wave 0-2, bangs, part, ponytail, looks, cap, hair, width */
export const T=[
  ["t01","קצר מסודר",22,0,"side","side",0,"sporty,young","סילק טופ","אירופאי",40],
  ["t02","קארה קלאסי",30,0,"none","center",0,"serious,elegant","סילק טופ","אירופאי",30],
  ["t03","קארה עם פוני",30,0,"straight","center",0,"young,sporty","לייס טופ","אירופאי",30],
  ["t04","קארה א־סימטרי",32,0,"none","side",0,"young,elegant","לייס פרונט","אירופאי",31],
  ["t05","קארה גלי",32,1,"none","side",0,"young","סילק טופ","ברזילאי",28],
  ["t06","לוב חלק",38,0,"none","side",0,"serious,sporty","סילק טופ","אירופאי",29],
  ["t07","לוב גלי",38,1,"none","center",0,"young,elegant","לייס טופ","אירופאי",27],
  ["t08","עד הכתפיים חלק",40,0,"none","center",0,"serious","סילק טופ","אירופאי",28],
  ["t09","עד הכתפיים עם פוני",40,0,"straight","center",0,"young","לייס טופ","אירופאי",28],
  ["t10","פוני צד עד הכתפיים",42,0,"side","side",0,"elegant,serious","לייס פרונט","אירופאי",28],
  ["t11","שכבות באורך בינוני",45,1,"none","side",0,"young,elegant","לייס טופ","וירג׳ין",26],
  ["t12","בינוני מתולתל",45,2,"none","center",0,"young","סילק טופ","ברזילאי",22],
  ["t13","ארוך חלק",55,0,"none","center",0,"serious,elegant","סילק טופ","וירג׳ין",25],
  ["t14","ארוך עם שביל צד",55,0,"none","side",0,"elegant","לייס פרונט","וירג׳ין",25],
  ["t15","ארוך גלי",55,1,"none","center",0,"elegant,young","סילק טופ","וירג׳ין",24],
  ["t16","ארוך מתולתל",55,2,"none","side",0,"young","לייס טופ","ברזילאי",20],
  ["t17","ארוך עם פוני",52,0,"straight","center",0,"young","לייס טופ","אירופאי",25],
  ["t18","ארוך במיוחד",62,1,"none","side",0,"elegant","לייס פרונט","וירג׳ין",24],
  ["t19","קוקו ספורט",45,0,"none","center",1,"sporty","סילק טופ","אירופאי",44],
  ["t20","קוקו גלי",55,1,"none","side",1,"sporty,young","לייס טופ","ברזילאי",44]
].map((r,i)=>{
  const t={id:r[0],name:r[1],cm:r[2],wave:r[3],bang:r[4],part:r[5],pony:!!r[6],looks:r[7].split(","),cap:r[8],hair:r[9],ox:r[10]};
  t.price=Math.round((1700+t.cm*50+CAP_PRICE[t.cap]+HAIR_PRICE[t.hair])/100)*100;
  t.colors=[0,1,2,3,4].map(k=>(i*3+k*2)%10);
  t.desc=`${t.cap}, שיער ${t.hair}, ${TEX[t.wave]}, כ־${t.cm} ס״מ`;
  return t;
});
export const TMAP=Object.fromEntries(T.map(t=>[t.id,t]));
export const WIGS=[];
T.forEach(t=>t.colors.forEach(c=>WIGS.push({sku:"W-"+String(WIGS.length+1).padStart(3,"0"),t,c})));
export const CAPS=[{max:54,n:"קטנה",r:"עד 54 ס״מ"},{max:56,n:"בינונית",r:"54–56 ס״מ"},{max:99,n:"גדולה",r:"מעל 56 ס״מ"}];
export function capFor(cm){
  const v=Number(cm);
  if(!v||v<48||v>62)return null;
  return CAPS.find(c=>v<=c.max);
}
export const QS=[
  {id:"age",lbl:"טווח גיל",opts:["עד 25","26–35","36–50","51 ומעלה"]},
  {id:"use",lbl:"לאיזה שימוש בעיקר",opts:["יום־יום","עבודה","שבת ואירועים","ספורט ופעילות"]},
  {id:"len",lbl:"אורך מועדף",opts:["קצר","בינוני","ארוך","לא משנה"],def:3},
  {id:"tex",lbl:"מרקם",opts:["חלק","גלי","מתולתל","לא משנה"],def:3},
  {id:"bang",lbl:"פוני",opts:["עם פוני","בלי פוני","לא משנה"],def:2},
  {id:"color",lbl:"גוון",opts:["קרוב לטבעי שלי","כהה יותר","בהיר יותר","לא משנה"],def:3},
  {id:"budget",lbl:"תקציב",opts:["עד ₪3,500","₪3,500–4,500","מעל ₪4,500","לא משנה"],def:3},
  {id:"looks",lbl:"איזה מראה את מחפשת?",sub:"אפשר לסמן כמה. על כל מראה תקבלי שתי דוגמאות על התמונה שלך.",multi:true,opts:Object.values(LOOKS),vals:Object.keys(LOOKS)}
];
