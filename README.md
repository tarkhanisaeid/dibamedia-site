# دیبا مدیا — سایت کنسرسیوم (Cultural Silk)

سایت معرفی کنسرسیوم توسعه تجاری و صادرات محصولات خلاق محتوا‌محور؛ دو نسخه فارسی و انگلیسی، استاتیک و بدون وابستگی به سرور.

## ساختار

```
wrangler.jsonc      تنظیمات استقرار روی Cloudflare Workers
src/index.js        نقطه ورود Worker؛ همه درخواست‌ها را به ASSETS می‌دهد
public/             تمام فایل‌های منتشرشده
  index.html        نسخه فارسی (RTL)
  en/index.html     نسخه انگلیسی (LTR)
  404.html          صفحه خطای 404
  assets/css/       استایل‌ها
  assets/js/        اسکریپت منو، فرم و سال شمسی
  assets/img/       لوگو، فاوآیکون و تصویر اشتراک‌گذاری
  assets/fonts/     وزیرمتن و کورمورانت (میزبانی محلی، بدون CDN)
  _headers          هدرهای امنیتی و کش
  _redirects        ریدایرکت‌های ساده
  robots.txt, sitemap.xml
```

فقط محتوای `public/` منتشر می‌شود؛ فایل‌های توسعه (README، workflow و تنظیمات) روی سایت نمی‌آیند.

## پیش‌نمایش محلی

```bash
cd public
python3 -m http.server 8080
```

## تغییر محتوا

- **ایمیل تماس:** در تگ `<body>` هر دو صفحه، صفت `data-contact-email` را عوض کنید. لینک ایمیل و فرم به‌طور خودکار از همان مقدار ساخته می‌شوند.
- **متن‌ها:** مستقیم در `public/index.html` و `public/en/index.html` ویرایش می‌شوند. اگر متنی را در یک زبان تغییر دادید، نسخه زبان دیگر را هم به‌روز کنید.
- **رنگ‌ها و فونت:** متغیرهای `:root` در `public/assets/css/styles.css`. پالت از لوگو گرفته شده است: مشکی `#080A09`، فیروزه‌ای `#12B3A1`، طلایی `#C9962A`.
- **دامنه:** نشانی فعلی `https://dibamedia-site.tarkhan-saeid.workers.dev` در `sitemap.xml`، `robots.txt`، JSON-LD و تگ‌های `canonical`/`og:` هر دو صفحه ثبت شده است. اگر دامنهٔ اختصاصی وصل شد، همان‌ها را با یک `sed` جایگزین کنید.

## استقرار روی Cloudflare Workers

این پروژه روی Cloudflare **Workers** با قابلیت Static Assets میزبانی می‌شود (نه Pages). فایل `wrangler.jsonc` پوشه `public/` را به‌عنوان محتوای سایت معرفی می‌کند و `npx wrangler deploy` آن را منتشر می‌کند.

استقرار خودکار (همان مسیری که در داشبورد وصل شده است):

- Build command: خالی
- Deploy command: `npx wrangler deploy`
- Root directory: `/`

استقرار دستی:

```bash
npx wrangler deploy
```

آدرس پیش‌فرض: `https://dibamedia-site.<account-subdomain>.workers.dev` — زیردامنه در داشبورد Workers & Pages دیده می‌شود. برای دامنه اختصاصی: تب **Settings → Domains & Routes → Add custom domain**.

## استقرار خودکار با GitHub Actions

فایل `.github/workflows/deploy.yml` آماده است. در تنظیمات مخزن → **Settings → Secrets and variables → Actions** دو مقدار را اضافه کنید:

- `CLOUDFLARE_API_TOKEN` — توکن با دسترسی *Workers Scripts: Edit*
- `CLOUDFLARE_ACCOUNT_ID` — شناسه حساب (در داشبورد Cloudflare، صفحه Workers & Pages)

پس از افزودن، هر push روی `main` سایت را منتشر می‌کند. تا وقتی این دو مقدار ثبت نشده باشند، مرحله انتشار بی‌صدا رد می‌شود و بیلد خطا نمی‌دهد.

## نکته محتوایی

اعداد سه‌ساله در سایت «هدف» معرفی شده‌اند، نه تعهد نتیجه؛ این جمله در بخش عضویت و پاورقی آمده است. مدل مالی داخلی، برآورد هزینه‌ها، سقف حمایت و آمارهای تأییدنشده صنعت عمداً در سایت عمومی منتشر نشده‌اند.
