import {visitorRoutes,visitorSectionId} from './visitor-copy.js';
// Optional editorial images; no visual change until an image is published.
const main=(label,selector,position='after',ratio='16/7')=>({key:'image',label,selector,position,ratio});
const cards=(selector,labels)=>labels.map((label,i)=>({key:'image_'+(i+1),label,selector,index:i,position:'prepend',ratio:'16/10'}));
export const imageSlots=Object.freeze({
 ...Object.fromEntries(visitorRoutes.map(r=>[visitorSectionId(r[0]),[main('تصویر اصلی صفحه مخاطب','.hero-visual','setInnerContent','16/10')]])),
 hero:[main('تصویر اصلی صفحه (زیر معرفی)', '.hero-visual','setInnerContent','16/10')],
 problem:[main('تصویر بخش ضرورت','#problem .sec-head')],
 about:[main('تصویر معرفی','#about .sec-head'),...cards('#about article.card',['شبکه همکاری قراردادی','کاری که انجام می‌دهیم','کاری که نمی‌کنیم'])],
 services:[main('تصویر معرفی خدمات','#services .sec-head'),...cards('#services article.svc',['پرونده فروش و مجوز شخصیت','تولید و پس‌تولید','تولید مشترک','حضور در بازار','مذاکره و قرارداد','گزارش بازار و آموزش'])],
 paths:[main('تصویر مسیرهای عرضه','#paths .sec-head'),...cards('#paths article.path',['فروش حقوق و خدمات','مجوز شخصیت','تولید مشترک و سرمایه‌گذاری'])],
 how:[main('تصویر مسیر اثر تا قرارداد','#how .sec-head')],
 markets:[main('تصویر بازارهای داخلی و بین‌المللی','#markets .market-visual','setInnerContent','16/10'),...cards('#markets article.market',['ایران | بازار داخلی','بازارهای منطقه‌ای','بازارهای بین‌المللی'])],
 benefits:[main('تصویر مزایای عضویت','#benefits .sec-head'),...cards('#benefits article.benefit',['استودیو و صاحب اثر','کارت مزایای دوم','کارت مزایای سوم','کارت مزایای چهارم'])],
 membership:[main('تصویر شرایط عضویت','#membership .sec-head')],
 faq:[main('تصویر پرسش‌های متداول','#faq .sec-head')],
 join:[main('تصویر درخواست عضویت','#join .lede','after','16/10')]
});
export const isMediaId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
