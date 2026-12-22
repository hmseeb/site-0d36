/* EZ Concrete LLC — estimate form handling */
(function () {
  "use strict";

  var ENDPOINT = "https://vision.leadrai.com/api/forms/3ed1b38b0a987d3653defeacf2425a4a";

  var form = document.getElementById("estimate-form");
  var success = document.getElementById("form-success");
  var pageField = document.getElementById("page-field");
  var yearEl = document.getElementById("year");

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  if (pageField) pageField.value = window.location.href;

  function showSuccess(scroll) {
    if (!success) return;
    success.hidden = false;
    if (form) form.hidden = true;
    if (scroll) {
      try {
        success.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch (e) {
        success.scrollIntoView();
      }
    }
  }

  /* Plain (no-JS) submissions come back with ?submitted=1 */
  try {
    if (new URLSearchParams(window.location.search).get("submitted") === "1") {
      showSuccess(true);
    }
  } catch (e) { /* ignore */ }

  if (!form) return;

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

  function digits(value) {
    return (value || "").replace(/[^0-9]/g, "");
  }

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
    var phoneOk = phoneVal !== "" && digits(phoneVal).length >= 7;
    var emailOk = emailVal !== "" && EMAIL_RE.test(emailVal);
    var contactOk = phoneOk || emailOk;
    setError(phoneInput, null, !contactOk && phoneVal !== "");
    setError(emailInput, null, !contactOk && emailVal !== "");
    if (errContact) errContact.hidden = contactOk;
    if (!contactOk) problems.push(phoneInput);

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

    function fail(message) {
      sending = false;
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
      body: JSON.stringify(payload)
    })
      .then(function (response) {
        return response.json().then(
          function (data) { return { ok: response.ok, data: data }; },
          function () { return { ok: response.ok, data: null }; }
        );
      })
      .then(function (result) {
        if (result.ok && result.data && result.data.ok === true) {
          showSuccess(true);
        } else {
          fail("We couldn’t send that just now. Please check your details and press the button again.");
        }
      })
      .catch(function () {
        fail("That didn’t go through — your connection may have dropped. Your details are still here; press the button again to retry.");
      });
  });
})();
