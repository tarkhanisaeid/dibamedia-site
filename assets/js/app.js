(function () {
  "use strict";

  /* ---- mobile navigation ---- */
  var burger = document.getElementById("burger");
  var nav = document.getElementById("nav");
  if (burger && nav) {
    burger.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("open");
        burger.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) {
        nav.classList.remove("open");
        burger.setAttribute("aria-expanded", "false");
        burger.focus();
      }
    });
  }

  /* ---- current Persian year ---- */
  var yearEl = document.getElementById("year");
  if (yearEl) {
    try {
      var fmt = new Intl.DateTimeFormat("fa-IR", { year: "numeric" });
      var parts = fmt.formatToParts(new Date());
      var y = parts.filter(function (p) { return p.type === "year"; })[0];
      if (y && y.value) yearEl.textContent = y.value;
    } catch (err) {
      /* keep the static fallback */
    }
  }

  /* ---- contact email, read from one place ---- */
  var email = document.body.getAttribute("data-contact-email") || "";
  var mailLink = document.getElementById("mailLink");
  if (mailLink && email) {
    mailLink.href = "mailto:" + email;
    mailLink.textContent = email;
  }

  /* ---- join form: composes a mail draft, no backend ---- */
  var form = document.getElementById("joinForm");
  var note = document.getElementById("formNote");
  if (!form) return;

  var labels = {
    fa: {
      subject: "درخواست عضویت در کنسرسیوم دیبا مدیا",
      name: "نام",
      org: "شرکت / استودیو",
      field: "حوزه فعالیت",
      email: "ایمیل",
      phone: "تلفن",
      message: "درباره اثر یا ظرفیت",
      opening: "در حال باز کردن برنامه ایمیل شما…",
      missing: "لطفاً فیلدهای ستاره‌دار را کامل کنید.",
      noEmail: "برنامه ایمیل باز نشد. می‌توانید مستقیماً به این نشانی بنویسید: "
    },
    en: {
      subject: "Membership enquiry — Diba Media",
      name: "Name",
      org: "Company / Studio",
      field: "Field",
      email: "Email",
      phone: "Phone",
      message: "About the work or capacity",
      opening: "Opening your email app…",
      missing: "Please complete the required fields.",
      noEmail: "Your mail app did not open. You can write to: "
    }
  };
  var L = labels[document.documentElement.lang === "en" ? "en" : "fa"];

  function setNote(text, ok) {
    if (!note) return;
    note.textContent = text;
    note.classList.toggle("ok", !!ok);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    var required = form.querySelectorAll("[required]");
    var valid = true;
    Array.prototype.forEach.call(required, function (input) {
      var empty = !input.value.trim();
      var badMail = input.type === "email" && input.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim());
      input.classList.toggle("err", empty || badMail);
      if (empty || badMail) valid = false;
    });
    if (!valid) {
      setNote(L.missing, false);
      var first = form.querySelector(".err");
      if (first) first.focus();
      return;
    }

    var get = function (n) {
      var el = form.elements[n];
      return el && el.value ? el.value.trim() : "";
    };

    var lines = [
      L.name + ": " + get("name"),
      L.org + ": " + get("org"),
      L.field + ": " + get("field"),
      L.email + ": " + get("email"),
      L.phone + ": " + (get("phone") || "—"),
      "",
      L.message + ":",
      get("message") || "—"
    ];

    var href = "mailto:" + email +
      "?subject=" + encodeURIComponent(L.subject) +
      "&body=" + encodeURIComponent(lines.join("\n"));

    setNote(L.opening, true);
    window.location.href = href;
    window.setTimeout(function () {
      if (email) setNote(L.noEmail + email, false);
    }, 1200);
  });

  /* clear the error state as soon as the field is edited */
  form.addEventListener("input", function (e) {
    if (e.target.classList) e.target.classList.remove("err");
  });
})();
