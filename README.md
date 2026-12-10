# دیبا مدیا — سایت کنسرسیوم (Cultural Silk)

سایت معرفی کنسرسیوم توسعه تجاری و صادرات محصولات خلاق محتوا‌محور؛ دو نسخه فارسی و انگلیسی، استاتیک و بدون وابستگی به سرور.

## ساختار

```
index.html          نسخه فارسی (RTL)
en/index.html       نسخه انگلیسی (LTR)
404.html            صفحه خطای 404
assets/css/         استایل‌ها
assets/js/          اسکریپت منو، فرم و سال شمسی
assets/img/         لوگو، فاوآیکون و تصویر اشتراک‌گذاری
assets/fonts/       وزیرمتن و کورمورانت (میزبانی محلی، بدون CDN)
_headers            هدرهای امنیتی و کش برای Cloudflare Pages
_redirects          ریدایرکت‌های ساده
robots.txt, sitemap.xml
```

## پیش‌نمایش محلی

```bash
cd dibamedia-site
python3 -m http.server 8080
```

## تغییر محتوا

- **ایمیل تماس:** در تگ `<body>` هر دو صفحه، صفت `data-contact-email` را عوض کنید. لینک ایمیل و فرم به‌طور خودکار از همان مقدار ساخته می‌شوند.
- **متن‌ها:** مستقیم در `index.html` و `en/index.html` ویرایش می‌شوند. اگر متنی را در یک زبان تغییر دادید، نسخه زبان دیگر را هم به‌روز کنید.
- **رنگ‌ها و فونت:** متغیرهای `:root` در `assets/css/styles.css`. پالت از لوگو گرفته شده است: مشکی `#080A09`، فیروزه‌ای `#12B3A1`، طلایی `#C9962A`.
- **دامنه:** نشانی‌های `dibamedia.pages.dev` در `sitemap.xml`، `robots.txt` و تگ‌های `canonical`/`og:` هر دو صفحه پس از اتصال دامنه نهایی جایگزین شوند.

## استقرار روی Cloudflare Pages

1. مخزن را در GitHub بسازید و کد را push کنید (یا از مخزن موجود استفاده کنید).
2. در داشبورد Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** مخزن را انتخاب کنید.
3. تنظیمات بیلد را خالی بگذارید (سایت استاتیک است):
   - Framework preset: **None**
   - Build command: خالی
   - Build output directory: `/`
4. پس از اولین استقرار، آدرس `*.pages.dev` را باز کنید. فایل `_headers` و `_redirects` خودکار اعمال می‌شوند.
5. برای دامنه اختصاصی: **Custom domains → Set up a domain** و رکورد DNS پیشنهادی Cloudflare را ثبت کنید.

استقرار دستی بدون اتصال گیت:

```bash
npx wrangler pages deploy . --project-name=dibamedia
```

## استقرار خودکار با GitHub Actions

فایل `.github/workflows/deploy.yml` آماده است. در تنظیمات مخزن → **Settings → Secrets and variables → Actions** دو مقدار را اضافه کنید:

- `CLOUDFLARE_API_TOKEN` — توکن با دسترسی *Cloudflare Pages: Edit*
- `CLOUDFLARE_ACCOUNT_ID` — شناسه حساب (در داشبورد Cloudflare، صفحه Workers & Pages)

پس از افزودن، هر push روی `main` سایت را روی پروژه Pages با نام `dibamedia` منتشر می‌کند. تا وقتی این دو مقدار ثبت نشده باشند، مرحله انتشار بی‌صدا رد می‌شود و بیلد خطا نمی‌دهد.

## نکته محتوایی

اعداد سه‌ساله در سایت «هدف» معرفی شده‌اند، نه تعهد نتیجه؛ این جمله در بخش عضویت و پاورقی آمده است. مدل مالی داخلی، برآورد هزینه‌ها، سقف حمایت و آمارهای تأییدنشده صنعت عمداً در سایت عمومی منتشر نشده‌اند.
