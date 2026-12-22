/* EZ Concrete LLC — estimate form handling */
(function () {
  "use strict";

  var ENDPOINT = "https://vision.leadrai.com/api/forms/3ed1b38b0a987d3653defeacf2425a4a";

  var form = document.getElementById("estimate-form");
  var success = document.getElementById("form-success");
  var returned = document.getElementById("form-return");
  var fields = document.getElementById("form-fields");
  var TIMEOUT_MS = 30000;
  var pageField = document.getElementById("page-field");
  var yearEl = document.getElementById("year");

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  if (pageField) pageField.value = window.location.href;

  function showSuccess() {
    if (!success) return;
    success.hidden = false;
    if (returned) returned.hidden = true;
    if (form) form.hidden = true;
    success.scrollIntoView({ block: "center" });
    success.focus({ preventScroll: true });
  }

  /* Plain (no-JS) submissions come back with ?submitted=1. The address alone
     proves nothing, so the form stays and the wording is conditional. */
  try {
    if (new URLSearchParams(window.location.search).get("submitted") === "1" && returned) {
      returned.hidden = false;
      returned.scrollIntoView({ block: "center" });
    }
  } catch (e) { /* ignore */ }

  if (!form || !window.fetch || !window.FormData) return;

  var submitBtn = document.getElementById("form-submit");
  var errBox = document.getElementById("form-error");
  var nameInput = document.getElementById("f-name");
  var phoneInput = document.getElementById("f-phone");
  var emailInput = document.getElementById("f-email");
  var msgInput = document.getElementById("f-msg");

  var errName = document.getElementById("err-name");
  var errContact = document.getElementById("err-contact");
  var errMsg = document.getElementById("err-msg");

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
  var PHONE_RE = /^(?:[\s()+.\-]*[0-9]){10,15}[\s().\-]*(?:(?:x|ext\.?)\s*[0-9]{1,6})?$/i;

  /* Without this script a phone number is required; with it, phone or email will do. */
  form.noValidate = true;
  phoneInput.required = false;

  function setError(el, errEl, on) {
    if (errEl) errEl.hidden = !on;
    if (el) {
      if (on) {
        el.setAttribute("aria-invalid", "true");
      } else {
        el.removeAttribute("aria-invalid");
      }
    }
  }

  function validate() {
    var problems = [];

    var nameOk = nameInput.value.trim().length > 0;
    setError(nameInput, errName, !nameOk);
    if (!nameOk) problems.push(nameInput);

    var phoneVal = phoneInput.value.trim();
    var emailVal = emailInput.value.trim();
    var phoneBad = phoneVal !== "" && !PHONE_RE.test(phoneVal);
    var emailBad = emailVal !== "" && !EMAIL_RE.test(emailVal);
    var contactOk = !phoneBad && !emailBad && (phoneVal !== "" || emailVal !== "");
    setError(phoneInput, null, phoneBad);
    setError(emailInput, null, emailBad);
    if (errContact) errContact.hidden = contactOk;
    if (!contactOk) problems.push(emailBad && !phoneBad ? emailInput : phoneInput);

    var msgOk = msgInput.value.trim().length > 0;
    setError(msgInput, errMsg, !msgOk);
    if (!msgOk) problems.push(msgInput);

    return problems;
  }

  ["input", "blur"].forEach(function (evt) {
    [nameInput, phoneInput, emailInput, msgInput].forEach(function (el) {
      el.addEventListener(evt, function () {
        if (el.getAttribute("aria-invalid") === "true" || (errContact && !errContact.hidden)) {
          validate();
        }
      });
    });
  });

  var sending = false;

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (sending) return;

    if (errBox) { errBox.hidden = true; errBox.textContent = ""; }

    var problems = validate();
    if (problems.length) {
      problems[0].focus();
      return;
    }

    if (pageField) pageField.value = window.location.href;

    var payload = {};
    new FormData(form).forEach(function (value, key) {
      payload[key] = typeof value === "string" ? value : "";
    });
    payload._page = window.location.href;

    sending = true;
    var originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.setAttribute("aria-disabled", "true");
    submitBtn.textContent = "Sending…";
    /* The entries are already read: lock them so an edit cannot be lost mid-send. */
    if (fields) fields.disabled = true;

    var controller = window.AbortController ? new AbortController() : null;
    var timer = controller && setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

    function fail(message) {
      clearTimeout(timer);
      sending = false;
      if (fields) fields.disabled = false;
      submitBtn.disabled = false;
      submitBtn.removeAttribute("aria-disabled");
      submitBtn.textContent = originalLabel;
      if (errBox) {
        errBox.textContent = message;
        errBox.hidden = false;
      }
    }

    /* One attempt only — no automatic retries. Entries stay in the form on error. */
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    })
      .then(function (response) {
        return response.json().then(
          function (data) { return { ok: response.ok, data: data }; },
          function () { return { ok: response.ok, data: null }; }
        );
      })
      .then(function (result) {
        if (result.ok && result.data && result.data.ok === true) {
          clearTimeout(timer);
          showSuccess();
        } else {
          fail("Sorry, we could not confirm that your request was sent. Your details are still here, so you can send it again.");
        }
      })
      .catch(function () {
        fail("Sorry, we could not confirm that your request was sent. Your details are still here, so you can send it again.");
      });
  });
})();
